package com.vcube.customer_support.service.impl;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import com.vcube.customer_support.dto.AuditLogResponse;
import com.vcube.customer_support.dto.AuditLogSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.AuditLog;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.AuditLogSpecification;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;

import jakarta.servlet.http.HttpServletRequest;

@Service
public class AuditLogServiceImpl implements AuditLogService {

    private static final int MAX_EXPORT_ROWS = 5000;
    private static final Pattern SAFE_IP = Pattern.compile("^[0-9a-fA-F:.]{2,64}$");

    private static final Set<String> ALLOWED_ACTION_TYPES = Set.of(
            "LOGIN_SUCCESS",
            "LOGIN_FAILED",
            "PASSWORD_RESET_COMPLETED",
            "PASSWORD_CHANGED",
            "PREFERENCES_UPDATED",
            "ACCESS_DENIED",
            "USER_STATUS_CHANGED",
            "USER_ROLE_CHANGED",
            "TICKET_CREATED",
            "TICKET_STATUS_CHANGED",
            "TICKET_PRIORITY_CHANGED",
            "TICKET_CLASSIFICATION_CHANGED",
            "TICKET_ASSIGNED",
            "TICKET_REASSIGNED",
            "TICKET_DELETED",
            "NOTIFICATION_MARKED_READ",
            "NOTIFICATION_DELETED",
            "CATEGORY_CREATED",
            "CATEGORY_UPDATED",
            "CATEGORY_STATUS_CHANGED",
            "CATEGORY_DELETED",
            "KB_ARTICLE_CREATED",
            "KB_ARTICLE_UPDATED",
            "KB_ARTICLE_PUBLISHED",
            "KB_ARTICLE_UNPUBLISHED",
            "KB_ARTICLE_DELETED",
            "REPORT_EXPORTED",
            "AUDIT_EXPORTED"
    );

    private static final Set<String> ALLOWED_RESOURCE_TYPES = Set.of(
            "USER", "TICKET", "CATEGORY", "KB_ARTICLE", "NOTIFICATION", "REPORT", "AUDIT", "ENDPOINT"
    );

    private static final Set<String> ALLOWED_ACTOR_ROLES = Set.of(
            "CUSTOMER", "AGENT", "ADMIN", "SYSTEM", "ANONYMOUS"
    );

    private static final Set<String> ALLOWED_OUTCOMES = Set.of("SUCCESS", "FAILURE");

    private final AuditLogRepository auditLogRepository;
    private final AuditLogWriter auditLogWriter;

    public AuditLogServiceImpl(
            AuditLogRepository auditLogRepository,
            AuditLogWriter auditLogWriter) {
        this.auditLogRepository = auditLogRepository;
        this.auditLogWriter = auditLogWriter;
    }

    @Override
    @Transactional
    public void recordBusinessEvent(
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String oldValue,
            String newValue) {
        SupportUserPrincipal current = resolveCurrentPrincipalOrNull();
        Integer actorId = current != null ? current.getUserId() : null;
        String actorName = current != null ? safeActorName(current.getName()) : "System";
        String actorRole = current != null && current.getRole() != null
                ? current.getRole().name()
                : "SYSTEM";
        AuditLog entry = buildEntry(
                actorId,
                actorName,
                actorRole,
                actionType,
                resourceType,
                resourceId,
                description,
                oldValue,
                newValue,
                "SUCCESS"
        );
        auditLogRepository.save(entry);
    }

    @Override
    @Transactional
    public void recordBusinessEventForActor(
            Integer actorUserId,
            String actorName,
            String actorRole,
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String oldValue,
            String newValue) {
        AuditLog entry = buildEntry(
                actorUserId,
                actorName,
                actorRole,
                actionType,
                resourceType,
                resourceId,
                description,
                oldValue,
                newValue,
                "SUCCESS"
        );
        auditLogRepository.save(entry);
    }

    @Override
    public void recordSecurityEvent(
            Integer actorUserId,
            String actorName,
            String actorRole,
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String outcome) {
        AuditLog entry = buildEntry(
                actorUserId,
                actorName,
                actorRole,
                actionType,
                resourceType,
                resourceId,
                description,
                null,
                null,
                outcome
        );
        auditLogWriter.writeIndependent(entry);
    }

