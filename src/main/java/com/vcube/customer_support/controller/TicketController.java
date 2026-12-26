package com.vcube.customer_support.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AgentClaimTicketResponse;
import com.vcube.customer_support.dto.AgentTicketSummaryResponse;
import com.vcube.customer_support.dto.AgentTicketWorkspaceResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketPreviewResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketResponse;
import com.vcube.customer_support.dto.ClassificationOverrideRequest;
import com.vcube.customer_support.dto.FeedbackRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.dto.SuggestedResponseDto;
import com.vcube.customer_support.dto.TicketRequest;
import com.vcube.customer_support.dto.TicketResponse;
import com.vcube.customer_support.dto.TicketSummaryResponse;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.SuggestedResponseService;
import com.vcube.customer_support.service.TicketService;
import com.vcube.customer_support.service.TicketSummaryService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;
    private final TicketSummaryService summaryService;
    private final SuggestedResponseService suggestedResponseService;
    private final AuditLogService auditLogService;

    public TicketController(
            TicketService service,
            TicketSummaryService summaryService,
            SuggestedResponseService suggestedResponseService,
            AuditLogService auditLogService) {
        this.service = service;
        this.summaryService = summaryService;
        this.suggestedResponseService = suggestedResponseService;
        this.auditLogService = auditLogService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    public TicketResponse createTicket(@Valid @RequestBody TicketRequest request) {
        return service.createTicket(request);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public List<TicketResponse> getAllTickets() {
        return service.getAllTickets();
    }

    @GetMapping("/paged")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public PagedResponse<TicketResponse> getTicketsPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) Integer assignedAgentId,
            @RequestParam(required = false) Boolean unassignedOnly,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return service.getTicketsPaged(
                search, status, priority, categoryId, assignedAgentId,
                unassignedOnly, fromDate, toDate, page, size, sortBy, sortDir);
    }

    @GetMapping("/my")
    public List<TicketResponse> getMyTickets() {
        return service.getMyTickets();
    }

    @GetMapping("/my/paged")
    public PagedResponse<TicketResponse> getMyTicketsPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return service.getMyTicketsPaged(
                search, status, priority, categoryId, fromDate, toDate, page, size, sortBy, sortDir);
    }

    @GetMapping("/agent/my-tickets")
    @PreAuthorize("hasRole('AGENT')")
    public PagedResponse<AgentTicketSummaryResponse> getAgentMyTicketsPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) Integer customerId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return service.getAgentMyTicketsPaged(
                search, status, priority, categoryId, customerId, fromDate, toDate, page, size, sortBy, sortDirection);
    }

    @GetMapping("/agent/{id}/workspace")
    @PreAuthorize("hasRole('AGENT')")
    public AgentTicketWorkspaceResponse getAgentTicketWorkspace(@PathVariable Long id) {
        return service.getAgentTicketWorkspace(id);
    }

    @GetMapping("/agent/unassigned")
    @PreAuthorize("hasRole('AGENT')")
    public PagedResponse<AgentUnassignedTicketResponse> getAgentUnassignedTicketsPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return service.getAgentUnassignedTicketsPaged(
                search, status, priority, categoryId, fromDate, toDate, page, size, sortBy, sortDirection);
    }

    @GetMapping("/agent/unassigned/{ticketId}/preview")
    @PreAuthorize("hasRole('AGENT')")
    public AgentUnassignedTicketPreviewResponse getAgentUnassignedTicketPreview(@PathVariable Long ticketId) {
        return service.getAgentUnassignedTicketPreview(ticketId);
    }

    @PostMapping("/agent/{ticketId}/claim")
    @PreAuthorize("hasRole('AGENT')")
    public AgentClaimTicketResponse claimTicketForAgent(@PathVariable Long ticketId) {
        return service.claimTicketForAgent(ticketId);
    }

    @GetMapping("/queue")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public PagedResponse<TicketResponse> getUnassignedQueuePaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return service.getUnassignedQueuePaged(
                search, priority, categoryId, fromDate, toDate, page, size, sortBy, sortDir);
    }

    @GetMapping("/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportTicketsCsv(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) Integer assignedAgentId,
            @RequestParam(required = false) Boolean unassignedOnly,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        byte[] csv = service.exportTicketsCsv(
                search, status, priority, categoryId, assignedAgentId,
                unassignedOnly, fromDate, toDate, sortBy, sortDir);
        SupportUserPrincipal currentAdmin = SecurityUtils.requireCurrentUser();
        auditLogService.recordSecurityEvent(
                currentAdmin.getUserId(), currentAdmin.getName(), "ADMIN",
                "REPORT_EXPORTED", "REPORT", "TICKETS_EXPORT",
                "Exported tickets list as CSV",
                "SUCCESS");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"resolvedesk-tickets.csv\"")
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/{id}")
    public TicketResponse getTicketById(@PathVariable Long id) {
        return service.getTicketById(id);
    }

    @GetMapping("/user/{customerId}")
    public List<TicketResponse> getTicketsByCustomer(@PathVariable Integer customerId) {
        return service.getTicketsByCustomer(customerId);
    }

    @PostMapping("/{id}/claim")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketResponse claimTicket(@PathVariable Long id) {
        return service.claimTicket(id);
    }

    @PostMapping("/{id}/reassign")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketResponse reassignTicket(
            @PathVariable Long id,
            @RequestParam Integer agentId) {
        return service.reassignTicket(id, agentId);
    }

    @PutMapping("/{id}/status")
    public TicketResponse updateTicketStatus(
            @PathVariable Long id,
            @RequestParam String status) {
        return service.updateTicketStatus(id, status);
    }

    @PostMapping("/{id}/close")
    public TicketResponse closeTicket(@PathVariable Long id) {
        return service.closeTicket(id);
    }

    @PostMapping("/{id}/reopen")
    public TicketResponse reopenTicket(@PathVariable Long id) {
        return service.reopenTicket(id);
    }

    @PutMapping("/{id}/priority")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketResponse updateTicketPriority(
            @PathVariable Long id,
            @RequestParam String priority) {
        return service.updateTicketPriority(id, priority);
    }

    @PutMapping("/{id}/classification")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketResponse overrideClassification(
            @PathVariable Long id,
            @Valid @RequestBody ClassificationOverrideRequest request) {
        return service.overrideClassification(id, request);
    }

    @GetMapping("/{id}/summary")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketSummaryResponse getSummary(@PathVariable Long id) {
        return summaryService.getOrGenerateSummary(id, false);
    }

    @PostMapping("/{id}/summary/regenerate")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public TicketSummaryResponse regenerateSummary(@PathVariable Long id) {
        return summaryService.getOrGenerateSummary(id, true);
    }

    @PostMapping("/{id}/suggested-response")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public SuggestedResponseDto getSuggestedResponse(@PathVariable Long id) {
        return suggestedResponseService.generateSuggestedResponse(id);
    }

    @PostMapping("/{id}/feedback")
    @PreAuthorize("hasRole('CUSTOMER')")
    public TicketResponse submitFeedback(
            @PathVariable Long id,
            @Valid @RequestBody FeedbackRequest request) {
        return service.submitFeedback(id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public String deleteTicket(@PathVariable Long id) {
        service.deleteTicket(id);
        return "Ticket deleted successfully";
    }
}
