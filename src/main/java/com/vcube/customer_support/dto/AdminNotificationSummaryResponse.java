package com.vcube.customer_support.dto;

public record AdminNotificationSummaryResponse(
        long totalNotifications,
        long unreadNotifications,
        long readNotifications,
        Long systemNotifications,
        boolean systemNotificationsSupported,
        long myUnreadNotifications
) {
}
