package com.medinote.ingestion;

import com.medinote.dto.LabDtos.BiomarkerResult;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts structured clinical biomarkers (both numeric and qualitative) and classifies values
 * against report-provided reference intervals first, falling back to standard adult reference
 * intervals and hospital critical (panic) limits when no report range is present.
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

    private record QualitativeRule(
            String displayName,
            Pattern pattern,
            String normalLabel
    ) {}

    private static final Pattern RANGE_BETWEEN = Pattern.compile(
            "(?i)(?:ref(?:erence)?\\s*(?:interval|range)?\\s*[:=]?\\s*)?(\\d+(?:\\.\\d+)?)\\s*(?:-|–|to)\\s*(\\d+(?:\\.\\d+)?)"
    );
    private static final Pattern RANGE_UPPER = Pattern.compile(
            "(?i)(?:up\\s*to|upto|<|<=|below|under)\\s*(\\d+(?:\\.\\d+)?)"
    );
    private static final Pattern RANGE_LOWER = Pattern.compile(
            "(?i)(?:>|>=|above|over)\\s*(\\d+(?:\\.\\d+)?)"
    );

    private static final List<BiomarkerRule> RULES = List.of(
            new BiomarkerRule("HbA1c", Pattern.compile("(?i)hba1c(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "%", 4.0, 5.6, null, 9.0),
            new BiomarkerRule("Fasting Glucose", Pattern.compile("(?i)(?:fasting\\s*)?(?:blood\\s*)?glucose\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 70.0, 99.0, 45.0, 300.0),
            new BiomarkerRule("Hemoglobin", Pattern.compile("(?i)(?:hemoglobin|hgb|hb)\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "g/dL", 12.0, 17.5, 7.0, 20.0),
            new BiomarkerRule("WBC", Pattern.compile("(?i)(?:wbc|white\\s*blood\\s*cells?|total\\s*leukocyte\\s*count)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 4.0, 11.0, 1.5, 30.0),
            new BiomarkerRule("Platelets", Pattern.compile("(?i)platelets?(?:\\s*count)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "x10^3/uL", 150.0, 450.0, 30.0, 1000.0),
            new BiomarkerRule("LDL Cholesterol", Pattern.compile("(?i)ldl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.0, 100.0, null, 190.0),
            new BiomarkerRule("HDL Cholesterol", Pattern.compile("(?i)hdl(?:\\s*cholesterol)?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 40.0, 100.0, 25.0, null),
            new BiomarkerRule("Triglycerides", Pattern.compile("(?i)triglycerides?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.0, 150.0, null, 500.0),
            new BiomarkerRule("TSH", Pattern.compile("(?i)\\btsh\\b\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mIU/L", 0.4, 4.0, 0.1, 10.0),
            new BiomarkerRule("Creatinine", Pattern.compile("(?i)(?:serum\\s*)?creatinine(?:[,\\s]*blood)?(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.6, 1.3, null, 3.0),
            new BiomarkerRule("eGFR", Pattern.compile("(?i)\\begfr\\b\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mL/min", 60.0, 120.0, 15.0, null),
            new BiomarkerRule("Potassium", Pattern.compile("(?i)(?:serum\\s*)?potassium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mEq/L", 3.5, 5.1, 2.8, 6.0),
            new BiomarkerRule("Sodium", Pattern.compile("(?i)(?:serum\\s*)?sodium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mEq/L", 136.0, 145.0, 120.0, 160.0),
            new BiomarkerRule("Calcium", Pattern.compile("(?i)(?:serum\\s*)?calcium\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 8.5, 10.5, 6.5, 13.0),
            new BiomarkerRule("ALT", Pattern.compile("(?i)\\balt\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "U/L", 7.0, 56.0, null, 500.0),
            new BiomarkerRule("AST", Pattern.compile("(?i)\\bast\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "U/L", 10.0, 40.0, null, 500.0),
            new BiomarkerRule("Total Bilirubin", Pattern.compile("(?i)(?:total\\s*)?bilirubin\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 0.1, 1.2, null, 12.0),
            new BiomarkerRule("Vitamin D", Pattern.compile("(?i)vitamin\\s*d\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "ng/mL", 30.0, 100.0, 10.0, null),
            new BiomarkerRule("Vitamin B12", Pattern.compile("(?i)vitamin\\s*b12\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "pg/mL", 200.0, 900.0, 100.0, null),
            new BiomarkerRule("ASO Titre", Pattern.compile("(?i)aso\\s*(?:titre|titer)(?:\\s*gel\\s*serum)?(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "IU/mL", 0.0, 200.0, null, 800.0),
            new BiomarkerRule("CRP", Pattern.compile("(?i)(?:c-?reactive\\s*protein|\\bcrp\\b)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/L", 0.0, 5.0, null, 100.0),
            new BiomarkerRule("ESR", Pattern.compile("(?i)\\besr\\b(?:\\s*\\([^)]*\\))?\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mm/hr", 0.0, 20.0, null, 100.0),
            new BiomarkerRule("Uric Acid", Pattern.compile("(?i)uric\\s*acid\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "mg/dL", 3.4, 7.0, null, 12.0),
            new BiomarkerRule("Rheumatoid Factor", Pattern.compile("(?i)(?:rheumatoid\\s*factor|\\brf\\b)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "IU/mL", 0.0, 14.0, null, null),
            new BiomarkerRule("Ferritin", Pattern.compile("(?i)ferritin\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "ng/mL", 20.0, 300.0, 10.0, 1000.0),
            new BiomarkerRule("Anti-CCP", Pattern.compile("(?i)(?:anti[-\\s]?cyclic\\s*citrullinated\\s*peptide(?:\\s*\\([^)]*\\))?|anti[-\\s]?ccp)\\s*[:=\\-]?\\s*(\\d+(?:\\.\\d+)?)"), "U/mL", 0.0, 25.0, null, null)
    );

    private static final List<QualitativeRule> QUALITATIVE_RULES = List.of(
            new QualitativeRule("HLA-B27", Pattern.compile("(?i)hla[-\\s]?b27[^\\n]{0,80}?\\b(negative|positive|absent|present|detected|not\\s+detected)\\b"), "NEGATIVE"),
            new QualitativeRule("ANA (ANF)", Pattern.compile("(?i)(?:ana[-\\s]?anti\\s*nuclear\\s*antibody|anf\\s*hep2|\\bana\\b)[^\\n]{0,120}?\\b(negative|positive|absent|present)\\b"), "NEGATIVE"),
            new QualitativeRule("HBsAg", Pattern.compile("(?i)hbsag[^\\n]{0,60}?\\b(non[-\\s]?reactive|negative|reactive|positive)\\b"), "NON-REACTIVE"),
            new QualitativeRule("Dengue NS1", Pattern.compile("(?i)dengue\\s*ns1[^\\n]{0,60}?\\b(negative|positive|non[-\\s]?reactive|reactive)\\b"), "NEGATIVE")
    );

    public List<BiomarkerResult> extract(String text) {
        List<BiomarkerResult> results = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return results;
        }
        text = text.replace('\u00a0', ' ');
        for (BiomarkerRule rule : RULES) {
            Matcher matcher = rule.pattern().matcher(text);
            if (matcher.find()) {
                double value = Double.parseDouble(matcher.group(1));
                if (value <= 0) continue;

                // Inspect same-line trailing window first for report-provided reference range
                int windowStart = matcher.end();
                int windowEnd = Math.min(text.length(), windowStart + 90);
                String trailing = text.substring(windowStart, windowEnd);
                int nl = trailing.indexOf('\n');
                String sameLine = nl >= 0 ? trailing.substring(0, nl) : trailing;

                ParsedRange reportRange = parseReportRange(sameLine, value);
                boolean sameLineHasUnitOrComp = sameLine.matches("(?i).*(?:<|>|upto|up\\s*to|/ml|/dl|/l|iu/|ng/|pg/|mg/|%).*");
                if (reportRange == null && !sameLineHasUnitOrComp && nl >= 0 && nl < 40) {
                    int nl2 = trailing.indexOf('\n', nl + 1);
                    String twoLines = nl2 > 0 ? trailing.substring(0, nl2) : trailing;
                    reportRange = parseReportRange(twoLines, value);
                }
                if (reportRange != null) {
                    String status = classifyWithBounds(value, reportRange.min(), reportRange.max(),
                            rule.criticalLow(), rule.criticalHigh());
                    String rangeLabel = reportRange.label() + " " + rule.unit();
                    results.add(new BiomarkerResult(
                            rule.displayName(), value, formatNum(value), rule.unit(),
                            rangeLabel.trim(), "REPORT", status));
                } else {
                    String status = classifyWithBounds(value, rule.minNormal(), rule.maxNormal(),
                            rule.criticalLow(), rule.criticalHigh());
                    String rangeLabel = rule.minNormal() + " - " + rule.maxNormal() + " " + rule.unit();
                    results.add(new BiomarkerResult(
                            rule.displayName(), value, formatNum(value), rule.unit(),
                            rangeLabel, "STANDARD", status));
                }
            }
        }

        for (QualitativeRule qRule : QUALITATIVE_RULES) {
            Matcher m = qRule.pattern().matcher(text);
            if (m.find()) {
                String rawVal = m.group(1).trim().toUpperCase(Locale.ROOT);
                boolean isNormal = rawVal.contains("NEGATIVE") || rawVal.contains("ABSENT")
                        || rawVal.contains("NON") || rawVal.contains("NOT DETECTED");
                results.add(new BiomarkerResult(
                        qRule.displayName(),
                        0.0,
                        rawVal,
                        "Qualitative",
                        qRule.normalLabel(),
                        "REPORT",
                        isNormal ? "NORMAL" : "HIGH"
                ));
            }
        }

        return results;
    }

    /**
     * Evaluates a parsed numeric biomarker against a report-provided reference range string first,
     * falling back to standard rules if the range string cannot be parsed.
     */
    public BiomarkerResult classifyFromStructured(
            String name,
            double value,
            String displayValue,
            String unit,
            String reportRangeText
    ) {
        BiomarkerRule matchedStandard = RULES.stream()
                .filter(r -> r.displayName().equalsIgnoreCase(name)
                        || name.toLowerCase(Locale.ROOT).contains(r.displayName().toLowerCase(Locale.ROOT)))
                .findFirst()
                .orElse(null);

        String lowerName = name != null ? name.toLowerCase(Locale.ROOT) : "";
        String lowerUnit = unit != null ? unit.toLowerCase(Locale.ROOT) : "";
        double effectiveValue = value;
        String effectiveUnit = unit != null ? unit : "";
        String effectiveDisplay = displayValue;
        String effectiveRangeText = reportRangeText;

        // Unit conversion for Indian & SI lab units
        if (lowerName.contains("platelet")) {
            ParsedRange rawRange = parseReportRange(reportRangeText, value);
            boolean isLakhsUnit = lowerUnit.contains("lakh") || lowerUnit.contains("lac") || lowerUnit.contains("10^5");
            boolean isLakhsRange = rawRange != null && rawRange.max() != null && rawRange.max() <= 10.0;
            boolean isLikelyLakhsDecimal = (lowerUnit.isBlank() || lowerUnit.equals("x10^3/ul"))
                    && value > 0.2 && value < 10.0 && String.valueOf(value).contains(".");
            if (isLakhsUnit || isLakhsRange || isLikelyLakhsDecimal) {
                effectiveValue = Math.round(value * 100.0 * 10.0) / 10.0;
                effectiveUnit = "x10^3/uL";
                effectiveDisplay = formatNum(effectiveValue);
                if (rawRange != null && rawRange.max() != null && rawRange.max() <= 10.0) {
                    effectiveRangeText = formatNum(rawRange.min() * 100.0) + " - " + formatNum(rawRange.max() * 100.0) + " x10^3/uL";
                }
            } else if (value >= 10000.0) {
                effectiveValue = Math.round((value / 1000.0) * 10.0) / 10.0;
                effectiveUnit = "x10^3/uL";
                effectiveDisplay = formatNum(effectiveValue);
                if (rawRange != null && rawRange.max() != null && rawRange.max() >= 10000.0) {
                    effectiveRangeText = formatNum(rawRange.min() / 1000.0) + " - " + formatNum(rawRange.max() / 1000.0) + " x10^3/uL";
                }
            }
        } else if ((lowerName.contains("wbc") || lowerName.contains("leukocyte")) && value >= 500.0) {
            ParsedRange rawRange = parseReportRange(reportRangeText, value);
            effectiveValue = Math.round((value / 1000.0) * 100.0) / 100.0;
            effectiveUnit = "x10^3/uL";
            effectiveDisplay = formatNum(effectiveValue);
            if (rawRange != null && rawRange.max() != null && rawRange.max() >= 500.0) {
                effectiveRangeText = formatNum(rawRange.min() / 1000.0) + " - " + formatNum(rawRange.max() / 1000.0) + " x10^3/uL";
            }
        } else if (lowerName.contains("hemoglobin") && (lowerUnit.contains("g/l") || value > 35.0)) {
            effectiveValue = Math.round((value / 10.0) * 10.0) / 10.0;
            effectiveUnit = "g/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("glucose") && lowerUnit.contains("mmol")) {
            effectiveValue = Math.round(value * 18.018 * 10.0) / 10.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if ((lowerName.contains("ldl") || lowerName.contains("hdl")) && lowerUnit.contains("mmol")) {
            effectiveValue = Math.round(value * 38.67 * 10.0) / 10.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("triglyceride") && lowerUnit.contains("mmol")) {
            effectiveValue = Math.round(value * 88.57 * 10.0) / 10.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("creatinine") && (lowerUnit.contains("umol") || lowerUnit.contains("µmol"))) {
            effectiveValue = Math.round((value / 88.4) * 100.0) / 100.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("bilirubin") && (lowerUnit.contains("umol") || lowerUnit.contains("µmol"))) {
            effectiveValue = Math.round((value / 17.1) * 100.0) / 100.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("calcium") && lowerUnit.contains("mmol")) {
            effectiveValue = Math.round(value * 4.008 * 10.0) / 10.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("uric") && (lowerUnit.contains("umol") || lowerUnit.contains("µmol"))) {
            effectiveValue = Math.round((value / 59.48) * 10.0) / 10.0;
            effectiveUnit = "mg/dL";
            effectiveDisplay = formatNum(effectiveValue);
        } else if (lowerName.contains("crp") && lowerUnit.contains("mg/dl")) {
            effectiveValue = Math.round(value * 10.0 * 10.0) / 10.0;
            effectiveUnit = "mg/L";
            effectiveDisplay = formatNum(effectiveValue);
        }

        ParsedRange parsed = parseReportRange(effectiveRangeText, effectiveValue);
        if (parsed != null) {
            String status = classifyWithBounds(
                    effectiveValue,
                    parsed.min(),
                    parsed.max(),
                    matchedStandard != null ? matchedStandard.criticalLow() : null,
                    matchedStandard != null ? matchedStandard.criticalHigh() : null
            );
            String finalUnit = !effectiveUnit.isBlank() ? effectiveUnit
                    : (matchedStandard != null ? matchedStandard.unit() : "");
            return new BiomarkerResult(
                    name, effectiveValue,
                    effectiveDisplay != null && !effectiveDisplay.isBlank() ? effectiveDisplay : formatNum(effectiveValue),
                    finalUnit,
                    effectiveRangeText.trim(),
                    "REPORT",
                    status
            );
        }

        if (matchedStandard != null) {
            String status = classifyWithBounds(
                    effectiveValue, matchedStandard.minNormal(), matchedStandard.maxNormal(),
                    matchedStandard.criticalLow(), matchedStandard.criticalHigh());
            String finalUnit = !effectiveUnit.isBlank() ? effectiveUnit : matchedStandard.unit();
            String rangeLabel = matchedStandard.minNormal() + " - " + matchedStandard.maxNormal() + " " + finalUnit;
            return new BiomarkerResult(
                    name, effectiveValue,
                    effectiveDisplay != null && !effectiveDisplay.isBlank() ? effectiveDisplay : formatNum(effectiveValue),
                    finalUnit,
                    rangeLabel.trim(),
                    "STANDARD",
                    status
            );
        }

        return new BiomarkerResult(
                name, effectiveValue,
                effectiveDisplay != null && !effectiveDisplay.isBlank() ? effectiveDisplay : formatNum(effectiveValue),
                effectiveUnit,
                effectiveRangeText != null && !effectiveRangeText.isBlank() ? effectiveRangeText : "Not specified",
                effectiveRangeText != null && !effectiveRangeText.isBlank() ? "REPORT" : "STANDARD",
                "NORMAL"
        );
    }

    private record ParsedRange(Double min, Double max, String label) {}

    private ParsedRange parseReportRange(String text, double value) {
        if (text == null || text.isBlank()) return null;

        Matcher between = RANGE_BETWEEN.matcher(text);
        if (between.find()) {
            double min = Double.parseDouble(between.group(1));
            double max = Double.parseDouble(between.group(2));
            // Guard against mistaking the value itself or dates like 18-12-2026
            if (max > min && max < 100000 && Math.abs(min - value) > 0.0001 || (max > min && min <= value && max >= value)) {
                if (max <= 2000) {
                    return new ParsedRange(min, max, formatNum(min) + " - " + formatNum(max));
                }
            }
        }

        Matcher upper = RANGE_UPPER.matcher(text);
        if (upper.find()) {
            double max = Double.parseDouble(upper.group(1));
            if (max > 0 && max < 100000) {
                return new ParsedRange(0.0, max, "Upto " + formatNum(max));
            }
        }

        Matcher lower = RANGE_LOWER.matcher(text);
        if (lower.find()) {
            double min = Double.parseDouble(lower.group(1));
            if (min >= 0 && min < 100000) {
                return new ParsedRange(min, null, "> " + formatNum(min));
            }
        }

        return null;
    }

    private String classifyWithBounds(
            double value,
            Double minNormal,
            Double maxNormal,
            Double criticalLow,
            Double criticalHigh
    ) {
        if ((criticalLow != null && value <= criticalLow)
                || (criticalHigh != null && value >= criticalHigh)) {
            return "CRITICAL";
        }
        if (minNormal != null && value < minNormal) return "LOW";
        if (maxNormal != null && value > maxNormal) return "HIGH";
        return "NORMAL";
    }

    private String formatNum(double v) {
        if (v == Math.rint(v)) return String.valueOf((long) v);
        return String.valueOf(v);
    }
}
