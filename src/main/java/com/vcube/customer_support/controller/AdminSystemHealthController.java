package com.vcube.customer_support.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminSystemHealthResponse;
import com.vcube.customer_support.service.AdminSystemHealthService;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminSystemHealthController {

    private final AdminSystemHealthService healthService;

    public AdminSystemHealthController(AdminSystemHealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping("/system-health")
    public AdminSystemHealthResponse getSystemHealth() {
        return healthService.getSystemHealth();
    }
}
