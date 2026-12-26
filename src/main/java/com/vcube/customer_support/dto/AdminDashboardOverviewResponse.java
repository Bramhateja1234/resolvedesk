package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

public class AdminDashboardOverviewResponse {

    private final int days;
    private final List<DailyTicketPoint> dailySeries;
    private final KpiStrip kpi;
    private final PerformanceMetrics performance;
    private final List<CategoryCount> categoryBreakdown;
    private final SatisfactionSummary satisfaction;
    private final List<ActivityEntry> recentActivities;
    private final List<AgentPerformanceRow> agentPerformance;
    private final OperationalOverview operationalOverview;

    public AdminDashboardOverviewResponse(
            int days,
            List<DailyTicketPoint> dailySeries,
            KpiStrip kpi,
            PerformanceMetrics performance,
            List<CategoryCount> categoryBreakdown,
            SatisfactionSummary satisfaction,
            List<ActivityEntry> recentActivities,
            List<AgentPerformanceRow> agentPerformance,
            OperationalOverview operationalOverview) {
        this.days = days;
        this.dailySeries = dailySeries;
        this.kpi = kpi;
        this.performance = performance;
        this.categoryBreakdown = categoryBreakdown;
        this.satisfaction = satisfaction;
        this.recentActivities = recentActivities;
        this.agentPerformance = agentPerformance;
        this.operationalOverview = operationalOverview;
    }

    public int getDays() {
        return days;
    }

    public List<DailyTicketPoint> getDailySeries() {
        return dailySeries;
    }

    public KpiStrip getKpi() {
        return kpi;
    }

    public PerformanceMetrics getPerformance() {
        return performance;
    }

    public List<CategoryCount> getCategoryBreakdown() {
        return categoryBreakdown;
    }

    public SatisfactionSummary getSatisfaction() {
        return satisfaction;
    }

    public List<ActivityEntry> getRecentActivities() {
        return recentActivities;
    }

    public List<AgentPerformanceRow> getAgentPerformance() {
        return agentPerformance;
    }

    public OperationalOverview getOperationalOverview() {
        return operationalOverview;
    }

    public record DailyTicketPoint(
            String date,
            String label,
            long createdCount,
            long resolvedCount,
            long openCount) {
    }

    public record KpiStrip(
            long newTickets,
            long prevNewTickets,
            long resolvedTickets,
            long prevResolvedTickets,
            long unresolvedTickets,
            long openTickets,
            long unassignedTickets) {
    }

    public record PerformanceMetrics(
            Double avgResolutionHours,
            long resolvedSampleCount,
            Double periodAvgResolutionHours,
            Double prevPeriodAvgResolutionHours,
            Double avgFirstResponseHours,
            long firstResponseSampleCount,
            boolean slaTargetConfigured) {
    }

    public record CategoryCount(String categoryName, long count) {
    }

    public record RatingBucket(int stars, long count) {
    }

    public record SatisfactionSummary(
            Double averageRating,
            long totalResponses,
            Double satisfactionPercent,
            List<RatingBucket> distribution) {
    }

    public record ActivityEntry(
            String id,
            String eventType,
            String summary,
            String actorName,
            Long ticketId,
            LocalDateTime timestamp) {
    }

    public record AgentPerformanceRow(
            Integer agentId,
            String agentName,
            boolean active,
            long assignedCount,
            long openCount,
            long inProgressCount,
            long resolvedCount,
            long closedCount,
            Double avgResolutionHours,
            double resolutionSharePercent,
            Double averageRating) {
    }

    public record OperationalWarning(
            String feature,
            String errorType,
            boolean fallbackUsed,
            long latencyMs,
            LocalDateTime timestamp) {
    }

    public record OperationalOverview(
            String backendStatus,
            String databaseStatus,
            boolean aiConfigured,
            String aiModel,
            long aiTotalCalls,
            long aiSuccessfulCalls,
            long aiFailedCalls,
            long aiFallbackCalls,
            boolean smtpConfigured,
            List<OperationalWarning> recentWarnings) {
    }
}
