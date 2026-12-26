package com.vcube.customer_support.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AgentCustomerOverviewResponse;
import com.vcube.customer_support.dto.AgentCustomerSummaryRow;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.service.AgentCustomerService;

@RestController
@RequestMapping("/api/customers/agent")
public class AgentCustomerController {

    private final AgentCustomerService agentCustomerService;

    public AgentCustomerController(AgentCustomerService agentCustomerService) {
        this.agentCustomerService = agentCustomerService;
    }

    @GetMapping
    @PreAuthorize("hasRole('AGENT')")
    public PagedResponse<AgentCustomerSummaryRow> getAssignedCustomers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "latestActivity") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return agentCustomerService.getAssignedCustomers(search, status, page, size, sortBy, sortDirection);
    }

    @GetMapping("/summary")
    @PreAuthorize("hasRole('AGENT')")
    public AgentCustomerOverviewResponse getAssignedCustomerSummary() {
        return agentCustomerService.getAssignedCustomerSummary();
    }
}
