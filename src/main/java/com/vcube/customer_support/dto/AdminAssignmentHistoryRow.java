package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AdminAssignmentHistoryRow(
        Long assignmentId,
        Long ticketId,
        String ticketSubject,
        String ticketStatus,
        String ticketPriority,
        String categoryName,
        String customerName,
        Integer previousAgentId,
        String previousAgentName,
        Integer agentId,
        String agentName,
        Integer assignedById,
        String assignedByName,
        LocalDateTime assignedAt,
        String assignmentStatus
) {
}
