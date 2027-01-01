package com.medinote.ai;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AiProviderRouter {

    private final String configuredMode;
    private final GeminiAiProvider geminiAiProvider;
    private final OpenAiCompatibleProvider openAiCompatibleProvider;
    private final MockClinicalAiProvider mockClinicalAiProvider;

    public AiProviderRouter(
            @Value("${medinote.ai.provider:auto}") String configuredMode,
            GeminiAiProvider geminiAiProvider,
            OpenAiCompatibleProvider openAiCompatibleProvider,
            MockClinicalAiProvider mockClinicalAiProvider
    ) {
        this.configuredMode = configuredMode;
        this.geminiAiProvider = geminiAiProvider;
        this.openAiCompatibleProvider = openAiCompatibleProvider;
        this.mockClinicalAiProvider = mockClinicalAiProvider;
    }

    public AiProvider resolve() {
        return switch (configuredMode.toLowerCase()) {
            case "gemini" -> geminiAiProvider.isAvailable() ? geminiAiProvider : mockClinicalAiProvider;
            case "openai-compatible", "groq", "openai" ->
                    openAiCompatibleProvider.isAvailable() ? openAiCompatibleProvider : mockClinicalAiProvider;
            case "mock" -> mockClinicalAiProvider;
            default -> {
                if (geminiAiProvider.isAvailable()) yield geminiAiProvider;
                if (openAiCompatibleProvider.isAvailable()) yield openAiCompatibleProvider;
                yield mockClinicalAiProvider;
            }
        };
    }
}
