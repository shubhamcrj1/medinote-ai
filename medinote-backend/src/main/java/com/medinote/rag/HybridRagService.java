package com.medinote.rag;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProvider;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.DocumentChunk;
import com.medinote.dto.RagDtos.Citation;
import com.medinote.dto.RagDtos.RagQueryResponse;
import com.medinote.repository.DocumentChunkRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Hybrid RAG service combining dense vector cosine similarity and keyword relevance
 * via Reciprocal Rank Fusion (RRF), with per-patient scoped caching and observability metrics.
 */
@Service
public class HybridRagService {

    private static final double RRF_K = 60.0;

    private final DocumentChunkRepository chunkRepository;
    private final AiProviderRouter aiProviderRouter;
    private final ObjectMapper objectMapper;

    // Per-patient scoped query cache (patientId -> normalizedQuery -> cached response)
    private final ConcurrentHashMap<Long, ConcurrentHashMap<String, RagQueryResponse>> patientCache =
            new ConcurrentHashMap<>();
    private final AtomicLong totalQueries = new AtomicLong(0);
    private final AtomicLong cacheHits = new AtomicLong(0);
    private final AtomicLong cumulativeLatencyMs = new AtomicLong(0);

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
        // Scoped eviction: only clear cache entries for this patient
        patientCache.remove(patientId);
    }

    public RagQueryResponse queryPatientHistory(Long patientId, String question) {
        long startNs = System.nanoTime();
        totalQueries.incrementAndGet();
        String normKey = question == null ? "" : question.trim().toLowerCase(Locale.ROOT);

        ConcurrentHashMap<String, RagQueryResponse> scoped = patientCache.get(patientId);
        if (scoped != null) {
            RagQueryResponse cached = scoped.get(normKey);
            if (cached != null) {
                cacheHits.incrementAndGet();
                long hitMs = Math.max(1, (System.nanoTime() - startNs) / 1_000_000L);
                cumulativeLatencyMs.addAndGet(hitMs);
                return new RagQueryResponse(
                        cached.answer(), cached.providerUsed(), cached.citations(),
                        cached.retrievalStrategy(), hitMs, true
                );
            }
        }

        AiProvider provider = aiProviderRouter.resolve();
        List<DocumentChunk> allChunks = chunkRepository.findByPatientId(patientId);
        if (allChunks.isEmpty()) {
            long ms = Math.max(1, (System.nanoTime() - startNs) / 1_000_000L);
            cumulativeLatencyMs.addAndGet(ms);
            return new RagQueryResponse(
                    "No clinical encounters or lab documents have been indexed for this patient yet.",
                    provider.getProviderName(),
                    List.of(),
                    "RRF (Vector + BM25-Lexical)",
                    ms,
                    false
            );
        }

        double[] queryVec = provider.embed(question);
        Set<String> queryTerms = tokenize(question);

        record ChunkMetrics(DocumentChunk chunk, double vecScore, double kwScore) {}
        List<ChunkMetrics> metrics = new ArrayList<>(allChunks.size());
        for (DocumentChunk chunk : allChunks) {
            double vecScore = cosineSimilarity(queryVec, parseEmbedding(chunk.getEmbeddingJson()));
            double kwScore = lexicalScore(queryTerms, tokenize(chunk.getContent()));
            metrics.add(new ChunkMetrics(chunk, vecScore, kwScore));
        }

        // Rank independently by vector similarity and lexical relevance for RRF
        List<ChunkMetrics> byVector = new ArrayList<>(metrics);
        byVector.sort((a, b) -> Double.compare(b.vecScore(), a.vecScore()));
        List<ChunkMetrics> byKeyword = new ArrayList<>(metrics);
        byKeyword.sort((a, b) -> Double.compare(b.kwScore(), a.kwScore()));

        Map<Long, Double> rrfScores = new HashMap<>();
        for (int rank = 0; rank < byVector.size(); rank++) {
            Long id = byVector.get(rank).chunk().getId();
            rrfScores.merge(id, 1.0 / (RRF_K + rank + 1), Double::sum);
        }
        for (int rank = 0; rank < byKeyword.size(); rank++) {
            Long id = byKeyword.get(rank).chunk().getId();
            rrfScores.merge(id, 1.0 / (RRF_K + rank + 1), Double::sum);
        }

        metrics.sort((a, b) -> Double.compare(
                rrfScores.getOrDefault(b.chunk().getId(), 0.0),
                rrfScores.getOrDefault(a.chunk().getId(), 0.0)
        ));

        List<ChunkMetrics> topK = metrics.stream().limit(4).toList();
        List<String> snippets = new ArrayList<>();
        for (int i = 0; i < topK.size(); i++) {
            ChunkMetrics m = topK.get(i);
            snippets.add("[" + (i + 1) + "] [" + m.chunk().getSourceTitle() + "] " + m.chunk().getContent());
        }

        String answer = provider.answerClinicalQuery(question, snippets);

        List<Citation> citations = topK.stream()
                .map(m -> new Citation(
                        m.chunk().getSourceType(),
                        m.chunk().getSourceId(),
                        m.chunk().getSourceTitle(),
                        m.chunk().getContent().length() > 240
                                ? m.chunk().getContent().substring(0, 240) + "..."
                                : m.chunk().getContent(),
                        round3(rrfScores.getOrDefault(m.chunk().getId(), 0.0) * 30.0),
                        round3(m.vecScore()),
                        round3(m.kwScore())
                ))
                .toList();

        long elapsedMs = Math.max(1, (System.nanoTime() - startNs) / 1_000_000L);
        cumulativeLatencyMs.addAndGet(elapsedMs);

        RagQueryResponse response = new RagQueryResponse(
                answer, provider.getProviderName(), citations,
                "RRF (Vector + BM25-Lexical)", elapsedMs, false
        );
        patientCache.computeIfAbsent(patientId, k -> new ConcurrentHashMap<>()).put(normKey, response);
        return response;
    }

    public Map<String, Object> getMetrics() {
        long queries = totalQueries.get();
        long hits = cacheHits.get();
        double hitRate = queries == 0 ? 0.0 : Math.round((hits * 1000.0) / queries) / 10.0;
        long avgLatency = queries == 0 ? 0 : cumulativeLatencyMs.get() / queries;
        return Map.of(
                "totalQueries", queries,
                "cacheHits", hits,
                "cacheHitRatePct", hitRate,
                "avgLatencyMs", avgLatency,
                "cachedPatients", patientCache.size()
        );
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
        return Math.max(0.0, dot / (Math.sqrt(normA) * Math.sqrt(normB)));
    }

    private Set<String> tokenize(String text) {
        Set<String> set = new HashSet<>();
        if (text == null) return set;
        for (String t : text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s]", " ").split("\\s+")) {
            if (t.length() > 2) set.add(t);
        }
        return set;
    }

    private double lexicalScore(Set<String> queryTerms, Set<String> docTerms) {
        if (queryTerms.isEmpty() || docTerms.isEmpty()) return 0.0;
        long matches = queryTerms.stream().filter(docTerms::contains).count();
        // Saturating BM25-style TF proxy normalized over query length
        double tf = (double) matches;
        double k1 = 1.2;
        return Math.min(1.0, ((tf * (k1 + 1.0)) / (tf + k1)) / Math.max(1.0, queryTerms.size()));
    }

    private double round3(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }
}
