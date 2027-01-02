package com.medinote.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProvider;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.DocumentStatus;
import com.medinote.domain.LabDocument;
import com.medinote.dto.LabDtos.BiomarkerResult;
import com.medinote.ingestion.BiomarkerExtractor;
import com.medinote.ingestion.PdfAndTextDocumentParser;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.LabDocumentRepository;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class LabProcessingWorker {

    public record LabProgress(String stage, int progressPct) {}

    private final LabDocumentRepository labDocumentRepository;
    private final PdfAndTextDocumentParser parser;
    private final BiomarkerExtractor biomarkerExtractor;
    private final AiProviderRouter aiProviderRouter;
    private final HybridRagService hybridRagService;
    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<Long, LabProgress> progressMap = new ConcurrentHashMap<>();

    public LabProcessingWorker(
            LabDocumentRepository labDocumentRepository,
            PdfAndTextDocumentParser parser,
            BiomarkerExtractor biomarkerExtractor,
            AiProviderRouter aiProviderRouter,
            HybridRagService hybridRagService,
            ObjectMapper objectMapper
    ) {
        this.labDocumentRepository = labDocumentRepository;
        this.parser = parser;
        this.biomarkerExtractor = biomarkerExtractor;
        this.aiProviderRouter = aiProviderRouter;
        this.hybridRagService = hybridRagService;
        this.objectMapper = objectMapper;
    }

    public LabProgress getProgress(Long docId, DocumentStatus status) {
        if (status == DocumentStatus.COMPLETED) return new LabProgress("COMPLETED", 100);
        if (status == DocumentStatus.FAILED) return new LabProgress("FAILED", 100);
        return progressMap.getOrDefault(docId, new LabProgress("QUEUED", 10));
    }

    @Async("ingestionExecutor")
    public void processDocumentAsync(Long docId, Long patientId, byte[] bytes, String fileName, String contentType) {
        LabDocument doc = labDocumentRepository.findById(docId).orElse(null);
        if (doc == null) return;

        try {
            progressMap.put(docId, new LabProgress("READING_DOCUMENT", 20));
            String rawText = parser.extractText(bytes, fileName, contentType);

            progressMap.put(docId, new LabProgress("EXTRACTING_BIOMARKERS", 50));
            AiProvider provider = aiProviderRouter.resolve();
            AiProvider.ExtractedLabReport visionResult = provider.extractLabReportFromDocument(
                    bytes, fileName, contentType, rawText);

            String effectiveText = (visionResult.extractedText() != null && !visionResult.extractedText().isBlank())
                    ? visionResult.extractedText()
                    : rawText;

            Map<String, BiomarkerResult> merged = new LinkedHashMap<>();

            // 1. Prioritize structured Vision/LLM extraction (handles images, scanned PDFs, qualitative tests, and report ranges)
            if (visionResult.items() != null) {
                for (var item : visionResult.items()) {
                    if (item.name() == null || item.name().isBlank()) continue;
                    String rawDisp = item.displayValue() != null ? item.displayValue().trim() : "";
                    if (item.numericValue() == null && isPlaceholderResult(rawDisp)) {
                        continue;
                    }
                    BiomarkerResult classified;
                    if (item.qualitative() || item.numericValue() == null) {
                        String disp = rawDisp.toUpperCase(Locale.ROOT);
                        String ref = (item.reportReferenceRange() != null && !item.reportReferenceRange().isBlank()
                                && !"-".equals(item.reportReferenceRange().trim())
                                && !"--".equals(item.reportReferenceRange().trim()))
                                ? item.reportReferenceRange().trim()
                                : "NEGATIVE";
                        boolean explicitlyAbnormal = item.abnormal()
                                || disp.contains("POSITIVE") || disp.contains("REACTIVE")
                                || disp.contains("DETECTED") || disp.contains("PRESENT")
                                || disp.contains("ABNORMAL") || disp.contains("HIGH")
                                || disp.contains("ELEVATED");
                        if (disp.contains("NON-REACTIVE") || disp.contains("NON REACTIVE") || disp.contains("NOT DETECTED")) {
                            explicitlyAbnormal = false;
                        }
                        classified = new BiomarkerResult(
                                item.name(),
                                0.0,
                                disp,
                                item.unit() != null && !item.unit().isBlank() ? item.unit() : "Qualitative",
                                ref,
                                "REPORT",
                                explicitlyAbnormal ? "HIGH" : "NORMAL"
                        );
                    } else {
                        String cleanRef = (item.reportReferenceRange() != null
                                && !"-".equals(item.reportReferenceRange().trim())
                                && !"--".equals(item.reportReferenceRange().trim()))
                                ? item.reportReferenceRange()
                                : "";
                        classified = biomarkerExtractor.classifyFromStructured(
                                item.name(),
                                item.numericValue(),
                                item.displayValue(),
                                item.unit(),
                                cleanRef
                        );
                    }
                    merged.put(canonicalKey(classified.name()), classified);
                }
            }

            // 2. Deterministic regex pass on effectiveText to catch any remaining markers with report-range-first logic
            for (BiomarkerResult regexMatch : biomarkerExtractor.extract(effectiveText)) {
                merged.putIfAbsent(canonicalKey(regexMatch.name()), regexMatch);
            }

            if (parser.isImage(fileName, contentType) && merged.isEmpty() && (effectiveText == null || effectiveText.isBlank())) {
                throw new IllegalStateException(
                        "Image OCR/Vision requires an active GEMINI_API_KEY, or upload a text-selectable PDF/TXT report.");
            }

            List<BiomarkerResult> biomarkers = new ArrayList<>(merged.values());
            int abnormal = (int) biomarkers.stream().filter(b -> !"NORMAL".equals(b.status())).count();
            boolean critical = biomarkers.stream().anyMatch(b -> "CRITICAL".equals(b.status()));

            progressMap.put(docId, new LabProgress("SUMMARIZING_AND_INDEXING", 80));
            String summary = provider.summarizeLabReport(effectiveText, biomarkers);

            doc.setExtractedText(effectiveText);
            doc.setBiomarkersJson(objectMapper.writeValueAsString(biomarkers));
            doc.setAbnormalCount(abnormal);
            doc.setCriticalFlag(critical);
            doc.setAiSummary(summary);
            doc.setStatus(DocumentStatus.COMPLETED);
            doc.setProcessedAt(Instant.now());
            labDocumentRepository.save(doc);

            hybridRagService.indexContent(
                    patientId,
                    "LAB_DOCUMENT",
                    docId,
                    "Lab Report: " + fileName,
                    effectiveText + "\nSummary: " + summary
            );
            progressMap.put(docId, new LabProgress("COMPLETED", 100));
        } catch (Throwable e) {
            doc.setStatus(DocumentStatus.FAILED);
            doc.setErrorMessage(e.getMessage() != null ? e.getMessage() : "Failed to parse lab report");
            doc.setProcessedAt(Instant.now());
            labDocumentRepository.save(doc);
            progressMap.put(docId, new LabProgress("FAILED", 100));
        }
    }

    private boolean isPlaceholderResult(String val) {
        if (val == null || val.isBlank()) return true;
        String norm = val.trim().toLowerCase(Locale.ROOT);
        return norm.equals("-") || norm.equals("--") || norm.equals("---")
                || norm.equals("n/a") || norm.equals("na") || norm.equals("null")
                || norm.equals("none") || norm.equals("nil")
                || norm.equals("pending") || norm.equals("not reported")
                || norm.equals("not available") || norm.equals("recorded")
                || norm.equals("blank");
    }

    private String canonicalKey(String name) {
        if (name == null) return "";
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.contains("citrullinated") || lower.contains("anti-ccp") || lower.contains("a ccp")) {
            return "anticcp";
        }
        if (lower.contains("vitamin b12") || lower.contains("vit b12")) {
            return "vitaminb12";
        }
        if (lower.contains("glucose")) {
            return "glucose";
        }
        if (lower.contains("hemoglobin") || lower.equals("hb") || lower.equals("hgb")) {
            return "hemoglobin";
        }
        return lower.replaceAll("\\([^)]*\\)", "").replaceAll("[^a-z0-9]", "");
    }
}
