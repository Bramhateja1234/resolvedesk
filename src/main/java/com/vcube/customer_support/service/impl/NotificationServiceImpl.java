package com.vcube.customer_support.service.impl;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminNotificationResponse;
import com.vcube.customer_support.dto.AdminNotificationSummaryResponse;
import com.vcube.customer_support.dto.NotificationResponse;
import com.vcube.customer_support.dto.NotificationSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.Notification;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.NotificationRepository;
import com.vcube.customer_support.repository.NotificationSpecification;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.NotificationService;

@Service
public class NotificationServiceImpl implements NotificationService {

    private static final Set<String> ALLOWED_EVENT_TYPES = Set.of(
            "TICKET_CREATED",
            "TICKET_ASSIGNED",
            "AGENT_REPLIED",
            "CUSTOMER_REPLIED",
            "PRIORITY_CHANGED",
            "STATUS_CHANGED",
            "TICKET_RESOLVED",
            "TICKET_CLOSED",
            "TICKET_REOPENED",
            "FEEDBACK_SUBMITTED"
    );

    private static final Set<String> ALLOWED_ROLES = Set.of("CUSTOMER", "AGENT", "ADMIN");

    private final NotificationRepository notificationRepository;
    private final AuditLogService auditLogService;

    public NotificationServiceImpl(
            NotificationRepository notificationRepository,
            AuditLogService auditLogService) {
        this.notificationRepository = notificationRepository;
        this.auditLogService = auditLogService;
    }

