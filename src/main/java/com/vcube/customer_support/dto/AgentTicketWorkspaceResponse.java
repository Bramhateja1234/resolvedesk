package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

public record AgentTicketWorkspaceResponse(
        TicketResponse ticket,
        CustomerSummary customer,
        List<CustomerTicketItem> customerTicketHistory,
        List<AssignmentHistoryItem> assignmentHistory
) {
    public record CustomerSummary(
            Integer userId,
            String name,
            String email,
            String phone,
            boolean active,
            LocalDateTime createdAt
    ) {
    }

    public record CustomerTicketItem(
            Long ticketId,
            String subject,
            String status,
            String priority,
            LocalDateTime updatedAt
    ) {
    }

    public record AssignmentHistoryItem(
            Long assignmentId,
            String agentName,
            String assignedByName,
            String assignmentStatus,
            LocalDateTime assignedAt
    ) {
    }
}
