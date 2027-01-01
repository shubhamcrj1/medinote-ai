package com.medinote.service;

import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.util.List;

@Service
public class LabProcessingWorker {

    private final LabDocumentRepository labDocumentRepository;
    private final PdfAndTextDocumentParser parser;
    private final BiomarkerExtractor biomarkerExtractor;
    private final AiProviderRouter aiProviderRouter;
    private final HybridRagService hybridRagService;
    private final ObjectMapper objectMapper;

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

    @Async("ingestionExecutor")
    public void processDocumentAsync(Long docId, Long patientId, byte[] bytes, String fileName, String contentType) {
        LabDocument doc = labDocumentRepository.findById(docId).orElse(null);
        if (doc == null) return;

        try {
            String text = parser.extractText(bytes, fileName, contentType);
            List<BiomarkerResult> biomarkers = biomarkerExtractor.extract(text);
            int abnormal = (int) biomarkers.stream().filter(b -> !"NORMAL".equals(b.status())).count();
            boolean critical = biomarkers.stream().anyMatch(b -> "CRITICAL".equals(b.status()));

            String summary = aiProviderRouter.resolve().summarizeLabReport(text, biomarkers);

            doc.setExtractedText(text);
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
                    text + "\nSummary: " + summary
            );
        } catch (Exception e) {
            doc.setStatus(DocumentStatus.FAILED);
            doc.setErrorMessage(e.getMessage());
            labDocumentRepository.save(doc);
        }
    }
}
