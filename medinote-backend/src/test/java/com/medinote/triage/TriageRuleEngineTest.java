package com.medinote.triage;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.domain.TriageLevel;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TriageRuleEngineTest {

    private final TriageRuleEngine engine = new TriageRuleEngine();

    @Test
    void flagsCriticalWhenSpo2Below92AndChestPain() {
        ClinicalEncounter encounter = new ClinicalEncounter();
        encounter.setChiefComplaint("Chest pain and shortness of breath");
        encounter.setSymptomsDetail("Sudden substernal tightness");
        encounter.setSpo2(89);
        encounter.setHeartRate(125);

        var result = engine.evaluate(encounter);
        assertThat(result.level()).isEqualTo(TriageLevel.CRITICAL);
        assertThat(result.reasons()).isNotEmpty();
    }

    @Test
    void flagsLowWhenRoutineSymptomsAndNormalVitals() {
        ClinicalEncounter encounter = new ClinicalEncounter();
        encounter.setChiefComplaint("Mild seasonal allergies");
        encounter.setSymptomsDetail("Sneezing for 2 days");
        encounter.setDurationDays(2);
        encounter.setHeartRate(74);
        encounter.setSpo2(99);
        encounter.setTemperatureC(36.7);

        var result = engine.evaluate(encounter);
        assertThat(result.level()).isEqualTo(TriageLevel.LOW);
    }
}
