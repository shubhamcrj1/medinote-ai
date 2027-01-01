package com.medinote.dto;

import com.medinote.domain.EncounterStatus;
import com.medinote.domain.TriageLevel;
import com.medinote.triage.ClinicalSafetyService.SafetyAlert;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public class EncounterDtos {
    public record CreateEncounterRequest(
            @NotBlank @Size(max = 500) String chiefComplaint,
            @NotBlank @Size(max = 5000) String symptomsDetail,
            @Min(0) @Max(3650) Integer durationDays,
            @Min(20) @Max(260) Integer heartRate,
            @Min(50) @Max(260) Integer systolicBp,
            @Min(30) @Max(160) Integer diastolicBp,
            @Min(30) @Max(45) Double temperatureC,
            @Min(50) @Max(100) Integer spo2
    ) {}

    public record UpdateSoapRequest(
            @NotBlank String soapSubjective,
            @NotBlank String soapObjective,
            @NotBlank String soapAssessment,
            @NotBlank String soapPlan,
            String doctorNotes,
            EncounterStatus status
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
            Long version,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
