package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class TicketResponse {

    private final Long ticketId;
    private final Integer customerId;
    private final String customerName;
    private final String customerEmail;
    private final Integer categoryId;
    private final String categoryName;
    private final Integer assignedAgentId;
    private final String assignedAgentName;
    private final String subject;
    private final String description;
    private final String priority;
    private final String status;
    private final Integer feedbackRating;
    private final String feedbackComment;
    private final LocalDateTime createdAt;
    private final LocalDateTime updatedAt;
    private final LocalDateTime resolvedAt;
    private final LocalDateTime closedAt;
    private final Integer predictedCategoryId;
    private final String predictedCategoryName;
    private final String predictedPriority;
    private final String aiIssueSummary;
    private final String suggestedDepartment;
    private final String aiKeywords;
    private final String sentiment;
    private final LocalDateTime sentimentAnalyzedAt;
    private final LocalDateTime summaryGeneratedAt;

    public TicketResponse(
            Long ticketId,
            Integer customerId,
            Integer categoryId,
            String subject,
            String description,
            String priority,
            String status) {
        this(
                ticketId,
                customerId,
                null,
                null,
                categoryId,
                null,
                null,
                null,
                subject,
                description,
                priority,
                status,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );
    }

    public TicketResponse(
            Long ticketId,
            Integer customerId,
            String customerName,
            String customerEmail,
            Integer categoryId,
            String categoryName,
            Integer assignedAgentId,
            String assignedAgentName,
            String subject,
            String description,
            String priority,
            String status,
            Integer feedbackRating,
            String feedbackComment,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            LocalDateTime resolvedAt,
            LocalDateTime closedAt,
            Integer predictedCategoryId,
            String predictedCategoryName,
            String predictedPriority,
            String aiIssueSummary,
            String suggestedDepartment,
            String aiKeywords,
            String sentiment,
            LocalDateTime sentimentAnalyzedAt,
            LocalDateTime summaryGeneratedAt) {
        this.ticketId = ticketId;
        this.customerId = customerId;
        this.customerName = customerName;
        this.customerEmail = customerEmail;
        this.categoryId = categoryId;
        this.categoryName = categoryName;
        this.assignedAgentId = assignedAgentId;
        this.assignedAgentName = assignedAgentName;
        this.subject = subject;
        this.description = description;
        this.priority = priority;
        this.status = status;
        this.feedbackRating = feedbackRating;
        this.feedbackComment = feedbackComment;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.resolvedAt = resolvedAt;
        this.closedAt = closedAt;
        this.predictedCategoryId = predictedCategoryId;
        this.predictedCategoryName = predictedCategoryName;
        this.predictedPriority = predictedPriority;
        this.aiIssueSummary = aiIssueSummary;
        this.suggestedDepartment = suggestedDepartment;
        this.aiKeywords = aiKeywords;
        this.sentiment = sentiment;
        this.sentimentAnalyzedAt = sentimentAnalyzedAt;
        this.summaryGeneratedAt = summaryGeneratedAt;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public Integer getCustomerId() {
        return customerId;
    }

    public String getCustomerName() {
        return customerName;
    }

    public String getCustomerEmail() {
        return customerEmail;
    }

    public Integer getCategoryId() {
        return categoryId;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public Integer getAssignedAgentId() {
        return assignedAgentId;
    }

    public String getAssignedAgentName() {
        return assignedAgentName;
    }

    public String getSubject() {
        return subject;
    }

    public String getDescription() {
        return description;
    }

    public String getPriority() {
        return priority;
    }

    public String getStatus() {
        return status;
    }

    public Integer getFeedbackRating() {
        return feedbackRating;
    }

    public String getFeedbackComment() {
        return feedbackComment;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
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

    public String getAiIssueSummary() {
        return aiIssueSummary;
    }

    public String getSuggestedDepartment() {
        return suggestedDepartment;
    }

    public String getAiKeywords() {
        return aiKeywords;
    }

    public String getSentiment() {
        return sentiment;
    }

    public LocalDateTime getSentimentAnalyzedAt() {
        return sentimentAnalyzedAt;
    }

    public LocalDateTime getSummaryGeneratedAt() {
        return summaryGeneratedAt;
    }
}
