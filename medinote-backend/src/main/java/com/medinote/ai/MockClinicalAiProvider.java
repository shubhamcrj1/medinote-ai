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
    public ClinicalAssessmentResult assessClinicalCase(
            ClinicalEncounter encounter,
            List<BiomarkerResult> recentLabs,
            List<String> symptomTags,
            List<String> allergies,
            List<String> existingConditions,
            java.util.Map<String, String> followUpAnswers
    ) {
        String text = (encounter.getChiefComplaint() + " " + encounter.getSymptomsDetail() + " "
                + (symptomTags != null ? String.join(" ", symptomTags) : "")).toLowerCase(Locale.ROOT);
        String allergyText = allergies != null ? String.join(" ", allergies).toLowerCase(Locale.ROOT) : "";
        String condText = existingConditions != null ? String.join(" ", existingConditions).toLowerCase(Locale.ROOT) : "";
        boolean hasFollowUp = followUpAnswers != null && !followUpAnswers.isEmpty();

        int tagCount = symptomTags != null ? symptomTags.size() : 0;
        int baseConf = (tagCount >= 3 ? 72 : 58) + (hasFollowUp ? 18 : 0);
        if (encounter.getSpo2() != null && encounter.getSpo2() < 92) baseConf = Math.max(baseConf, 84);
        int confidence = Math.min(93, baseConf);

        List<com.medinote.dto.EncounterDtos.PossibleCause> causes = new ArrayList<>();
        List<com.medinote.dto.EncounterDtos.RecommendedMedication> meds = new ArrayList<>();

        if (text.contains("chest") || text.contains("radiating")) {
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Acute Coronary Syndrome / Angina (Rule Out)", Math.min(90, confidence),
                    "Chest tightness/pain pattern with cardiopulmonary risk requires immediate ECG & troponin.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Musculoskeletal Costochondritis / GERD", Math.max(25, 100 - confidence),
                    "Non-cardiac chest wall or reflux etiology if ECG/troponin are negative.", true));
            if (!allergyText.contains("nsaid") && !allergyText.contains("aspirin") && !condText.contains("ulcer")) {
                meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                        "Aspirin (Chewable)", "Antiplatelet", "325 mg", "STAT (only after ER triage)", "Single dose",
                        "Suspected ACS protocol pending physician order", true, "", false));
            }
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Pantoprazole", "PPI Gastroprotective", "40 mg", "Once daily before breakfast", "7 days",
                    "If reflux/GERD component suspected", true, "", false));
        } else if (text.contains("fever") || text.contains("cough") || text.contains("sore throat") || text.contains("chills")) {
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Acute Viral Upper Respiratory Infection", Math.min(86, confidence),
                    "Fever, cough, and malaise pattern consistent with viral URI.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Community-Acquired Bacterial Respiratory Infection", Math.max(28, confidence - 26),
                    "Consider if productive sputum persists > 5 days or fever spikes > 39°C.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Seasonal Influenza / COVID-19", Math.max(22, confidence - 34),
                    "Systemic body aches and acute fever onset warrant viral antigen/PCR check.", true));

            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Paracetamol (Acetaminophen)", "Analgesic / Antipyretic", "500 mg", "Every 6–8 hours as needed", "3–5 days",
                    "Fever & body ache relief (NSAID-free)", true, "", false));
            if (text.contains("productive") || (encounter.getDurationDays() != null && encounter.getDurationDays() >= 4)) {
                if (!allergyText.contains("penicillin")) {
                    meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                            "Amoxicillin-Clavulanate", "Beta-lactam Antibiotic", "625 mg", "Twice daily after meals", "5 days",
                            "If bacterial superinfection confirmed by doctor", true, "", false));
                } else if (!allergyText.contains("macrolide") && !allergyText.contains("azithromycin")) {
                    meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                            "Azithromycin", "Macrolide Antibiotic", "500 mg", "Once daily", "3–5 days",
                            "Penicillin-safe alternative if bacterial infection confirmed", true,
                            "Selected Azithromycin due to Penicillin allergy.", false));
                } else {
                    meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                            "Doxycycline", "Tetracycline Antibiotic", "100 mg", "Twice daily", "5 days",
                            "Allergy-safe alternative if bacterial infection confirmed", true,
                            "Selected Doxycycline due to Penicillin/Macrolide allergies.", false));
                }
            }
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Cetirizine", "2nd-Gen Antihistamine", "10 mg", "Once at bedtime", "5 days",
                    "Nasal congestion / post-nasal drip relief", true, "", false));
        } else if (text.contains("thirst") || text.contains("diabetes") || text.contains("fatigue") || text.contains("polyuria")) {
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Hyperglycemia / Suboptimal Glycemic Control", Math.min(88, confidence),
                    "Polydipsia, polyuria, and afternoon fatigue suggest elevated blood glucose.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Iron / Vitamin B12 Deficiency or Thyroid Dysfunction", Math.max(24, confidence - 32),
                    "Common secondary contributors to persistent fatigue.", true));
            if (!condText.contains("kidney") && !condText.contains("ckd")) {
                meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                        "Metformin SR", "Biguanide", "500 mg", "Once daily with dinner", "30 days",
                        "First-line glycemic control pending HbA1c & doctor approval", true, "", false));
            }
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Methylcobalamin (Vitamin B12)", "Neurotropic Supplement", "1500 mcg", "Once daily", "30 days",
                    "Fatigue & metabolic support", true, "", false));
        } else if (text.contains("stomach") || text.contains("nausea") || text.contains("gastric") || text.contains("acid")) {
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Acute Gastritis / Acid Reflux (GERD)", Math.min(85, confidence),
                    "Epigastric discomfort and nausea pattern.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Viral Gastroenteritis", Math.max(30, confidence - 25),
                    "Acute GI irritation; maintain oral hydration.", true));
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Pantoprazole", "Proton Pump Inhibitor", "40 mg", "Once daily 30 min before breakfast", "14 days",
                    "Gastric acid suppression", true, "", false));
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Ondansetron", "Antiemetic", "4 mg", "Every 8 hours if nauseous", "3 days",
                    "Nausea control", true, "", false));
        } else {
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Acute Inflammatory / Viral Syndrome", Math.min(78, confidence),
                    "Symptom cluster aligns with self-limited systemic or localized inflammation.", true));
            causes.add(new com.medinote.dto.EncounterDtos.PossibleCause(
                    "Stress / Dehydration / Nutritional Fatigue", Math.max(28, 95 - confidence),
                    "Secondary differential if fever and focal signs are absent.", true));
            meds.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    "Paracetamol (Acetaminophen)", "Analgesic / Antipyretic", "500 mg", "As needed (max 3g/day)", "3 days",
                    "Safe symptomatic relief avoiding NSAIDs", true, "", false));
        }

        List<com.medinote.dto.EncounterDtos.FollowUpQuestion> questions = List.of();
        if (confidence < 75 && !hasFollowUp) {
            questions = List.of(
                    new com.medinote.dto.EncounterDtos.FollowUpQuestion(
                            "progression",
                            "How have your symptoms changed over the last 24 hours?",
                            List.of("Getting worse", "Staying the same", "Slowly improving")
                    ),
                    new com.medinote.dto.EncounterDtos.FollowUpQuestion(
                            "severity_impact",
                            "How much is this affecting your daily activity or sleep?",
                            List.of("Mild (manageable)", "Moderate (hard to focus/sleep)", "Severe (unable to rest)")
                    ),
                    new com.medinote.dto.EncounterDtos.FollowUpQuestion(
                            "red_flag_screen",
                            "Are you experiencing any breathing difficulty, dizziness, or inability to keep fluids down?",
                            List.of("No", "Mild dizziness only", "Yes — breathing/fluid issue")
                    )
            );
        }

        return new ClinicalAssessmentResult(confidence, causes, questions, meds);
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
