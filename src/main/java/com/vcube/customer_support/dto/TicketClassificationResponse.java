package com.vcube.customer_support.dto;

import java.util.List;

public class TicketClassificationResponse {

    private final Integer predictedCategoryId;
    private final String predictedCategoryName;
    private final String predictedPriority;
    private final String issueSummary;
    private final String suggestedDepartment;
    private final List<String> keywords;
    private final boolean aiGenerated;
    private final boolean fallbackUsed;

    public TicketClassificationResponse(
            Integer predictedCategoryId,
            String predictedCategoryName,
            String predictedPriority,
            String issueSummary,
            String suggestedDepartment,
            List<String> keywords,
            boolean aiGenerated,
            boolean fallbackUsed) {
        this.predictedCategoryId = predictedCategoryId;
        this.predictedCategoryName = predictedCategoryName;
        this.predictedPriority = predictedPriority;
        this.issueSummary = issueSummary;
        this.suggestedDepartment = suggestedDepartment;
        this.keywords = keywords;
        this.aiGenerated = aiGenerated;
        this.fallbackUsed = fallbackUsed;
    }

    public Integer getPredictedCategoryId() {
        return predictedCategoryId;
    }

    public String getPredictedCategoryName() {
        return predictedCategoryName;
    }

    public String getPredictedPriority() {
        return predictedPriority;
    }

    public String getIssueSummary() {
        return issueSummary;
    }

    public String getSuggestedDepartment() {
        return suggestedDepartment;
    }

    public List<String> getKeywords() {
        return keywords;
    }

    public boolean isAiGenerated() {
        return aiGenerated;
    }

    public boolean isFallbackUsed() {
        return fallbackUsed;
    }
}
