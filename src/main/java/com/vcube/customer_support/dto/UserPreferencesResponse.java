package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record UserPreferencesResponse(
        String theme,
        String language,
        String timezone,
        String dateFormat,
        boolean emailNotifications,
        boolean inAppNotifications,
        boolean ticketAssignmentAlerts,
        boolean ticketStatusAlerts,
        boolean systemAlerts,
        LocalDateTime updatedAt
) {
}
