package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class AssignmentResponse {

    private final Long assignmentId;
    private final Long ticketId;
    private final String ticketSubject;
    private final String ticketStatus;
    private final Integer agentId;
    private final String agentName;
    private final Integer assignedById;
    private final String assignedByName;
    private final LocalDateTime assignedAt;
    private final String assignmentStatus;

    public AssignmentResponse(
            Long assignmentId,
            Long ticketId,
            String ticketSubject,
            String ticketStatus,
            Integer agentId,
            String agentName,
            Integer assignedById,
            String assignedByName,
            LocalDateTime assignedAt,
            String assignmentStatus) {
        this.assignmentId = assignmentId;
        this.ticketId = ticketId;
        this.ticketSubject = ticketSubject;
        this.ticketStatus = ticketStatus;
        this.agentId = agentId;
        this.agentName = agentName;
        this.assignedById = assignedById;
        this.assignedByName = assignedByName;
        this.assignedAt = assignedAt;
        this.assignmentStatus = assignmentStatus;
    }

    public Long getAssignmentId() {
        return assignmentId;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public String getTicketSubject() {
        return ticketSubject;
    }

    public String getTicketStatus() {
        return ticketStatus;
    }

    public Integer getAgentId() {
        return agentId;
    }

    public String getAgentName() {
        return agentName;
    }

    public Integer getAssignedById() {
        return assignedById;
    }

    public String getAssignedByName() {
        return assignedByName;
    }

    public LocalDateTime getAssignedAt() {
        return assignedAt;
    }

    public String getAssignmentStatus() {
        return assignmentStatus;
    }
}
