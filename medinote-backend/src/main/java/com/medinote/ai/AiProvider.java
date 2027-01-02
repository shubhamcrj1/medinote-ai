package com.medinote.ai;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.dto.EncounterDtos.FollowUpQuestion;
import com.medinote.dto.EncounterDtos.PossibleCause;
import com.medinote.dto.EncounterDtos.RecommendedMedication;
import com.medinote.dto.LabDtos.BiomarkerResult;

import java.util.List;
import java.util.Map;

/**
 * Extensible AI Provider SPI.
 * Implement this interface to plug in any LLM (Gemini, OpenAI, Groq, Ollama, vLLM, etc.).
 */
public interface AiProvider {

    record SoapResult(
            String subjective,
            String objective,
            String assessment,
            String plan,
            String patientFriendlySummary
    ) {}

    record ClinicalAssessmentResult(
            int confidenceScore,
            List<PossibleCause> possibleCauses,
            List<FollowUpQuestion> followUpQuestions,
            List<RecommendedMedication> recommendedMeds
    ) {}

    String getProviderName();

    boolean isAvailable();

    SoapResult generateSoapNote(ClinicalEncounter encounter, List<BiomarkerResult> recentLabs);

    default ClinicalAssessmentResult assessClinicalCase(
            ClinicalEncounter encounter,
            List<BiomarkerResult> recentLabs,
            List<String> symptomTags,
            List<String> allergies,
            List<String> existingConditions,
            Map<String, String> followUpAnswers
    ) {
        return new ClinicalAssessmentResult(65, List.of(), List.of(), List.of());
    }

    record ExtractedLabItem(
            String name,
            Double numericValue,
            String displayValue,
            String unit,
            String reportReferenceRange,
            boolean qualitative,
            boolean abnormal
    ) {}

    record ExtractedLabReport(
            String extractedText,
            List<ExtractedLabItem> items
    ) {}

    default ExtractedLabReport extractLabReportFromDocument(
            byte[] bytes, String fileName, String contentType, String extractedText) {
        return new ExtractedLabReport(extractedText != null ? extractedText : "", List.of());
    }

    String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers);

    String answerClinicalQuery(String question, List<String> contextSnippets);

    double[] embed(String text);
}
