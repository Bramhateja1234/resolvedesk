package com.vcube.customer_support.dto;

public record AgentUnassignedSummaryResponse(
        long totalUnassigned,
        long highPriority,
        long criticalOrUrgent,
        long awaitingAssignment,
        long closedUnassigned
) {
}
