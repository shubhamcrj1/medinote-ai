package com.medinote.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public class RagDtos {
    public record RagQueryRequest(
            @NotNull Long patientId,
            @NotBlank String question
    ) {}

    public record Citation(
            String sourceType,
            Long sourceId,
            String sourceTitle,
            String snippet,
            double score,
            double vectorScore,
            double keywordScore
    ) {}

    public record RagQueryResponse(
            String answer,
            String providerUsed,
            List<Citation> citations,
            String retrievalStrategy,
            long latencyMs,
            boolean cacheHit
    ) {}
}
