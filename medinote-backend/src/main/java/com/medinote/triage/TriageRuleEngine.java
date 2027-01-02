package com.medinote.triage;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.domain.TriageLevel;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Combines Royal College of Physicians NEWS2 physiological vital scoring
 * with deterministic red-flag symptom and hemodynamic rules.
 */
@Component
public class TriageRuleEngine {

    public record TriageAssessment(TriageLevel level, List<String> reasons, int news2Score) {}

    public TriageAssessment evaluate(ClinicalEncounter encounter) {
        List<String> reasons = new ArrayList<>();
        TriageLevel level = TriageLevel.LOW;
        int news2 = 0;
        boolean singleParamMax = false;

        // 1. SpO2 (NEWS2 Scale 1)
        Integer spo2 = encounter.getSpo2();
        if (spo2 != null) {
            int s = 0;
            if (spo2 <= 91) {
                s = 3;
                reasons.add("Hypoxemia: SpO2 " + spo2 + "% (<= 91%, NEWS2 +3)");
                level = max(level, TriageLevel.CRITICAL);
            } else if (spo2 <= 93) {
                s = 2;
                reasons.add("Low SpO2: " + spo2 + "% (NEWS2 +2)");
                level = max(level, TriageLevel.HIGH);
            } else if (spo2 <= 95) {
                s = 1;
                reasons.add("Borderline SpO2: " + spo2 + "% (NEWS2 +1)");
            }
            if (s == 3) singleParamMax = true;
            news2 += s;
        }

        // 2. Systolic Blood Pressure (NEWS2)
        Integer sbp = encounter.getSystolicBp();
        if (sbp != null) {
            int s = 0;
            if (sbp <= 90 || sbp >= 220) {
                s = 3;
                reasons.add("Critical systolic BP: " + sbp + " mmHg (NEWS2 +3)");
                level = max(level, TriageLevel.CRITICAL);
            } else if (sbp >= 180) {
                s = 2;
                reasons.add("Severe hypertension: SBP " + sbp + " mmHg");
                level = max(level, TriageLevel.CRITICAL);
            } else if (sbp <= 100) {
                s = 2;
                reasons.add("Low systolic BP: " + sbp + " mmHg (NEWS2 +2)");
                level = max(level, TriageLevel.HIGH);
            } else if (sbp <= 110) {
                s = 1;
            }
            if (s == 3) singleParamMax = true;
            news2 += s;
        }

        if (encounter.getDiastolicBp() != null && encounter.getDiastolicBp() >= 120) {
            reasons.add("Severe diastolic hypertension: DBP " + encounter.getDiastolicBp() + " mmHg");
            level = max(level, TriageLevel.CRITICAL);
        }

        // 3. Heart Rate (NEWS2)
        Integer hr = encounter.getHeartRate();
        if (hr != null) {
            int s = 0;
            if (hr <= 40 || hr >= 131) {
                s = 3;
                reasons.add("Critical heart rate: " + hr + " bpm (NEWS2 +3)");
                level = max(level, TriageLevel.CRITICAL);
            } else if (hr >= 111) {
                s = 2;
                reasons.add("Tachycardia: HR " + hr + " bpm (NEWS2 +2)");
                level = max(level, TriageLevel.HIGH);
            } else if (hr <= 50 || hr >= 91) {
                s = 1;
            }
            if (s == 3) singleParamMax = true;
            news2 += s;
        }

        // 4. Temperature (NEWS2)
        Double temp = encounter.getTemperatureC();
        if (temp != null) {
            int s = 0;
            if (temp <= 35.0) {
                s = 3;
                reasons.add("Hypothermia: " + temp + " °C (NEWS2 +3)");
                level = max(level, TriageLevel.CRITICAL);
            } else if (temp >= 39.1) {
                s = 2;
                reasons.add("High fever: " + temp + " °C (NEWS2 +2)");
                level = max(level, TriageLevel.HIGH);
            } else if (temp <= 36.0 || temp >= 38.1) {
                s = 1;
                if (temp >= 38.1) {
                    reasons.add("Moderate fever: " + temp + " °C (NEWS2 +1)");
                    level = max(level, TriageLevel.MODERATE);
                }
            } else if (temp >= 37.8) {
                reasons.add("Mild fever: " + temp + " °C");
                level = max(level, TriageLevel.MODERATE);
            }
            if (s == 3) singleParamMax = true;
            news2 += s;
        }

        // Aggregate NEWS2 thresholds (RCP standard: >=7 emergency, 5-6 urgent, single 3 urgent)
        if (news2 >= 7) {
            reasons.add("NEWS2 Aggregate Score " + news2 + " (>= 7 Emergency Threshold)");
            level = max(level, TriageLevel.CRITICAL);
        } else if (news2 >= 5 || singleParamMax) {
            reasons.add("NEWS2 Aggregate Score " + news2 + " (Urgent Threshold)");
            level = max(level, TriageLevel.HIGH);
        } else if (news2 >= 2) {
            level = max(level, TriageLevel.MODERATE);
        }

        // 5. Red-flag symptom patterns
        String combinedText = ((encounter.getChiefComplaint() != null ? encounter.getChiefComplaint() : "")
                + " " + (encounter.getSymptomsDetail() != null ? encounter.getSymptomsDetail() : ""))
                .toLowerCase(Locale.ROOT);

        if (containsAny(combinedText, "chest pain", "chest tightness", "shortness of breath",
                "difficulty breathing", "slurred speech", "facial droop", "unconscious",
                "seizure", "severe bleeding", "anaphylaxis")) {
            reasons.add("Red-flag emergency symptom keywords detected");
            level = max(level, TriageLevel.CRITICAL);
        } else if (containsAny(combinedText, "high fever", "persistent vomiting", "dizziness", "fainting", "migraine")) {
            reasons.add("Acute symptom pattern requiring prompt physician review");
            level = max(level, TriageLevel.HIGH);
        }

        if (encounter.getDurationDays() != null && encounter.getDurationDays() >= 7) {
            reasons.add("Persistent symptoms lasting " + encounter.getDurationDays() + " days");
            level = max(level, TriageLevel.MODERATE);
        }

        if (reasons.isEmpty()) {
            reasons.add("Routine intake vitals within expected range (NEWS2: " + news2 + ")");
        }
        return new TriageAssessment(level, reasons, news2);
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
