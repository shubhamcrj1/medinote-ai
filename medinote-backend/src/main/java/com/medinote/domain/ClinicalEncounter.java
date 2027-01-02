package com.medinote.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "clinical_encounters")
public class ClinicalEncounter {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private User patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_doctor_id")
    private User assignedDoctor;

    @Column(name = "chief_complaint", nullable = false, length = 500)
    private String chiefComplaint;

    @Column(name = "symptoms_detail", nullable = false, columnDefinition = "TEXT")
    private String symptomsDetail;

    @Column(name = "duration_days")
    private Integer durationDays;

    @Column(name = "heart_rate")
    private Integer heartRate;

    @Column(name = "systolic_bp")
    private Integer systolicBp;

    @Column(name = "diastolic_bp")
    private Integer diastolicBp;

    @Column(name = "temperature_c")
    private Double temperatureC;

    @Column(name = "spo2")
    private Integer spo2;

    @Enumerated(EnumType.STRING)
    @Column(name = "triage_level", nullable = false, length = 20)
    private TriageLevel triageLevel = TriageLevel.LOW;

    @Column(name = "triage_reasons", columnDefinition = "TEXT")
    private String triageReasons;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EncounterStatus status = EncounterStatus.SUBMITTED;

    @Column(name = "soap_subjective", columnDefinition = "TEXT")
    private String soapSubjective;

    @Column(name = "soap_objective", columnDefinition = "TEXT")
    private String soapObjective;

    @Column(name = "soap_assessment", columnDefinition = "TEXT")
    private String soapAssessment;

    @Column(name = "soap_plan", columnDefinition = "TEXT")
    private String soapPlan;

    @Column(name = "patient_friendly_summary", columnDefinition = "TEXT")
    private String patientFriendlySummary;

    @Column(name = "doctor_notes", columnDefinition = "TEXT")
    private String doctorNotes;

    @Column(name = "ai_provider_used", length = 60)
    private String aiProviderUsed;

    @Column(name = "allergies_json", columnDefinition = "TEXT")
    private String allergiesJson;

    @Column(name = "existing_conditions_json", columnDefinition = "TEXT")
    private String existingConditionsJson;

    @Column(name = "symptom_tags_json", columnDefinition = "TEXT")
    private String symptomTagsJson;

    @Column(name = "follow_up_answers_json", columnDefinition = "TEXT")
    private String followUpAnswersJson;

    @Column(name = "preliminary_causes_json", columnDefinition = "TEXT")
    private String preliminaryCausesJson;

    @Column(name = "follow_up_questions_json", columnDefinition = "TEXT")
    private String followUpQuestionsJson;

    @Column(name = "recommended_meds_json", columnDefinition = "TEXT")
    private String recommendedMedsJson;

    @Column(name = "confidence_score")
    private Integer confidenceScore;

    @Column(name = "doctor_approval_status", length = 40)
    private String doctorApprovalStatus;

    @Column(name = "doctor_approved_at")
    private Instant doctorApprovedAt;

