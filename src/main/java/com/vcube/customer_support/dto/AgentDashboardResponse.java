package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

public record AgentDashboardResponse(
        KpiSummary kpi,
        List<RecentTicketItem> recentTickets,
        List<AttentionTicketItem> attentionTickets,
        List<StatusBucket> statusDistribution,
        List<DailyTrendPoint> weeklyTrend,
        List<ActivityItem> recentActivity,
        LocalDateTime generatedAt
) {
    public record KpiSummary(
            long assignedTickets,
            long openTickets,
            long inProgressTickets,
            long resolvedTickets,
            long closedTickets,
            Integer overdueTickets,
            boolean overdueSupported,
            Double avgResponseHours,
            long responseSampleCount,
            Double avgResolutionHours,
            long resolutionSampleCount,
            Double customerSatisfactionRating,
            long customerRatingCount
    ) {
    }

    public record RecentTicketItem(
            Long ticketId,
            String subject,
            String customerName,
            String priority,
            String status,
            LocalDateTime updatedAt
    ) {
    }

    public record AttentionTicketItem(
            Long ticketId,
            String subject,
            String customerName,
            String priority,
            String status,
            String reason,
            LocalDateTime updatedAt
    ) {
    }

    public record StatusBucket(
            String status,
            long count
    ) {
    }

    public record DailyTrendPoint(
            String date,
            String label,
            long assignedCount,
            long resolvedCount
    ) {
    }

    public record ActivityItem(
            String id,
            String eventType,
            String summary,
            String actorName,
            Long ticketId,
            LocalDateTime timestamp
    ) {
    }
}
