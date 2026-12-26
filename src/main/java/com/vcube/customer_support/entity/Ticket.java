package com.vcube.customer_support.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "tickets")
public class Ticket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long ticketId;

    @ManyToOne
    @JoinColumn(name = "user_id", nullable = false)
    private User customer;

    @ManyToOne
    @JoinColumn(name = "category_id")
    private Category category;

    @ManyToOne
    @JoinColumn(name = "assigned_agent_id")
    private User assignedAgent;

    private String subject;

    @Column(columnDefinition = "TEXT")
    private String description;

    private String priority;

    private String sentiment;

    private LocalDateTime sentimentAnalyzedAt;

    private Integer predictedCategoryId;

    private String predictedCategoryName;

    private String predictedPriority;

    @Column(columnDefinition = "TEXT")
    private String aiIssueSummary;

    private String suggestedDepartment;

    private String aiKeywords;

    private String status;

    @Column(columnDefinition = "TEXT")
    private String suggestedResolution;

    @Column(columnDefinition = "TEXT")
    private String aiSummaryJson;

    private LocalDateTime summaryGeneratedAt;

    private Integer summaryCommentCount;

    private Integer feedbackRating;

    @Column(columnDefinition = "TEXT")
    private String feedbackComment;

    private LocalDateTime resolvedAt;

    private LocalDateTime closedAt;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    @Version
    private Long version;

    @PrePersist
    public void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    public void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public Long getTicketId() {
        return ticketId;
    }

    public void setTicketId(Long ticketId) {
        this.ticketId = ticketId;
    }

    public User getCustomer() {
        return customer;
    }

    public void setCustomer(User customer) {
        this.customer = customer;
    }

    public Category getCategory() {
        return category;
    }

    public void setCategory(Category category) {
        this.category = category;
    }

    public String getSubject() {
        return subject;
    }

    public void setSubject(String subject) {
        this.subject = subject;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public String getSentiment() {
        return sentiment;
    }

    public void setSentiment(String sentiment) {
        this.sentiment = sentiment;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getSuggestedResolution() {
        return suggestedResolution;
    }

    public void setSuggestedResolution(String suggestedResolution) {
        this.suggestedResolution = suggestedResolution;
    }

    public User getAssignedAgent() {
        return assignedAgent;
    }

    public void setAssignedAgent(User assignedAgent) {
        this.assignedAgent = assignedAgent;
    }

    public Integer getFeedbackRating() {
        return feedbackRating;
    }

    public void setFeedbackRating(Integer feedbackRating) {
        this.feedbackRating = feedbackRating;
    }

    public String getFeedbackComment() {
        return feedbackComment;
    }

    public void setFeedbackComment(String feedbackComment) {
        this.feedbackComment = feedbackComment;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public void setResolvedAt(LocalDateTime resolvedAt) {
        this.resolvedAt = resolvedAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
    }

    public void setClosedAt(LocalDateTime closedAt) {
        this.closedAt = closedAt;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Long getVersion() {
        return version;
    }

    public LocalDateTime getSentimentAnalyzedAt() {
        return sentimentAnalyzedAt;
    }

    public void setSentimentAnalyzedAt(LocalDateTime sentimentAnalyzedAt) {
        this.sentimentAnalyzedAt = sentimentAnalyzedAt;
    }

    public Integer getPredictedCategoryId() {
        return predictedCategoryId;
    }

    public void setPredictedCategoryId(Integer predictedCategoryId) {
        this.predictedCategoryId = predictedCategoryId;
    }

    public String getPredictedCategoryName() {
        return predictedCategoryName;
    }

    public void setPredictedCategoryName(String predictedCategoryName) {
        this.predictedCategoryName = predictedCategoryName;
    }

    public String getPredictedPriority() {
        return predictedPriority;
    }

    public void setPredictedPriority(String predictedPriority) {
        this.predictedPriority = predictedPriority;
    }

    public String getAiIssueSummary() {
        return aiIssueSummary;
    }

    public void setAiIssueSummary(String aiIssueSummary) {
        this.aiIssueSummary = aiIssueSummary;
    }

    public String getSuggestedDepartment() {
        return suggestedDepartment;
    }

    public void setSuggestedDepartment(String suggestedDepartment) {
        this.suggestedDepartment = suggestedDepartment;
    }

    public String getAiKeywords() {
        return aiKeywords;
    }

    public void setAiKeywords(String aiKeywords) {
        this.aiKeywords = aiKeywords;
    }

    public String getAiSummaryJson() {
        return aiSummaryJson;
    }

    public void setAiSummaryJson(String aiSummaryJson) {
        this.aiSummaryJson = aiSummaryJson;
    }

    public LocalDateTime getSummaryGeneratedAt() {
        return summaryGeneratedAt;
    }

    public void setSummaryGeneratedAt(LocalDateTime summaryGeneratedAt) {
        this.summaryGeneratedAt = summaryGeneratedAt;
    }

    public Integer getSummaryCommentCount() {
        return summaryCommentCount;
    }

    public void setSummaryCommentCount(Integer summaryCommentCount) {
        this.summaryCommentCount = summaryCommentCount;
    }
}