package com.medinote.rag;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProvider;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.DocumentChunk;
import com.medinote.dto.RagDtos.Citation;
import com.medinote.dto.RagDtos.RagQueryResponse;
import com.medinote.repository.DocumentChunkRepository;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class HybridRagService {

    private final DocumentChunkRepository chunkRepository;
    private final AiProviderRouter aiProviderRouter;
    private final ObjectMapper objectMapper;

    public HybridRagService(
            DocumentChunkRepository chunkRepository,
            AiProviderRouter aiProviderRouter,
            ObjectMapper objectMapper
    ) {
        this.chunkRepository = chunkRepository;
        this.aiProviderRouter = aiProviderRouter;
        this.objectMapper = objectMapper;
    }

    @Transactional
    @CacheEvict(value = "ragQueries", allEntries = true)
    public void indexContent(Long patientId, String sourceType, Long sourceId, String sourceTitle, String text) {
        if (text == null || text.isBlank()) return;
        chunkRepository.deleteBySourceTypeAndSourceId(sourceType, sourceId);

        AiProvider provider = aiProviderRouter.resolve();
        List<String> chunks = chunkText(text, 450, 80);
        for (int i = 0; i < chunks.size(); i++) {
            String chunkText = chunks.get(i);
            double[] vec = provider.embed(chunkText);
            try {
                DocumentChunk chunk = new DocumentChunk();
                chunk.setPatientId(patientId);
                chunk.setSourceType(sourceType);
                chunk.setSourceId(sourceId);
                chunk.setSourceTitle(sourceTitle);
                chunk.setChunkIndex(i);
                chunk.setContent(chunkText);
                chunk.setEmbeddingJson(objectMapper.writeValueAsString(vec));
                chunkRepository.save(chunk);
            } catch (Exception e) {
                org.slf4j.LoggerFactory.getLogger(HybridRagService.class)
                        .warn("Failed to index chunk {} for {} #{}: {}", i, sourceType, sourceId, e.getMessage());
            }
        }
    }

    @Cacheable(value = "ragQueries", key = "#patientId + ':' + #question.toLowerCase()")
    public RagQueryResponse queryPatientHistory(Long patientId, String question) {
        AiProvider provider = aiProviderRouter.resolve();
        List<DocumentChunk> allChunks = chunkRepository.findByPatientId(patientId);
        if (allChunks.isEmpty()) {
            return new RagQueryResponse(
                    "No clinical encounters or lab documents have been indexed for this patient yet.",
                    provider.getProviderName(),
                    List.of()
            );
        }

        double[] queryVec = provider.embed(question);
        Set<String> queryTerms = tokenize(question);

        record ScoredChunk(DocumentChunk chunk, double score) {}
        List<ScoredChunk> scored = new ArrayList<>();

        for (DocumentChunk chunk : allChunks) {
            double vecScore = cosineSimilarity(queryVec, parseEmbedding(chunk.getEmbeddingJson()));
            double kwScore = keywordOverlap(queryTerms, tokenize(chunk.getContent()));
            double hybridScore = (0.65 * vecScore) + (0.35 * kwScore);
            scored.add(new ScoredChunk(chunk, hybridScore));
        }

        scored.sort((a, b) -> Double.compare(b.score(), a.score()));
        List<ScoredChunk> topK = scored.stream().limit(4).toList();

        List<String> snippets = topK.stream()
                .map(s -> "[" + s.chunk().getSourceTitle() + "] " + s.chunk().getContent())
                .toList();

        String answer = provider.answerClinicalQuery(question, snippets);

        List<Citation> citations = topK.stream()
                .map(s -> new Citation(
                        s.chunk().getSourceType(),
                        s.chunk().getSourceId(),
                        s.chunk().getSourceTitle(),
                        s.chunk().getContent().length() > 220
                                ? s.chunk().getContent().substring(0, 220) + "..."
                                : s.chunk().getContent(),
                        Math.round(s.score() * 1000.0) / 1000.0
                ))
                .toList();

        return new RagQueryResponse(answer, provider.getProviderName(), citations);
    }

    private List<String> chunkText(String text, int maxChars, int overlap) {
        String cleaned = text.replaceAll("\\s+", " ").trim();
        List<String> result = new ArrayList<>();
        int start = 0;
        while (start < cleaned.length()) {
            int end = Math.min(cleaned.length(), start + maxChars);
            result.add(cleaned.substring(start, end));
            if (end == cleaned.length()) break;
            start = Math.max(0, end - overlap);
        }
        return result;
    }

    private double[] parseEmbedding(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<double[]>() {});
        } catch (Exception e) {
            return new double[0];
        }
    }

    private double cosineSimilarity(double[] a, double[] b) {
        if (a.length == 0 || b.length == 0 || a.length != b.length) return 0.0;
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        if (normA == 0 || normB == 0) return 0.0;
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private Set<String> tokenize(String text) {
        Set<String> set = new HashSet<>();
        if (text == null) return set;
        for (String t : text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s]", " ").split("\\s+")) {
            if (t.length() > 2) set.add(t);
        }
        return set;
    }

    private double keywordOverlap(Set<String> queryTerms, Set<String> docTerms) {
        if (queryTerms.isEmpty() || docTerms.isEmpty()) return 0.0;
        long matches = queryTerms.stream().filter(docTerms::contains).count();
        return (double) matches / queryTerms.size();
    }
}
