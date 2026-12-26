package com.vcube.customer_support.service.impl;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AgentReportResponse;
import com.vcube.customer_support.dto.AgentReportResponse.CategorySummaryRow;
import com.vcube.customer_support.dto.AgentReportResponse.DistributionItem;
import com.vcube.customer_support.dto.AgentReportResponse.Summary;
import com.vcube.customer_support.dto.AgentReportResponse.TrendPoint;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AgentReportService;

@Service
public class AgentReportServiceImpl implements AgentReportService {

    private static final int MAX_RANGE_DAYS = 366;
    private static final DateTimeFormatter LABEL_FMT = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH);
    private static final List<String> STATUS_ORDER = List.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED");
    private static final List<String> PRIORITY_ORDER = List.of("LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT");

    private final TicketRepository ticketRepo;
    private final TicketCommentRepository commentRepo;
    private final AuditLogRepository auditLogRepo;

    public AgentReportServiceImpl(
            TicketRepository ticketRepo,
            TicketCommentRepository commentRepo,
            AuditLogRepository auditLogRepo) {
        this.ticketRepo = ticketRepo;
        this.commentRepo = commentRepo;
        this.auditLogRepo = auditLogRepo;
    }

    @Override
    @Transactional(readOnly = true)
    public AgentReportResponse getAgentReportOverview(String range, LocalDate fromDate, LocalDate toDate) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access agent reports");
        }
        Integer agentId = currentUser.getUserId();
        ZoneId serverZone = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(serverZone);

        ResolvedRange resolvedRange = resolveDateRange(range, fromDate, toDate, today);
        LocalDate startDay = resolvedRange.fromDate();
        LocalDate endDay = resolvedRange.toDate();
        LocalDateTime startDt = startDay.atStartOfDay();
        LocalDateTime endDt = endDay.atTime(LocalTime.MAX);
        int dayCount = (int) ChronoUnit.DAYS.between(startDay, endDay) + 1;

        // 1. Current ownership snapshot (single scalar query, zero assignment joins, zero customer PII)
        List<Object[]> ownedRows = ticketRepo.findAgentReportTicketRows(agentId);

        long totalAssigned = ownedRows.size();
        long openCount = 0;
        long inProgressCount = 0;
        long resolvedCount = 0;
        long closedCount = 0;
        long createdInPeriod = 0;

        Map<String, Long> statusCounts = new LinkedHashMap<>();
        for (String s : STATUS_ORDER) statusCounts.put(s, 0L);

        Map<String, Long> priorityCounts = new LinkedHashMap<>();
        for (String p : PRIORITY_ORDER) priorityCounts.put(p, 0L);

        Map<String, long[]> categoryStats = new LinkedHashMap<>();
        Map<Long, LocalDateTime> ownedCreatedAt = new HashMap<>(ownedRows.size());
        Map<Long, LocalDateTime> ownedResolvedAt = new HashMap<>(ownedRows.size());
        Set<Long> ownedIds = new HashSet<>(ownedRows.size());
        List<String> legacyCandidateResourceIds = new ArrayList<>();

        long[] dailyCreated = new long[dayCount];
        long[] dailyResolved = new long[dayCount];

        for (Object[] row : ownedRows) {
            Long ticketId = row[0] instanceof Number n ? n.longValue() : null;
            String status = row[1] != null ? String.valueOf(row[1]).toUpperCase(Locale.ROOT) : "OPEN";
            String priority = row[2] != null ? String.valueOf(row[2]).toUpperCase(Locale.ROOT) : "MEDIUM";
            String category = row[3] != null && !String.valueOf(row[3]).isBlank()
                    ? String.valueOf(row[3])
                    : "Uncategorized";
            LocalDateTime createdAt = (LocalDateTime) row[4];
            LocalDateTime resolvedAt = (LocalDateTime) row[5];

            if (ticketId != null) {
                ownedIds.add(ticketId);
                ownedCreatedAt.put(ticketId, createdAt);
                ownedResolvedAt.put(ticketId, resolvedAt);
            }

            long[] cat = categoryStats.computeIfAbsent(category, k -> new long[5]);
            cat[0]++; // totalAssigned

            switch (status) {
                case "OPEN" -> {
                    openCount++;
                    cat[1]++;
                    statusCounts.put("OPEN", statusCounts.getOrDefault("OPEN", 0L) + 1);
                }
                case "IN_PROGRESS" -> {
                    inProgressCount++;
                    cat[2]++;
                    statusCounts.put("IN_PROGRESS", statusCounts.getOrDefault("IN_PROGRESS", 0L) + 1);
                }
                case "RESOLVED" -> {
                    resolvedCount++;
                    cat[3]++;
                    statusCounts.put("RESOLVED", statusCounts.getOrDefault("RESOLVED", 0L) + 1);
                }
                case "CLOSED" -> {
                    closedCount++;
                    cat[4]++;
                    statusCounts.put("CLOSED", statusCounts.getOrDefault("CLOSED", 0L) + 1);
                }
                default -> {
                    openCount++;
                    cat[1]++;
                    statusCounts.put("OPEN", statusCounts.getOrDefault("OPEN", 0L) + 1);
                }
            }

            priorityCounts.put(priority, priorityCounts.getOrDefault(priority, 0L) + 1);

            if (createdAt != null) {
                LocalDate createdDay = createdAt.toLocalDate();
                if (!createdDay.isBefore(startDay) && !createdDay.isAfter(endDay)) {
                    createdInPeriod++;
                    dailyCreated[(int) ChronoUnit.DAYS.between(startDay, createdDay)]++;
                }
            }

            if (ticketId != null && resolvedAt != null) {
                LocalDate resDay = resolvedAt.toLocalDate();
                if (!resDay.isBefore(startDay) && !resDay.isAfter(endDay)) {
                    legacyCandidateResourceIds.add(String.valueOf(ticketId));
                }
            }
        }

        // 2. First PUBLIC self-agent reply times (excludes INTERNAL notes and other agents' replies)
        Map<Long, LocalDateTime> firstSelfReplies = new HashMap<>();
        for (Object[] r : commentRepo.findFirstSelfPublicReplyTimesForAgent(agentId)) {
            if (r[0] instanceof Number n && r[1] instanceof LocalDateTime dt) {
                firstSelfReplies.put(n.longValue(), dt);
            }
        }
        double firstRespSum = 0.0;
        long firstRespSamples = 0;
        for (Long tid : ownedIds) {
            LocalDateTime createdAt = ownedCreatedAt.get(tid);
            LocalDateTime firstReply = firstSelfReplies.get(tid);
            if (createdAt == null || firstReply == null || firstReply.isBefore(createdAt)) {
                continue;
            }
            LocalDate createdDay = createdAt.toLocalDate();
            if (!createdDay.isBefore(startDay) && !createdDay.isAfter(endDay)) {
                firstRespSum += Duration.between(createdAt, firstReply).toMinutes() / 60.0;
                firstRespSamples++;
            }
        }
        Double avgFirstResponseHours = firstRespSamples > 0
                ? roundOneDecimal(firstRespSum / firstRespSamples)
                : null;

        // 3. Resolution attribution using audit_logs (never credits another agent's resolution)
        List<Object[]> auditResolutions = auditLogRepo.findResolvedTicketEventsBetween(startDt, endDt);
        Map<Long, Integer> latestActorInWindow = new LinkedHashMap<>();
        Map<Long, LocalDateTime> latestResolvedEventAt = new HashMap<>();
        for (Object[] r : auditResolutions) {
            Long tid = parseTicketId(r[0]);
            Integer actorId = r[1] instanceof Number n ? n.intValue() : null;
            LocalDateTime eventAt = r[2] instanceof LocalDateTime dt ? dt : null;
            if (tid != null) {
                latestActorInWindow.put(tid, actorId);
                if (eventAt != null) {
                    latestResolvedEventAt.put(tid, eventAt);
                }
            }
        }

        Set<Long> attributedAuditIds = new HashSet<>();
        for (Map.Entry<Long, Integer> entry : latestActorInWindow.entrySet()) {
            if (agentId.equals(entry.getValue())) {
                attributedAuditIds.add(entry.getKey());
            }
        }

        // Check all-time audit actors for legacy-candidate currently owned tickets so
        // tickets resolved by another agent are never falsely attributed to the current agent.
        Set<Long> ticketsWithAnyResolvedAudit = new HashSet<>(latestActorInWindow.keySet());
        if (!legacyCandidateResourceIds.isEmpty()) {
            for (Object[] r : auditLogRepo.findResolvedActorsByResourceIds(legacyCandidateResourceIds)) {
                Long tid = parseTicketId(r[0]);
                if (tid != null) {
                    ticketsWithAnyResolvedAudit.add(tid);
                }
            }
        }

        Set<Long> legacyFallbackIds = new HashSet<>();
        for (String rawId : legacyCandidateResourceIds) {
            Long tid = parseTicketId(rawId);
            if (tid != null && !ticketsWithAnyResolvedAudit.contains(tid)) {
                legacyFallbackIds.add(tid);
            }
        }

        // Fetch timestamps for audit-attributed tickets no longer currently assigned to this agent
        Set<Long> missingTimestampIds = new HashSet<>();
        for (Long tid : attributedAuditIds) {
            if (!ownedCreatedAt.containsKey(tid)) {
                missingTimestampIds.add(tid);
            }
        }
        Map<Long, LocalDateTime> extraCreatedAt = new HashMap<>();
        Map<Long, LocalDateTime> extraResolvedAt = new HashMap<>();
        if (!missingTimestampIds.isEmpty()) {
            for (Object[] r : ticketRepo.findTicketTimestampsByIds(missingTimestampIds)) {
                Long tid = r[0] instanceof Number n ? n.longValue() : null;
                if (tid != null) {
                    if (r[1] instanceof LocalDateTime dt) extraCreatedAt.put(tid, dt);
                    if (r[2] instanceof LocalDateTime dt) extraResolvedAt.put(tid, dt);
                }
            }
        }

        double resolutionSum = 0.0;
        long resolutionSamples = 0;

        for (Long tid : attributedAuditIds) {
            LocalDateTime eventAt = latestResolvedEventAt.get(tid);
            if (eventAt != null) {
                LocalDate resDay = eventAt.toLocalDate();
                if (!resDay.isBefore(startDay) && !resDay.isAfter(endDay)) {
                    dailyResolved[(int) ChronoUnit.DAYS.between(startDay, resDay)]++;
                }
            }
            LocalDateTime createdAt = ownedCreatedAt.getOrDefault(tid, extraCreatedAt.get(tid));
            LocalDateTime resolvedAt = ownedResolvedAt.getOrDefault(tid, extraResolvedAt.get(tid));
            if (createdAt != null && resolvedAt != null && !resolvedAt.isBefore(createdAt)) {
                resolutionSum += Duration.between(createdAt, resolvedAt).toMinutes() / 60.0;
                resolutionSamples++;
            }
        }

        for (Long tid : legacyFallbackIds) {
            LocalDateTime createdAt = ownedCreatedAt.get(tid);
            LocalDateTime resolvedAt = ownedResolvedAt.get(tid);
            if (resolvedAt != null) {
                LocalDate resDay = resolvedAt.toLocalDate();
                if (!resDay.isBefore(startDay) && !resDay.isAfter(endDay)) {
                    dailyResolved[(int) ChronoUnit.DAYS.between(startDay, resDay)]++;
                }
                if (createdAt != null && !resolvedAt.isBefore(createdAt)) {
                    resolutionSum += Duration.between(createdAt, resolvedAt).toMinutes() / 60.0;
                    resolutionSamples++;
                }
            }
        }

        Double avgResolutionHours = resolutionSamples > 0
                ? roundOneDecimal(resolutionSum / resolutionSamples)
                : null;
        long auditAttributedCount = attributedAuditIds.size();
        long legacyFallbackCount = legacyFallbackIds.size();
        long resolvedInPeriod = auditAttributedCount + legacyFallbackCount;

        // 4. Reopened tickets in period (currently assigned tickets with audit-recorded reopen transition)
        long reopenedInPeriod = 0;
        for (String rawId : auditLogRepo.findReopenedTicketResourceIdsBetween(startDt, endDt)) {
            Long tid = parseTicketId(rawId);
            if (tid != null && ownedIds.contains(tid)) {
                reopenedInPeriod++;
            }
        }

        List<TrendPoint> trend = new ArrayList<>(dayCount);
        for (int i = 0; i < dayCount; i++) {
            LocalDate day = startDay.plusDays(i);
            trend.add(new TrendPoint(day.toString(), day.format(LABEL_FMT), dailyCreated[i], dailyResolved[i]));
        }

        List<DistributionItem> statusDistribution = STATUS_ORDER.stream()
                .map(s -> new DistributionItem(s, formatStatusLabel(s), statusCounts.getOrDefault(s, 0L)))
                .toList();

        List<DistributionItem> priorityDistribution = PRIORITY_ORDER.stream()
                .map(p -> new DistributionItem(p, formatPriorityLabel(p), priorityCounts.getOrDefault(p, 0L)))
                .toList();

        List<CategorySummaryRow> categoryDistribution = categoryStats.entrySet().stream()
                .map(e -> {
                    long[] c = e.getValue();
                    return new CategorySummaryRow(e.getKey(), c[0], c[1], c[2], c[3], c[4]);
                })
                .sorted(Comparator.comparingLong(CategorySummaryRow::totalAssigned).reversed()
                        .thenComparing(CategorySummaryRow::categoryName, String.CASE_INSENSITIVE_ORDER))
                .toList();

        Summary summary = new Summary(
                totalAssigned,
                openCount,
                inProgressCount,
                resolvedCount,
                closedCount,
                createdInPeriod,
                resolvedInPeriod,
                auditAttributedCount,
                legacyFallbackCount,
                reopenedInPeriod,
                true,
                avgResolutionHours,
                resolutionSamples,
                avgFirstResponseHours,
                firstRespSamples
        );

        String attributionNote =
                "Current workload cards and distributions reflect tickets currently assigned to you. "
                        + "Period resolutions credit tickets whose latest RESOLVED audit record belongs to you "
                        + "(even if later reassigned); tickets with no resolution audit record fall back to current ownership. "
                        + "Tickets resolved by another agent are never attributed to you. "
                        + "First response time uses only your own first PUBLIC reply and excludes internal notes.";

        return new AgentReportResponse(
                resolvedRange.rangeKey(),
                startDay,
                endDay,
                serverZone.getId(),
                summary,
                trend,
                statusDistribution,
                priorityDistribution,
                categoryDistribution,
                attributionNote,
                LocalDateTime.now(serverZone)
        );
    }

    private ResolvedRange resolveDateRange(String rawRange, LocalDate fromDate, LocalDate toDate, LocalDate today) {
        String normalized = (rawRange == null || rawRange.isBlank())
                ? (fromDate != null || toDate != null ? "CUSTOM" : "LAST_30_DAYS")
                : rawRange.trim().toUpperCase(Locale.ROOT);

        return switch (normalized) {
            case "TODAY" -> new ResolvedRange("TODAY", today, today);
            case "LAST_7_DAYS", "7" -> new ResolvedRange("LAST_7_DAYS", today.minusDays(6), today);
            case "LAST_30_DAYS", "30" -> new ResolvedRange("LAST_30_DAYS", today.minusDays(29), today);
            case "CUSTOM" -> {
                if (fromDate == null || toDate == null) {
                    throw new IllegalArgumentException("Both fromDate and toDate are required for a custom date range");
                }
                if (fromDate.isAfter(toDate)) {
                    throw new IllegalArgumentException("fromDate must be on or before toDate");
                }
                long spanDays = ChronoUnit.DAYS.between(fromDate, toDate) + 1;
                if (spanDays > MAX_RANGE_DAYS) {
                    throw new IllegalArgumentException("Date range cannot exceed " + MAX_RANGE_DAYS + " days");
                }
                yield new ResolvedRange("CUSTOM", fromDate, toDate);
            }
            default -> throw new IllegalArgumentException(
                    "Unsupported range: " + rawRange + ". Allowed: TODAY, LAST_7_DAYS, LAST_30_DAYS, CUSTOM");
        };
    }

    private Long parseTicketId(Object raw) {
        if (raw == null) return null;
        try {
            long id = Long.parseLong(String.valueOf(raw).trim());
            return id > 0 ? id : null;
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private double roundOneDecimal(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private String formatStatusLabel(String status) {
        return switch (status) {
            case "OPEN" -> "Open";
            case "IN_PROGRESS" -> "In Progress";
            case "RESOLVED" -> "Resolved";
            case "CLOSED" -> "Closed";
            default -> status;
        };
    }

    private String formatPriorityLabel(String priority) {
        return switch (priority) {
            case "LOW" -> "Low";
            case "MEDIUM" -> "Medium";
            case "HIGH" -> "High";
            case "CRITICAL" -> "Critical";
            case "URGENT" -> "Urgent";
            default -> priority;
        };
    }

    private record ResolvedRange(String rangeKey, LocalDate fromDate, LocalDate toDate) {}
}
