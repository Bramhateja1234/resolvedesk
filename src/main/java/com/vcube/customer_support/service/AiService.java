package com.vcube.customer_support.service;

import java.util.Optional;

import com.vcube.customer_support.dto.AiUsageMetricsResponse;

public interface AiService {

    boolean isConfigured();

    String getModelName();

    String sanitizeUntrusted(String input, int maxChars);

    Optional<String> generateText(String feature, String systemPrompt, String untrustedUserPrompt);

    <T> Optional<T> generateJson(String feature, String systemPrompt, String untrustedUserPrompt, Class<T> targetType);

    void recordFallback(String feature, String reason);

    AiUsageMetricsResponse getUsageMetrics();
}
