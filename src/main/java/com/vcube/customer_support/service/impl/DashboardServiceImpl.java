package com.vcube.customer_support.service.impl;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminAnalyticsResponse;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.AgentAnalyticsRow;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.AnalyticsKpi;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.DistributionItem;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.RatingCount;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.SatisfactionDetail;
import com.vcube.customer_support.dto.AdminAnalyticsResponse.TrendPoint;
import com.vcube.customer_support.dto.AdminReportResponse;
import com.vcube.customer_support.dto.AdminReportResponse.ColumnDef;
import com.vcube.customer_support.dto.AdminReportResponse.SummaryMetric;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse;
import com.vcube.customer_support.dto.AgentDashboardResponse;
import com.vcube.customer_support.dto.AgentUnassignedSummaryResponse;
import com.vcube.customer_support.dto.AgentDashboardResponse.ActivityItem;
import com.vcube.customer_support.dto.AgentDashboardResponse.AttentionTicketItem;
import com.vcube.customer_support.dto.AgentDashboardResponse.DailyTrendPoint;
import com.vcube.customer_support.dto.AgentDashboardResponse.KpiSummary;
import com.vcube.customer_support.dto.AgentDashboardResponse.RecentTicketItem;
import com.vcube.customer_support.dto.AgentDashboardResponse.StatusBucket;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.ActivityEntry;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.AgentPerformanceRow;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.CategoryCount;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.DailyTicketPoint;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.KpiStrip;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.OperationalOverview;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.OperationalWarning;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.PerformanceMetrics;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.RatingBucket;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse.SatisfactionSummary;
import com.vcube.customer_support.dto.AgentWorkloadResponse;
import com.vcube.customer_support.dto.DashboardResponse;
import com.vcube.customer_support.entity.AiUsageLog;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.AiUsageLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.Role;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.DashboardService;

@Service
public class DashboardServiceImpl implements DashboardService {

