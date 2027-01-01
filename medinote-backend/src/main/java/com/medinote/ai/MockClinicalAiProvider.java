package com.medinote.ai;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@Component
public class MockClinicalAiProvider implements AiProvider {

    private static final int EMBED_DIM = 128;

    @Override
    public String getProviderName() {
        return "mock-clinical-engine";
    }

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public SoapResult generateSoapNote(ClinicalEncounter encounter, List<BiomarkerResult> recentLabs) {
        String duration = encounter.getDurationDays() != null
                ? encounter.getDurationDays() + " day(s)"
                : "unspecified duration";

        String subjective = String.format(
                "Patient presents with chief complaint of %s for %s. Detailed history: %s",
                encounter.getChiefComplaint(), duration, encounter.getSymptomsDetail()
        );

        List<String> vitals = new ArrayList<>();
        if (encounter.getHeartRate() != null) vitals.add("HR " + encounter.getHeartRate() + " bpm");
        if (encounter.getSystolicBp() != null && encounter.getDiastolicBp() != null) {
            vitals.add("BP " + encounter.getSystolicBp() + "/" + encounter.getDiastolicBp() + " mmHg");
        }
        if (encounter.getTemperatureC() != null) vitals.add("Temp " + encounter.getTemperatureC() + " °C");
        if (encounter.getSpo2() != null) vitals.add("SpO2 " + encounter.getSpo2() + "%");

        String labLine = recentLabs.isEmpty()
                ? "No recent lab biomarkers attached."
                : "Recent labs: " + recentLabs.stream()
                    .map(b -> b.name() + "=" + b.value() + " " + b.unit() + " (" + b.status() + ")")
                    .collect(Collectors.joining("; "));

        String objective = (vitals.isEmpty() ? "Vitals not recorded." : "Vitals: " + String.join(", ", vitals) + ".")
                + " " + labLine;

        String assessment = String.format(
                "Triage Level: %s. Primary presentation: %s. %s",
                encounter.getTriageLevel(),
                encounter.getChiefComplaint(),
                encounter.getTriageReasons() != null && !encounter.getTriageReasons().isBlank()
                        ? "Flagged indicators: " + encounter.getTriageReasons()
                        : "No immediate critical red flags detected on intake vitals."
        );

        String plan = switch (encounter.getTriageLevel()) {
            case CRITICAL -> "1. Immediate clinician evaluation & continuous hemodynamic/SpO2 monitoring.\n"
                    + "2. Obtain urgent ECG, CBC, BMP, and targeted imaging as clinically indicated.\n"
                    + "3. Escalate to emergency care protocol if symptoms worsen.";
            case HIGH -> "1. Priority same-day physician review.\n"
                    + "2. Order targeted diagnostic labs based on chief complaint and review abnormal biomarkers.\n"
                    + "3. Provide strict return precautions for red-flag symptoms.";
            case MODERATE -> "1. Schedule prompt outpatient evaluation within 24-48 hours.\n"
                    + "2. Monitor vitals and symptom progression; correlate with recent lab panel.\n"
                    + "3. Initiate symptomatic supportive care pending clinician sign-off.";
            case LOW -> "1. Routine outpatient follow-up and preventive counseling.\n"
                    + "2. Continue hydration, rest, and symptom tracking.\n"
                    + "3. Seek care earlier if fever, dyspnea, or pain escalates.";
        };

        String patientFriendly = String.format(
                "We have recorded your symptoms (%s) and organized them for your doctor. "
                        + "Your current priority status is %s. %s",
                encounter.getChiefComplaint(),
                encounter.getTriageLevel(),
                recentLabs.stream().anyMatch(b -> !"NORMAL".equals(b.status()))
                        ? "Some of your recent lab markers are outside the normal range and have been highlighted for your doctor."
                        : "Please rest and watch for any worsening symptoms."
        );

        return new SoapResult(subjective, objective, assessment, plan, patientFriendly);
    }

    @Override
    public String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers) {
        if (biomarkers.isEmpty()) {
            return "Lab document processed. No structured numeric biomarkers matched standard templates; full text indexed for clinical RAG search.";
        }
        long abnormal = biomarkers.stream().filter(b -> !"NORMAL".equals(b.status())).count();
        long critical = biomarkers.stream().filter(b -> "CRITICAL".equals(b.status())).count();
        String highlights = biomarkers.stream()
                .filter(b -> !"NORMAL".equals(b.status()))
                .map(b -> b.name() + " is " + b.status() + " (" + b.value() + " " + b.unit() + ", ref " + b.referenceRange() + ")")
                .collect(Collectors.joining("; "));

        if (abnormal == 0) {
            return String.format("Extracted %d biomarkers; all values are within standard reference ranges.", biomarkers.size());
        }
        return String.format("Extracted %d biomarkers (%d abnormal, %d critical). Key findings: %s.",
                biomarkers.size(), abnormal, critical, highlights);
    }

    @Override
    public String answerClinicalQuery(String question, List<String> contextSnippets) {
        if (contextSnippets.isEmpty()) {
            return "No relevant clinical encounters or lab documents were found for this patient to answer: \"" + question + "\".";
        }
        String joined = contextSnippets.stream()
                .limit(3)
                .map(s -> "• " + (s.length() > 260 ? s.substring(0, 260) + "..." : s))
                .collect(Collectors.joining("\n"));
        return "Based on the patient's indexed clinical records and lab reports:\n" + joined
                + "\n\n(Generated by deterministic clinical synthesis; connect Gemini or Groq API key for full generative reasoning.)";
    }

    @Override
    public double[] embed(String text) {
        double[] vec = new double[EMBED_DIM];
        if (text == null || text.isBlank()) return vec;
        String normalized = text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9.\\s]", " ");
        String[] tokens = normalized.trim().split("\\s+");
        for (String token : tokens) {
            if (token.isEmpty()) continue;
            byte[] bytes = token.getBytes(StandardCharsets.UTF_8);
            int hash = 0;
            for (byte b : bytes) {
                hash = 31 * hash + (b & 0xff);
            }
            int idx = Math.floorMod(hash, EMBED_DIM);
            vec[idx] += 1.0;
            if (token.length() >= 4) {
                int biIdx = Math.floorMod(token.substring(0, 4).hashCode(), EMBED_DIM);
                vec[biIdx] += 0.5;
            }
        }
        double norm = 0.0;
        for (double v : vec) norm += v * v;
        norm = Math.sqrt(norm);
        if (norm > 0) {
            for (int i = 0; i < vec.length; i++) vec[i] /= norm;
        }
        return vec;
    }
}