    @Column(name = "review_sla_deadline")
    private Instant reviewSlaDeadline;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public User getPatient() { return patient; }
    public void setPatient(User patient) { this.patient = patient; }
    public User getAssignedDoctor() { return assignedDoctor; }
    public void setAssignedDoctor(User assignedDoctor) { this.assignedDoctor = assignedDoctor; }
    public String getChiefComplaint() { return chiefComplaint; }
    public void setChiefComplaint(String chiefComplaint) { this.chiefComplaint = chiefComplaint; }
    public String getSymptomsDetail() { return symptomsDetail; }
    public void setSymptomsDetail(String symptomsDetail) { this.symptomsDetail = symptomsDetail; }
    public Integer getDurationDays() { return durationDays; }
    public void setDurationDays(Integer durationDays) { this.durationDays = durationDays; }
    public Integer getHeartRate() { return heartRate; }
    public void setHeartRate(Integer heartRate) { this.heartRate = heartRate; }
    public Integer getSystolicBp() { return systolicBp; }
    public void setSystolicBp(Integer systolicBp) { this.systolicBp = systolicBp; }
    public Integer getDiastolicBp() { return diastolicBp; }
    public void setDiastolicBp(Integer diastolicBp) { this.diastolicBp = diastolicBp; }
    public Double getTemperatureC() { return temperatureC; }
    public void setTemperatureC(Double temperatureC) { this.temperatureC = temperatureC; }
    public Integer getSpo2() { return spo2; }
    public void setSpo2(Integer spo2) { this.spo2 = spo2; }
    public TriageLevel getTriageLevel() { return triageLevel; }
    public void setTriageLevel(TriageLevel triageLevel) { this.triageLevel = triageLevel; }
    public String getTriageReasons() { return triageReasons; }
    public void setTriageReasons(String triageReasons) { this.triageReasons = triageReasons; }
    public EncounterStatus getStatus() { return status; }
    public void setStatus(EncounterStatus status) { this.status = status; }
    public String getSoapSubjective() { return soapSubjective; }
    public void setSoapSubjective(String soapSubjective) { this.soapSubjective = soapSubjective; }
    public String getSoapObjective() { return soapObjective; }
    public void setSoapObjective(String soapObjective) { this.soapObjective = soapObjective; }
    public String getSoapAssessment() { return soapAssessment; }
    public void setSoapAssessment(String soapAssessment) { this.soapAssessment = soapAssessment; }
    public String getSoapPlan() { return soapPlan; }
    public void setSoapPlan(String soapPlan) { this.soapPlan = soapPlan; }
    public String getPatientFriendlySummary() { return patientFriendlySummary; }
    public void setPatientFriendlySummary(String patientFriendlySummary) { this.patientFriendlySummary = patientFriendlySummary; }
    public String getDoctorNotes() { return doctorNotes; }
    public void setDoctorNotes(String doctorNotes) { this.doctorNotes = doctorNotes; }
    public String getAiProviderUsed() { return aiProviderUsed; }
    public void setAiProviderUsed(String aiProviderUsed) { this.aiProviderUsed = aiProviderUsed; }
    public String getAllergiesJson() { return allergiesJson; }
    public void setAllergiesJson(String allergiesJson) { this.allergiesJson = allergiesJson; }
    public String getExistingConditionsJson() { return existingConditionsJson; }
    public void setExistingConditionsJson(String existingConditionsJson) { this.existingConditionsJson = existingConditionsJson; }
    public String getSymptomTagsJson() { return symptomTagsJson; }
    public void setSymptomTagsJson(String symptomTagsJson) { this.symptomTagsJson = symptomTagsJson; }
    public String getFollowUpAnswersJson() { return followUpAnswersJson; }
    public void setFollowUpAnswersJson(String followUpAnswersJson) { this.followUpAnswersJson = followUpAnswersJson; }
    public String getPreliminaryCausesJson() { return preliminaryCausesJson; }
    public void setPreliminaryCausesJson(String preliminaryCausesJson) { this.preliminaryCausesJson = preliminaryCausesJson; }
    public String getFollowUpQuestionsJson() { return followUpQuestionsJson; }
    public void setFollowUpQuestionsJson(String followUpQuestionsJson) { this.followUpQuestionsJson = followUpQuestionsJson; }
    public String getRecommendedMedsJson() { return recommendedMedsJson; }
    public void setRecommendedMedsJson(String recommendedMedsJson) { this.recommendedMedsJson = recommendedMedsJson; }
    public Integer getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(Integer confidenceScore) { this.confidenceScore = confidenceScore; }
    public String getDoctorApprovalStatus() { return doctorApprovalStatus; }
    public void setDoctorApprovalStatus(String doctorApprovalStatus) { this.doctorApprovalStatus = doctorApprovalStatus; }
    public Instant getDoctorApprovedAt() { return doctorApprovedAt; }
    public void setDoctorApprovedAt(Instant doctorApprovedAt) { this.doctorApprovedAt = doctorApprovedAt; }
    public Instant getReviewSlaDeadline() { return reviewSlaDeadline; }
    public void setReviewSlaDeadline(Instant reviewSlaDeadline) { this.reviewSlaDeadline = reviewSlaDeadline; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
