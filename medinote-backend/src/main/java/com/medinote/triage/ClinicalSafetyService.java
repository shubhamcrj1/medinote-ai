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
        if (systolicBp != null && systolicBp >= 180) {
            alerts.add(new SafetyAlert("CRITICAL", "HYPERTENSIVE_CRISIS",
                    "Severe Hypertension (SBP " + systolicBp + " mmHg)",
                    "Screen for end-organ damage (vision, chest pain, neuro deficits) and initiate urgent BP protocol."));
        }
        if (heartRate != null && heartRate >= 125) {
            alerts.add(new SafetyAlert("HIGH", "TACHYCARDIA",
                    "Elevated Heart Rate (" + heartRate + " bpm)",
                    "Obtain 12-lead ECG and rule out sepsis, arrhythmia, dehydration, or PE."));
        }
        if (temperatureC != null && temperatureC >= 39.2) {
            alerts.add(new SafetyAlert("HIGH", "HIGH_FEVER",
                    "High-Grade Fever (" + temperatureC + "°C)",
                    "Assess source of infection, hydrate, and consider blood cultures before empiric antibiotics."));
        }
        if (text.contains("chest pain") || text.contains("shortness of breath") || text.contains("radiating")) {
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
}
