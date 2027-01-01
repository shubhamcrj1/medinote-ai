package com.medinote;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class MediNoteIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void endToEndIntakeRbacAndRagFlow() throws Exception {
        // 1. Login as seeded patient
        String loginResp = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"patient@medinote.ai\",\"password\":\"password123\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode patientAuth = objectMapper.readTree(loginResp);
        String patientToken = patientAuth.get("token").asText();
        long patientId = patientAuth.get("userId").asLong();

        // 2. Patient cannot access admin audit logs (RBAC 403)
        mockMvc.perform(get("/api/v1/admin/audit-logs")
                        .header("Authorization", "Bearer " + patientToken))
                .andExpect(status().isForbidden());

        // 3. Patient creates a high-priority encounter
        String encResp = mockMvc.perform(post("/api/v1/encounters")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "chiefComplaint": "High fever and dizziness",
                                  "symptomsDetail": "Fever of 39.5C with dizziness since yesterday",
                                  "durationDays": 2,
                                  "heartRate": 115,
                                  "temperatureC": 39.5,
                                  "spo2": 96
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode encounter = objectMapper.readTree(encResp);
        assertThat(encounter.get("triageLevel").asText()).isEqualTo("HIGH");
        assertThat(encounter.get("soapAssessment").asText()).isNotBlank();

        // 4. Doctor logs in and queries RAG for patient history
        String docLoginResp = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"doctor@medinote.ai\",\"password\":\"password123\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String docToken = objectMapper.readTree(docLoginResp).get("token").asText();

        String ragResp = mockMvc.perform(post("/api/v1/rag/query")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"patientId\":" + patientId + ",\"question\":\"What is the patient HbA1c and fever status?\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode ragJson = objectMapper.readTree(ragResp);
        assertThat(ragJson.get("citations").size()).isGreaterThan(0);
    }
}
