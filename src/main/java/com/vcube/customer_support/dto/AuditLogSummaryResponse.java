package com.vcube.customer_support.dto;

public record AuditLogSummaryResponse(
        long totalEvents,
        long successfulEvents,
        long failedEvents,
        long uniqueActors
) {
}
