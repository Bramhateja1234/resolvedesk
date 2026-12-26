package com.vcube.customer_support.controller;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminAssignmentHistoryRow;
import com.vcube.customer_support.dto.AssignmentRequest;
import com.vcube.customer_support.dto.AssignmentResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.service.AssignmentService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/assignments")
public class AssignmentController {

    private final AssignmentService service;

    public AssignmentController(AssignmentService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public AssignmentResponse assignTicket(@Valid @RequestBody AssignmentRequest request) {
        return service.assignTicket(request);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<AssignmentResponse> getAllAssignments() {
        return service.getAllAssignments();
    }

    @GetMapping("/paged")
    @PreAuthorize("hasRole('ADMIN')")
    public PagedResponse<AdminAssignmentHistoryRow> getAssignmentsPaged(
            @RequestParam(required = false) Integer agentId,
            @RequestParam(required = false) String assignmentStatus,
            @RequestParam(required = false) String ticketStatus,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return service.getAssignmentsPaged(
                agentId, assignmentStatus, ticketStatus, priority, categoryId, search, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public AssignmentResponse getAssignmentById(@PathVariable Long id) {
        return service.getAssignmentById(id);
    }

    @GetMapping("/agent/{agentId}")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public List<AssignmentResponse> getAssignmentsByAgent(@PathVariable Integer agentId) {
        return service.getAssignmentsByAgent(agentId);
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public String updateAssignmentStatus(
            @PathVariable Long id,
            @RequestParam String status) {
        service.updateAssignmentStatus(id, status);
        return "Assignment status updated successfully";
    }
}
