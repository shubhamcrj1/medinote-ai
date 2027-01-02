package com.medinote.triage;

import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Deterministic clinical safety guardrail checker that flags urgent vital/symptom
 * combinations and high-risk lab biomarkers independently of the LLM output.
 */
@Service
public class ClinicalSafetyService {

    public record SafetyAlert(String severity, String category, String title, String recommendation) {}

    public List<SafetyAlert> evaluate(
            String chiefComplaint,
            String symptomsDetail,
            Integer heartRate,
            Integer systolicBp,
            Double temperatureC,
            Integer spo2,
            List<BiomarkerResult> biomarkers
    ) {
        List<SafetyAlert> alerts = new ArrayList<>();
        String text = ((chiefComplaint != null ? chiefComplaint : "") + " "
                + (symptomsDetail != null ? symptomsDetail : "")).toLowerCase(Locale.ROOT);

        if (spo2 != null && spo2 < 92) {
            alerts.add(new SafetyAlert("CRITICAL", "HYPOXIA",
                    "Low Oxygen Saturation (SpO2 " + spo2 + "%)",
                    "Immediate oxygen therapy assessment and arterial blood gas evaluation recommended."));
        }
        if (systolicBp != null && systolicBp < 90) {
            alerts.add(new SafetyAlert("CRITICAL", "HYPOTENSION",
                    "Hypotension / Shock Risk (SBP " + systolicBp + " mmHg)",
                    "Evaluate perfusion immediately; initiate IV fluid resuscitation and sepsis workup."));
        }
        if (systolicBp != null && systolicBp >= 180) {
            alerts.add(new SafetyAlert("CRITICAL", "HYPERTENSIVE_CRISIS",
                    "Severe Hypertension (SBP " + systolicBp + " mmHg)",
                    "Screen for end-organ damage (vision, chest pain, neuro deficits) and initiate urgent BP protocol."));
        }
        if (heartRate != null && heartRate < 45) {
            alerts.add(new SafetyAlert("CRITICAL", "BRADYCARDIA",
                    "Severe Bradycardia (HR " + heartRate + " bpm)",
                    "Obtain urgent 12-lead ECG and assess for heart block or medication toxicity."));
        }
        if (heartRate != null && heartRate >= 125) {
            alerts.add(new SafetyAlert("HIGH", "TACHYCARDIA",
                    "Elevated Heart Rate (" + heartRate + " bpm)",
                    "Obtain 12-lead ECG and rule out sepsis, arrhythmia, dehydration, or PE."));
        }
        if (temperatureC != null && temperatureC < 35.5) {
            alerts.add(new SafetyAlert("CRITICAL", "HYPOTHERMIA",
                    "Hypothermia (" + temperatureC + "°C)",
                    "Active rewarming and rule out severe sepsis or metabolic causes."));
        }
        if (temperatureC != null && temperatureC >= 39.2) {
            alerts.add(new SafetyAlert("HIGH", "HIGH_FEVER",
                    "High-Grade Fever (" + temperatureC + "°C)",
                    "Assess source of infection, hydrate, and consider blood cultures before empiric antibiotics."));
        }
        if (temperatureC != null && (temperatureC >= 38.3 || temperatureC < 36.0)
                && heartRate != null && heartRate >= 100
                && systolicBp != null && systolicBp <= 100) {
            alerts.add(new SafetyAlert("CRITICAL", "SEPSIS_SCREEN",
                    "Possible Sepsis Pattern (Temp + Tachycardia + Low BP)",
                    "Urgent sepsis bundle evaluation: lactate, blood cultures, and immediate physician exam."));
        }
        if (text.contains("chest pain") || text.contains("chest tightness") || text.contains("shortness of breath") || text.contains("radiating")) {
            alerts.add(new SafetyAlert("CRITICAL", "CARDIOPULMONARY",
                    "Red-Flag Cardiopulmonary Symptom Pattern",
                    "Do not rely solely on AI note — prioritize immediate ECG, troponin panel, and physician exam."));
        }
        if (biomarkers != null) {
            for (BiomarkerResult b : biomarkers) {
                if ("CRITICAL".equalsIgnoreCase(b.status())) {
                    alerts.add(new SafetyAlert("CRITICAL", "CRITICAL_LAB",
                            "Critical Lab Value: " + b.name() + " (" + b.value() + " " + b.unit() + ")",
                            "Verify specimen integrity and notify attending clinician immediately."));
                }
            }
        }
        return alerts;
    }