    @Override
    @Transactional(readOnly = true)
    public AuditLogSummaryResponse getAdminSummary() {
        requireAdmin();
        return new AuditLogSummaryResponse(
                auditLogRepository.count(),
                auditLogRepository.countByOutcomeIgnoreCase("SUCCESS"),
                auditLogRepository.countByOutcomeIgnoreCase("FAILURE"),
                auditLogRepository.countDistinctActors()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AuditLogResponse> getAdminLogsPaged(
            String search,
            String actionType,
            String resourceType,
            String actorRole,
            String outcome,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortDir) {
        requireAdmin();

        String normAction = validateOptionalEnum(actionType, ALLOWED_ACTION_TYPES, "actionType");
        String normResource = validateOptionalEnum(resourceType, ALLOWED_RESOURCE_TYPES, "resourceType");
        String normRole = validateOptionalEnum(actorRole, ALLOWED_ACTOR_ROLES, "actorRole");
        String normOutcome = validateOptionalEnum(outcome, ALLOWED_OUTCOMES, "outcome");
        String normSort = validateSortDir(sortDir);
        validateDateRange(fromDate, toDate);

        LocalDateTime start = fromDate != null ? fromDate.atStartOfDay() : null;
        LocalDateTime end = toDate != null ? toDate.atTime(LocalTime.MAX) : null;

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        Sort.Direction direction = "asc".equals(normSort) ? Sort.Direction.ASC : Sort.Direction.DESC;
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(new Sort.Order(direction, "createdAt"), new Sort.Order(direction, "auditId"))
        );

        Specification<AuditLog> spec = AuditLogSpecification.withFilters(
                search, normAction, normResource, normRole, normOutcome, start, end
        );
        Page<AuditLogResponse> result = auditLogRepository.findAll(spec, pageable).map(this::toResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportAdminLogsCsv(
            String search,
            String actionType,
            String resourceType,
            String actorRole,
            String outcome,
            LocalDate fromDate,
            LocalDate toDate,
            String sortDir) {
        SupportUserPrincipal admin = requireAdmin();

        String normAction = validateOptionalEnum(actionType, ALLOWED_ACTION_TYPES, "actionType");
        String normResource = validateOptionalEnum(resourceType, ALLOWED_RESOURCE_TYPES, "resourceType");
        String normRole = validateOptionalEnum(actorRole, ALLOWED_ACTOR_ROLES, "actorRole");
        String normOutcome = validateOptionalEnum(outcome, ALLOWED_OUTCOMES, "outcome");
        String normSort = validateSortDir(sortDir);
        validateDateRange(fromDate, toDate);

        LocalDateTime start = fromDate != null ? fromDate.atStartOfDay() : null;
        LocalDateTime end = toDate != null ? toDate.atTime(LocalTime.MAX) : null;
        Sort.Direction direction = "asc".equals(normSort) ? Sort.Direction.ASC : Sort.Direction.DESC;

        Specification<AuditLog> spec = AuditLogSpecification.withFilters(
                search, normAction, normResource, normRole, normOutcome, start, end
        );
        List<AuditLog> rows = auditLogRepository.findAll(
                spec,
                PageRequest.of(
                        0,
                        MAX_EXPORT_ROWS,
                        Sort.by(new Sort.Order(direction, "createdAt"), new Sort.Order(direction, "auditId"))
                )
        ).getContent();

        StringBuilder csv = new StringBuilder();
        csv.append("Audit ID,Timestamp,Actor ID,Actor Name,Actor Role,Action Type,Resource Type,Resource ID,Outcome,Old Value,New Value,Description,IP Address\r\n");
        for (AuditLog a : rows) {
            csv.append(csvCell(a.getAuditId()))
                    .append(',').append(csvCell(a.getCreatedAt() != null ? a.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) : ""))
                    .append(',').append(csvCell(a.getActorUserId() != null ? a.getActorUserId() : ""))
                    .append(',').append(csvCell(a.getActorNameSnapshot()))
                    .append(',').append(csvCell(a.getActorRole()))
                    .append(',').append(csvCell(a.getActionType()))
                    .append(',').append(csvCell(a.getResourceType()))
                    .append(',').append(csvCell(a.getResourceId()))
                    .append(',').append(csvCell(a.getOutcome()))
                    .append(',').append(csvCell(a.getOldValue()))
                    .append(',').append(csvCell(a.getNewValue()))
                    .append(',').append(csvCell(a.getDescription()))
                    .append(',').append(csvCell(a.getIpAddress()))
                    .append("\r\n");
        }

        // Write export audit entry independently after building CSV so it never recurses
        recordSecurityEvent(
                admin.getUserId(),
                admin.getName(),
                "ADMIN",
                "AUDIT_EXPORTED",
                "AUDIT",
                null,
                "Exported " + rows.size() + " audit log record(s) to CSV",
                "SUCCESS"
        );

        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private SupportUserPrincipal requireAdmin() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can access audit logs");
        }
        return currentUser;
    }

    private SupportUserPrincipal resolveCurrentPrincipalOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof SupportUserPrincipal principal) {
            return principal;
        }
        return null;
    }

    private AuditLog buildEntry(
            Integer actorUserId,
            String actorName,
            String actorRole,
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String oldValue,
            String newValue,
            String outcome) {
        AuditLog entry = new AuditLog();
        entry.setActorUserId(actorUserId);
        entry.setActorNameSnapshot(clamp(safeActorName(actorName), 160));
        entry.setActorRole(clamp(actorRole == null || actorRole.isBlank() ? "SYSTEM" : actorRole.trim().toUpperCase(Locale.ROOT), 32));
        entry.setActionType(clamp(actionType == null ? "UNKNOWN" : actionType.trim().toUpperCase(Locale.ROOT), 64));
        entry.setResourceType(clamp(resourceType == null ? "ENDPOINT" : resourceType.trim().toUpperCase(Locale.ROOT), 48));
        entry.setResourceId(resourceId == null ? null : clamp(String.valueOf(resourceId), 64));
        entry.setDescription(clamp(description == null || description.isBlank() ? entry.getActionType() : description.trim(), 500));
        entry.setOldValue(oldValue == null || oldValue.isBlank() ? null : clamp(oldValue.trim(), 500));
        entry.setNewValue(newValue == null || newValue.isBlank() ? null : clamp(newValue.trim(), 500));
        entry.setOutcome("FAILURE".equalsIgnoreCase(outcome) ? "FAILURE" : "SUCCESS");
        entry.setIpAddress(resolveClientIp());
        entry.setCreatedAt(LocalDateTime.now());
        return entry;
    }

    private String safeActorName(String name) {
        if (name == null || name.isBlank()) {
            return "Anonymous";
        }
        return name.trim();
    }

    private String clamp(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    private String resolveClientIp() {
        try {
            if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs)) {
                return null;
            }
            HttpServletRequest req = attrs.getRequest();
            // Rely on servlet remoteAddr (resolved safely by ForwardedHeaderFilter when configured in prod).
            // Never blindly trust raw client-supplied X-Forwarded-For headers.
            String remote = req.getRemoteAddr();
            if (remote != null && SAFE_IP.matcher(remote.trim()).matches()) {
                return remote.trim();
            }
            return null;
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private String validateOptionalEnum(String raw, Set<String> allowed, String paramName) {
        if (raw == null || raw.isBlank()) return null;
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(norm)) {
            throw new IllegalArgumentException("Unsupported " + paramName + " filter");
        }
        return norm;
    }

    private String validateSortDir(String sortDir) {
        if (sortDir == null || sortDir.isBlank()) return "desc";
        String norm = sortDir.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(norm) && !"desc".equals(norm)) {
            throw new IllegalArgumentException("Unsupported sortDir parameter. Allowed: asc, desc");
        }
        return norm;
    }

    private void validateDateRange(LocalDate fromDate, LocalDate toDate) {
        if (fromDate != null && toDate != null) {
            if (fromDate.isAfter(toDate)) {
                throw new IllegalArgumentException("fromDate must not be after toDate");
            }
            if (ChronoUnit.DAYS.between(fromDate, toDate) + 1 > 366) {
                throw new IllegalArgumentException("Date range must not exceed 366 days");
            }
        }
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

    private AuditLogResponse toResponse(AuditLog a) {
        return new AuditLogResponse(
                a.getAuditId(),
                a.getActorUserId(),
                a.getActorNameSnapshot(),
                a.getActorRole(),
                a.getActionType(),
                a.getResourceType(),
                a.getResourceId(),
                a.getDescription(),
                a.getOldValue(),
                a.getNewValue(),
                a.getOutcome(),
                a.getIpAddress(),
                a.getCreatedAt()
        );
    }
}
