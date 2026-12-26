package com.vcube.customer_support.config;

import java.nio.charset.StandardCharsets;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;

@Component
@Profile("prod")
public class ProdEnvironmentValidator {

    private final String jwtSecret;
    private final String dbPassword;
    private final String allowedOrigins;

    public ProdEnvironmentValidator(
            @Value("${app.jwt.secret:}") String jwtSecret,
            @Value("${spring.datasource.password:}") String dbPassword,
            @Value("${app.cors.allowed-origins:}") String allowedOrigins) {
        this.jwtSecret = jwtSecret;
        this.dbPassword = dbPassword;
        this.allowedOrigins = allowedOrigins;
    }

    @PostConstruct
    void validate() {
        if (jwtSecret == null || jwtSecret.isBlank()
                || jwtSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("Production startup blocked: JWT_SECRET must be set (>= 32 bytes).");
        }
        if (dbPassword == null || dbPassword.isBlank()) {
            throw new IllegalStateException("Production startup blocked: DB_PASSWORD must be set.");
        }
        if (allowedOrigins == null || allowedOrigins.isBlank() || allowedOrigins.contains("*")) {
            throw new IllegalStateException("Production startup blocked: CORS_ALLOWED_ORIGINS must specify explicit origins.");
        }
    }
}
