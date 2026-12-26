package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public class AiInsightsResponse {

    private final boolean insufficientData;
    private final String message;
    private final long totalTicketsAnalyzed;
    private final Map<String, Long> categoryDistribution;
    private final Map<String, Long> sentimentDistribution;
    private final List<String> commonProblems;
    private final List<String> emergingTrends;
    private final List<String> commonResolutions;
    private final List<String> suggestedKbTopics;
    private final List<String> repeatedComplaints;
    private final boolean aiGenerated;
    private final boolean fallbackUsed;
    private final LocalDateTime generatedAt;

    public AiInsightsResponse(
            boolean insufficientData,
            String message,
            long totalTicketsAnalyzed,
            Map<String, Long> categoryDistribution,
            Map<String, Long> sentimentDistribution,
            List<String> commonProblems,
            List<String> emergingTrends,
            List<String> commonResolutions,
            List<String> suggestedKbTopics,
            List<String> repeatedComplaints,
            boolean aiGenerated,
            boolean fallbackUsed,
            LocalDateTime generatedAt) {
        this.insufficientData = insufficientData;
        this.message = message;
        this.totalTicketsAnalyzed = totalTicketsAnalyzed;
        this.categoryDistribution = categoryDistribution;
        this.sentimentDistribution = sentimentDistribution;
        this.commonProblems = commonProblems;
        this.emergingTrends = emergingTrends;
        this.commonResolutions = commonResolutions;
        this.suggestedKbTopics = suggestedKbTopics;
        this.repeatedComplaints = repeatedComplaints;
        this.aiGenerated = aiGenerated;
        this.fallbackUsed = fallbackUsed;
        this.generatedAt = generatedAt;
    }

    public boolean isInsufficientData() {
        return insufficientData;
    }

    public String getMessage() {
        return message;
    }

    public long getTotalTicketsAnalyzed() {
        return totalTicketsAnalyzed;
    }

    public Map<String, Long> getCategoryDistribution() {
        return categoryDistribution;
    }

    public Map<String, Long> getSentimentDistribution() {
        return sentimentDistribution;
    }

    public List<String> getCommonProblems() {
        return commonProblems;
    }

    public List<String> getEmergingTrends() {
        return emergingTrends;
    }

    public List<String> getCommonResolutions() {
        return commonResolutions;
    }

    public List<String> getSuggestedKbTopics() {
        return suggestedKbTopics;
    }

    public List<String> getRepeatedComplaints() {
        return repeatedComplaints;
    }

    public boolean isAiGenerated() {
        return aiGenerated;
    }

    public boolean isFallbackUsed() {
        return fallbackUsed;
    }

    public LocalDateTime getGeneratedAt() {
        return generatedAt;
    }
}
