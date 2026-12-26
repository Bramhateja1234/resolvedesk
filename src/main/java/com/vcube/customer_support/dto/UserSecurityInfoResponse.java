package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record UserSecurityInfoResponse(
        LocalDateTime lastLoginAt,
        boolean accountActive,
        boolean passwordChangeSupported,
        boolean twoFactorSupported,
        boolean sessionManagementSupported,
        boolean profilePhotoSupported,
        boolean emailChangeSupported
) {
}
