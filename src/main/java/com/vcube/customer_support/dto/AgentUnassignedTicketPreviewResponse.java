package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

/**
 * Restricted read-only preview DTO for genuinely unassigned tickets viewed by authenticated AGENT users.
 * Intentionally excludes customer email/phone/ID, comments, internal notes, assignment history, and AI internals.
 */
public record AgentUnassignedTicketPreviewResponse(
        Long ticketId,
        String subject,
        String description,
        String categoryName,
        String priority,
        String status,
        String customerName,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        boolean claimable
) {
}
