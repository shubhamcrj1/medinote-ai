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

@Component
public class GeminiAiProvider implements AiProvider {

    private final String apiKey;
    private final String model;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final MockClinicalAiProvider fallback;

    public GeminiAiProvider(
            @Value("${medinote.ai.gemini.api-key:}") String apiKey,
            @Value("${medinote.ai.gemini.model:gemini-4-hydrogen}") String model,
            @Value("${medinote.ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl,
            ObjectMapper objectMapper,
            MockClinicalAiProvider fallback
    ) {
        this.apiKey = apiKey;
        this.model = model;
        this.objectMapper = objectMapper;
        this.fallback = fallback;
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(java.time.Duration.ofSeconds(5));
        factory.setReadTimeout(java.time.Duration.ofSeconds(20));
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    @Override
    public String getProviderName() {
        return "gemini-" + model;
    }

    @Override
    public boolean isAvailable() {
        return apiKey != null && !apiKey.isBlank();
    }

    @Override
    public SoapResult generateSoapNote(ClinicalEncounter encounter, List<BiomarkerResult> recentLabs) {
        String prompt = """
                You are a clinical documentation assistant. Return ONLY valid JSON with keys:
                subjective, objective, assessment, plan, patientFriendlySummary.
                Chief complaint: %s
                Symptoms: %s
                Vitals: HR=%s, BP=%s/%s, Temp=%sC, SpO2=%s%%
                Triage: %s (%s)
                Recent labs: %s
                """.formatted(
                encounter.getChiefComplaint(),
                encounter.getSymptomsDetail(),
                encounter.getHeartRate(),
                encounter.getSystolicBp(),
                encounter.getDiastolicBp(),
                encounter.getTemperatureC(),
                encounter.getSpo2(),
                encounter.getTriageLevel(),
                encounter.getTriageReasons(),
                recentLabs
        );
        try {
            String raw = callGemini(prompt);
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
            String prompt = "Summarize these clinical lab findings concisely in 3 sentences for a physician. Biomarkers: "
                    + biomarkers + "\nExcerpt: " + rawText.substring(0, Math.min(rawText.length(), 1500));
            return callGemini(prompt);
        } catch (Exception e) {
            return fallback.summarizeLabReport(rawText, biomarkers);
        }
    }

    @Override
    public String answerClinicalQuery(String question, List<String> contextSnippets) {
        try {
            String prompt = "Answer the clinician's question strictly using the provided patient context. "
                    + "Cite facts clearly.\nQuestion: " + question + "\nContext:\n"
                    + String.join("\n---\n", contextSnippets);
            return callGemini(prompt);
        } catch (Exception e) {
            return fallback.answerClinicalQuery(question, contextSnippets);
        }
    }

    @Override
    public double[] embed(String text) {
        return fallback.embed(text);
    }

    private String callGemini(String prompt) throws Exception {
        Map<String, Object> body = Map.of(
                "model", model,
                "input", prompt
        );
        String response = restClient.post()
                .uri("/interactions")
                .header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);
        JsonNode root = objectMapper.readTree(response);
        for (JsonNode step : root.path("steps")) {
            if ("model_output".equals(step.path("type").asText())) {
                return step.path("content").get(0).path("text").asText();
            }
        }
        throw new IllegalStateException("No model_output step returned from Gemini Interactions API");
    }
}
