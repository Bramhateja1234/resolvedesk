package com.vcube.customer_support.dto;

import java.util.Map;

public class AiUsageMetricsResponse {

    private final boolean configured;
    private final String model;
    private final long totalCalls;
    private final long successfulCalls;
    private final long failedCalls;
    private final long fallbackCalls;
    private final long promptTokens;
    private final long completionTokens;
    private final long totalTokens;
    private final Map<String, Long> callsByFeature;

    public AiUsageMetricsResponse(
            boolean configured,
            String model,
            long totalCalls,
            long successfulCalls,
            long failedCalls,
            long fallbackCalls,
            long promptTokens,
            long completionTokens,
            long totalTokens,
            Map<String, Long> callsByFeature) {
        this.configured = configured;
        this.model = model;
        this.totalCalls = totalCalls;
        this.successfulCalls = successfulCalls;
        this.failedCalls = failedCalls;
        this.fallbackCalls = fallbackCalls;
        this.promptTokens = promptTokens;
        this.completionTokens = completionTokens;
        this.totalTokens = totalTokens;
        this.callsByFeature = callsByFeature;
    }

    public boolean isConfigured() {
        return configured;
    }

    public String getModel() {
        return model;
    }

    public long getTotalCalls() {
        return totalCalls;
    }

    public long getSuccessfulCalls() {
        return successfulCalls;
    }

    public long getFailedCalls() {
        return failedCalls;
    }

    public long getFallbackCalls() {
        return fallbackCalls;
    }

    public long getPromptTokens() {
        return promptTokens;
    }

    public long getCompletionTokens() {
        return completionTokens;
    }

    public long getTotalTokens() {
        return totalTokens;
    }

    public Map<String, Long> getCallsByFeature() {
        return callsByFeature;
    }
}
