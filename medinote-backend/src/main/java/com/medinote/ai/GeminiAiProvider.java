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
                You are an evidence-based clinical decision-support copilot. Return ONLY valid JSON with keys:
                confidenceScore (integer 0-100),
                possibleCauses (array of {condition, confidencePct, reasoning}),
                followUpQuestions (array of 2-3 {id, question, options (3-4 clickable choices)} ONLY IF confidenceScore < 75 and followUpAnswers is empty, else []),
                recommendedMeds (array of {drugName, drugClass, dosage, frequency, duration, indication, allergyConflictNote}).
                CRITICAL CLINICAL SAFETY RULES:
                1. Patient Allergies/Intolerances: %s | Existing Conditions: %s.
                2. NEVER recommend any medication that conflicts with allergies, conditions, or abnormal lab biomarkers (e.g. avoid NSAIDs/Metformin if Creatinine is elevated or eGFR < 45; avoid hepatotoxic doses if ALT/AST are elevated).
                3. Explicitly correlate BOTH symptoms AND uploaded lab biomarkers (numeric AND qualitative like HLA-B27, ANA, ASO Titre, Creatinine, HbA1c, TSH, CRP) in your reasoning and medication choices.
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
    public ExtractedLabReport extractLabReportFromDocument(
            byte[] bytes, String fileName, String contentType, String extractedText) {
        if (!isAvailable() || bytes == null || bytes.length == 0) {
            return new ExtractedLabReport(extractedText != null ? extractedText : "", List.of());
        }
        try {
            String mime = resolveMimeType(fileName, contentType);
            boolean useMultimodal = mime.startsWith("image/")
                    || (mime.equals("application/pdf") && (extractedText == null || extractedText.trim().length() < 40));

            String prompt = """
                    Extract ALL lab tests and biomarkers that have an ACTUAL reported result from this medical lab report.
                    IMPORTANT:
                    - SKIP any test row whose result is blank, empty, "-", "--", "N/A", "Pending", or "Not Reported" (for example, if T3 or T4 has no result printed, do NOT include it).
                    - SKIP metadata/header rows such as "Method", "Sample Type", "Comments", "Page", or "Verified By".
                    - Only mark abnormal=true if the result is genuinely outside the printed reference range or clearly marked High/Low/Positive/Abnormal.
                    Return ONLY valid JSON with keys:
                    extractedText (clean readable transcription of all test names, results, units, and reference intervals),
                    items (array of {name, numericValue (number or null if qualitative like NEGATIVE/POSITIVE), displayValue (exact result string e.g. "0.97" or "NEGATIVE"), unit, reportReferenceRange (exact reference interval printed on the report e.g. "0.7 - 1.2", "< 25", "200 - 1200", or "" if absent), qualitative (boolean), abnormal (boolean)}).
                    """;

            String raw;
            if (useMultimodal) {
                String b64 = java.util.Base64.getEncoder().encodeToString(bytes);
                raw = callGeminiMultimodal(prompt, b64, mime);
            } else {
                raw = callGemini(prompt + "\n\nReport text:\n" + extractedText.substring(0, Math.min(extractedText.length(), 6000)), true);
            }
            String cleaned = raw.replaceAll("(?s)^```json\\s*|```$", "").trim();
            JsonNode node = objectMapper.readTree(cleaned);
            String textOut = node.path("extractedText").asText(extractedText != null ? extractedText : "");
            List<ExtractedLabItem> items = new ArrayList<>();
            for (JsonNode it : node.path("items")) {
                String name = it.path("name").asText("").trim();
                if (name.isEmpty()) continue;
                Double numVal = it.path("numericValue").isNumber() ? it.path("numericValue").asDouble() : null;
                String disp = it.path("displayValue").asText(numVal != null ? String.valueOf(numVal) : "").trim();
                if (numVal == null && isPlaceholderValue(disp)) continue;
                String unit = it.path("unit").asText("").trim();
                String ref = it.path("reportReferenceRange").asText("").trim();
                if ("-".equals(ref) || "--".equals(ref)) ref = "";
                boolean qual = it.path("qualitative").asBoolean(numVal == null);
                boolean abnormal = it.path("abnormal").asBoolean(false);
                items.add(new ExtractedLabItem(name, numVal, disp, unit, ref, qual, abnormal));
            }
            return new ExtractedLabReport(textOut, items);
        } catch (Exception e) {
            return new ExtractedLabReport(extractedText != null ? extractedText : "", List.of());
        }
    }

    @Override
    public String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers) {
        try {
            String excerpt = rawText != null ? rawText.substring(0, Math.min(rawText.length(), 1500)) : "";
            String prompt = "Summarize these clinical lab findings concisely in 3 sentences for a physician. Biomarkers: "
                    + biomarkers + "\nExcerpt: " + excerpt;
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

    private String resolveMimeType(String fileName, String contentType) {
        String ct = contentType != null ? contentType.toLowerCase() : "";
        String fn = fileName != null ? fileName.toLowerCase() : "";
        if (ct.contains("png") || fn.endsWith(".png")) return "image/png";
        if (ct.contains("webp") || fn.endsWith(".webp")) return "image/webp";
        if (ct.startsWith("image/") || fn.endsWith(".jpg") || fn.endsWith(".jpeg")) return "image/jpeg";
        if (ct.contains("pdf") || fn.endsWith(".pdf")) return "application/pdf";
        return "text/plain";
    }

    private String callGeminiMultimodal(String prompt, String base64Data, String mimeType) throws Exception {
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(
                        Map.of("text", prompt),
                        Map.of("inlineData", Map.of("mimeType", mimeType, "data", base64Data))
                ))),
                "generationConfig", Map.of("responseMimeType", "application/json")
        );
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
            throw new IllegalStateException("Empty text returned from Gemini Vision generateContent");
        }
        return text;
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

    private boolean isPlaceholderValue(String val) {
        if (val == null || val.isBlank()) return true;
        String norm = val.trim().toLowerCase(java.util.Locale.ROOT);
        return norm.equals("-") || norm.equals("--") || norm.equals("---")
                || norm.equals("n/a") || norm.equals("na") || norm.equals("null")
                || norm.equals("none") || norm.equals("nil")
                || norm.equals("pending") || norm.equals("not reported")
                || norm.equals("not available") || norm.equals("blank");
    }
}
