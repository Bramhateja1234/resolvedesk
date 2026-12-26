package com.vcube.customer_support.service.impl;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminAssignmentHistoryRow;
import com.vcube.customer_support.dto.AssignmentRequest;
import com.vcube.customer_support.dto.AssignmentResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.AssignmentSpecification;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.Role;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AssignmentService;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.NotificationService;

@Service
public class AssignmentServiceImpl implements AssignmentService {

    private static final Set<String> ALLOWED_ASSIGNMENT_STATUSES =
            Set.of("ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED");

    private final TicketAssignmentRepository assignmentRepository;
    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public AssignmentServiceImpl(
            TicketAssignmentRepository assignmentRepository,
            TicketRepository ticketRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            AuditLogService auditLogService) {
        this.assignmentRepository = assignmentRepository;
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Override
    @Transactional
    public AssignmentResponse assignTicket(AssignmentRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can assign tickets via /api/assignments");
        }

        Ticket ticket = ticketRepository.findByIdForUpdate(request.getTicketId())
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        User agent = userRepository.findById(request.getAgentId())
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found"));

        if (Role.fromString(agent.getRole()) != Role.AGENT) {
            throw new IllegalArgumentException("Target user must have AGENT role");
        }
        if (!agent.isActive()) {
            throw new IllegalArgumentException("Target agent account is deactivated");
        }

        User actor = userRepository.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        List<TicketAssignment> previous = assignmentRepository
                .findByTicket_TicketIdOrderByAssignedAtDesc(ticket.getTicketId());
        for (TicketAssignment prev : previous) {
            if ("ASSIGNED".equalsIgnoreCase(prev.getAssignmentStatus())
                    || "IN_PROGRESS".equalsIgnoreCase(prev.getAssignmentStatus())) {
                prev.setAssignmentStatus("REASSIGNED");
                assignmentRepository.save(prev);
            }
        }

        String prevAgentName = ticket.getAssignedAgent() != null ? ticket.getAssignedAgent().getName() : "Unassigned";
        boolean wasAssigned = ticket.getAssignedAgent() != null;
        ticket.setAssignedAgent(agent);
        if ("OPEN".equalsIgnoreCase(ticket.getStatus())) {
            ticket.setStatus("IN_PROGRESS");
        }
        ticketRepository.save(ticket);

        TicketAssignment assignment = new TicketAssignment();
        assignment.setTicket(ticket);
        assignment.setAgent(agent);
        assignment.setAssignedBy(actor);
        assignment.setAssignmentStatus("ASSIGNED");

        TicketAssignment saved = assignmentRepository.save(assignment);
        notificationService.notifyTicketAssigned(ticket, agent);
        auditLogService.recordBusinessEvent(
                wasAssigned ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED",
                "TICKET",
                ticket.getTicketId(),
                (wasAssigned ? "Reassigned" : "Assigned") + " ticket #" + ticket.getTicketId() + " to " + agent.getName(),
                prevAgentName,
                agent.getName());
        return toResponse(saved);
    }

