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
    private final PdfAndTextDocumentParser parser;
    private final BiomarkerExtractor biomarkerExtractor;
    private final AiProviderRouter aiProviderRouter;
    private final HybridRagService hybridRagService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public LabDocumentService(
            LabDocumentRepository labDocumentRepository,
            PdfAndTextDocumentParser parser,
            BiomarkerExtractor biomarkerExtractor,
            AiProviderRouter aiProviderRouter,
            HybridRagService hybridRagService,
            AuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.labDocumentRepository = labDocumentRepository;
        this.parser = parser;
        this.biomarkerExtractor = biomarkerExtractor;
        this.aiProviderRouter = aiProviderRouter;
        this.hybridRagService = hybridRagService;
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
        processDocumentAsync(doc.getId(), patient.getId(), bytes, fileName, contentType);
        return toResponse(doc);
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
        return new LabDocumentResponse(
                doc.getId(),
                doc.getPatient().getId(),
                doc.getPatient().getFullName(),
                doc.getEncounter() != null ? doc.getEncounter().getId() : null,
                doc.getFileName(),
                doc.getContentType(),
                doc.getStatus(),
                biomarkers,
                doc.getAbnormalCount(),
                doc.isCriticalFlag(),
                doc.getAiSummary(),
                doc.getErrorMessage(),
                doc.getCreatedAt(),
                doc.getProcessedAt()
        );
    }
}
