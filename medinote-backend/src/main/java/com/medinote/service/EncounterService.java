package com.medinote.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProvider;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.*;
import com.medinote.dto.EncounterDtos.CreateEncounterRequest;
import com.medinote.dto.EncounterDtos.EncounterResponse;
import com.medinote.dto.EncounterDtos.UpdateSoapRequest;
import com.medinote.dto.LabDtos.BiomarkerResult;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.ClinicalEncounterRepository;
import com.medinote.repository.LabDocumentRepository;
import com.medinote.triage.ClinicalSafetyService;
import com.medinote.triage.TriageRuleEngine;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Service
public class EncounterService {

    private final ClinicalEncounterRepository encounterRepository;
    private final LabDocumentRepository labDocumentRepository;
    private final TriageRuleEngine triageRuleEngine;
    private final ClinicalSafetyService clinicalSafetyService;
    private final AiProviderRouter aiProviderRouter;
    private final HybridRagService hybridRagService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public EncounterService(
            ClinicalEncounterRepository encounterRepository,
            LabDocumentRepository labDocumentRepository,
            TriageRuleEngine triageRuleEngine,
            ClinicalSafetyService clinicalSafetyService,
            AiProviderRouter aiProviderRouter,
            HybridRagService hybridRagService,
            AuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.encounterRepository = encounterRepository;
        this.labDocumentRepository = labDocumentRepository;
        this.triageRuleEngine = triageRuleEngine;
        this.clinicalSafetyService = clinicalSafetyService;
        this.aiProviderRouter = aiProviderRouter;
        this.hybridRagService = hybridRagService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public EncounterResponse createEncounter(User patient, CreateEncounterRequest req) {
        ClinicalEncounter encounter = new ClinicalEncounter();
        encounter.setPatient(patient);
        encounter.setChiefComplaint(req.chiefComplaint());
        encounter.setSymptomsDetail(req.symptomsDetail());
        encounter.setDurationDays(req.durationDays());
        encounter.setHeartRate(req.heartRate());
        encounter.setSystolicBp(req.systolicBp());
        encounter.setDiastolicBp(req.diastolicBp());
        encounter.setTemperatureC(req.temperatureC());
        encounter.setSpo2(req.spo2());

        var triage = triageRuleEngine.evaluate(encounter);
        encounter.setTriageLevel(triage.level());
        encounter.setTriageReasons(String.join(" | ", triage.reasons()));

        List<BiomarkerResult> recentLabs = loadRecentPatientBiomarkers(patient.getId());
        AiProvider provider = aiProviderRouter.resolve();
        AiProvider.SoapResult soap = provider.generateSoapNote(encounter, recentLabs);

        encounter.setSoapSubjective(soap.subjective());
        encounter.setSoapObjective(soap.objective());
        encounter.setSoapAssessment(soap.assessment());
        encounter.setSoapPlan(soap.plan());
        encounter.setPatientFriendlySummary(soap.patientFriendlySummary());
        encounter.setAiProviderUsed(provider.getProviderName());
        encounter.setStatus(EncounterStatus.READY);

        encounter = encounterRepository.save(encounter);

        String ragText = "Chief Complaint: " + encounter.getChiefComplaint()
                + "\nSymptoms: " + encounter.getSymptomsDetail()
                + "\nTriage: " + encounter.getTriageLevel() + " (" + encounter.getTriageReasons() + ")"
                + "\nSOAP Assessment: " + encounter.getSoapAssessment()
                + "\nSOAP Plan: " + encounter.getSoapPlan();
        hybridRagService.indexContent(
                patient.getId(),
                "ENCOUNTER",
                encounter.getId(),
                "Encounter #" + encounter.getId() + ": " + encounter.getChiefComplaint(),
                ragText
        );

        auditService.log(patient, "ENCOUNTER_CREATED", "ENCOUNTER", String.valueOf(encounter.getId()),
                "Triage=" + encounter.getTriageLevel());
        return toResponse(encounter);
    }

    @Transactional(readOnly = true)
    public List<EncounterResponse> listEncounters(User currentUser) {
        if (currentUser.getRole() == Role.PATIENT) {
            return encounterRepository.findByPatientIdOrderByCreatedAtDesc(currentUser.getId())
                    .stream().map(this::toResponse).toList();
        }
        return encounterRepository.findAllOrderedByTriagePriority()
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public EncounterResponse getEncounter(User currentUser, Long id) {
        ClinicalEncounter encounter = encounterRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Encounter not found: " + id));
        if (currentUser.getRole() == Role.PATIENT && !encounter.getPatient().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("Cannot access another patient's encounter");
        }
        return toResponse(encounter);
    }

    @Transactional
    public EncounterResponse updateSoap(User doctor, Long id, UpdateSoapRequest req) {
        ClinicalEncounter encounter = encounterRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Encounter not found: " + id));
        encounter.setAssignedDoctor(doctor);
        encounter.setSoapSubjective(req.soapSubjective());
        encounter.setSoapObjective(req.soapObjective());
        encounter.setSoapAssessment(req.soapAssessment());
        encounter.setSoapPlan(req.soapPlan());
        encounter.setDoctorNotes(req.doctorNotes());
        encounter.setStatus(req.status() != null ? req.status() : EncounterStatus.REVIEWED);
        encounter = encounterRepository.save(encounter);

        auditService.log(doctor, "SOAP_REVIEWED", "ENCOUNTER", String.valueOf(id),
                "Status=" + encounter.getStatus());
        return toResponse(encounter);
    }

    private List<BiomarkerResult> loadRecentPatientBiomarkers(Long patientId) {
        List<BiomarkerResult> results = new ArrayList<>();
        List<LabDocument> docs = labDocumentRepository.findByPatientIdOrderByCreatedAtDesc(patientId);
        for (LabDocument doc : docs.stream().limit(3).toList()) {
            if (doc.getBiomarkersJson() != null) {
                try {
                    results.addAll(objectMapper.readValue(doc.getBiomarkersJson(), new TypeReference<>() {}));
                } catch (Exception ignored) {}
            }
        }
        return results;
    }

    public EncounterResponse toResponse(ClinicalEncounter e) {
        List<String> reasons = (e.getTriageReasons() == null || e.getTriageReasons().isBlank())
                ? List.of()
                : Arrays.stream(e.getTriageReasons().split("\\|")).map(String::trim).toList();
        List<BiomarkerResult> patientLabs = loadRecentPatientBiomarkers(e.getPatient().getId());
        var safetyAlerts = clinicalSafetyService.evaluate(
                e.getChiefComplaint(), e.getSymptomsDetail(),
                e.getHeartRate(), e.getSystolicBp(), e.getTemperatureC(), e.getSpo2(),
                patientLabs
        );
        return new EncounterResponse(
                e.getId(),
                e.getPatient().getId(),
                e.getPatient().getFullName(),
                e.getPatient().getEmail(),
                e.getAssignedDoctor() != null ? e.getAssignedDoctor().getId() : null,
                e.getAssignedDoctor() != null ? e.getAssignedDoctor().getFullName() : null,
                e.getChiefComplaint(),
                e.getSymptomsDetail(),
                e.getDurationDays(),
                e.getHeartRate(),
                e.getSystolicBp(),
                e.getDiastolicBp(),
                e.getTemperatureC(),
                e.getSpo2(),
                e.getTriageLevel(),
                reasons,
                safetyAlerts,
                e.getStatus(),
                e.getSoapSubjective(),
                e.getSoapObjective(),
                e.getSoapAssessment(),
                e.getSoapPlan(),
                e.getPatientFriendlySummary(),
                e.getDoctorNotes(),
                e.getAiProviderUsed(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
