package com.vcube.customer_support.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Sanitized, agent-scoped reporting snapshot. Contains zero customer PII,
 * internal notes, or other agents' performance metrics.
 */
public record AgentReportResponse(
        String range,
        LocalDate fromDate,
        LocalDate toDate,
        String timezone,
        Summary summary,
        List<TrendPoint> trend,
        List<DistributionItem> statusDistribution,
        List<DistributionItem> priorityDistribution,
        List<CategorySummaryRow> categoryDistribution,
        String attributionNote,
        LocalDateTime generatedAt
) {

    public record Summary(
            long totalAssigned,
            long openTickets,
            long inProgressTickets,
            long resolvedTickets,
            long closedTickets,
            long createdInPeriod,
            long resolvedInPeriod,
            long auditAttributedResolutions,
            long legacyFallbackResolutions,
            long reopenedInPeriod,
            boolean reopenedSupported,
            Double avgResolutionHours,
            long resolutionSampleCount,
            Double avgFirstResponseHours,
            long firstResponseSampleCount
    ) {}

    public record TrendPoint(
            String date,
            String label,
            long createdCount,
            long resolvedCount
    ) {}

    public record DistributionItem(
            String key,
            String label,
            long count
    ) {}

    public record CategorySummaryRow(
            String categoryName,
            long totalAssigned,
            long openTickets,
            long inProgressTickets,
            long resolvedTickets,
            long closedTickets
    ) {}
}