    private static final Set<Integer> ALLOWED_DAYS = Set.of(7, 14, 30, 90);
    private static final DateTimeFormatter LABEL_FMT = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH);

    private final UserRepository userRepo;
    private final TicketRepository ticketRepo;
    private final CategoryRepository categoryRepo;
    private final TicketCommentRepository commentRepo;
    private final TicketAssignmentRepository assignmentRepo;
    private final AiUsageLogRepository aiUsageLogRepo;
    private final AiService aiService;
    private final boolean smtpConfigured;

    public DashboardServiceImpl(
            UserRepository userRepo,
            TicketRepository ticketRepo,
            CategoryRepository categoryRepo,
            TicketCommentRepository commentRepo,
            TicketAssignmentRepository assignmentRepo,
            AiUsageLogRepository aiUsageLogRepo,
            AiService aiService,
            @Value("${spring.mail.host:}") String smtpHost) {
        this.userRepo = userRepo;
        this.ticketRepo = ticketRepo;
        this.categoryRepo = categoryRepo;
        this.commentRepo = commentRepo;
        this.assignmentRepo = assignmentRepo;
        this.aiUsageLogRepo = aiUsageLogRepo;
        this.aiService = aiService;
        this.smtpConfigured = smtpHost != null && !smtpHost.isBlank();
    }

    @Override
    public DashboardResponse getDashboardStatistics() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();

        if (currentUser.isAdmin()) {
            return new DashboardResponse(
                    userRepo.count(),
                    userRepo.countByRoleIgnoreCase("CUSTOMER"),
                    userRepo.countByRoleIgnoreCase("AGENT"),
                    ticketRepo.count(),
                    ticketRepo.countByStatusIgnoreCase("OPEN"),
                    ticketRepo.countByStatusIgnoreCase("IN_PROGRESS"),
                    ticketRepo.countByStatusIgnoreCase("RESOLVED"),
                    ticketRepo.countByStatusIgnoreCase("CLOSED"),
                    ticketRepo.countByAssignedAgentIsNull(),
                    categoryRepo.count(),
                    roundRating(ticketRepo.findGlobalAverageRating())
            );
        }

        if (currentUser.isAgent()) {
            Integer agentId = currentUser.getUserId();
            return new DashboardResponse(
                    0,
                    0,
                    0,
                    ticketRepo.countByAssignedAgent_UserId(agentId),
                    ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "OPEN"),
                    ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "IN_PROGRESS"),
                    ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "RESOLVED"),
                    ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "CLOSED"),
                    ticketRepo.countByAssignedAgentIsNull(),
                    categoryRepo.count(),
                    roundRating(ticketRepo.findAverageRatingByAgent(agentId))
            );
        }

        if (currentUser.isCustomer()) {
            Integer customerId = currentUser.getUserId();
            return new DashboardResponse(
                    0,
                    0,
                    0,
                    ticketRepo.countByCustomer_UserId(customerId),
                    ticketRepo.countByCustomer_UserIdAndStatusIgnoreCase(customerId, "OPEN"),
                    ticketRepo.countByCustomer_UserIdAndStatusIgnoreCase(customerId, "IN_PROGRESS"),
                    ticketRepo.countByCustomer_UserIdAndStatusIgnoreCase(customerId, "RESOLVED"),
                    ticketRepo.countByCustomer_UserIdAndStatusIgnoreCase(customerId, "CLOSED"),
                    0,
                    0,
                    null
            );
        }

        throw new AccessDeniedException("Unsupported user role");
    }

    @Override
    public List<AgentWorkloadResponse> getAgentWorkload() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (currentUser.isAdmin()) {
            return userRepo.findByRoleIgnoreCase(Role.AGENT.name()).stream()
                    .map(this::toWorkload)
                    .toList();
        }
        if (currentUser.isAgent()) {
            User self = userRepo.findById(currentUser.getUserId())
                    .orElseThrow(() -> new ResourceNotFoundException("Agent not found"));
            return List.of(toWorkload(self));
        }
        throw new AccessDeniedException("Only support staff can view workload analytics");
    }

    @Override
    @Transactional(readOnly = true)
    public AgentDashboardResponse getAgentDashboard() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent dashboard");
        }
        Integer agentId = currentUser.getUserId();

        // Single scalar projection scoped strictly to authenticated agent (no full entities, no customer email/phone)
        List<Object[]> rows = ticketRepo.findAgentTicketLifecycleRows(agentId);

        Map<Long, LocalDateTime> firstAgentReplies = new HashMap<>();
        for (Object[] r : commentRepo.findFirstAgentPublicReplyTimesForAgent(agentId)) {
            if (r[0] instanceof Number n && r[1] instanceof LocalDateTime dt) {
                firstAgentReplies.put(n.longValue(), dt);
            }
        }

        Map<Long, LocalDateTime> latestCustomerReplies = new HashMap<>();
        for (Object[] r : commentRepo.findLatestCustomerPublicReplyTimesForAgent(agentId)) {
            if (r[0] instanceof Number n && r[1] instanceof LocalDateTime dt) {
                latestCustomerReplies.put(n.longValue(), dt);
            }
        }

        LocalDate today = LocalDate.now();
        LocalDate weekStart = today.minusDays(6);
        LocalDateTime weekStartDt = weekStart.atStartOfDay();

        long[] dailyAssigned = new long[7];
        long[] dailyResolved = new long[7];

        for (LocalDateTime assignedAt : assignmentRepo.findAssignmentTimestampsForAgentSince(agentId, weekStartDt)) {
            if (assignedAt != null) {
                LocalDate day = assignedAt.toLocalDate();
                if (!day.isBefore(weekStart) && !day.isAfter(today)) {
                    int idx = (int) ChronoUnit.DAYS.between(weekStart, day);
                    dailyAssigned[idx]++;
                }
            }
        }

        long assignedCount = rows.size();
        long openCount = 0;
        long inProgressCount = 0;
        long resolvedCount = 0;
        long closedCount = 0;

        double responseHoursSum = 0.0;
        long responseSamples = 0;
        double resolutionHoursSum = 0.0;
        long resolutionSamples = 0;

        List<RecentTicketItem> allRecent = new ArrayList<>(rows.size());
        record AttentionCandidate(AttentionTicketItem item, int score, LocalDateTime sortCreated) {}
        List<AttentionCandidate> attentionCandidates = new ArrayList<>();
        List<ActivityItem> activity = new ArrayList<>();

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime recentReplyCutoff = now.minusDays(3);

        for (Object[] row : rows) {
            Long ticketId = row[0] instanceof Number n ? n.longValue() : null;
            String subject = row[1] != null ? String.valueOf(row[1]) : "Untitled ticket";
            String customerName = row[2] != null && !String.valueOf(row[2]).isBlank()
                    ? String.valueOf(row[2])
                    : "Customer";
            String priority = row[3] != null ? String.valueOf(row[3]).toUpperCase(Locale.ROOT) : "MEDIUM";
            String status = row[4] != null ? String.valueOf(row[4]).toUpperCase(Locale.ROOT) : "OPEN";
            LocalDateTime createdAt = (LocalDateTime) row[5];
            LocalDateTime updatedAt = (LocalDateTime) row[6];
            LocalDateTime resolvedAt = (LocalDateTime) row[7];

            switch (status) {
                case "OPEN" -> openCount++;
                case "IN_PROGRESS" -> inProgressCount++;
                case "RESOLVED" -> resolvedCount++;
                case "CLOSED" -> closedCount++;
                default -> openCount++;
            }

            // Average public agent response time (excludes INTERNAL notes and negative/null durations)
            if (ticketId != null && createdAt != null) {
                LocalDateTime firstReply = firstAgentReplies.get(ticketId);
                if (firstReply != null && !firstReply.isBefore(createdAt)) {
                    double hrs = Duration.between(createdAt, firstReply).toMinutes() / 60.0;
                    responseHoursSum += hrs;
                    responseSamples++;
                }
            }

            // Average resolution time (excludes negative/null durations)
            if (resolvedAt != null) {
                LocalDate resDay = resolvedAt.toLocalDate();
                if (!resDay.isBefore(weekStart) && !resDay.isAfter(today)) {
                    int idx = (int) ChronoUnit.DAYS.between(weekStart, resDay);
                    dailyResolved[idx]++;
                }
                if (createdAt != null && !resolvedAt.isBefore(createdAt)) {
                    double hrs = Duration.between(createdAt, resolvedAt).toMinutes() / 60.0;
                    resolutionHoursSum += hrs;
                    resolutionSamples++;
                }
                if (ticketId != null) {
                    activity.add(new ActivityItem(
                            "resolved-" + ticketId,
                            "TICKET_RESOLVED",
                            "Ticket #" + ticketId + " marked Resolved",
                            currentUser.getName(),
                            ticketId,
                            resolvedAt
                    ));
                }
            }

            LocalDateTime effectiveUpdated = updatedAt != null ? updatedAt : createdAt;
            allRecent.add(new RecentTicketItem(ticketId, subject, customerName, priority, status, effectiveUpdated));

            if ("OPEN".equals(status) || "IN_PROGRESS".equals(status)) {
                int sevWeight = switch (priority) {
                    case "URGENT" -> 4;
                    case "CRITICAL" -> 3;
                    case "HIGH" -> 2;
                    default -> 0;
                };
                LocalDateTime lastCustReply = ticketId != null ? latestCustomerReplies.get(ticketId) : null;
                boolean recentCustReply = lastCustReply != null && !lastCustReply.isBefore(recentReplyCutoff);
                long ageDays = createdAt != null && !createdAt.isAfter(now)
                        ? ChronoUnit.DAYS.between(createdAt, now)
                        : 0;

                String reason = null;
                int score = sevWeight * 100 + (recentCustReply ? 40 : 0) + (int) Math.min(35, ageDays);
                if (sevWeight >= 2 && recentCustReply) {
                    reason = formatPriorityLabel(priority) + " priority · Customer replied";
                } else if (sevWeight == 4) {
                    reason = "Urgent priority";
                } else if (sevWeight == 3) {
                    reason = "Critical priority";
                } else if (sevWeight == 2) {
                    reason = "High priority";
                } else if (recentCustReply) {
                    reason = "Recent customer reply";
                } else if (ageDays >= 2) {
                    reason = "Unresolved for " + ageDays + " days";
                } else if ("OPEN".equals(status)) {
                    reason = "Awaiting first response";
                }

                if (reason != null) {
                    attentionCandidates.add(new AttentionCandidate(
                            new AttentionTicketItem(ticketId, subject, customerName, priority, status, reason, effectiveUpdated),
                            score,
                            createdAt
                    ));
                }
            }
        }

        allRecent.sort(Comparator.comparing(RecentTicketItem::updatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(RecentTicketItem::ticketId, Comparator.nullsLast(Comparator.reverseOrder())));
        List<RecentTicketItem> recentFive = allRecent.size() > 5 ? allRecent.subList(0, 5) : allRecent;

        attentionCandidates.sort(Comparator.comparingInt(AttentionCandidate::score).reversed()
                .thenComparing(AttentionCandidate::sortCreated, Comparator.nullsLast(Comparator.naturalOrder())));
        List<AttentionTicketItem> attentionFive = attentionCandidates.stream()
                .limit(5)
                .map(AttentionCandidate::item)
                .toList();

        List<StatusBucket> statusDistribution = List.of(
                new StatusBucket("OPEN", openCount),
                new StatusBucket("IN_PROGRESS", inProgressCount),
                new StatusBucket("RESOLVED", resolvedCount),
                new StatusBucket("CLOSED", closedCount)
        );

        List<DailyTrendPoint> weeklyTrend = new ArrayList<>(7);
        for (int i = 0; i < 7; i++) {
            LocalDate day = weekStart.plusDays(i);
            weeklyTrend.add(new DailyTrendPoint(
                    day.toString(),
                    day.format(LABEL_FMT),
                    dailyAssigned[i],
                    dailyResolved[i]
            ));
        }

        // Persisted assignment & public reply activity scoped strictly to this agent's tickets
        PageRequest topEight = PageRequest.of(0, 8);
        for (Object[] a : assignmentRepo.findRecentAssignmentActivityForAgent(agentId, topEight)) {
            Long assignmentId = a[0] instanceof Number n ? n.longValue() : null;
            Long tid = a[1] instanceof Number n ? n.longValue() : null;
            String actor = a[3] != null && !String.valueOf(a[3]).isBlank() ? String.valueOf(a[3]) : "System";
            LocalDateTime ts = (LocalDateTime) a[4];
            if (ts != null) {
                activity.add(new ActivityItem(
                        "assign-" + assignmentId,
                        "TICKET_ASSIGNED",
                        "Ticket #" + (tid != null ? tid : "?") + " assigned to you",
                        actor,
                        tid,
                        ts
                ));
            }
        }

        for (Object[] c : commentRepo.findRecentPublicCommentActivityForAgent(agentId, topEight)) {
            Long commentId = c[0] instanceof Number n ? n.longValue() : null;
            Long tid = c[1] instanceof Number n ? n.longValue() : null;
            String actor = c[2] != null && !String.valueOf(c[2]).isBlank() ? String.valueOf(c[2]) : "User";
            String role = c[3] != null ? String.valueOf(c[3]).toUpperCase(Locale.ROOT) : "CUSTOMER";
            LocalDateTime ts = (LocalDateTime) c[4];
            if (ts != null) {
                boolean isCustomer = "CUSTOMER".equals(role);
                activity.add(new ActivityItem(
                        "comment-" + commentId,
                        isCustomer ? "CUSTOMER_REPLIED" : "AGENT_REPLIED",
                        (isCustomer ? "Customer replied on ticket #" : "Public reply posted on ticket #")
                                + (tid != null ? tid : "?"),
                        actor,
                        tid,
                        ts
                ));
            }
        }

        activity.sort(Comparator.comparing(ActivityItem::timestamp, Comparator.nullsLast(Comparator.reverseOrder())));
        List<ActivityItem> recentActivity = activity.size() > 8 ? activity.subList(0, 8) : activity;

        Double avgRating = roundRating(ticketRepo.findAverageRatingByAgent(agentId));
        long ratingCount = ticketRepo.countByAssignedAgent_UserIdAndFeedbackRatingIsNotNull(agentId);

        KpiSummary kpi = new KpiSummary(
                assignedCount,
                openCount,
                inProgressCount,
                resolvedCount,
                closedCount,
                null,
                false,
                responseSamples > 0 ? roundOneDecimal(responseHoursSum / responseSamples) : null,
                responseSamples,
                resolutionSamples > 0 ? roundOneDecimal(resolutionHoursSum / resolutionSamples) : null,
                resolutionSamples,
                avgRating,
                ratingCount
        );

        return new AgentDashboardResponse(
                kpi,
                recentFive,
                attentionFive,
                statusDistribution,
                weeklyTrend,
                recentActivity,
                now
        );
    }

    private String formatPriorityLabel(String priority) {
        if (priority == null || priority.isBlank()) return "Medium";
        String lower = priority.toLowerCase(Locale.ROOT);
        return Character.toUpperCase(lower.charAt(0)) + lower.substring(1);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminDashboardOverviewResponse getAdminOverview(int days) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can access the admin overview");
        }
        if (!ALLOWED_DAYS.contains(days)) {
            throw new IllegalArgumentException("Days must be one of: 7, 14, 30, 90");
        }

        LocalDate today = LocalDate.now();
        LocalDate startDate = today.minusDays(days - 1L);
        LocalDate prevStartDate = startDate.minusDays(days);
        LocalDate prevEndDate = startDate.minusDays(1L);

        LocalDateTime periodStart = startDate.atStartOfDay();
        LocalDateTime periodEnd = today.atTime(LocalTime.MAX);
        LocalDateTime prevStart = prevStartDate.atStartOfDay();
        LocalDateTime prevEnd = prevEndDate.atTime(LocalTime.MAX);

        // Lightweight scalar projection avoids fetching LOB description / AI summary blobs
        List<Object[]> lifecycleRows = ticketRepo.findTicketLifecycleRows();
        Map<Long, LocalDateTime> firstStaffReplies = new HashMap<>();
        for (Object[] row : commentRepo.findFirstStaffPublicReplyTimes()) {
            Long ticketId = row[0] instanceof Number n ? n.longValue() : null;
            LocalDateTime replyAt = (LocalDateTime) row[1];
            if (ticketId != null && replyAt != null) {
                firstStaffReplies.put(ticketId, replyAt);
            }
        }

        // Daily series + resolution / first-response accumulators
        long[] dailyCreated = new long[days];
        long[] dailyResolved = new long[days];
        long[] dailyOpen = new long[days];

        double totalResolutionHours = 0;
        long resolvedSamples = 0;
        double periodResolutionHours = 0;
        long periodResolvedSamples = 0;
        double prevResolutionHours = 0;
        long prevResolvedSamples = 0;
        double totalFirstResponseHours = 0;
        long firstResponseSamples = 0;

        Map<Integer, Double> agentResolutionSum = new HashMap<>();
        Map<Integer, Long> agentResolutionCount = new HashMap<>();

        for (Object[] row : lifecycleRows) {
            Long ticketId = row[0] instanceof Number n ? n.longValue() : null;
            Integer assignedAgentId = row[2] instanceof Number n ? n.intValue() : null;
            LocalDateTime createdAt = (LocalDateTime) row[3];
            LocalDateTime resolvedAt = (LocalDateTime) row[4];
            LocalDateTime closedAt = (LocalDateTime) row[5];

            if (createdAt != null) {
                LocalDate createdDay = createdAt.toLocalDate();
                if (!createdDay.isBefore(startDate) && !createdDay.isAfter(today)) {
                    int idx = (int) java.time.temporal.ChronoUnit.DAYS.between(startDate, createdDay);
                    dailyCreated[idx]++;
                }
                if (ticketId != null) {
                    LocalDateTime firstReply = firstStaffReplies.get(ticketId);
                    if (firstReply != null && !firstReply.isBefore(createdAt)) {
                        double hours = Duration.between(createdAt, firstReply).toMinutes() / 60.0;
                        totalFirstResponseHours += hours;
                        firstResponseSamples++;
                    }
                }
            }

            if (resolvedAt != null) {
                LocalDate resolvedDay = resolvedAt.toLocalDate();
                if (!resolvedDay.isBefore(startDate) && !resolvedDay.isAfter(today)) {
                    int idx = (int) java.time.temporal.ChronoUnit.DAYS.between(startDate, resolvedDay);
                    dailyResolved[idx]++;
                }
                if (createdAt != null && !resolvedAt.isBefore(createdAt)) {
                    double hours = Duration.between(createdAt, resolvedAt).toMinutes() / 60.0;
                    totalResolutionHours += hours;
                    resolvedSamples++;
                    if (!resolvedAt.isBefore(periodStart) && !resolvedAt.isAfter(periodEnd)) {
                        periodResolutionHours += hours;
                        periodResolvedSamples++;
                    } else if (!resolvedAt.isBefore(prevStart) && !resolvedAt.isAfter(prevEnd)) {
                        prevResolutionHours += hours;
                        prevResolvedSamples++;
                    }
                    if (assignedAgentId != null) {
                        agentResolutionSum.merge(assignedAgentId, hours, Double::sum);
                        agentResolutionCount.merge(assignedAgentId, 1L, Long::sum);
                    }
                }
            }

            if (createdAt != null) {
                for (int i = 0; i < days; i++) {
                    LocalDateTime dayEnd = startDate.plusDays(i).atTime(LocalTime.MAX);
                    boolean existed = !createdAt.isAfter(dayEnd);
                    boolean stillOpen = (resolvedAt == null || resolvedAt.isAfter(dayEnd))
                            && (closedAt == null || closedAt.isAfter(dayEnd));
                    if (existed && stillOpen) {
                        dailyOpen[i]++;
                    }
                }
            }
        }

        List<DailyTicketPoint> dailySeries = new ArrayList<>(days);
        for (int i = 0; i < days; i++) {
            LocalDate day = startDate.plusDays(i);
            dailySeries.add(new DailyTicketPoint(
                    day.toString(),
                    day.format(LABEL_FMT),
                    dailyCreated[i],
                    dailyResolved[i],
                    dailyOpen[i]
            ));
        }

        long newTickets = ticketRepo.countByCreatedAtBetween(periodStart, periodEnd);
        long prevNewTickets = ticketRepo.countByCreatedAtBetween(prevStart, prevEnd);
        long resolvedTickets = ticketRepo.countByResolvedAtBetween(periodStart, periodEnd);
        long prevResolvedTickets = ticketRepo.countByResolvedAtBetween(prevStart, prevEnd);
        long unresolvedTickets = ticketRepo.countByStatusInIgnoreCase(List.of("OPEN", "IN_PROGRESS"));
        long openTickets = ticketRepo.countByStatusIgnoreCase("OPEN");
        long unassignedTickets = ticketRepo.countByAssignedAgentIsNull();

        KpiStrip kpi = new KpiStrip(
                newTickets,
                prevNewTickets,
                resolvedTickets,
                prevResolvedTickets,
                unresolvedTickets,
                openTickets,
                unassignedTickets
        );

        PerformanceMetrics performance = new PerformanceMetrics(
                resolvedSamples > 0 ? roundOneDecimal(totalResolutionHours / resolvedSamples) : null,
                resolvedSamples,
                periodResolvedSamples > 0 ? roundOneDecimal(periodResolutionHours / periodResolvedSamples) : null,
                prevResolvedSamples > 0 ? roundOneDecimal(prevResolutionHours / prevResolvedSamples) : null,
                firstResponseSamples > 0 ? roundOneDecimal(totalFirstResponseHours / firstResponseSamples) : null,
                firstResponseSamples,
                false
        );

        List<CategoryCount> categoryBreakdown = new ArrayList<>();
        for (Object[] row : ticketRepo.findCategoryCounts()) {
            String catName = row[0] != null ? String.valueOf(row[0]) : "Uncategorized";
            long count = row[1] instanceof Number n ? n.longValue() : 0L;
            categoryBreakdown.add(new CategoryCount(catName, count));
        }

        Map<Integer, Long> ratingCounts = new HashMap<>();
        long totalRatings = 0;
        long positiveRatings = 0;
        for (Object[] row : ticketRepo.findRatingDistribution()) {
            if (row[0] instanceof Number starNum && row[1] instanceof Number cntNum) {
                int stars = starNum.intValue();
                long cnt = cntNum.longValue();
                if (stars >= 1 && stars <= 5) {
                    ratingCounts.put(stars, cnt);
                    totalRatings += cnt;
                    if (stars >= 4) {
                        positiveRatings += cnt;
                    }
                }
            }
        }
        List<RatingBucket> distribution = new ArrayList<>(5);
        for (int s = 5; s >= 1; s--) {
            distribution.add(new RatingBucket(s, ratingCounts.getOrDefault(s, 0L)));
        }
        Double avgRating = roundRating(ticketRepo.findGlobalAverageRating());
        Double satisfactionPercent = totalRatings > 0
                ? roundOneDecimal((positiveRatings * 100.0) / totalRatings)
                : null;
        SatisfactionSummary satisfaction = new SatisfactionSummary(
                avgRating,
                totalRatings,
                satisfactionPercent,
                distribution
        );

        List<ActivityEntry> recentActivities = buildRecentActivities();

        List<AgentPerformanceRow> agentPerformance = userRepo.findByRoleIgnoreCase(Role.AGENT.name()).stream()
                .map(agent -> {
                    Integer agentId = agent.getUserId();
                    long assigned = ticketRepo.countByAssignedAgent_UserId(agentId);
                    long open = ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "OPEN");
                    long inProgress = ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "IN_PROGRESS");
                    long resolved = ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "RESOLVED");
                    long closed = ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "CLOSED");
                    long resCnt = agentResolutionCount.getOrDefault(agentId, 0L);
                    Double agentAvgRes = resCnt > 0
                            ? roundOneDecimal(agentResolutionSum.getOrDefault(agentId, 0.0) / resCnt)
                            : null;
                    double share = assigned > 0
                            ? roundOneDecimal(((resolved + closed) * 100.0) / assigned)
                            : 0.0;
                    return new AgentPerformanceRow(
                            agentId,
                            agent.getName(),
                            agent.isActive(),
                            assigned,
                            open,
                            inProgress,
                            resolved,
                            closed,
                            agentAvgRes,
                            share,
                            roundRating(ticketRepo.findAverageRatingByAgent(agentId))
                    );
                })
                .toList();

        List<OperationalWarning> recentWarnings = aiUsageLogRepo.findRecentWarnings(PageRequest.of(0, 5))
                .stream()
                .map(this::toOperationalWarning)
                .toList();

        OperationalOverview operationalOverview = new OperationalOverview(
                "UP",
                "UP",
                aiService.isConfigured(),
                aiService.getModelName(),
                aiUsageLogRepo.count(),
                aiUsageLogRepo.countBySuccessTrue(),
                aiUsageLogRepo.countBySuccessFalse(),
                aiUsageLogRepo.countByFallbackUsedTrue(),
                smtpConfigured,
                recentWarnings
        );

        return new AdminDashboardOverviewResponse(
                days,
                dailySeries,
                kpi,
                performance,
                categoryBreakdown,
                satisfaction,
                recentActivities,
                agentPerformance,
                operationalOverview
        );
    }

    private List<ActivityEntry> buildRecentActivities() {
        List<ActivityEntry> entries = new ArrayList<>();
        PageRequest topSix = PageRequest.of(0, 6);

        for (Ticket t : ticketRepo.findRecentCreated(topSix)) {
            String actor = t.getCustomer() != null ? t.getCustomer().getName() : "Customer";
            entries.add(new ActivityEntry(
                    "created-" + t.getTicketId(),
                    "TICKET_CREATED",
                    "Ticket #" + t.getTicketId() + " created (" + abbreviate(t.getSubject()) + ")",
                    actor,
                    t.getTicketId(),
                    t.getCreatedAt()
            ));
        }

        for (Ticket t : ticketRepo.findRecentResolved(topSix)) {
            String actor = t.getAssignedAgent() != null ? t.getAssignedAgent().getName() : "Support team";
            entries.add(new ActivityEntry(
                    "resolved-" + t.getTicketId(),
                    "TICKET_RESOLVED",
                    "Ticket #" + t.getTicketId() + " marked Resolved",
                    actor,
                    t.getTicketId(),
                    t.getResolvedAt()
            ));
        }

        for (Ticket t : ticketRepo.findRecentClosed(topSix)) {
            entries.add(new ActivityEntry(
                    "closed-" + t.getTicketId(),
                    "TICKET_CLOSED",
                    "Ticket #" + t.getTicketId() + " closed",
                    t.getAssignedAgent() != null ? t.getAssignedAgent().getName() : "Support",
                    t.getTicketId(),
                    t.getClosedAt()
            ));
        }

        for (TicketAssignment a : assignmentRepo.findTop10ByOrderByAssignedAtDesc()) {
            if (a.getAssignedAt() == null) {
                continue;
            }
            Long tid = a.getTicket() != null ? a.getTicket().getTicketId() : null;
            String agentName = a.getAgent() != null ? a.getAgent().getName() : "Agent";
            String actor = a.getAssignedBy() != null ? a.getAssignedBy().getName() : "System";
            String verb = "REASSIGNED".equalsIgnoreCase(a.getAssignmentStatus()) ? "reassigned to" : "assigned to";
            entries.add(new ActivityEntry(
                    "assign-" + a.getAssignmentId(),
                    "REASSIGNED".equalsIgnoreCase(a.getAssignmentStatus()) ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED",
                    "Ticket #" + (tid != null ? tid : "?") + " " + verb + " " + agentName,
                    actor,
                    tid,
                    a.getAssignedAt()
            ));
        }

        for (TicketComment c : commentRepo.findRecentStaffComments(topSix)) {
            Long tid = c.getTicket() != null ? c.getTicket().getTicketId() : null;
            String actor = c.getUser() != null ? c.getUser().getName() : "Support staff";
            String kind = "INTERNAL".equalsIgnoreCase(c.getCommentType()) ? "added an internal note on" : "replied on";
            entries.add(new ActivityEntry(
                    "comment-" + c.getCommentId(),
                    "AGENT_ACTIVITY",
                    actor + " " + kind + " ticket #" + (tid != null ? tid : "?"),
                    actor,
                    tid,
                    c.getCreatedAt()
            ));
        }

        entries.sort(Comparator.comparing(ActivityEntry::timestamp, Comparator.nullsLast(Comparator.reverseOrder())));
        return entries.size() > 12 ? entries.subList(0, 12) : entries;
    }

    private OperationalWarning toOperationalWarning(AiUsageLog entry) {
        return new OperationalWarning(
                entry.getFeature() != null ? entry.getFeature() : "AI",
                entry.getErrorType() != null && !entry.getErrorType().isBlank()
                        ? entry.getErrorType()
                        : (entry.isFallbackUsed() ? "FALLBACK_USED" : "PROVIDER_FAILURE"),
                entry.isFallbackUsed(),
                entry.getLatencyMs(),
                entry.getCreatedAt()
        );
    }

    private String abbreviate(String value) {
        if (value == null || value.isBlank()) {
            return "No subject";
        }
        String trimmed = value.trim();
        return trimmed.length() <= 48 ? trimmed : trimmed.substring(0, 45) + "...";
    }

    private Double roundOneDecimal(double raw) {
        return Math.round(raw * 10.0) / 10.0;
    }

    private AgentWorkloadResponse toWorkload(User agent) {
        Integer agentId = agent.getUserId();
        return new AgentWorkloadResponse(
                agentId,
                agent.getName(),
                agent.getEmail(),
                agent.isActive(),
                ticketRepo.countByAssignedAgent_UserId(agentId),
                ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "OPEN"),
                ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "IN_PROGRESS"),
                ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "RESOLVED"),
                ticketRepo.countByAssignedAgent_UserIdAndStatusIgnoreCase(agentId, "CLOSED"),
                roundRating(ticketRepo.findAverageRatingByAgent(agentId))
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AdminAnalyticsResponse getAdminAnalytics(LocalDate fromDate, LocalDate toDate) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can access support analytics");
        }

        LocalDate today = LocalDate.now();
        LocalDate effectiveTo = toDate != null ? toDate : today;
        LocalDate effectiveFrom = fromDate != null ? fromDate : effectiveTo.minusDays(29);

        if (effectiveFrom.isAfter(effectiveTo)) {
            throw new IllegalArgumentException("fromDate must not be after toDate");
        }
        long rangeDays = ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) + 1;
        if (rangeDays > 366) {
            throw new IllegalArgumentException("Date range must not exceed 366 days");
        }

        LocalDateTime start = effectiveFrom.atStartOfDay();
        LocalDateTime end = effectiveTo.atTime(LocalTime.MAX);

        List<Object[]> rows = ticketRepo.findAnalyticsRowsByDateWindow(start, end);
        List<User> agents = userRepo.findByRoleIgnoreCase(Role.AGENT.name());

        int dayCount = (int) rangeDays;
        long[] dailyCreated = new long[dayCount];
        long[] dailyResolved = new long[dayCount];

        Map<String, Long> statusCounts = new LinkedHashMap<>();
        for (String s : List.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED")) {
            statusCounts.put(s, 0L);
        }
        Map<String, Long> priorityCounts = new LinkedHashMap<>();
        for (String p : List.of("LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT")) {
            priorityCounts.put(p, 0L);
        }
        Map<String, Long> categoryCounts = new HashMap<>();
        long[] ratingBuckets = new long[6]; // index 1..5

        long cohortTotal = 0;
        long cohortOpen = 0;
        long cohortInProgress = 0;
        long cohortDone = 0;
        long resolvedEventsInRange = 0;
        double resHoursSum = 0;
        long resSamples = 0;
        long ratingSum = 0;
        long ratingCount = 0;

        Map<Integer, long[]> agentCounters = new HashMap<>(); // [assigned, open, inProg, resolved, closed]
        Map<Integer, double[]> agentResStats = new HashMap<>(); // [sumHours, count]

        for (Object[] r : rows) {
            String status = r[1] != null ? r[1].toString().toUpperCase(Locale.ROOT) : "OPEN";
            String priority = r[2] != null ? r[2].toString().toUpperCase(Locale.ROOT) : "MEDIUM";
            String categoryName = r[3] != null ? r[3].toString() : "Uncategorized";
            Integer agentId = r[4] instanceof Number n ? n.intValue() : null;
            LocalDateTime createdAt = (LocalDateTime) r[5];
            LocalDateTime resolvedAt = (LocalDateTime) r[6];
            Integer feedbackRating = r[8] instanceof Number n ? n.intValue() : null;

            boolean createdInRange = createdAt != null && !createdAt.isBefore(start) && !createdAt.isAfter(end);
            boolean resolvedInRange = resolvedAt != null && !resolvedAt.isBefore(start) && !resolvedAt.isAfter(end);

            if (createdInRange) {
                cohortTotal++;
                int idx = (int) ChronoUnit.DAYS.between(effectiveFrom, createdAt.toLocalDate());
                if (idx >= 0 && idx < dayCount) {
                    dailyCreated[idx]++;
                }
                statusCounts.merge(status, 1L, Long::sum);
                priorityCounts.merge(priority, 1L, Long::sum);
                categoryCounts.merge(categoryName, 1L, Long::sum);

                if ("OPEN".equals(status)) cohortOpen++;
                else if ("IN_PROGRESS".equals(status)) cohortInProgress++;
                else if ("RESOLVED".equals(status) || "CLOSED".equals(status)) cohortDone++;

                if (feedbackRating != null && feedbackRating >= 1 && feedbackRating <= 5) {
                    ratingBuckets[feedbackRating]++;
                    ratingSum += feedbackRating;
                    ratingCount++;
                }

                if (agentId != null) {
                    long[] c = agentCounters.computeIfAbsent(agentId, k -> new long[5]);
                    c[0]++;
                    if ("OPEN".equals(status)) c[1]++;
                    else if ("IN_PROGRESS".equals(status)) c[2]++;
                    else if ("RESOLVED".equals(status)) c[3]++;
                    else if ("CLOSED".equals(status)) c[4]++;
                }
            }

            if (resolvedInRange) {
                resolvedEventsInRange++;
                int idx = (int) ChronoUnit.DAYS.between(effectiveFrom, resolvedAt.toLocalDate());
                if (idx >= 0 && idx < dayCount) {
                    dailyResolved[idx]++;
                }
                if (createdAt != null && !resolvedAt.isBefore(createdAt)) {
                    double hrs = Duration.between(createdAt, resolvedAt).toMinutes() / 60.0;
                    resHoursSum += hrs;
                    resSamples++;
                    if (agentId != null) {
                        double[] st = agentResStats.computeIfAbsent(agentId, k -> new double[2]);
                        st[0] += hrs;
                        st[1] += 1;
                    }
                }
            }
        }

        List<TrendPoint> trend = new ArrayList<>();
        if (dayCount <= 31) {
            for (int i = 0; i < dayCount; i++) {
                LocalDate d = effectiveFrom.plusDays(i);
                trend.add(new TrendPoint(d.toString(), d.format(LABEL_FMT), dailyCreated[i], dailyResolved[i]));
            }
        } else {
            int maxBuckets = 16;
            int chunk = (int) Math.ceil(dayCount / (double) maxBuckets);
            for (int i = 0; i < dayCount; i += chunk) {
                int endIdx = Math.min(dayCount, i + chunk);
                long sumC = 0;
                long sumR = 0;
                for (int j = i; j < endIdx; j++) {
                    sumC += dailyCreated[j];
                    sumR += dailyResolved[j];
                }
                LocalDate d = effectiveFrom.plusDays(i);
                trend.add(new TrendPoint(d.toString(), d.format(LABEL_FMT), sumC, sumR));
            }
        }

        List<DistributionItem> statusDist = toDistributionList(statusCounts, cohortTotal, false);
        List<DistributionItem> priorityDist = toDistributionList(priorityCounts, cohortTotal, false);
        List<DistributionItem> categoryDist = toDistributionList(categoryCounts, cohortTotal, true);

        List<AgentAnalyticsRow> agentPerf = new ArrayList<>(agents.size());
        for (User ag : agents) {
            Integer agId = ag.getUserId();
            long[] c = agentCounters.getOrDefault(agId, new long[5]);
            double[] st = agentResStats.get(agId);
            long agResSamples = st != null ? (long) st[1] : 0;
            Double agAvgHrs = st != null && st[1] > 0 ? roundOneDecimal(st[0] / st[1]) : null;
            Double agRate = c[0] > 0 ? roundOneDecimal(((c[3] + c[4]) * 100.0) / c[0]) : null;
            agentPerf.add(new AgentAnalyticsRow(
                    agId,
                    ag.getName(),
                    ag.getEmail(),
                    ag.isActive(),
                    c[0],
                    c[1],
                    c[2],
                    c[3],
                    c[4],
                    agRate,
                    agAvgHrs,
                    agResSamples
            ));
        }
        agentPerf.sort(Comparator.comparingLong(AgentAnalyticsRow::assignedCount).reversed()
                .thenComparing(AgentAnalyticsRow::agentName, Comparator.nullsLast(String::compareToIgnoreCase)));

        List<RatingCount> dist = new ArrayList<>(5);
        for (int s = 5; s >= 1; s--) {
            dist.add(new RatingCount(s, ratingBuckets[s]));
        }
        Double avgRating = ratingCount > 0 ? roundRating(ratingSum / (double) ratingCount) : null;
        Double resolutionRate = cohortTotal > 0 ? roundOneDecimal((cohortDone * 100.0) / cohortTotal) : null;
        Double avgResHours = resSamples > 0 ? roundOneDecimal(resHoursSum / resSamples) : null;

        return new AdminAnalyticsResponse(
                effectiveFrom,
                effectiveTo,
                rangeDays,
                new AnalyticsKpi(
                        cohortTotal,
                        resolvedEventsInRange,
                        cohortOpen,
                        cohortInProgress,
                        resolutionRate,
                        avgResHours,
                        resSamples,
                        avgRating,
                        ratingCount
                ),
                trend,
                statusDist,
                priorityDist,
                categoryDist,
                agentPerf,
                new SatisfactionDetail(avgRating, ratingCount, dist)
        );
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportAdminAnalyticsCsv(LocalDate fromDate, LocalDate toDate) {
        AdminAnalyticsResponse data = getAdminAnalytics(fromDate, toDate);
        StringBuilder csv = new StringBuilder();
        csv.append("Section,Label,Metric,Value\r\n");
        csv.append(csvRow("Summary", "Date Range", "From - To", data.fromDate() + " to " + data.toDate()));
        csv.append(csvRow("Summary", "Total Tickets (Created)", "count", data.kpi().totalTickets()));
        csv.append(csvRow("Summary", "Resolved Tickets (Events)", "count", data.kpi().resolvedTickets()));
        csv.append(csvRow("Summary", "Open Tickets (Cohort)", "count", data.kpi().openTickets()));
        csv.append(csvRow("Summary", "Resolution Rate", "percent", data.kpi().resolutionRatePercent() != null ? data.kpi().resolutionRatePercent() : "N/A"));
        csv.append(csvRow("Summary", "Avg Resolution Time", "hours", data.kpi().avgResolutionHours() != null ? data.kpi().avgResolutionHours() : "N/A"));
        csv.append(csvRow("Summary", "Avg Customer Rating", "stars", data.kpi().avgCustomerRating() != null ? data.kpi().avgCustomerRating() : "N/A"));
        for (TrendPoint pt : data.trend()) {
            csv.append(csvRow("Trend", pt.date(), "created", pt.createdCount()));
            csv.append(csvRow("Trend", pt.date(), "resolved", pt.resolvedCount()));
        }
        for (DistributionItem item : data.statusDistribution()) {
            csv.append(csvRow("Status", item.label(), "count", item.count()));
        }
        for (DistributionItem item : data.priorityDistribution()) {
            csv.append(csvRow("Priority", item.label(), "count", item.count()));
        }
        for (DistributionItem item : data.categoryDistribution()) {
            csv.append(csvRow("Category", item.label(), "count", item.count()));
        }
        for (AgentAnalyticsRow ag : data.agentPerformance()) {
            csv.append(csvRow("Agent", ag.agentName(), "assigned", ag.assignedCount()));
            csv.append(csvRow("Agent", ag.agentName(), "resolved", ag.resolvedCount()));
            csv.append(csvRow("Agent", ag.agentName(), "avgResolutionHours", ag.avgResolutionHours() != null ? ag.avgResolutionHours() : "N/A"));
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static final int MAX_ASSIGNMENT_REPORT_ROWS = 5000;

    @Override
    @Transactional(readOnly = true)
    public AdminReportResponse getAdminReport(String reportType, LocalDate fromDate, LocalDate toDate) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can access reports");
        }

        String normalizedType = normalizeReportType(reportType);
        LocalDate today = LocalDate.now();
        LocalDate effectiveTo = toDate != null ? toDate : today;
        LocalDate effectiveFrom = fromDate != null ? fromDate : effectiveTo.minusDays(29);
        validateReportDateRange(effectiveFrom, effectiveTo);
        long rangeDays = ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) + 1;
        LocalDateTime generatedAt = LocalDateTime.now();

        if ("ASSIGNMENT".equals(normalizedType)) {
            return buildAssignmentReport(effectiveFrom, effectiveTo, rangeDays, generatedAt);
        }

        AdminAnalyticsResponse analytics = getAdminAnalytics(effectiveFrom, effectiveTo);
        return switch (normalizedType) {
            case "TICKET_SUMMARY" -> buildTicketSummaryReport(analytics, generatedAt);
            case "TICKET_STATUS" -> buildStatusReport(analytics, generatedAt);
            case "TICKET_PRIORITY" -> buildPriorityReport(analytics, generatedAt);
            case "CATEGORY" -> buildCategoryReport(analytics, generatedAt);
            case "AGENT_PERFORMANCE" -> buildAgentPerformanceReport(analytics, generatedAt);
            case "CUSTOMER_SATISFACTION" -> buildSatisfactionReport(analytics, generatedAt);
            default -> throw new IllegalArgumentException("Unsupported report type: " + reportType);
        };
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportAdminReportCsv(String reportType, LocalDate fromDate, LocalDate toDate) {
        AdminReportResponse report = getAdminReport(reportType, fromDate, toDate);
        StringBuilder csv = new StringBuilder();
        List<ColumnDef> cols = report.columns();
        for (int i = 0; i < cols.size(); i++) {
            if (i > 0) {
                csv.append(',');
            }
            csv.append(csvCell(cols.get(i).label()));
        }
        csv.append("\r\n");

        for (Map<String, Object> row : report.rows()) {
            for (int i = 0; i < cols.size(); i++) {
                if (i > 0) {
                    csv.append(',');
                }
                csv.append(csvCell(row.get(cols.get(i).key())));
            }
            csv.append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private String normalizeReportType(String reportType) {
        String raw = reportType == null || reportType.isBlank()
                ? "TICKET_SUMMARY"
                : reportType.trim().toUpperCase(Locale.ROOT);
        return switch (raw) {
            case "TICKET_SUMMARY", "TICKET_STATUS", "TICKET_PRIORITY", "CATEGORY",
                 "AGENT_PERFORMANCE", "ASSIGNMENT", "CUSTOMER_SATISFACTION" -> raw;
            default -> throw new IllegalArgumentException("Unsupported report type: " + reportType);
        };
    }

    private void validateReportDateRange(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("fromDate must not be after toDate");
        }
        long rangeDays = ChronoUnit.DAYS.between(from, to) + 1;
        if (rangeDays > 366) {
            throw new IllegalArgumentException("Date range must not exceed 366 days");
        }
    }

    private AdminReportResponse buildTicketSummaryReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        AnalyticsKpi k = a.kpi();
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Total Tickets (Created)", String.valueOf(k.totalTickets()), "Tickets created in range"),
                new SummaryMetric("Resolved Events", String.valueOf(k.resolvedTickets()), "Tickets marked resolved in range"),
                new SummaryMetric("Open Cohort", String.valueOf(k.openTickets()), "Created cohort currently OPEN"),
                new SummaryMetric("Resolution Rate", k.resolutionRatePercent() != null ? k.resolutionRatePercent() + "%" : "N/A", "(Resolved + Closed) ÷ Total created cohort"),
                new SummaryMetric("Avg Resolution Time", k.avgResolutionHours() != null ? k.avgResolutionHours() + " hrs" : "N/A", "Mean resolvedAt − createdAt (" + k.resolvedSampleCount() + " samples)"),
                new SummaryMetric("Avg Customer Rating", k.avgCustomerRating() != null ? k.avgCustomerRating() + " / 5" : "N/A", k.totalRatings() + " ratings in cohort")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("date", "Interval Start"),
                new ColumnDef("label", "Label"),
                new ColumnDef("createdCount", "Created Tickets"),
                new ColumnDef("resolvedCount", "Resolved Tickets")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (TrendPoint pt : a.trend()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("date", pt.date());
            row.put("label", pt.label());
            row.put("createdCount", pt.createdCount());
            row.put("resolvedCount", pt.resolvedCount());
            rows.add(row);
        }
        return new AdminReportResponse(
                "TICKET_SUMMARY",
                "Ticket Summary Report",
                "Created vs. resolved ticket volume trend and cohort KPI snapshot.",
                "Reuses Admin Analytics aggregation: created cohort drives Open/Rate/CSAT; resolvedAt window drives Resolved Events and Avg Resolution Time. Ranges >31 days are bucketed into <=16 intervals with exact summed counts.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildStatusReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        AnalyticsKpi k = a.kpi();
        long resolvedPlusClosed = Math.max(0, k.totalTickets() - k.openTickets() - k.inProgressTickets());
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Total Tickets (Cohort)", String.valueOf(k.totalTickets()), "Tickets created in range"),
                new SummaryMetric("Open", String.valueOf(k.openTickets()), "Currently OPEN"),
                new SummaryMetric("In Progress", String.valueOf(k.inProgressTickets()), "Currently IN_PROGRESS"),
                new SummaryMetric("Resolved & Closed", String.valueOf(resolvedPlusClosed), "Completed cohort tickets")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("status", "Status"),
                new ColumnDef("count", "Ticket Count"),
                new ColumnDef("percentage", "Share (%)")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (DistributionItem item : a.statusDistribution()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("status", item.label());
            row.put("count", item.count());
            row.put("percentage", item.percentage());
            rows.add(row);
        }
        return new AdminReportResponse(
                "TICKET_STATUS",
                "Ticket Status Report",
                "Breakdown of tickets created within the selected range by current workflow status.",
                "Counts current status (OPEN, IN_PROGRESS, RESOLVED, CLOSED) across tickets whose createdAt falls within the date range. Share (%) = count ÷ Total Cohort × 100.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildPriorityReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        long urgentOrCritical = a.priorityDistribution().stream()
                .filter(i -> "URGENT".equals(i.label()) || "CRITICAL".equals(i.label()))
                .mapToLong(DistributionItem::count)
                .sum();
        String topPriority = a.priorityDistribution().stream()
                .filter(i -> i.count() > 0)
                .max(Comparator.comparingLong(DistributionItem::count))
                .map(DistributionItem::label)
                .orElse("N/A");
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Total Tickets (Cohort)", String.valueOf(a.kpi().totalTickets()), "Tickets created in range"),
                new SummaryMetric("Critical + Urgent", String.valueOf(urgentOrCritical), "High-severity cohort tickets"),
                new SummaryMetric("Top Priority", topPriority, "Largest volume priority level")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("priority", "Priority"),
                new ColumnDef("count", "Ticket Count"),
                new ColumnDef("percentage", "Share (%)")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (DistributionItem item : a.priorityDistribution()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("priority", item.label());
            row.put("count", item.count());
            row.put("percentage", item.percentage());
            rows.add(row);
        }
        return new AdminReportResponse(
                "TICKET_PRIORITY",
                "Ticket Priority Report",
                "Distribution of support tickets across LOW, MEDIUM, HIGH, CRITICAL, and URGENT levels.",
                "Counts assigned priority across tickets whose createdAt falls within the selected date range. Share (%) = count ÷ Total Cohort × 100.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildCategoryReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        long activeCats = a.categoryDistribution().stream().filter(i -> i.count() > 0).count();
        String topCat = a.categoryDistribution().isEmpty() ? "N/A" : a.categoryDistribution().get(0).label();
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Total Tickets (Cohort)", String.valueOf(a.kpi().totalTickets()), "Tickets created in range"),
                new SummaryMetric("Categories with Tickets", String.valueOf(activeCats), "Non-empty categories in range"),
                new SummaryMetric("Top Category", topCat, "Highest ticket volume")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("category", "Category"),
                new ColumnDef("count", "Ticket Count"),
                new ColumnDef("percentage", "Share (%)")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (DistributionItem item : a.categoryDistribution()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("category", item.label());
            row.put("count", item.count());
            row.put("percentage", item.percentage());
            rows.add(row);
        }
        return new AdminReportResponse(
                "CATEGORY",
                "Category-wise Ticket Report",
                "Support volume grouped by ticket category (including Uncategorized when unset).",
                "Counts tickets created within the selected date range grouped by assigned category name. Sorted descending by ticket count.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildAgentPerformanceReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        List<AgentAnalyticsRow> agents = a.agentPerformance();
        long activeAgents = agents.stream().filter(AgentAnalyticsRow::active).count();
        long totalAssigned = agents.stream().mapToLong(AgentAnalyticsRow::assignedCount).sum();
        long totalResolved = agents.stream().mapToLong(r -> r.resolvedCount() + r.closedCount()).sum();
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Agents Tracked", String.valueOf(agents.size()), "Total AGENT accounts"),
                new SummaryMetric("Active Agents", String.valueOf(activeAgents), "Enabled AGENT accounts"),
                new SummaryMetric("Assigned Cohort", String.valueOf(totalAssigned), "Cohort tickets with assigned agent"),
                new SummaryMetric("Resolved + Closed", String.valueOf(totalResolved), "Completed by tracked agents")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("agentId", "Agent ID"),
                new ColumnDef("agentName", "Agent Name"),
                new ColumnDef("active", "Active"),
                new ColumnDef("assignedCount", "Assigned"),
                new ColumnDef("openCount", "Open"),
                new ColumnDef("inProgressCount", "In Progress"),
                new ColumnDef("resolvedCount", "Resolved"),
                new ColumnDef("closedCount", "Closed"),
                new ColumnDef("resolutionRatePercent", "Resolution Rate (%)"),
                new ColumnDef("avgResolutionHours", "Avg Resolution (hrs)"),
                new ColumnDef("resolvedSampleCount", "Resolved Samples")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (AgentAnalyticsRow ag : agents) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("agentId", ag.agentId());
            row.put("agentName", ag.agentName());
            row.put("active", ag.active() ? "ACTIVE" : "INACTIVE");
            row.put("assignedCount", ag.assignedCount());
            row.put("openCount", ag.openCount());
            row.put("inProgressCount", ag.inProgressCount());
            row.put("resolvedCount", ag.resolvedCount());
            row.put("closedCount", ag.closedCount());
            row.put("resolutionRatePercent", ag.resolutionRatePercent());
            row.put("avgResolutionHours", ag.avgResolutionHours());
            row.put("resolvedSampleCount", ag.resolvedSampleCount());
            rows.add(row);
        }
        return new AdminReportResponse(
                "AGENT_PERFORMANCE",
                "Agent Performance Report",
                "Per-agent cohort ticket routing, resolution rates, and mean resolution durations (no agent email or customer PII exported).",
                "Cohort metrics for tickets created in range grouped by assigned agent. Resolution Rate (%) = (resolved + closed) ÷ assigned × 100 (null when 0 assigned). Avg Resolution (hrs) = mean resolvedAt − createdAt across resolved events in range with non-negative duration. Assignment counts do not represent productivity scores.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildAssignmentReport(
            LocalDate from,
            LocalDate to,
            long rangeDays,
            LocalDateTime generatedAt) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(LocalTime.MAX);
        List<Object[]> raw = assignmentRepo.findAssignmentReportRows(
                start,
                end,
                PageRequest.of(0, MAX_ASSIGNMENT_REPORT_ROWS + 1)
        );
        boolean truncated = raw.size() > MAX_ASSIGNMENT_REPORT_ROWS;
        List<Object[]> bounded = truncated ? raw.subList(0, MAX_ASSIGNMENT_REPORT_ROWS) : raw;

        long reassigned = 0;
        long completed = 0;
        long activeAssign = 0;
        List<Map<String, Object>> rows = new ArrayList<>(bounded.size());
        for (Object[] r : bounded) {
            String assignStatus = r[7] != null ? r[7].toString().toUpperCase(Locale.ROOT) : "";
            if ("REASSIGNED".equals(assignStatus)) reassigned++;
            else if ("COMPLETED".equals(assignStatus)) completed++;
            else if ("ASSIGNED".equals(assignStatus) || "IN_PROGRESS".equals(assignStatus)) activeAssign++;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("assignmentId", r[0]);
            row.put("ticketId", r[1]);
            row.put("ticketSubject", r[2] != null ? r[2].toString() : "");
            row.put("ticketStatus", r[3] != null ? r[3].toString() : "");
            row.put("ticketPriority", r[4] != null ? r[4].toString() : "");
            row.put("agentName", r[5] != null ? r[5].toString() : "Unassigned");
            row.put("assignedByName", r[6] != null ? r[6].toString() : "System");
            row.put("assignmentStatus", assignStatus);
            row.put("assignedAt", r[8] != null ? r[8].toString() : "");
            rows.add(row);
        }

        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Assignments Recorded", String.valueOf(rows.size()), truncated ? "Capped at " + MAX_ASSIGNMENT_REPORT_ROWS + " rows" : "Events with assignedAt in range"),
                new SummaryMetric("Assigned / In Progress", String.valueOf(activeAssign), "Active assignment statuses"),
                new SummaryMetric("Reassigned", String.valueOf(reassigned), "Marked REASSIGNED"),
                new SummaryMetric("Completed", String.valueOf(completed), "Marked COMPLETED")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("assignmentId", "Assignment ID"),
                new ColumnDef("ticketId", "Ticket ID"),
                new ColumnDef("ticketSubject", "Ticket Subject"),
                new ColumnDef("ticketStatus", "Ticket Status"),
                new ColumnDef("ticketPriority", "Priority"),
                new ColumnDef("agentName", "Agent"),
                new ColumnDef("assignedByName", "Assigned By"),
                new ColumnDef("assignmentStatus", "Assignment Status"),
                new ColumnDef("assignedAt", "Assigned At")
        );
        return new AdminReportResponse(
                "ASSIGNMENT",
                "Assignment Report",
                "Persisted ticket assignment and reassignment audit records within the selected date window.",
                "Queries ticket_assignments where assignedAt falls between start and end dates, newest first (max " + MAX_ASSIGNMENT_REPORT_ROWS + " rows). Internal comments and customer personal details are excluded.",
                from,
                to,
                rangeDays,
                generatedAt,
                rows.size(),
                truncated,
                summary,
                cols,
                rows
        );
    }

    private AdminReportResponse buildSatisfactionReport(AdminAnalyticsResponse a, LocalDateTime generatedAt) {
        SatisfactionDetail sat = a.satisfaction();
        long total = sat.totalResponses();
        long positive = sat.distribution().stream()
                .filter(rc -> rc.stars() >= 4)
                .mapToLong(RatingCount::count)
                .sum();
        long negative = sat.distribution().stream()
                .filter(rc -> rc.stars() <= 2)
                .mapToLong(RatingCount::count)
                .sum();
        List<SummaryMetric> summary = List.of(
                new SummaryMetric("Average Rating", sat.averageRating() != null ? sat.averageRating() + " / 5" : "N/A", "Mean customer rating"),
                new SummaryMetric("Total Responses", String.valueOf(total), "Rated tickets in cohort"),
                new SummaryMetric("Positive (4–5★)", String.valueOf(positive), total > 0 ? roundOneDecimal((positive * 100.0) / total) + "% of responses" : "No ratings in range"),
                new SummaryMetric("Negative (1–2★)", String.valueOf(negative), total > 0 ? roundOneDecimal((negative * 100.0) / total) + "% of responses" : "No ratings in range")
        );
        List<ColumnDef> cols = List.of(
                new ColumnDef("stars", "Star Rating"),
                new ColumnDef("count", "Response Count"),
                new ColumnDef("percentage", "Share (%)")
        );
        List<Map<String, Object>> rows = new ArrayList<>();
        for (RatingCount rc : sat.distribution()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("stars", rc.stars() + " Star" + (rc.stars() == 1 ? "" : "s"));
            row.put("count", rc.count());
            row.put("percentage", total > 0 ? roundOneDecimal((rc.count() * 100.0) / total) : 0.0);
            rows.add(row);
        }
        return new AdminReportResponse(
                "CUSTOMER_SATISFACTION",
                "Customer Satisfaction Report",
                "Aggregated 1–5 star customer feedback ratings for tickets created in the selected range.",
                "Calculates mean feedbackRating and star distribution strictly from non-null persisted ratings on tickets whose createdAt falls within the date range. Free-text feedback comments and customer emails are omitted.",
                a.fromDate(),
                a.toDate(),
                a.rangeDays(),
                generatedAt,
                rows.size(),
                false,
                summary,
                cols,
                rows
        );
    }

    private List<DistributionItem> toDistributionList(Map<String, Long> map, long total, boolean sortDesc) {
        List<DistributionItem> items = new ArrayList<>();
        for (Map.Entry<String, Long> e : map.entrySet()) {
            double pct = total > 0 ? roundOneDecimal((e.getValue() * 100.0) / total) : 0.0;
            items.add(new DistributionItem(e.getKey(), e.getValue(), pct));
        }
        if (sortDesc) {
            items.sort(Comparator.comparingLong(DistributionItem::count).reversed()
                    .thenComparing(DistributionItem::label));
        }
        return items;
    }

    private String csvRow(String section, String label, String metric, Object value) {
        return csvCell(section) + "," + csvCell(label) + "," + csvCell(metric) + "," + csvCell(value) + "\r\n";
    }

    private String csvCell(Object value) {
        String text = value == null ? "" : String.valueOf(value);
        if (!text.isEmpty()) {
            char first = text.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                text = "'" + text;
            }
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }

    @Override
    @Transactional(readOnly = true)
    public AgentUnassignedSummaryResponse getAgentUnassignedSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can view unassigned ticket summary counts");
        }
        return new AgentUnassignedSummaryResponse(
                ticketRepo.countClaimableUnassigned(),
                ticketRepo.countClaimableUnassignedHighPriority(),
                ticketRepo.countClaimableUnassignedCriticalOrUrgent(),
                ticketRepo.countUnassignedAwaitingAssignment(),
                ticketRepo.countUnassignedClosed()
        );
    }

    private Double roundRating(Double raw) {
        if (raw == null) {
            return null;
        }
        return Math.round(raw * 100.0) / 100.0;
    }
}
