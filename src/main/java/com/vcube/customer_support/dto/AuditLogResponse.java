package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AuditLogResponse(
        Long auditId,
        Integer actorUserId,
        String actorNameSnapshot,
        String actorRole,
        String actionType,
        String resourceType,
        String resourceId,
        String description,
        String oldValue,
        String newValue,
        String outcome,
        String ipAddress,
        LocalDateTime createdAt
) {
}
