package com.vcube.customer_support.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminUserDetailResponse;
import com.vcube.customer_support.dto.AdminUserSummaryResponse;
import com.vcube.customer_support.dto.ChangePasswordRequest;
import com.vcube.customer_support.dto.ForgotPasswordRequest;
import com.vcube.customer_support.dto.LoginRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.dto.ResetPasswordRequest;
import com.vcube.customer_support.dto.UpdateProfileRequest;
import com.vcube.customer_support.dto.UserPreferencesRequest;
import com.vcube.customer_support.dto.UserPreferencesResponse;
import com.vcube.customer_support.dto.UserRequest;
import com.vcube.customer_support.dto.UserResponse;
import com.vcube.customer_support.dto.UserRoleRequest;
import com.vcube.customer_support.dto.UserSecurityInfoResponse;
import com.vcube.customer_support.dto.UserStatusRequest;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.UserService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;
    private final AuditLogService auditLogService;

    public UserController(UserService service, AuditLogService auditLogService) {
        this.service = service;
        this.auditLogService = auditLogService;
    }

    @PostMapping("/register")
    public UserResponse register(@Valid @RequestBody UserRequest request) {
        return service.register(request);
    }

    @PostMapping("/login")
    public UserResponse login(@Valid @RequestBody LoginRequest request) {
        return service.login(request.getEmail(), request.getPassword(), request.getExpectedRole());
    }

    @PostMapping("/forgot-password")
    public Map<String, String> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        service.forgotPassword(request.getEmail());
        return Map.of("message", "If the email exists, a reset link has been sent.");
    }

    @PostMapping("/reset-password")
    public Map<String, String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        service.resetPassword(request.getToken(), request.getPassword());
        return Map.of("message", "Password updated successfully.");
    }

    @GetMapping("/me")
    public UserResponse getCurrentUser() {
        return service.getCurrentUser();
    }

    @PutMapping("/me")
    public UserResponse updateCurrentUserProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return service.updateCurrentUserProfile(request);
    }

    @PostMapping("/change-password")
    public Map<String, String> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        service.changeCurrentUserPassword(request);
        return Map.of("message", "Password changed successfully.");
    }

    @GetMapping("/me/security-info")
    public UserSecurityInfoResponse getCurrentUserSecurityInfo() {
        return service.getCurrentUserSecurityInfo();
    }

    @GetMapping("/me/preferences")
    public UserPreferencesResponse getCurrentUserPreferences() {
        return service.getCurrentUserPreferences();
    }

    @PutMapping("/me/preferences")
    public UserPreferencesResponse updateCurrentUserPreferences(
            @Valid @RequestBody UserPreferencesRequest request) {
        return service.updateCurrentUserPreferences(request);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<UserResponse> getAllUsers() {
        return service.getAllUsers();
    }

    @GetMapping("/paged")
    @PreAuthorize("hasRole('ADMIN')")
    public PagedResponse<UserResponse> getUsersPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return service.getUsersPaged(search, role, active, page, size, sortBy, sortDir);
    }

    @GetMapping("/summary")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminUserSummaryResponse getAdminUserSummary() {
        return service.getAdminUserSummary();
    }

    @GetMapping("/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportUsersCsv(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        byte[] csv = service.exportUsersCsv(search, role, active, sortBy, sortDir);
        SupportUserPrincipal currentAdmin = SecurityUtils.requireCurrentUser();
        auditLogService.recordSecurityEvent(
                currentAdmin.getUserId(), currentAdmin.getName(), "ADMIN",
                "REPORT_EXPORTED", "REPORT", "USERS_EXPORT",
                "Exported users directory as CSV",
                "SUCCESS");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"resolvedesk-users.csv\"")
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminUserDetailResponse getAdminUserDetail(@PathVariable Integer id) {
        return service.getAdminUserDetail(id);
    }

    @GetMapping("/agents")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public List<UserResponse> getAgents() {
        return service.getAgents();
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse updateUserStatus(
            @PathVariable Integer id,
            @Valid @RequestBody UserStatusRequest request) {
        return service.updateUserStatus(id, request.getActive());
    }

    @PutMapping("/{id}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse updateUserRole(
            @PathVariable Integer id,
            @Valid @RequestBody UserRoleRequest request) {
        return service.updateUserRole(id, request.getRole());
    }
}
