package com.medinote.dto;

import com.medinote.domain.DocumentStatus;
import java.time.Instant;
import java.util.List;

public class LabDtos {
    public record BiomarkerResult(
            String name,
            double value,
            String unit,
            String referenceRange,
            String status // NORMAL | HIGH | LOW | CRITICAL
    ) {}

    public record LabDocumentResponse(
            Long id,
            Long patientId,
            String patientName,
            Long encounterId,
            String fileName,
            String contentType,
            DocumentStatus status,
            List<BiomarkerResult> biomarkers,
            int abnormalCount,
            boolean criticalFlag,
            String aiSummary,
            String errorMessage,
            Instant createdAt,
            Instant processedAt
    ) {}
}
