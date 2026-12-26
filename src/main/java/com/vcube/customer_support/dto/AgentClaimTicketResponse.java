package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AgentClaimTicketResponse(
        Long ticketId,
        Long assignmentId,
        Integer assignedAgentId,
        String assignedAgentName,
        String status,
        LocalDateTime assignedAt,
        String message
) {
}
