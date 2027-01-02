package com.medinote.ingestion;

import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts structured clinical biomarkers and classifies values against
 * standard adult reference intervals and hospital critical (panic) limits.
 */
@Component
public class BiomarkerExtractor {

    private record BiomarkerRule(
            String displayName,
            Pattern pattern,
            String unit,
            double minNormal,
            double maxNormal,
            Double criticalLow,
            Double criticalHigh
    ) {}

    private static final List<BiomarkerRule> RULES = List.of(
            new BiomarkerRule("HbA1c", Pattern.compile("(?i)hba1c(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "%", 4.0, 5.6, null, 9.0),
            new BiomarkerRule("Fasting Glucose", Pattern.compile("(?i)(?:fasting\\s*)?(?:blood\\s*)?glucose\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 70.0, 99.0, 45.0, 300.0),
            new BiomarkerRule("Hemoglobin", Pattern.compile("(?i)(?:hemoglobin|hgb)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "g/dL", 12.0, 17.5, 7.0, 20.0),
            new BiomarkerRule("WBC", Pattern.compile("(?i)(?:wbc|white\\s*blood\\s*cells?)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 4.0, 11.0, 1.5, 30.0),
            new BiomarkerRule("Platelets", Pattern.compile("(?i)platelets?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 150.0, 450.0, 30.0, 1000.0),
            new BiomarkerRule("LDL Cholesterol", Pattern.compile("(?i)ldl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.0, 100.0, null, 190.0),
            new BiomarkerRule("HDL Cholesterol", Pattern.compile("(?i)hdl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 40.0, 100.0, 25.0, null),
            new BiomarkerRule("Triglycerides", Pattern.compile("(?i)triglycerides?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.0, 150.0, null, 500.0),
            new BiomarkerRule("TSH", Pattern.compile("(?i)\\btsh\\b\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mIU/L", 0.4, 4.0, 0.1, 10.0),
            new BiomarkerRule("Creatinine", Pattern.compile("(?i)(?:serum\\s*)?creatinine\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.6, 1.3, null, 3.0),
            new BiomarkerRule("eGFR", Pattern.compile("(?i)\\begfr\\b\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mL/min", 60.0, 120.0, 15.0, null),
            new BiomarkerRule("Potassium", Pattern.compile("(?i)(?:serum\\s*)?potassium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mEq/L", 3.5, 5.1, 2.8, 6.0),
            new BiomarkerRule("Sodium", Pattern.compile("(?i)(?:serum\\s*)?sodium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mEq/L", 136.0, 145.0, 120.0, 160.0),
            new BiomarkerRule("Calcium", Pattern.compile("(?i)(?:serum\\s*)?calcium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 8.5, 10.5, 6.5, 13.0),
            new BiomarkerRule("ALT", Pattern.compile("(?i)\\balt\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "U/L", 7.0, 56.0, null, 500.0),
            new BiomarkerRule("AST", Pattern.compile("(?i)\\bast\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "U/L", 10.0, 40.0, null, 500.0),
            new BiomarkerRule("Total Bilirubin", Pattern.compile("(?i)(?:total\\s*)?bilirubin\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.1, 1.2, null, 12.0),
            new BiomarkerRule("Vitamin D", Pattern.compile("(?i)vitamin\\s*d\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "ng/mL", 30.0, 100.0, 10.0, null),
            new BiomarkerRule("Vitamin B12", Pattern.compile("(?i)vitamin\\s*b12\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "pg/mL", 200.0, 900.0, 100.0, null)
    );

    public List<BiomarkerResult> extract(String text) {
        List<BiomarkerResult> results = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return results;
        }
        for (BiomarkerRule rule : RULES) {
            Matcher matcher = rule.pattern().matcher(text);
            if (matcher.find()) {
                double value = Double.parseDouble(matcher.group(1));
                if (value <= 0) continue;
                String status = classify(value, rule);
                String range = rule.minNormal() + " - " + rule.maxNormal() + " " + rule.unit();
                results.add(new BiomarkerResult(rule.displayName(), value, rule.unit(), range, status));
            }
        }
        return results;
    }

    private String classify(double value, BiomarkerRule rule) {
        if ((rule.criticalLow() != null && value <= rule.criticalLow())
                || (rule.criticalHigh() != null && value >= rule.criticalHigh())) {
            return "CRITICAL";
        }
        if (value < rule.minNormal()) return "LOW";
        if (value > rule.maxNormal()) return "HIGH";
        return "NORMAL";
    }
}
