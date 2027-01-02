package com.medinote.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.DocumentStatus;
import com.medinote.domain.LabDocument;
import com.medinote.domain.Role;
import com.medinote.domain.User;
import com.medinote.dto.LabDtos.BiomarkerResult;
import com.medinote.dto.LabDtos.LabDocumentResponse;
import com.medinote.ingestion.BiomarkerExtractor;
import com.medinote.ingestion.PdfAndTextDocumentParser;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.LabDocumentRepository;
import org.springframework.scheduling.annotation.Async;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.util.List;

@Service
public class LabDocumentService {

    private final LabDocumentRepository labDocumentRepository;
    private final LabProcessingWorker labProcessingWorker;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public LabDocumentService(
            LabDocumentRepository labDocumentRepository,
            LabProcessingWorker labProcessingWorker,
            AuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.labDocumentRepository = labDocumentRepository;
        this.labProcessingWorker = labProcessingWorker;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public LabDocumentResponse uploadAndProcessAsync(User patient, MultipartFile file) throws IOException {
        byte[] bytes = file.getBytes();
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "lab-report.txt";
        String contentType = file.getContentType() != null ? file.getContentType() : "text/plain";

        LabDocument doc = new LabDocument();
        doc.setPatient(patient);
        doc.setFileName(fileName);
        doc.setContentType(contentType);
        doc.setStatus(DocumentStatus.PROCESSING);
        doc = labDocumentRepository.save(doc);

        auditService.log(patient, "LAB_DOCUMENT_UPLOADED", "LAB_DOCUMENT", String.valueOf(doc.getId()), fileName);
        labProcessingWorker.processDocumentAsync(doc.getId(), patient.getId(), bytes, fileName, contentType);
        return toResponse(doc);
    }

    public List<LabDocumentResponse> uploadBatchAndProcessAsync(User patient, List<MultipartFile> files) throws IOException {
        List<LabDocumentResponse> responses = new java.util.ArrayList<>();
        for (MultipartFile file : files) {
            if (file != null && !file.isEmpty()) {
                responses.add(uploadAndProcessAsync(patient, file));
            }
        }
        return responses;
    }

    @Transactional(readOnly = true)
    public List<LabDocumentResponse> listDocuments(User currentUser, Long patientIdFilter) {
        List<LabDocument> docs;
        if (currentUser.getRole() == Role.PATIENT) {
            docs = labDocumentRepository.findByPatientIdOrderByCreatedAtDesc(currentUser.getId());
        } else if (patientIdFilter != null) {
            docs = labDocumentRepository.findByPatientIdOrderByCreatedAtDesc(patientIdFilter);
        } else {
            docs = labDocumentRepository.findAllByOrderByCreatedAtDesc();
        }
        return docs.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public LabDocumentResponse getDocument(User currentUser, Long id) {
        LabDocument doc = labDocumentRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Lab document not found: " + id));
        if (currentUser.getRole() == Role.PATIENT && !doc.getPatient().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("Cannot access another patient's lab document");
        }
        return toResponse(doc);
    }

    public LabDocumentResponse toResponse(LabDocument doc) {
        List<BiomarkerResult> biomarkers = List.of();
        if (doc.getBiomarkersJson() != null) {
            try {
                biomarkers = objectMapper.readValue(doc.getBiomarkersJson(), new TypeReference<>() {});
            } catch (Exception ignored) {}
        }
        var progress = labProcessingWorker.getProgress(doc.getId(), doc.getStatus());
        return new LabDocumentResponse(
                doc.getId(),
                doc.getPatient().getId(),
                doc.getPatient().getFullName(),
                doc.getEncounter() != null ? doc.getEncounter().getId() : null,
                doc.getFileName(),
                doc.getContentType(),
                doc.getStatus(),
                progress.stage(),
                progress.progressPct(),
                biomarkers,
                doc.getAbnormalCount(),
                doc.isCriticalFlag(),
                doc.getAiSummary(),
                doc.getErrorMessage(),
                doc.getCreatedAt(),
                doc.getProcessedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<com.medinote.dto.LabDtos.BiomarkerTrendSeries> getBiomarkerTrends(User currentUser, Long patientIdFilter) {
        Long targetPatientId = currentUser.getRole() == Role.PATIENT
                ? currentUser.getId()
                : patientIdFilter;
        List<LabDocument> docs = targetPatientId != null
                ? labDocumentRepository.findByPatientIdOrderByCreatedAtDesc(targetPatientId)
                : labDocumentRepository.findAllByOrderByCreatedAtDesc();

        // Chronological order (oldest -> newest)
        List<LabDocument> ordered = new java.util.ArrayList<>(docs);
        java.util.Collections.reverse(ordered);

        java.util.Map<String, java.util.List<com.medinote.dto.LabDtos.BiomarkerTrendPoint>> pointsByName = new java.util.LinkedHashMap<>();
        java.util.Map<String, BiomarkerResult> metaByName = new java.util.HashMap<>();

        for (LabDocument doc : ordered) {
            if (doc.getBiomarkersJson() == null) continue;
            try {
                List<BiomarkerResult> parsed = objectMapper.readValue(doc.getBiomarkersJson(), new TypeReference<>() {});
                for (BiomarkerResult b : parsed) {
                    if ("Qualitative".equalsIgnoreCase(b.unit()) || b.value() <= 0) continue;
                    metaByName.put(b.name(), b);
                    pointsByName.computeIfAbsent(b.name(), k -> new java.util.ArrayList<>())
                            .add(new com.medinote.dto.LabDtos.BiomarkerTrendPoint(
                                    doc.getId(), doc.getFileName(), b.value(), b.status(),
                                    doc.getProcessedAt() != null ? doc.getProcessedAt() : doc.getCreatedAt()
                            ));
                }
            } catch (Exception ignored) {}
        }

        List<com.medinote.dto.LabDtos.BiomarkerTrendSeries> series = new java.util.ArrayList<>();
        for (var entry : pointsByName.entrySet()) {
            var pts = entry.getValue();
            if (pts.isEmpty()) continue;
            BiomarkerResult latestMeta = metaByName.get(entry.getKey());
            var latest = pts.get(pts.size() - 1);
            Double deltaPct = null;
            String direction = "STABLE";
            if (pts.size() >= 2) {
                double prev = pts.get(pts.size() - 2).value();
                if (Math.abs(prev) > 0.0001) {
                    deltaPct = Math.round(((latest.value() - prev) / prev) * 1000.0) / 10.0;
                    if (deltaPct > 1.5) direction = "RISING";
                    else if (deltaPct < -1.5) direction = "FALLING";
                }
            }
            series.add(new com.medinote.dto.LabDtos.BiomarkerTrendSeries(
                    entry.getKey(), latestMeta.unit(), latestMeta.referenceRange(),
                    latest.value(), latest.status(), deltaPct, direction, pts
            ));
        }
        return series;
    }
}
