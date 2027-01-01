package com.medinote.triage;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.domain.TriageLevel;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Component
public class TriageRuleEngine {

    public record TriageAssessment(TriageLevel level, List<String> reasons) {}

    public TriageAssessment evaluate(ClinicalEncounter encounter) {
        List<String> reasons = new ArrayList<>();
        TriageLevel level = TriageLevel.LOW;

        String combinedText = (encounter.getChiefComplaint() + " " + encounter.getSymptomsDetail())
                .toLowerCase(Locale.ROOT);

        // Critical vitals
        if (encounter.getSpo2() != null && encounter.getSpo2() < 92) {
            reasons.add("Hypoxemia: SpO2 " + encounter.getSpo2() + "% (< 92%)");
            level = max(level, TriageLevel.CRITICAL);
        }
        if (encounter.getSystolicBp() != null && (encounter.getSystolicBp() >= 180 || encounter.getSystolicBp() < 90)) {
            reasons.add("Critical systolic BP: " + encounter.getSystolicBp() + " mmHg");
            level = max(level, TriageLevel.CRITICAL);
        }
        if (encounter.getHeartRate() != null && (encounter.getHeartRate() > 130 || encounter.getHeartRate() < 45)) {
            reasons.add("Severe heart rate abnormality: " + encounter.getHeartRate() + " bpm");
            level = max(level, TriageLevel.CRITICAL);
        }

        // Critical symptom patterns
        if (containsAny(combinedText, "chest pain", "shortness of breath", "difficulty breathing",
                "slurred speech", "facial droop", "unconscious", "seizure", "severe bleeding")) {
            reasons.add("Red-flag emergency symptom keywords detected");
            level = max(level, TriageLevel.CRITICAL);
        }

        // High priority
        if (encounter.getTemperatureC() != null && encounter.getTemperatureC() >= 39.2) {
            reasons.add("High fever: " + encounter.getTemperatureC() + " °C");
            level = max(level, TriageLevel.HIGH);
        }
        if (encounter.getHeartRate() != null && encounter.getHeartRate() > 110 && encounter.getHeartRate() <= 130) {
            reasons.add("Tachycardia: HR " + encounter.getHeartRate() + " bpm");
            level = max(level, TriageLevel.HIGH);
        }
        if (encounter.getSpo2() != null && encounter.getSpo2() >= 92 && encounter.getSpo2() <= 94) {
            reasons.add("Borderline low oxygen saturation: SpO2 " + encounter.getSpo2() + "%");
            level = max(level, TriageLevel.HIGH);
        }
        if (containsAny(combinedText, "high fever", "persistent vomiting", "dizziness", "fainting", "migraine")) {
            reasons.add("Acute symptom pattern requiring prompt physician review");
            level = max(level, TriageLevel.HIGH);
        }

        // Moderate priority
        if (encounter.getTemperatureC() != null && encounter.getTemperatureC() >= 37.8 && encounter.getTemperatureC() < 39.2) {
            reasons.add("Mild-to-moderate fever: " + encounter.getTemperatureC() + " °C");
            level = max(level, TriageLevel.MODERATE);
        }
        if (encounter.getDurationDays() != null && encounter.getDurationDays() >= 7) {
            reasons.add("Persistent symptoms lasting " + encounter.getDurationDays() + " days");
            level = max(level, TriageLevel.MODERATE);
        }

        if (reasons.isEmpty()) {
            reasons.add("Routine intake vitals within expected range");
        }
        return new TriageAssessment(level, reasons);
    }

    private TriageLevel max(TriageLevel a, TriageLevel b) {
        return a.getSeverityRank() >= b.getSeverityRank() ? a : b;
    }

    private boolean containsAny(String text, String... terms) {
        for (String term : terms) {
            if (text.contains(term)) return true;
        }
        return false;
    }
}
