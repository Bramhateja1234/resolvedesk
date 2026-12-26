package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AgentUnassignedTicketResponse(
        Long ticketId,
        String subject,
        String customerName,
        String categoryName,
        String priority,
        String status,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
