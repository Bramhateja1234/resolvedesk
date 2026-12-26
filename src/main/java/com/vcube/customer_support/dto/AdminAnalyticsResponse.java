package com.vcube.customer_support.dto;

import java.time.LocalDate;
import java.util.List;

public record AdminAnalyticsResponse(
        LocalDate fromDate,
        LocalDate toDate,
        long rangeDays,
        AnalyticsKpi kpi,
        List<TrendPoint> trend,
        List<DistributionItem> statusDistribution,
        List<DistributionItem> priorityDistribution,
        List<DistributionItem> categoryDistribution,
        List<AgentAnalyticsRow> agentPerformance,
        SatisfactionDetail satisfaction
) {
    public record AnalyticsKpi(
            long totalTickets,
            long resolvedTickets,
            long openTickets,
            long inProgressTickets,
            Double resolutionRatePercent,
            Double avgResolutionHours,
            long resolvedSampleCount,
            Double avgCustomerRating,
            long totalRatings
    ) {
    }

    public record TrendPoint(
            String date,
            String label,
            long createdCount,
            long resolvedCount
    ) {
    }

    public record DistributionItem(
            String label,
            long count,
            double percentage
    ) {
    }

    public record AgentAnalyticsRow(
            Integer agentId,
            String agentName,
            String agentEmail,
            boolean active,
            long assignedCount,
            long openCount,
            long inProgressCount,
            long resolvedCount,
            long closedCount,
            Double resolutionRatePercent,
            Double avgResolutionHours,
            long resolvedSampleCount
    ) {
    }

    public record RatingCount(
            int stars,
            long count
    ) {
    }

    public record SatisfactionDetail(
            Double averageRating,
            long totalResponses,
            List<RatingCount> distribution
    ) {
    }
}
