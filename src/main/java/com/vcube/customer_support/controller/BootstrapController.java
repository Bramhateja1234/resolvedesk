package com.vcube.customer_support.controller;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminBootstrapRequest;
import com.vcube.customer_support.dto.UserResponse;
import com.vcube.customer_support.service.AdminBootstrapService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/bootstrap")
@Tag(name = "Admin Bootstrap", description = "One-time initial administrator setup protected by deployment token")
public class BootstrapController {

    private final AdminBootstrapService bootstrapService;

    public BootstrapController(AdminBootstrapService bootstrapService) {
        this.bootstrapService = bootstrapService;
    }

    @GetMapping("/status")
    @Operation(summary = "Check whether initial admin bootstrap is currently available")
    public Map<String, Boolean> status() {
        return Map.of("bootstrapAvailable", bootstrapService.isBootstrapAvailable());
    }

    @PostMapping("/admin")
    @Operation(summary = "Create the first ADMIN account once when no ADMIN exists")
    public UserResponse bootstrapAdmin(
            @Valid @RequestBody AdminBootstrapRequest request,
            @RequestHeader(value = "X-Bootstrap-Token", required = false) String headerToken) {
        return bootstrapService.bootstrapInitialAdmin(request, headerToken);
    }
}
