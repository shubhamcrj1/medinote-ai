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

    @Test
    void prioritizesReportReferenceRangesAndExtractsQualitativeMarkers() {
        String surakshaText = """
                CREATININE, BLOOD  0.97 mg/dL  Bio Ref. Interval 0.7 - 1.2
                ASO TITRE GEL SERUM  41 IU/mL  Bio Ref. Interval Upto 200
                HLA-B27 QUALITATIVE, REAL TIME PCR  NEGATIVE
                ANA-ANTI NUCLEAR ANTIBODY (ANF HEP2) BY IIFA  NEGATIVE
                """;
        var results = extractor.extract(surakshaText);
        assertThat(results).anyMatch(r -> r.name().equals("Creatinine")
                && r.rangeSource().equals("REPORT") && r.status().equals("NORMAL"));
        assertThat(results).anyMatch(r -> r.name().equals("ASO Titre")
                && r.rangeSource().equals("REPORT") && r.status().equals("NORMAL"));
        assertThat(results).anyMatch(r -> r.name().equals("HLA-B27")
                && r.displayValue().equals("NEGATIVE") && r.status().equals("NORMAL"));
        assertThat(results).anyMatch(r -> r.name().equals("ANA (ANF)")
                && r.displayValue().equals("NEGATIVE") && r.status().equals("NORMAL"));

        // Report range override: Creatinine 1.15 is NORMAL under standard (0.6-1.3) but HIGH if lab says 0.6 - 1.0
        var customLab = extractor.classifyFromStructured("Creatinine", 1.15, "1.15", "mg/dL", "0.6 - 1.0");
        assertThat(customLab.rangeSource()).isEqualTo("REPORT");
        assertThat(customLab.status()).isEqualTo("HIGH");
    }
}
