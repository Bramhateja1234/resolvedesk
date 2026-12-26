package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

public class TicketSummaryResponse {

    private Long ticketId;
    private String mainProblem;
    private List<String> troubleshootingSteps;
    private List<String> actionsTaken;
    private String currentStatus;
    private List<String> pendingActions;
    private String suggestedNextStep;
    private boolean aiGenerated;
    private boolean fallbackUsed;
    private boolean cached;
    private LocalDateTime generatedAt;

    public TicketSummaryResponse() {
    }

    public TicketSummaryResponse(
            Long ticketId,
            String mainProblem,
            List<String> troubleshootingSteps,
            List<String> actionsTaken,
            String currentStatus,
            List<String> pendingActions,
            String suggestedNextStep,
            boolean aiGenerated,
            boolean fallbackUsed,
            boolean cached,
            LocalDateTime generatedAt) {
        this.ticketId = ticketId;
        this.mainProblem = mainProblem;
        this.troubleshootingSteps = troubleshootingSteps;
        this.actionsTaken = actionsTaken;
        this.currentStatus = currentStatus;
        this.pendingActions = pendingActions;
        this.suggestedNextStep = suggestedNextStep;
        this.aiGenerated = aiGenerated;
        this.fallbackUsed = fallbackUsed;
        this.cached = cached;
        this.generatedAt = generatedAt;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public void setTicketId(Long ticketId) {
        this.ticketId = ticketId;
    }

    public String getMainProblem() {
        return mainProblem;
    }

    public void setMainProblem(String mainProblem) {
        this.mainProblem = mainProblem;
    }

    public List<String> getTroubleshootingSteps() {
        return troubleshootingSteps;
    }

    public void setTroubleshootingSteps(List<String> troubleshootingSteps) {
        this.troubleshootingSteps = troubleshootingSteps;
    }

    public List<String> getActionsTaken() {
        return actionsTaken;
    }

    public void setActionsTaken(List<String> actionsTaken) {
        this.actionsTaken = actionsTaken;
    }

    public String getCurrentStatus() {
        return currentStatus;
    }

    public void setCurrentStatus(String currentStatus) {
        this.currentStatus = currentStatus;
    }

    public List<String> getPendingActions() {
        return pendingActions;
    }

    public void setPendingActions(List<String> pendingActions) {
        this.pendingActions = pendingActions;
    }

    public String getSuggestedNextStep() {
        return suggestedNextStep;
    }

    public void setSuggestedNextStep(String suggestedNextStep) {
        this.suggestedNextStep = suggestedNextStep;
    }

    public boolean isAiGenerated() {
        return aiGenerated;
    }

    public void setAiGenerated(boolean aiGenerated) {
        this.aiGenerated = aiGenerated;
    }

    public boolean isFallbackUsed() {
        return fallbackUsed;
    }

    public void setFallbackUsed(boolean fallbackUsed) {
        this.fallbackUsed = fallbackUsed;
    }

    public boolean isCached() {
        return cached;
    }

    public void setCached(boolean cached) {
        this.cached = cached;
    }

    public LocalDateTime getGeneratedAt() {
        return generatedAt;
    }

    public void setGeneratedAt(LocalDateTime generatedAt) {
        this.generatedAt = generatedAt;
    }
}
