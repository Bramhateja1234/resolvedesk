package com.vcube.customer_support.controller;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AgentReportResponse;
import com.vcube.customer_support.service.AgentReportService;

@RestController
@RequestMapping("/api/reports/agent")
public class AgentReportsController {

    private final AgentReportService service;

    public AgentReportsController(AgentReportService service) {
        this.service = service;
    }

    @GetMapping("/overview")
    @PreAuthorize("hasRole('AGENT')")
    public AgentReportResponse getOverview(
            @RequestParam(required = false, defaultValue = "LAST_30_DAYS") String range,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.getAgentReportOverview(range, fromDate, toDate);
    }
}
