package com.medinote.ingestion;

import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
            new BiomarkerRule("HbA1c", Pattern.compile("(?i)hba1c\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "%", 4.0, 5.6, null, 9.0),
            new BiomarkerRule("Fasting Glucose", Pattern.compile("(?i)(?:fasting\\s*)?glucose\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 70.0, 99.0, 50.0, 250.0),
            new BiomarkerRule("Hemoglobin", Pattern.compile("(?i)hemoglobin\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "g/dL", 12.0, 17.5, 7.5, 20.0),
            new BiomarkerRule("WBC", Pattern.compile("(?i)wbc\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 4.0, 11.0, 2.0, 20.0),
            new BiomarkerRule("Platelets", Pattern.compile("(?i)platelets?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 150.0, 450.0, 50.0, 900.0),
            new BiomarkerRule("LDL Cholesterol", Pattern.compile("(?i)ldl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.0, 100.0, null, 190.0),
            new BiomarkerRule("HDL Cholesterol", Pattern.compile("(?i)hdl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 40.0, 100.0, 25.0, null),
            new BiomarkerRule("TSH", Pattern.compile("(?i)\\btsh\\b\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mIU/L", 0.4, 4.0, 0.1, 10.0),
            new BiomarkerRule("Creatinine", Pattern.compile("(?i)creatinine\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.6, 1.3, null, 3.0),
            new BiomarkerRule("Potassium", Pattern.compile("(?i)potassium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mEq/L", 3.5, 5.1, 2.8, 6.0),
            new BiomarkerRule("Vitamin D", Pattern.compile("(?i)vitamin\\s*d\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "ng/mL", 30.0, 100.0, 10.0, null)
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
