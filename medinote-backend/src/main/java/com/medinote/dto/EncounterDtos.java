package com.medinote.dto;

import com.medinote.domain.EncounterStatus;
import com.medinote.domain.TriageLevel;
import com.medinote.triage.ClinicalSafetyService.SafetyAlert;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public class EncounterDtos {
    public record PossibleCause(
            String condition,
            int confidencePct,
            String reasoning,
            boolean unverified
    ) {}

    public record FollowUpQuestion(
            String id,
            String question,
            List<String> options
    ) {}

    public record RecommendedMedication(
            String drugName,
            String drugClass,
            String dosage,
            String frequency,
            String duration,
            String indication,
            boolean allergySafe,
            String allergyConflictNote,
            boolean approvedByDoctor
    ) {}

    public record CreateEncounterRequest(
            @NotBlank @Size(max = 500) String chiefComplaint,
            @NotBlank @Size(max = 5000) String symptomsDetail,
            @Min(0) @Max(3650) Integer durationDays,
            @Min(20) @Max(260) Integer heartRate,
            @Min(50) @Max(260) Integer systolicBp,
            @Min(30) @Max(160) Integer diastolicBp,
            @Min(30) @Max(45) Double temperatureC,
            @Min(50) @Max(100) Integer spo2,
            List<String> symptomTags,
            List<String> allergies,
            List<String> existingConditions
    ) {
        public CreateEncounterRequest(
                String chiefComplaint, String symptomsDetail, Integer durationDays,
                Integer heartRate, Integer systolicBp, Integer diastolicBp,
                Double temperatureC, Integer spo2
        ) {
            this(chiefComplaint, symptomsDetail, durationDays, heartRate, systolicBp, diastolicBp, temperatureC, spo2,
                    List.of(), List.of(), List.of());
        }
    }

    public record FollowUpAnswersRequest(
            @NotEmpty Map<String, String> answers
    ) {}

    public record UpdateSoapRequest(
            @NotBlank String soapSubjective,
            @NotBlank String soapObjective,
            @NotBlank String soapAssessment,
            @NotBlank String soapPlan,
            String doctorNotes,
            EncounterStatus status
    ) {}

    public record DoctorApprovalRequest(
            String soapSubjective,
            String soapObjective,
            String soapAssessment,
            String soapPlan,
            String doctorNotes,
            List<RecommendedMedication> approvedMeds,
            boolean modified
    ) {}

    public record EncounterResponse(
            Long id,
            Long patientId,
            String patientName,
            String patientEmail,
            Long assignedDoctorId,
            String assignedDoctorName,
            String chiefComplaint,
            String symptomsDetail,
            Integer durationDays,
            Integer heartRate,
            Integer systolicBp,
            Integer diastolicBp,
            Double temperatureC,
            Integer spo2,
            TriageLevel triageLevel,
            List<String> triageReasons,
            List<SafetyAlert> safetyAlerts,
            EncounterStatus status,
            String soapSubjective,
            String soapObjective,
            String soapAssessment,
            String soapPlan,
            String patientFriendlySummary,
            String doctorNotes,
            String aiProviderUsed,
            List<String> symptomTags,
            List<String> allergies,
            List<String> existingConditions,
            Integer confidenceScore,
            String doctorApprovalStatus,
            Instant reviewSlaDeadline,
            Instant doctorApprovedAt,
            List<PossibleCause> preliminaryCauses,
            List<FollowUpQuestion> followUpQuestions,
            Map<String, String> followUpAnswers,
            List<RecommendedMedication> recommendedMeds,
            Long version,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
