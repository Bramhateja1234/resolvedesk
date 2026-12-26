package com.vcube.customer_support.dto;

import java.util.List;

public class SuggestedResponseDto {

    private final Long ticketId;
    private final String suggestedReply;
    private final List<String> troubleshootingSteps;
    private final String possibleResolution;
    private final List<KnowledgeArticleResponse> relevantArticles;
    private final boolean aiGenerated;
    private final boolean fallbackUsed;

    public SuggestedResponseDto(
            Long ticketId,
            String suggestedReply,
            List<String> troubleshootingSteps,
            String possibleResolution,
            List<KnowledgeArticleResponse> relevantArticles,
            boolean aiGenerated,
            boolean fallbackUsed) {
        this.ticketId = ticketId;
        this.suggestedReply = suggestedReply;
        this.troubleshootingSteps = troubleshootingSteps;
        this.possibleResolution = possibleResolution;
        this.relevantArticles = relevantArticles;
        this.aiGenerated = aiGenerated;
        this.fallbackUsed = fallbackUsed;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public String getSuggestedReply() {
        return suggestedReply;
    }

    public List<String> getTroubleshootingSteps() {
        return troubleshootingSteps;
    }

    public String getPossibleResolution() {
        return possibleResolution;
    }

    public List<KnowledgeArticleResponse> getRelevantArticles() {
        return relevantArticles;
    }

    public boolean isAiGenerated() {
        return aiGenerated;
    }

    public boolean isFallbackUsed() {
        return fallbackUsed;
    }
}
