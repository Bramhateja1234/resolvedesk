package com.vcube.customer_support.service;

import java.time.LocalDate;

import com.vcube.customer_support.dto.AuditLogResponse;
import com.vcube.customer_support.dto.AuditLogSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;

public interface AuditLogService {

    void recordBusinessEvent(
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String oldValue,
            String newValue);

    void recordBusinessEventForActor(
            Integer actorUserId,
            String actorName,
            String actorRole,
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String oldValue,
            String newValue);

    void recordSecurityEvent(
            Integer actorUserId,
            String actorName,
            String actorRole,
            String actionType,
            String resourceType,
            Object resourceId,
            String description,
            String outcome);

    AuditLogSummaryResponse getAdminSummary();

    PagedResponse<AuditLogResponse> getAdminLogsPaged(
            String search,
            String actionType,
            String resourceType,
            String actorRole,
            String outcome,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortDir);

    byte[] exportAdminLogsCsv(
            String search,
            String actionType,
            String resourceType,
            String actorRole,
            String outcome,
            LocalDate fromDate,
            LocalDate toDate,
            String sortDir);
}
