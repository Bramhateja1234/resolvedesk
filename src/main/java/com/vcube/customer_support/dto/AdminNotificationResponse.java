package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AdminNotificationResponse(
        Long notificationId,
        Long ticketId,
        String ticketSubject,
        Integer recipientId,
        String recipientName,
        String recipientRole,
        String eventType,
        String title,
        String message,
        boolean read,
        LocalDateTime readAt,
        LocalDateTime createdAt,
        boolean ownedByCurrentUser
) {
}
