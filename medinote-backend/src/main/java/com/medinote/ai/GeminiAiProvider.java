package com.medinote.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.domain.ClinicalEncounter;
import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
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
        factory.setReadTimeout(java.time.Duration.ofSeconds(45));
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
            String raw = callGemini(prompt, true);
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
    public ClinicalAssessmentResult assessClinicalCase(
            ClinicalEncounter encounter,
            List<BiomarkerResult> recentLabs,
            List<String> symptomTags,
            List<String> allergies,
            List<String> existingConditions,
            java.util.Map<String, String> followUpAnswers
    ) {
        String prompt = """
                You are a clinical decision-support copilot. Return ONLY valid JSON with keys:
                confidenceScore (integer 0-100),
                possibleCauses (array of {condition, confidencePct, reasoning}),
                followUpQuestions (array of 2-3 {id, question, options (3-4 clickable choices)} ONLY IF confidenceScore < 75 and followUpAnswers is empty, else []),
                recommendedMeds (array of {drugName, drugClass, dosage, frequency, duration, indication, allergyConflictNote}).
                CRITICAL SAFETY: The patient has Allergies/Intolerances: %s and Existing Conditions: %s.
                NEVER recommend any medication that conflicts with their allergies or conditions; choose safe alternatives and note why.
                Chief complaint: %s
                Symptoms detail: %s
                Selected symptom chips: %s
                Follow-up Q&A so far: %s
                Vitals: HR=%s, BP=%s/%s, Temp=%sC, SpO2=%s%%
                Recent labs: %s
                """.formatted(
                allergies != null && !allergies.isEmpty() ? allergies : List.of("None reported"),
                existingConditions != null && !existingConditions.isEmpty() ? existingConditions : List.of("None reported"),
                encounter.getChiefComplaint(),
                encounter.getSymptomsDetail(),
                symptomTags != null ? symptomTags : List.of(),
                followUpAnswers != null ? followUpAnswers : java.util.Map.of(),
                encounter.getHeartRate(),
                encounter.getSystolicBp(),
                encounter.getDiastolicBp(),
                encounter.getTemperatureC(),
                encounter.getSpo2(),
                recentLabs
        );
        try {
            String raw = callGemini(prompt, true);
            String cleaned = raw.replaceAll("(?s)^```json\\s*|```$", "").trim();
            JsonNode node = objectMapper.readTree(cleaned);

            int confidence = Math.max(20, Math.min(98, node.path("confidenceScore").asInt(70)));

            List<com.medinote.dto.EncounterDtos.PossibleCause> causes = new ArrayList<>();
            for (JsonNode c : node.path("possibleCauses")) {
                causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                        c.path("condition").asText("Unspecified Condition"),
                        c.path("confidencePct").asInt(50),
                        c.path("reasoning").asText(""),
                        true
                ));
            }

            List<com.medinote.dto.EncounterDtos.FollowUpQuestion> questions = new ArrayList<>();
            if (followUpAnswers == null || followUpAnswers.isEmpty()) {
                for (JsonNode q : node.path("followUpQuestions")) {
                    List<String> opts = new ArrayList<>();
                    for (JsonNode opt : q.path("options")) {
                        opts.add(opt.asText());
                    }
                    if (!opts.isEmpty()) {
                        questions.add(new com.medinote.dto.EncounterDtos.FollowUpQuestion(
                                q.path("id").asText("q_" + (questions.size() + 1)),
                                q.path("question").asText(),
                                opts
                        ));
                    }
                }
            }

            List<com.medinote.dto.EncounterDtos.RecommendedMedication> meds = new ArrayList<>();
            for (JsonNode m : node.path("recommendedMeds")) {
                meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                        m.path("drugName").asText(),
                        m.path("drugClass").asText("Medication"),
                        m.path("dosage").asText("Standard"),
                        m.path("frequency").asText("As directed"),
                        m.path("duration").asText("5 days"),
                        m.path("indication").asText(""),
                        true,
                        m.path("allergyConflictNote").asText(""),
                        false
                ));
            }

            if (causes.isEmpty()) {
                return fallback.assessClinicalCase(encounter, recentLabs, symptomTags, allergies, existingConditions, followUpAnswers);
            }
            return new ClinicalAssessmentResult(confidence, causes, questions, meds);
        } catch (Exception e) {
            return fallback.assessClinicalCase(encounter, recentLabs, symptomTags, allergies, existingConditions, followUpAnswers);
        }
    }

    @Override
    public String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers) {
        try {
            String prompt = "Summarize these clinical lab findings concisely in 3 sentences for a physician. Biomarkers: "
                    + biomarkers + "\nExcerpt: " + rawText.substring(0, Math.min(rawText.length(), 1500));
            return callGemini(prompt, false);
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
            return callGemini(prompt, false);
        } catch (Exception e) {
            return fallback.answerClinicalQuery(question, contextSnippets);
        }
    }

    @Override
    public double[] embed(String text) {
        return fallback.embed(text);
    }

    private String callGemini(String prompt, boolean jsonMode) throws Exception {
        Map<String, Object> body = jsonMode
                ? Map.of(
                        "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                        "generationConfig", Map.of("responseMimeType", "application/json")
                )
                : Map.of("contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))));
        String response = restClient.post()
                .uri("/models/{model}:generateContent", model)
                .header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);
        JsonNode root = objectMapper.readTree(response);
        String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
        if (text.isBlank()) {
            throw new IllegalStateException("Empty text returned from Gemini generateContent");
        }
        return text;
    }
}