    @Override
    public List<AssignmentResponse> getAllAssignments() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view all assignments");
        }

        return assignmentRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AdminAssignmentHistoryRow> getAssignmentsPaged(
            Integer agentId,
            String assignmentStatus,
            String ticketStatus,
            String priority,
            Integer categoryId,
            String search,
            int page,
            int size) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view assignment history");
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(Sort.Order.desc("assignedAt"), Sort.Order.desc("assignmentId"))
        );

        Page<TicketAssignment> pageResult = assignmentRepository.findAll(
                AssignmentSpecification.withFilters(agentId, assignmentStatus, ticketStatus, priority, categoryId, search),
                pageable
        );

        List<TicketAssignment> rows = pageResult.getContent();
        Set<Long> ticketIds = rows.stream()
                .filter(r -> r.getTicket() != null && r.getTicket().getTicketId() != null)
                .map(r -> r.getTicket().getTicketId())
                .collect(Collectors.toSet());

        // Derive previous agent in one batch query without fabricating unavailable records
        Map<Long, User> previousAgentByAssignmentId = new HashMap<>();
        if (!ticketIds.isEmpty()) {
            List<TicketAssignment> timeline = assignmentRepository
                    .findByTicket_TicketIdInOrderByAssignedAtAscAssignmentIdAsc(ticketIds);
            Map<Long, User> lastAgentByTicket = new HashMap<>();
            for (TicketAssignment ev : timeline) {
                if (ev.getTicket() == null || ev.getTicket().getTicketId() == null) continue;
                Long tId = ev.getTicket().getTicketId();
                User prev = lastAgentByTicket.get(tId);
                if (prev != null) {
                    previousAgentByAssignmentId.put(ev.getAssignmentId(), prev);
                }
                if (ev.getAgent() != null) {
                    lastAgentByTicket.put(tId, ev.getAgent());
                }
            }
        }

        List<AdminAssignmentHistoryRow> content = new ArrayList<>(rows.size());
        for (TicketAssignment row : rows) {
            Ticket t = row.getTicket();
            User prev = previousAgentByAssignmentId.get(row.getAssignmentId());
            User ag = row.getAgent();
            User actor = row.getAssignedBy();
            content.add(new AdminAssignmentHistoryRow(
                    row.getAssignmentId(),
                    t != null ? t.getTicketId() : null,
                    t != null ? t.getSubject() : null,
                    t != null ? t.getStatus() : null,
                    t != null ? t.getPriority() : null,
                    t != null && t.getCategory() != null ? t.getCategory().getCategoryName() : null,
                    t != null && t.getCustomer() != null ? t.getCustomer().getName() : null,
                    prev != null ? prev.getUserId() : null,
                    prev != null ? prev.getName() : null,
                    ag != null ? ag.getUserId() : null,
                    ag != null ? ag.getName() : null,
                    actor != null ? actor.getUserId() : null,
                    actor != null ? actor.getName() : null,
                    row.getAssignedAt(),
                    row.getAssignmentStatus()
            ));
        }

        return new PagedResponse<>(
                content,
                pageResult.getNumber(),
                pageResult.getSize(),
                pageResult.getTotalElements(),
                pageResult.getTotalPages(),
                pageResult.isFirst(),
                pageResult.isLast()
        );
    }

    @Override
    public AssignmentResponse getAssignmentById(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        TicketAssignment assignment = assignmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Assignment not found"));

        if (!currentUser.isAdmin() && !assignment.getAgent().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to access this assignment");
        }

        return toResponse(assignment);
    }

    @Override
    public List<AssignmentResponse> getAssignmentsByAgent(Integer agentId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.getUserId().equals(agentId)) {
            throw new AccessDeniedException("You do not have permission to view another agent's assignments");
        }

        return assignmentRepository.findByAgent_UserId(agentId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public void updateAssignmentStatus(Long id, String status) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        String normalized = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_ASSIGNMENT_STATUSES.contains(normalized)) {
            throw new IllegalArgumentException(
                    "Assignment status must be one of: ASSIGNED, IN_PROGRESS, COMPLETED, CANCELLED");
        }

        TicketAssignment assignment = assignmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Assignment not found"));

        if (!currentUser.isAdmin() && !assignment.getAgent().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to update this assignment");
        }

        assignment.setAssignmentStatus(normalized);
        assignmentRepository.save(assignment);
    }

    private AssignmentResponse toResponse(TicketAssignment assignment) {
        return new AssignmentResponse(
                assignment.getAssignmentId(),
                assignment.getTicket().getTicketId(),
                assignment.getTicket().getSubject(),
                assignment.getTicket().getStatus(),
                assignment.getAgent().getUserId(),
                assignment.getAgent().getName(),
                assignment.getAssignedBy() != null ? assignment.getAssignedBy().getUserId() : null,
                assignment.getAssignedBy() != null ? assignment.getAssignedBy().getName() : null,
                assignment.getAssignedAt(),
                assignment.getAssignmentStatus()
        );
    }
}
