package com.vcube.customer_support.service;

import java.time.LocalDate;

import com.vcube.customer_support.dto.AdminNotificationResponse;
import com.vcube.customer_support.dto.AdminNotificationSummaryResponse;
import com.vcube.customer_support.dto.NotificationResponse;
import com.vcube.customer_support.dto.NotificationSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;

public interface NotificationService {

    PagedResponse<NotificationResponse> getMyNotifications(Boolean read, String eventType, int page, int size);

    NotificationSummaryResponse getMySummary();

    PagedResponse<NotificationResponse> getAgentNotifications(
            String search,
            Boolean read,
            String eventType,
            int page,
            int size);

    NotificationSummaryResponse getAgentUnreadSummary();

    NotificationResponse markAgentNotificationRead(Long notificationId);

    NotificationSummaryResponse markAllAgentNotificationsRead();

    PagedResponse<AdminNotificationResponse> getAdminNotifications(
            String search,
            Boolean read,
            String eventType,
            String recipientRole,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortDir);

    AdminNotificationSummaryResponse getAdminSummary();

    NotificationResponse markAsRead(Long notificationId);

    NotificationSummaryResponse markAllAsRead();

    NotificationSummaryResponse deleteNotification(Long notificationId);

    NotificationSummaryResponse clearAllNotifications();

    void notifyTicketCreated(Ticket ticket);

    void notifyTicketAssigned(Ticket ticket, User agent);

    void notifyAgentReplied(Ticket ticket, User author);

    void notifyCustomerReplied(Ticket ticket, User customerAuthor);

    void notifyPriorityChanged(Ticket ticket, String oldPriority, String newPriority);

    void notifyStatusChanged(Ticket ticket, String newStatus);

    void notifyTicketReopened(Ticket ticket);

    void notifyFeedbackSubmitted(Ticket ticket, int rating);
}