    public List<com.medinote.dto.EncounterDtos.RecommendedMedication> checkMedicationAllergies(
            List<com.medinote.dto.EncounterDtos.RecommendedMedication> meds,
            List<String> allergies,
            List<String> existingConditions
    ) {
        if (meds == null || meds.isEmpty()) return List.of();
        String allergyText = allergies == null ? "" : String.join(" ", allergies).toLowerCase(Locale.ROOT);
        String condText = existingConditions == null ? "" : String.join(" ", existingConditions).toLowerCase(Locale.ROOT);

        List<com.medinote.dto.EncounterDtos.RecommendedMedication> checked = new ArrayList<>();
        for (var m : meds) {
            String drug = ((m.drugName() != null ? m.drugName() : "") + " "
                    + (m.drugClass() != null ? m.drugClass() : "")).toLowerCase(Locale.ROOT);
            boolean safe = true;
            String note = m.allergyConflictNote();

            if (allergyText.contains("penicillin") && (drug.contains("amoxicillin") || drug.contains("ampicillin") || drug.contains("augmentin") || drug.contains("penicillin"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has Penicillin allergy. Substitute with Macrolide/Doxycycline.";
            } else if ((allergyText.contains("nsaid") || allergyText.contains("ibuprofen") || allergyText.contains("aspirin"))
                    && (drug.contains("ibuprofen") || drug.contains("naproxen") || drug.contains("diclofenac") || drug.contains("aspirin") || drug.contains("nsaid"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has NSAID intolerance/allergy. Use Paracetamol instead.";
            } else if (allergyText.contains("sulfa") && (drug.contains("sulfa") || drug.contains("bactrim") || drug.contains("trimethoprim"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has Sulfa drug allergy.";
            } else if (allergyText.contains("cephalosporin") && (drug.contains("cef") || drug.contains("cephalexin"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has Cephalosporin allergy.";
            } else if ((allergyText.contains("macrolide") || allergyText.contains("azithromycin"))
                    && (drug.contains("azithromycin") || drug.contains("clarithromycin") || drug.contains("erythromycin"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has Macrolide allergy.";
            } else if ((allergyText.contains("codeine") || allergyText.contains("opioid"))
                    && (drug.contains("codeine") || drug.contains("tramadol") || drug.contains("morphine"))) {
                safe = false;
                note = "CONTRAINDICATED: Patient has Opioid/Codeine intolerance.";
            } else if ((condText.contains("gastritis") || condText.contains("ulcer") || condText.contains("kidney") || condText.contains("ckd"))
                    && (drug.contains("ibuprofen") || drug.contains("naproxen") || drug.contains("diclofenac") || drug.contains("nsaid"))) {
                safe = false;
                note = "CAUTION: Avoid NSAIDs with Gastritis/Ulcer or Kidney Disease. Prefer Paracetamol.";
            } else if (condText.contains("kidney") && drug.contains("metformin")) {
                safe = false;
                note = "CAUTION: Verify eGFR before prescribing Metformin in Kidney Disease.";
            } else if (allergyText.contains("lactose") && (note == null || note.isBlank())) {
                note = "Verified: Request lactose-free tablet/capsule formulation.";
            }

            if (safe && (note == null || note.isBlank())) {
                note = allergies == null || allergies.isEmpty() || allergyText.contains("none")
                        ? "No known drug allergies reported."
                        : "Cleared against recorded allergies (" + String.join(", ", allergies) + ").";
            }

            checked.add(new com.medinote.dto.EncounterDtos.RecommendedMedication(
                    m.drugName(), m.drugClass(), m.dosage(), m.frequency(),
                    m.duration(), m.indication(), safe, note, m.approvedByDoctor()
            ));
        }
        return checked;
    }
}
