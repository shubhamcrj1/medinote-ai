package com.medinote.triage;

import com.medinote.dto.LabDtos.BiomarkerResult;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ClinicalSafetyServiceTest {

    private final ClinicalSafetyService safety = new ClinicalSafetyService();

    @Test
    void flagsHypoxiaChestPainAndCriticalLabIndependently() {
        var alerts = safety.evaluate(
                "Acute chest pain",
                "Radiating to left arm with shortness of breath",
                132,
                185,
                39.5,
                88,
                List.of(new BiomarkerResult("Potassium", 6.8, "mEq/L", "3.5-5.0", "CRITICAL"))
        );

        assertThat(alerts).extracting(ClinicalSafetyService.SafetyAlert::category)
                .contains("HYPOXIA", "HYPERTENSIVE_CRISIS", "TACHYCARDIA", "HIGH_FEVER", "CARDIOPULMONARY", "CRITICAL_LAB");
    }
}