    @Override
    public PagedResponse<NotificationResponse> getMyNotifications(
            Boolean read,
            String eventType,
            int page,
            int size) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        String normalizedType = normalizeEventTypeFilter(eventType);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(
                        Sort.Order.desc("createdAt"),
                        Sort.Order.desc("notificationId")
                )
        );

        Specification<Notification> spec = NotificationSpecification.withFilters(
                currentUser.getUserId(),
                read,
                normalizedType
        );
        Page<NotificationResponse> result = notificationRepository.findAll(spec, pageable)
                .map(this::toResponse);
        return PagedResponse.from(result);
    }

    @Override
    public NotificationSummaryResponse getMySummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        return buildSummary(currentUser.getUserId());
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<NotificationResponse> getAgentNotifications(
            String search,
            Boolean read,
            String eventType,
            int page,
            int size) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access agent notifications");
        }
        String normalizedType = normalizeEventTypeFilter(eventType);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(
                        Sort.Order.desc("createdAt"),
                        Sort.Order.desc("notificationId")
                )
        );

        Specification<Notification> spec = NotificationSpecification.withAgentFilters(
                currentUser.getUserId(),
                search,
                read,
                normalizedType
        );
        Page<NotificationResponse> result = notificationRepository.findAll(spec, pageable)
                .map(this::toResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public NotificationSummaryResponse getAgentUnreadSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access agent notifications");
        }
        return buildSummary(currentUser.getUserId());
    }

    @Override
    @Transactional
    public NotificationResponse markAgentNotificationRead(Long notificationId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can update agent notifications");
        }
        if (notificationId == null || notificationId <= 0) {
            throw new IllegalArgumentException("Notification ID must be a positive number");
        }

        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        // Safe 404 when owned by another user to avoid cross-agent existence enumeration
        if (notification.getUser() == null
                || !notification.getUser().getUserId().equals(currentUser.getUserId())) {
            throw new ResourceNotFoundException("Notification not found");
        }

        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(LocalDateTime.now());
            notification = notificationRepository.save(notification);
            auditLogService.recordBusinessEvent(
                    "NOTIFICATION_MARKED_READ", "NOTIFICATION", notification.getNotificationId(),
                    "Agent marked own notification #" + notification.getNotificationId() + " as read",
                    "UNREAD", "READ");
        }
        return toResponse(notification);
    }

    @Override
    @Transactional
    public NotificationSummaryResponse markAllAgentNotificationsRead() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can update agent notifications");
        }
        Integer agentId = currentUser.getUserId();
        List<Notification> unread = notificationRepository.findByUser_UserIdAndReadFalse(agentId);
        if (!unread.isEmpty()) {
            LocalDateTime now = LocalDateTime.now();
            for (Notification item : unread) {
                item.setRead(true);
                item.setReadAt(now);
            }
            notificationRepository.saveAll(unread);
        }
        return buildSummary(agentId);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AdminNotificationResponse> getAdminNotifications(
            String search,
            Boolean read,
            String eventType,
            String recipientRole,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view platform notifications");
        }

        String normalizedType = normalizeEventTypeFilter(eventType);
        String normalizedRole = normalizeRoleFilter(recipientRole);
        String normalizedSort = normalizeSortDir(sortDir);

        if (fromDate != null && toDate != null) {
            if (fromDate.isAfter(toDate)) {
                throw new IllegalArgumentException("fromDate must not be after toDate");
            }
            if (ChronoUnit.DAYS.between(fromDate, toDate) + 1 > 366) {
                throw new IllegalArgumentException("Date range must not exceed 366 days");
            }
        }

        LocalDateTime start = fromDate != null ? fromDate.atStartOfDay() : null;
        LocalDateTime end = toDate != null ? toDate.atTime(LocalTime.MAX) : null;

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        Sort.Direction direction = "asc".equals(normalizedSort) ? Sort.Direction.ASC : Sort.Direction.DESC;
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(
                        new Sort.Order(direction, "createdAt"),
                        new Sort.Order(direction, "notificationId")
                )
        );

        Specification<Notification> spec = NotificationSpecification.withAdminFilters(
                search,
                read,
                normalizedType,
                normalizedRole,
                start,
                end
        );
        Integer currentUserId = currentUser.getUserId();
        Page<AdminNotificationResponse> result = notificationRepository.findAll(spec, pageable)
                .map(n -> toAdminResponse(n, currentUserId));
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminNotificationSummaryResponse getAdminSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view platform notification metrics");
        }
        long total = notificationRepository.count();
        long unread = notificationRepository.countByReadFalse();
        long read = notificationRepository.countByReadTrue();
        long myUnread = notificationRepository.countByUser_UserIdAndReadFalse(currentUser.getUserId());
        // No system-alert event type is persisted in the V2 notifications schema.
        return new AdminNotificationSummaryResponse(total, unread, read, null, false, myUnread);
    }

    @Override
    @Transactional
    public NotificationResponse markAsRead(Long notificationId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        if (!notification.getUser().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to update this notification");
        }

        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(LocalDateTime.now());
            notification = notificationRepository.save(notification);
            auditLogService.recordBusinessEvent(
                    "NOTIFICATION_MARKED_READ", "NOTIFICATION", notification.getNotificationId(),
                    "Marked own notification #" + notification.getNotificationId() + " as read",
                    "UNREAD", "READ");
        }

        return toResponse(notification);
    }

    @Override
    @Transactional
    public NotificationSummaryResponse markAllAsRead() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Integer userId = currentUser.getUserId();

        List<Notification> unread = notificationRepository.findByUser_UserIdAndReadFalse(userId);
        if (!unread.isEmpty()) {
            LocalDateTime now = LocalDateTime.now();
            for (Notification item : unread) {
                item.setRead(true);
                item.setReadAt(now);
            }
            notificationRepository.saveAll(unread);
        }

        return buildSummary(userId);
    }

    @Override
    @Transactional
    public NotificationSummaryResponse deleteNotification(Long notificationId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        if (!notification.getUser().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to delete this notification");
        }

        notificationRepository.delete(notification);
        auditLogService.recordBusinessEvent(
                "NOTIFICATION_DELETED", "NOTIFICATION", notificationId,
                "Deleted own notification #" + notificationId,
                null, null);
        return buildSummary(currentUser.getUserId());
    }

    @Override
    @Transactional
    public NotificationSummaryResponse clearAllNotifications() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        notificationRepository.deleteAllByUserId(currentUser.getUserId());
        return buildSummary(currentUser.getUserId());
    }

    @Override
    @Transactional
    public void notifyTicketCreated(Ticket ticket) {
        if (ticket == null || ticket.getCustomer() == null) {
            return;
        }
        String subject = abbreviateSubject(ticket.getSubject());
        persist(
                ticket.getCustomer(),
                ticket,
                "TICKET_CREATED",
                "Ticket #" + ticket.getTicketId() + " created",
                "Your support request \"" + subject + "\" has been submitted."
        );
    }

    @Override
    @Transactional
    public void notifyTicketAssigned(Ticket ticket, User agent) {
        if (ticket == null) {
            return;
        }
        String agentName = agent != null && agent.getName() != null && !agent.getName().isBlank()
                ? agent.getName()
                : "A support agent";
        String subject = abbreviateSubject(ticket.getSubject());
        if (ticket.getCustomer() != null) {
            persist(
                    ticket.getCustomer(),
                    ticket,
                    "TICKET_ASSIGNED",
                    "Agent assigned to ticket #" + ticket.getTicketId(),
                    agentName + " is now assigned to your ticket \"" + subject + "\"."
            );
        }
        // Notify newly assigned agent only (never previous agent on reassignment; skip self-claim noise)
        if (agent != null && !agent.getUserId().equals(getCurrentUserIdOrNull())) {
            persistIfNotDuplicate(
                    agent,
                    ticket,
                    "TICKET_ASSIGNED",
                    "Ticket #" + ticket.getTicketId() + " assigned to you",
                    "Support ticket \"" + subject + "\" has been assigned to your queue."
            );
        }
    }

    @Override
    @Transactional
    public void notifyAgentReplied(Ticket ticket, User author) {
        if (ticket == null || ticket.getCustomer() == null) {
            return;
        }
        String authorName = author != null && author.getName() != null && !author.getName().isBlank()
                ? author.getName()
                : "Support team";
        String subject = abbreviateSubject(ticket.getSubject());
        persist(
                ticket.getCustomer(),
                ticket,
                "AGENT_REPLIED",
                "New reply on ticket #" + ticket.getTicketId(),
                authorName + " posted a public reply on \"" + subject + "\"."
        );
    }

    @Override
    @Transactional
    public void notifyCustomerReplied(Ticket ticket, User customerAuthor) {
        if (ticket == null || ticket.getAssignedAgent() == null) {
            return;
        }
        User assignedAgent = ticket.getAssignedAgent();
        if (customerAuthor != null && customerAuthor.getUserId() != null
                && customerAuthor.getUserId().equals(assignedAgent.getUserId())) {
            return;
        }
        String subject = abbreviateSubject(ticket.getSubject());
        // Never include customer email/phone or raw message body in notifications
        persistIfNotDuplicate(
                assignedAgent,
                ticket,
                "CUSTOMER_REPLIED",
                "Customer replied on ticket #" + ticket.getTicketId(),
                "A customer posted a public reply on \"" + subject + "\"."
        );
    }

    @Override
    @Transactional
    public void notifyPriorityChanged(Ticket ticket, String oldPriority, String newPriority) {
        if (ticket == null || ticket.getAssignedAgent() == null || newPriority == null) {
            return;
        }
        String prev = oldPriority != null ? oldPriority.trim().toUpperCase(Locale.ROOT) : "UNKNOWN";
        String next = newPriority.trim().toUpperCase(Locale.ROOT);
        if (prev.equals(next)) {
            return;
        }
        String subject = abbreviateSubject(ticket.getSubject());
        persistForAgentIfNotActor(
                ticket,
                "PRIORITY_CHANGED",
                "Ticket #" + ticket.getTicketId() + " priority updated",
                "Priority changed from " + prev + " to " + next + " for \"" + subject + "\"."
        );
    }

    @Override
    @Transactional
    public void notifyStatusChanged(Ticket ticket, String newStatus) {
        if (ticket == null || newStatus == null) {
            return;
        }
        String status = newStatus.trim().toUpperCase(Locale.ROOT);
        String subject = abbreviateSubject(ticket.getSubject());

        if (ticket.getCustomer() != null) {
            switch (status) {
                case "RESOLVED" -> persist(
                        ticket.getCustomer(),
                        ticket,
                        "TICKET_RESOLVED",
                        "Ticket #" + ticket.getTicketId() + " resolved",
                        "Your support request \"" + subject + "\" was marked as Resolved."
                );
                case "CLOSED" -> persist(
                        ticket.getCustomer(),
                        ticket,
                        "TICKET_CLOSED",
                        "Ticket #" + ticket.getTicketId() + " closed",
                        "Your support request \"" + subject + "\" has been closed."
                );
                case "OPEN" -> persist(
                        ticket.getCustomer(),
                        ticket,
                        "STATUS_CHANGED",
                        "Ticket #" + ticket.getTicketId() + " status updated",
                        "Your ticket \"" + subject + "\" status changed to Open."
                );
                case "IN_PROGRESS" -> persist(
                        ticket.getCustomer(),
                        ticket,
                        "STATUS_CHANGED",
                        "Ticket #" + ticket.getTicketId() + " is in progress",
                        "Support is actively working on \"" + subject + "\"."
                );
                default -> persist(
                        ticket.getCustomer(),
                        ticket,
                        "STATUS_CHANGED",
                        "Ticket #" + ticket.getTicketId() + " status updated",
                        "Status changed to " + status + " for \"" + subject + "\"."
                );
            }
        }

        String agentEvent = switch (status) {
            case "RESOLVED" -> "TICKET_RESOLVED";
            case "CLOSED" -> "TICKET_CLOSED";
            default -> "STATUS_CHANGED";
        };
        persistForAgentIfNotActor(
                ticket,
                agentEvent,
                "Ticket #" + ticket.getTicketId() + " status updated",
                "Ticket \"" + subject + "\" status changed to " + status.replace('_', ' ') + "."
        );
    }

    @Override
    @Transactional
    public void notifyTicketReopened(Ticket ticket) {
        if (ticket == null) {
            return;
        }
        String subject = abbreviateSubject(ticket.getSubject());
        if (ticket.getCustomer() != null) {
            persist(
                    ticket.getCustomer(),
                    ticket,
                    "TICKET_REOPENED",
                    "Ticket #" + ticket.getTicketId() + " reopened",
                    "Your support request \"" + subject + "\" has been reopened."
            );
        }
        persistForAgentIfNotActor(
                ticket,
                "TICKET_REOPENED",
                "Ticket #" + ticket.getTicketId() + " reopened",
                "Assigned ticket \"" + subject + "\" has been reopened."
        );
    }

    @Override
    @Transactional
    public void notifyFeedbackSubmitted(Ticket ticket, int rating) {
        if (ticket == null) {
            return;
        }
        String subject = abbreviateSubject(ticket.getSubject());
        if (ticket.getCustomer() != null) {
            persist(
                    ticket.getCustomer(),
                    ticket,
                    "FEEDBACK_SUBMITTED",
                    "Feedback saved for ticket #" + ticket.getTicketId(),
                    "Thank you for submitting a " + rating + "/5 rating for \"" + subject + "\"."
            );
        }
        persistForAgentIfNotActor(
                ticket,
                "FEEDBACK_SUBMITTED",
                "Customer rated ticket #" + ticket.getTicketId(),
                "A " + rating + "/5 customer rating was submitted for \"" + subject + "\"."
        );
    }

    private void persistForAgentIfNotActor(
            Ticket ticket,
            String eventType,
            String title,
            String message) {
        if (ticket == null || ticket.getAssignedAgent() == null) {
            return;
        }
        User assignedAgent = ticket.getAssignedAgent();
        Integer actorId = getCurrentUserIdOrNull();
        if (actorId != null && actorId.equals(assignedAgent.getUserId())) {
            return;
        }
        persistIfNotDuplicate(assignedAgent, ticket, eventType, title, message);
    }

    private void persistIfNotDuplicate(
            User recipient,
            Ticket ticket,
            String eventType,
            String title,
            String message) {
        if (recipient == null || recipient.getUserId() == null) {
            return;
        }
        if (ticket != null && ticket.getTicketId() != null) {
            boolean duplicate = notificationRepository
                    .existsByUser_UserIdAndTicket_TicketIdAndEventTypeAndTitleAndMessageAndCreatedAtAfter(
                            recipient.getUserId(),
                            ticket.getTicketId(),
                            eventType,
                            title,
                            message,
                            LocalDateTime.now().minusSeconds(5));
            if (duplicate) {
                return;
            }
        }
        persist(recipient, ticket, eventType, title, message);
    }

    private Integer getCurrentUserIdOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated()
                && auth.getPrincipal() instanceof SupportUserPrincipal principal) {
            return principal.getUserId();
        }
        return null;
    }

    private void persist(
            User recipient,
            Ticket ticket,
            String eventType,
            String title,
            String message) {
        Notification notification = new Notification();
        notification.setUser(recipient);
        notification.setTicket(ticket);
        notification.setEventType(eventType);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setRead(false);
        notificationRepository.save(notification);
    }

    private NotificationSummaryResponse buildSummary(Integer userId) {
        long total = notificationRepository.countByUser_UserId(userId);
        long unread = notificationRepository.countByUser_UserIdAndReadFalse(userId);
        long read = notificationRepository.countByUser_UserIdAndReadTrue(userId);
        return new NotificationSummaryResponse(total, unread, read);
    }

    private String normalizeEventTypeFilter(String eventType) {
        if (eventType == null || eventType.isBlank()) {
            return null;
        }
        String normalized = eventType.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_EVENT_TYPES.contains(normalized)) {
            throw new IllegalArgumentException("Unsupported notification event type filter");
        }
        return normalized;
    }

    private String normalizeRoleFilter(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        String normalized = role.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_ROLES.contains(normalized)) {
            throw new IllegalArgumentException("Unsupported recipient role filter");
        }
        return normalized;
    }

    private String normalizeSortDir(String sortDir) {
        if (sortDir == null || sortDir.isBlank()) {
            return "desc";
        }
        String normalized = sortDir.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(normalized) && !"desc".equals(normalized)) {
            throw new IllegalArgumentException("Unsupported sortDir parameter. Allowed: asc, desc");
        }
        return normalized;
    }

    private AdminNotificationResponse toAdminResponse(Notification notification, Integer currentUserId) {
        User recipient = notification.getUser();
        Ticket ticket = notification.getTicket();
        Integer recipientId = recipient != null ? recipient.getUserId() : null;
        return new AdminNotificationResponse(
                notification.getNotificationId(),
                ticket != null ? ticket.getTicketId() : null,
                ticket != null ? abbreviateSubject(ticket.getSubject()) : null,
                recipientId,
                recipient != null ? recipient.getName() : "Unknown user",
                recipient != null && recipient.getRole() != null
                        ? recipient.getRole().toUpperCase(Locale.ROOT)
                        : "UNKNOWN",
                notification.getEventType(),
                notification.getTitle(),
                notification.getMessage(),
                notification.isRead(),
                notification.getReadAt(),
                notification.getCreatedAt(),
                recipientId != null && recipientId.equals(currentUserId)
        );
    }

    private String abbreviateSubject(String subject) {
        if (subject == null || subject.isBlank()) {
            return "Support Ticket";
        }
        String trimmed = subject.trim();
        return trimmed.length() <= 120 ? trimmed : trimmed.substring(0, 117) + "...";
    }

    private NotificationResponse toResponse(Notification notification) {
        return new NotificationResponse(
                notification.getNotificationId(),
                notification.getTicket() != null ? notification.getTicket().getTicketId() : null,
                notification.getEventType(),
                notification.getTitle(),
                notification.getMessage(),
                notification.isRead(),
                notification.getReadAt(),
                notification.getCreatedAt()
        );
    }
}
