package com.vcube.customer_support.controller;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminNotificationResponse;
import com.vcube.customer_support.dto.AdminNotificationSummaryResponse;
import com.vcube.customer_support.dto.NotificationResponse;
import com.vcube.customer_support.dto.NotificationSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.service.NotificationService;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public PagedResponse<NotificationResponse> getMyNotifications(
            @RequestParam(required = false) Boolean read,
            @RequestParam(required = false) String eventType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return notificationService.getMyNotifications(read, eventType, page, size);
    }

    @GetMapping("/summary")
    public NotificationSummaryResponse getMySummary() {
        return notificationService.getMySummary();
    }

    @GetMapping("/agent")
    @PreAuthorize("hasRole('AGENT')")
    public PagedResponse<NotificationResponse> getAgentNotifications(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean read,
            @RequestParam(required = false) String eventType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return notificationService.getAgentNotifications(search, read, eventType, page, size);
    }

    @GetMapping("/agent/unread-count")
    @PreAuthorize("hasRole('AGENT')")
    public NotificationSummaryResponse getAgentUnreadSummary() {
        return notificationService.getAgentUnreadSummary();
    }

    @PatchMapping("/agent/{notificationId}/read")
    @PreAuthorize("hasRole('AGENT')")
    public NotificationResponse markAgentNotificationRead(@PathVariable Long notificationId) {
        return notificationService.markAgentNotificationRead(notificationId);
    }

    @PatchMapping("/agent/read-all")
    @PreAuthorize("hasRole('AGENT')")
    public NotificationSummaryResponse markAllAgentNotificationsRead() {
        return notificationService.markAllAgentNotificationsRead();
    }

    @GetMapping("/admin/summary")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminNotificationSummaryResponse getAdminSummary() {
        return notificationService.getAdminSummary();
    }

    @GetMapping("/admin/paged")
    @PreAuthorize("hasRole('ADMIN')")
    public PagedResponse<AdminNotificationResponse> getAdminNotifications(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean read,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) String recipientRole,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return notificationService.getAdminNotifications(
                search,
                read,
                eventType,
                recipientRole,
                fromDate,
                toDate,
                page,
                size,
                sortDir
        );
    }

    @PatchMapping("/{id}/read")
    public NotificationResponse markAsRead(@PathVariable Long id) {
        return notificationService.markAsRead(id);
    }

    @PatchMapping("/read-all")
    public NotificationSummaryResponse markAllAsRead() {
        return notificationService.markAllAsRead();
    }

    @DeleteMapping("/{id}")
    public NotificationSummaryResponse deleteNotification(@PathVariable Long id) {
        return notificationService.deleteNotification(id);
    }

    @DeleteMapping
    public NotificationSummaryResponse clearAllNotifications() {
        return notificationService.clearAllNotifications();
    }
}
