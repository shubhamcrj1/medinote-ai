package com.medinote.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medinote.ai.AiProvider;
import com.medinote.ai.AiProviderRouter;
import com.medinote.domain.*;
import com.medinote.dto.EncounterDtos.*;
import com.medinote.dto.LabDtos.BiomarkerResult;
import com.medinote.rag.HybridRagService;
import com.medinote.repository.ClinicalEncounterRepository;
import com.medinote.repository.LabDocumentRepository;
import com.medinote.triage.ClinicalSafetyService;
import com.medinote.triage.TriageRuleEngine;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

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

        List<String> symptomTags = req.symptomTags() != null ? req.symptomTags() : List.of();
        List<String> allergies = req.allergies() != null ? req.allergies() : List.of();
        List<String> existingConditions = req.existingConditions() != null ? req.existingConditions() : List.of();
        encounter.setSymptomTagsJson(writeJson(symptomTags));
        encounter.setAllergiesJson(writeJson(allergies));
        encounter.setExistingConditionsJson(writeJson(existingConditions));

        var triage = triageRuleEngine.evaluate(encounter);
        encounter.setTriageLevel(triage.level());
        encounter.setTriageReasons(String.join(" | ", triage.reasons()));

        List<BiomarkerResult> recentLabs = loadRecentPatientBiomarkers(patient.getId());
        AiProvider provider = aiProviderRouter.resolve();
        AiProvider.SoapResult soap = provider.generateSoapNote(encounter, recentLabs);
        AiProvider.ClinicalAssessmentResult assessment = provider.assessClinicalCase(
                encounter, recentLabs, symptomTags, allergies, existingConditions, Map.of());
        List<RecommendedMedication> checkedMeds = clinicalSafetyService.checkMedicationAllergies(
                assessment.recommendedMeds(), allergies, existingConditions);

        encounter.setSoapSubjective(soap.subjective());
        encounter.setSoapObjective(soap.objective());
        encounter.setSoapAssessment(soap.assessment());
        encounter.setSoapPlan(soap.plan());
        encounter.setPatientFriendlySummary(soap.patientFriendlySummary());
        encounter.setAiProviderUsed(provider.getProviderName());
        encounter.setConfidenceScore(assessment.confidenceScore());
        encounter.setPreliminaryCausesJson(writeJson(assessment.possibleCauses()));
        encounter.setFollowUpQuestionsJson(writeJson(assessment.followUpQuestions()));
        encounter.setRecommendedMedsJson(writeJson(checkedMeds));
        encounter.setReviewSlaDeadline(Instant.now().plus(24, ChronoUnit.HOURS));
        encounter.setDoctorApprovalStatus(
                assessment.followUpQuestions() == null || assessment.followUpQuestions().isEmpty()
                        ? "PENDING_DOCTOR_APPROVAL"
                        : "NEEDS_MORE_INFO"
        );
        encounter.setStatus(EncounterStatus.READY);

        encounter = encounterRepository.save(encounter);

        String ragText = "Chief Complaint: " + encounter.getChiefComplaint()
                + "\nSymptoms: " + encounter.getSymptomsDetail()
                + "\nAllergies: " + String.join(", ", allergies)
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
                "Triage=" + encounter.getTriageLevel() + ", Confidence=" + encounter.getConfidenceScore());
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
        EncounterStatus nextStatus = req.status() != null ? req.status() : EncounterStatus.REVIEWED;
        encounter.setStatus(nextStatus);
        if (nextStatus == EncounterStatus.REVIEWED) {
            encounter.setDoctorApprovalStatus("APPROVED");
            encounter.setDoctorApprovedAt(Instant.now());
        }
        encounter = encounterRepository.save(encounter);

        auditService.log(doctor, "SOAP_REVIEWED", "ENCOUNTER", String.valueOf(id),
                "Status=" + encounter.getStatus());
        return toResponse(encounter);
    }

    @Transactional
    public EncounterResponse submitFollowUp(User currentUser, Long id, FollowUpAnswersRequest req) {
        ClinicalEncounter encounter = encounterRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Encounter not found: " + id));
        if (currentUser.getRole() == Role.PATIENT && !encounter.getPatient().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("Cannot update another patient's encounter");
        }
        List<String> symptomTags = readJson(encounter.getSymptomTagsJson(), new TypeReference<>() {}, List.of());
        List<String> allergies = readJson(encounter.getAllergiesJson(), new TypeReference<>() {}, List.of());
        List<String> conditions = readJson(encounter.getExistingConditionsJson(), new TypeReference<>() {}, List.of());
        List<BiomarkerResult> recentLabs = loadRecentPatientBiomarkers(encounter.getPatient().getId());

        AiProvider provider = aiProviderRouter.resolve();
        AiProvider.ClinicalAssessmentResult assessment = provider.assessClinicalCase(
                encounter, recentLabs, symptomTags, allergies, conditions, req.answers());
        List<RecommendedMedication> checkedMeds = clinicalSafetyService.checkMedicationAllergies(
                assessment.recommendedMeds(), allergies, conditions);

        encounter.setFollowUpAnswersJson(writeJson(req.answers()));
        encounter.setConfidenceScore(assessment.confidenceScore());
        encounter.setPreliminaryCausesJson(writeJson(assessment.possibleCauses()));
        encounter.setFollowUpQuestionsJson(writeJson(List.of()));
        encounter.setRecommendedMedsJson(writeJson(checkedMeds));
        encounter.setDoctorApprovalStatus("PENDING_DOCTOR_APPROVAL");
        if (!assessment.possibleCauses().isEmpty()) {
            var topCause = assessment.possibleCauses().get(0);
            encounter.setSoapAssessment(
                    "Refined after follow-up (" + assessment.confidenceScore() + "% confidence): "
                            + topCause.condition() + " — " + topCause.reasoning());
        }
        encounter = encounterRepository.save(encounter);

        hybridRagService.indexContent(
                encounter.getPatient().getId(),
                "ENCOUNTER",
                encounter.getId(),
                "Encounter #" + encounter.getId() + ": " + encounter.getChiefComplaint(),
                "Chief Complaint: " + encounter.getChiefComplaint()
                        + "\nSymptoms: " + encounter.getSymptomsDetail()
                        + "\nFollow-Up Answers: " + req.answers()
                        + "\nSOAP Assessment: " + encounter.getSoapAssessment()
        );

        auditService.log(currentUser, "FOLLOWUP_SUBMITTED", "ENCOUNTER", String.valueOf(id),
                "RefinedConfidence=" + assessment.confidenceScore());
        return toResponse(encounter);
    }

    @Transactional
    public EncounterResponse approveAssessment(User doctor, Long id, DoctorApprovalRequest req) {
        ClinicalEncounter encounter = encounterRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Encounter not found: " + id));
        encounter.setAssignedDoctor(doctor);
        if (req.soapSubjective() != null && !req.soapSubjective().isBlank()) encounter.setSoapSubjective(req.soapSubjective());
        if (req.soapObjective() != null && !req.soapObjective().isBlank()) encounter.setSoapObjective(req.soapObjective());
        if (req.soapAssessment() != null && !req.soapAssessment().isBlank()) encounter.setSoapAssessment(req.soapAssessment());
        if (req.soapPlan() != null && !req.soapPlan().isBlank()) encounter.setSoapPlan(req.soapPlan());
        if (req.doctorNotes() != null) encounter.setDoctorNotes(req.doctorNotes());

        List<String> allergies = readJson(encounter.getAllergiesJson(), new TypeReference<>() {}, List.of());
        List<String> conditions = readJson(encounter.getExistingConditionsJson(), new TypeReference<>() {}, List.of());
        List<RecommendedMedication> baseMeds = req.approvedMeds() != null
                ? req.approvedMeds()
                : readJson(encounter.getRecommendedMedsJson(), new TypeReference<List<RecommendedMedication>>() {}, List.of());
        List<RecommendedMedication> verifiedMeds = clinicalSafetyService.checkMedicationAllergies(baseMeds, allergies, conditions)
                .stream()
                .map(m -> new RecommendedMedication(
                        m.drugName(), m.drugClass(), m.dosage(), m.frequency(),
                        m.duration(), m.indication(), m.allergySafe(), m.allergyConflictNote(), true))
                .toList();

        List<PossibleCause> causes = readJson(encounter.getPreliminaryCausesJson(), new TypeReference<List<PossibleCause>>() {}, List.of())
                .stream()
                .map(c -> new PossibleCause(c.condition(), c.confidencePct(), c.reasoning(), false))
                .toList();

        encounter.setRecommendedMedsJson(writeJson(verifiedMeds));
        encounter.setPreliminaryCausesJson(writeJson(causes));
        encounter.setDoctorApprovalStatus(req.modified() ? "MODIFIED_BY_DOCTOR" : "APPROVED");
        encounter.setDoctorApprovedAt(Instant.now());
        encounter.setStatus(EncounterStatus.REVIEWED);
        encounter = encounterRepository.save(encounter);

        auditService.log(doctor, "ASSESSMENT_APPROVED", "ENCOUNTER", String.valueOf(id),
                "ApprovalStatus=" + encounter.getDoctorApprovalStatus() + ", Meds=" + verifiedMeds.size());
        return toResponse(encounter);
    }

    private List<BiomarkerResult> loadRecentPatientBiomarkers(Long patientId) {
        Map<String, BiomarkerResult> latestByName = new java.util.LinkedHashMap<>();
        List<LabDocument> docs = labDocumentRepository.findByPatientIdOrderByCreatedAtDesc(patientId);
        for (LabDocument doc : docs) {
            if (doc.getBiomarkersJson() != null) {
                try {
                    List<BiomarkerResult> parsed = objectMapper.readValue(doc.getBiomarkersJson(), new TypeReference<>() {});
                    for (BiomarkerResult b : parsed) {
                        latestByName.putIfAbsent(b.name(), b);
                    }
                } catch (Exception ignored) {}
            }
        }
        return new ArrayList<>(latestByName.values());
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "[]";
        }
    }

    private <T> T readJson(String raw, TypeReference<T> ref, T fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            return objectMapper.readValue(raw, ref);
        } catch (Exception e) {
            return fallback;
        }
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
                readJson(e.getSymptomTagsJson(), new TypeReference<>() {}, List.of()),
                readJson(e.getAllergiesJson(), new TypeReference<>() {}, List.of()),
                readJson(e.getExistingConditionsJson(), new TypeReference<>() {}, List.of()),
                e.getConfidenceScore(),
                e.getDoctorApprovalStatus(),
                e.getReviewSlaDeadline(),
                e.getDoctorApprovedAt(),
                readJson(e.getPreliminaryCausesJson(), new TypeReference<>() {}, List.of()),
                readJson(e.getFollowUpQuestionsJson(), new TypeReference<>() {}, List.of()),
                readJson(e.getFollowUpAnswersJson(), new TypeReference<>() {}, Map.of()),
                readJson(e.getRecommendedMedsJson(), new TypeReference<>() {}, List.of()),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
