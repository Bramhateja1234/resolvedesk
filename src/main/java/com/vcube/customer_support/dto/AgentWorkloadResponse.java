package com.vcube.customer_support.dto;

public class AgentWorkloadResponse {

    private final Integer agentId;
    private final String agentName;
    private final String agentEmail;
    private final boolean active;
    private final long assignedCount;
    private final long openCount;
    private final long inProgressCount;
    private final long resolvedCount;
    private final long closedCount;
    private final Double averageRating;

    public AgentWorkloadResponse(
            Integer agentId,
            String agentName,
            String agentEmail,
            boolean active,
            long assignedCount,
            long openCount,
            long inProgressCount,
            long resolvedCount,
            long closedCount,
            Double averageRating) {
        this.agentId = agentId;
        this.agentName = agentName;
        this.agentEmail = agentEmail;
        this.active = active;
        this.assignedCount = assignedCount;
        this.openCount = openCount;
        this.inProgressCount = inProgressCount;
        this.resolvedCount = resolvedCount;
        this.closedCount = closedCount;
        this.averageRating = averageRating;
    }

    public Integer getAgentId() {
        return agentId;
    }

    public String getAgentName() {
        return agentName;
    }

    public String getAgentEmail() {
        return agentEmail;
    }

    public boolean isActive() {
        return active;
    }

    public long getAssignedCount() {
        return assignedCount;
    }

    public long getOpenCount() {
        return openCount;
    }

    public long getInProgressCount() {
        return inProgressCount;
    }

    public long getResolvedCount() {
        return resolvedCount;
    }

    public long getClosedCount() {
        return closedCount;
    }

    public Double getAverageRating() {
        return averageRating;
    }
}
