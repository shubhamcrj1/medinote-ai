package com.medinote.ingestion;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class BiomarkerExtractorTest {

    private final BiomarkerExtractor extractor = new BiomarkerExtractor();

    @Test
    void extractsAbnormalAndCriticalBiomarkers() {
        String text = """
                HbA1c: 9.4 %
                Fasting Glucose: 145 mg/dL
                Hemoglobin: 14.2 g/dL
                Vitamin D: 18 ng/mL
                """;
        var results = extractor.extract(text);
        assertThat(results).hasSize(4);
        assertThat(results).anyMatch(r -> r.name().equals("HbA1c") && r.status().equals("CRITICAL"));
        assertThat(results).anyMatch(r -> r.name().equals("Fasting Glucose") && r.status().equals("HIGH"));
        assertThat(results).anyMatch(r -> r.name().equals("Hemoglobin") && r.status().equals("NORMAL"));
        assertThat(results).anyMatch(r -> r.name().equals("Vitamin D") && r.status().equals("LOW"));
    }
}
