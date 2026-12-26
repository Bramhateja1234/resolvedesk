package com.vcube.customer_support.service.impl;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminBootstrapRequest;
import com.vcube.customer_support.dto.UserResponse;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.security.Role;
import com.vcube.customer_support.service.AdminBootstrapService;

@Service
public class AdminBootstrapServiceImpl implements AdminBootstrapService {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapServiceImpl.class);
    private static final int MIN_BOOTSTRAP_TOKEN_LENGTH = 24;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final String configuredBootstrapToken;
    private final Object bootstrapLock = new Object();

    public AdminBootstrapServiceImpl(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Value("${app.bootstrap.token:}") String configuredBootstrapToken) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.configuredBootstrapToken = configuredBootstrapToken == null ? "" : configuredBootstrapToken.trim();
    }

    @Override
    public boolean isBootstrapAvailable() {
        return isTokenConfigured() && userRepository.countByRoleIgnoreCase(Role.ADMIN.name()) == 0;
    }

    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public UserResponse bootstrapInitialAdmin(AdminBootstrapRequest request, String headerToken) {
        if (!isTokenConfigured()) {
            throw new IllegalStateException("Initial admin bootstrap is disabled because ADMIN_BOOTSTRAP_TOKEN is not configured");
        }

        String suppliedToken = (headerToken != null && !headerToken.isBlank())
                ? headerToken.trim()
                : (request.getBootstrapToken() != null ? request.getBootstrapToken().trim() : "");

        if (suppliedToken.isEmpty() || !constantTimeEquals(configuredBootstrapToken, suppliedToken)) {
            throw new BadCredentialsException("Invalid bootstrap token");
        }

        synchronized (bootstrapLock) {
            if (userRepository.countByRoleIgnoreCase(Role.ADMIN.name()) > 0) {
                throw new ConflictException("Initial admin setup has already been completed");
            }

            String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
            if (userRepository.existsByEmail(normalizedEmail)) {
                throw new ConflictException("Email is already registered and cannot be escalated via bootstrap");
            }

            User admin = new User();
            admin.setName(request.getName().trim());
            admin.setEmail(normalizedEmail);
            admin.setPassword(passwordEncoder.encode(request.getPassword()));
            admin.setPhone(request.getPhone() != null ? request.getPhone().trim() : null);
            admin.setRole(Role.ADMIN.name());
            admin.setActive(true);

            User saved = userRepository.save(admin);
            log.info("Initial administrator account created with userId={}", saved.getUserId());

            String token = jwtService.generateToken(saved);
            return new UserResponse(
                    saved.getUserId(),
                    saved.getName(),
                    saved.getEmail(),
                    saved.getRole(),
                    saved.getPhone(),
                    saved.isActive(),
                    saved.getCreatedAt(),
                    token,
                    "Bearer"
            );
        }
    }

    private boolean isTokenConfigured() {
        return configuredBootstrapToken.length() >= MIN_BOOTSTRAP_TOKEN_LENGTH;
    }

    private boolean constantTimeEquals(String expected, String actual) {
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                actual.getBytes(StandardCharsets.UTF_8)
        );
    }
}
