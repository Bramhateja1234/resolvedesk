package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class NotificationResponse {

    private final Long notificationId;
    private final Long ticketId;
    private final String eventType;
    private final String title;
    private final String message;
    private final boolean read;
    private final LocalDateTime readAt;
    private final LocalDateTime createdAt;

    public NotificationResponse(
            Long notificationId,
            Long ticketId,
            String eventType,
            String title,
            String message,
            boolean read,
            LocalDateTime readAt,
            LocalDateTime createdAt) {
        this.notificationId = notificationId;
        this.ticketId = ticketId;
        this.eventType = eventType;
        this.title = title;
        this.message = message;
        this.read = read;
        this.readAt = readAt;
        this.createdAt = createdAt;
    }

    public Long getNotificationId() {
        return notificationId;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public String getEventType() {
        return eventType;
    }

    public String getTitle() {
        return title;
    }

    public String getMessage() {
        return message;
    }

    public boolean isRead() {
        return read;
    }

    public LocalDateTime getReadAt() {
        return readAt;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
