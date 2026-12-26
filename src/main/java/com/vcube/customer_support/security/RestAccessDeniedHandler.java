package com.vcube.customer_support.security;

import java.io.IOException;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import com.vcube.customer_support.exception.ApiErrorResponse;
import com.vcube.customer_support.service.AuditLogService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.ObjectMapper;

@Component
public class RestAccessDeniedHandler implements AccessDeniedHandler {

    private final ObjectMapper objectMapper;
    private final AuditLogService auditLogService;

    public RestAccessDeniedHandler(ObjectMapper objectMapper, AuditLogService auditLogService) {
        this.objectMapper = objectMapper;
        this.auditLogService = auditLogService;
    }

    @Override
    public void handle(
            HttpServletRequest request,
            HttpServletResponse response,
            AccessDeniedException accessDeniedException) throws IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Integer actorId = null;
        String actorName = "Anonymous";
        String actorRole = "ANONYMOUS";
        if (auth != null && auth.getPrincipal() instanceof SupportUserPrincipal principal) {
            actorId = principal.getUserId();
            actorName = principal.getName();
            actorRole = principal.getRole() != null ? principal.getRole().name() : "ANONYMOUS";
        }
        String safePath = request.getRequestURI();
        auditLogService.recordSecurityEvent(
                actorId, actorName, actorRole,
                "ACCESS_DENIED", "ENDPOINT", safePath,
                "Unauthorized access attempt to " + safePath,
                "FAILURE");

        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiErrorResponse body = new ApiErrorResponse(
                HttpStatus.FORBIDDEN.value(),
                HttpStatus.FORBIDDEN.getReasonPhrase(),
                "You do not have permission to perform this action",
                request.getRequestURI(),
                null
        );
        objectMapper.writeValue(response.getOutputStream(), body);
    }
}
