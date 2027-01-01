package com.medinote.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.*;
import com.medinote.dto.EncounterDtos.CreateEncounterRequest;
import com.medinote.dto.LabDtos.BiomarkerResult;
import com.medinote.ingestion.BiomarkerExtractor;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.ClinicalEncounterRepository;
import com.medinote.repository.LabDocumentRepository;
import com.medinote.repository.UserRepository;
import com.medinote.service.EncounterService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

@Component
public class DemoDataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final ClinicalEncounterRepository encounterRepository;
    private final LabDocumentRepository labDocumentRepository;
    private final PasswordEncoder passwordEncoder;
    private final EncounterService encounterService;
    private final BiomarkerExtractor biomarkerExtractor;
    private final AiProviderRouter aiProviderRouter;
    private final HybridRagService hybridRagService;
    private final ObjectMapper objectMapper;

    public DemoDataSeeder(
            UserRepository userRepository,
            ClinicalEncounterRepository encounterRepository,
            LabDocumentRepository labDocumentRepository,
            PasswordEncoder passwordEncoder,
            EncounterService encounterService,
            BiomarkerExtractor biomarkerExtractor,
            AiProviderRouter aiProviderRouter,
            HybridRagService hybridRagService,
            ObjectMapper objectMapper
    ) {
        this.userRepository = userRepository;
        this.encounterRepository = encounterRepository;
        this.labDocumentRepository = labDocumentRepository;
        this.passwordEncoder = passwordEncoder;
        this.encounterService = encounterService;
        this.biomarkerExtractor = biomarkerExtractor;
        this.aiProviderRouter = aiProviderRouter;
        this.hybridRagService = hybridRagService;
        this.objectMapper = objectMapper;
    }

    @Override
    public void run(String... args) throws Exception {
        if (userRepository.count() > 0) return;

        User patient = userRepository.save(new User(
                "patient@medinote.ai",
                passwordEncoder.encode("password123"),
                "Aarav Sharma",
                Role.PATIENT,
                null
        ));
        User patient2 = userRepository.save(new User(
                "meera@medinote.ai",
                passwordEncoder.encode("password123"),
                "Meera Nair",
                Role.PATIENT,
                null
        ));
        userRepository.save(new User(
                "doctor@medinote.ai",
                passwordEncoder.encode("password123"),
                "Dr. Priya Kulkarni",
                Role.DOCTOR,
                "Internal Medicine"
        ));
        userRepository.save(new User(
                "admin@medinote.ai",
                passwordEncoder.encode("password123"),
                "Vikram Rao",
                Role.ADMIN,
                "Clinical Systems"
        ));

        // Seed lab report for Aarav
        String sampleLabText = """
                Comprehensive Metabolic & Lipid Panel - Aarav Sharma
                HbA1c: 7.4 %
                Fasting Glucose: 148 mg/dL
                Hemoglobin: 13.8 g/dL
                WBC: 7.2 x10^3/uL
                LDL Cholesterol: 152 mg/dL
                HDL Cholesterol: 38 mg/dL
                Creatinine: 1.0 mg/dL
                Vitamin D: 18 ng/mL
                """;
        List<BiomarkerResult> biomarkers = biomarkerExtractor.extract(sampleLabText);
        LabDocument doc = new LabDocument();
        doc.setPatient(patient);
        doc.setFileName("Aarav_Metabolic_Lipid_Panel.pdf");
        doc.setContentType("application/pdf");
        doc.setStatus(DocumentStatus.COMPLETED);
        doc.setExtractedText(sampleLabText);
        doc.setBiomarkersJson(objectMapper.writeValueAsString(biomarkers));
        doc.setAbnormalCount((int) biomarkers.stream().filter(b -> !"NORMAL".equals(b.status())).count());
        doc.setCriticalFlag(biomarkers.stream().anyMatch(b -> "CRITICAL".equals(b.status())));
        doc.setAiSummary(aiProviderRouter.resolve().summarizeLabReport(sampleLabText, biomarkers));
        doc.setProcessedAt(Instant.now());
        doc = labDocumentRepository.save(doc);

        hybridRagService.indexContent(
                patient.getId(),
                "LAB_DOCUMENT",
                doc.getId(),
                "Lab Report: " + doc.getFileName(),
                sampleLabText + "\nSummary: " + doc.getAiSummary()
        );

        // Seed encounters
        encounterService.createEncounter(patient, new CreateEncounterRequest(
                "Persistent fatigue, increased thirst, and mild blurred vision",
                "Experiencing afternoon fatigue and polyuria over the past 3 weeks. Occasional tingling in feet.",
                21, 84, 134, 86, 36.8, 98
        ));

        encounterService.createEncounter(patient2, new CreateEncounterRequest(
                "Acute chest pain and shortness of breath on exertion",
                "Sudden substernal chest tightness radiating to left shoulder with shortness of breath for 2 hours.",
                1, 126, 172, 102, 37.1, 90
        ));
    }
}
