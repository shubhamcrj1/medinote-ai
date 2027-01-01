package com.medinote.ai;

import com.medinote.domain.ClinicalEncounter;
import com.medinote.dto.LabDtos.BiomarkerResult;

import java.util.List;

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

    String getProviderName();

    boolean isAvailable();

    SoapResult generateSoapNote(ClinicalEncounter encounter, List<BiomarkerResult> recentLabs);

    String summarizeLabReport(String rawText, List<BiomarkerResult> biomarkers);

    String answerClinicalQuery(String question, List<String> contextSnippets);

    double[] embed(String text);
}
