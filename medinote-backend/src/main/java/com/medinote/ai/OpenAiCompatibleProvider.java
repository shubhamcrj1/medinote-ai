package com.medinote.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.domain.ClinicalEncounter;
import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Works with Groq, OpenAI, or local Ollama (/v1/chat/completions).
 */
@Component
public class OpenAiCompatibleProvider implements AiProvider {

    private final String apiKey;
    private final String model;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final MockClinicalAiProvider fallback;

    public OpenAiCompatibleProvider(
            @Value("${medinote.ai.openai-compatible.api-key:}") String apiKey,
            @Value("${medinote.ai.openai-compatible.model:llama-3.3-70b-versatile}") String model,
            @Value("${medinote.ai.openai-compatible.base-url:https://api.groq.com/openai/v1}") String baseUrl,
            ObjectMapper objectMapper,
            MockClinicalAiProvider fallback
    ) {
        this.apiKey = apiKey;
        this.model = model;
        this.objectMapper = objectMapper;
        this.fallback = fallback;
        this.restClient = RestClient.builder().baseUrl(baseUrl).build();
    }

    @Override
    public String getProviderName() {
        return "openai-compat-" + model;
    }

    @Override
    public boolean isAvailable() {
        return apiKey != null && !apiKey.isBlank();
    }

    @Override
    public SoapResult generateSoapNote(ClinicalEncounter encounter, List<BiomarkerResult> recentLabs) {
        try {
            String prompt = """
                    Return ONLY valid JSON with keys: subjective, objective, assessment, plan, patientFriendlySummary.
                    Chief complaint: %s | Symptoms: %s | Triage: %s | Labs: %s
                    """.formatted(encounter.getChiefComplaint(), encounter.getSymptomsDetail(),
                    encounter.getTriageLevel(), recentLabs);
            String raw = callChat(prompt);
            String cleaned = raw.replaceAll("(?s)^```json\\s*|```$", "").trim();
            JsonNode node = objectMapper.readTree(cleaned);
            return new SoapResult(
                    node.path("subjective").asText(),
                    node.path("objective").asText(),
                    node.path("assessment").asText(),
                    node.path("plan").asText(),
                    node.path("patientFriendlySummary").asText()
            );
        } catch (Exception e) {
            return fallback.generateSoapNote(encounter, recentLabs);
        }
    }

    @Override
    public String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers) {
        try {
            return callChat("Summarize these lab findings in 3 concise clinical sentences. Biomarkers: " + biomarkers);
        } catch (Exception e) {
            return fallback.summarizeLabReport(rawText, biomarkers);
        }
    }

    @Override
    public String answerClinicalQuery(String question, List<String> contextSnippets) {
        try {
            return callChat("Answer strictly from context.\nQuestion: " + question + "\nContext:\n"
                    + String.join("\n---\n", contextSnippets));
        } catch (Exception e) {
            return fallback.answerClinicalQuery(question, contextSnippets);
        }
    }

    @Override
    public double[] embed(String text) {
        return fallback.embed(text);
    }

    private String callChat(String prompt) throws Exception {
        Map<String, Object> body = Map.of(
                "model", model,
                "messages", List.of(Map.of("role", "user", "content", prompt)),
                "temperature", 0.2
        );
        String response = restClient.post()
                .uri("/chat/completions")
                .header("Authorization", "Bearer " + apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);
        JsonNode root = objectMapper.readTree(response);
        return root.path("choices").get(0).path("message").path("content").asText();
    }
}
