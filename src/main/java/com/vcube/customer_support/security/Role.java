package com.vcube.customer_support.security;

import java.util.Locale;

public enum Role {
    CUSTOMER,
    AGENT,
    ADMIN;

    public String authority() {
        return "ROLE_" + name();
    }

    public static Role fromString(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Role cannot be blank");
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        if (normalized.startsWith("ROLE_")) {
            normalized = normalized.substring(5);
        }
        return Role.valueOf(normalized);
    }
}
