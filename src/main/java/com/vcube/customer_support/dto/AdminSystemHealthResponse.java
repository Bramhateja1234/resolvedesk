package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

public record AdminSystemHealthResponse(
        String overallStatus,
        BackendHealth backend,
        DatabaseHealth database,
        ApiHealth api,
        AiHealth ai,
        EmailHealth email,
        SecurityHealth security,
        LocalDateTime checkedAt
) {
    public record BackendHealth(
            String status,
            long uptimeSeconds,
            String appVersion,
            List<String> activeProfiles,
            String jvmName,
            String javaVersion,
            long heapUsedMb,
            long heapMaxMb,
            int availableProcessors,
            Double systemCpuLoadPercent
    ) {
    }

    public record DatabaseHealth(
            String status,
            String productName,
            String productVersion,
            Integer poolActive,
            Integer poolIdle,
            Integer poolTotal,
            Integer poolMax,
            String flywayStatus,
            String schemaVersion
    ) {
    }

    public record ApiHealth(
            String status,
            long dbCheckLatencyMs
    ) {
    }

    public record AiHealth(
            String status,
            boolean configured,
            String model,
            boolean fallbackActive,
            long totalCalls,
            long successfulCalls,
            long failedCalls,
            long fallbackCalls,
            String lastFailureError,
            LocalDateTime lastFailureAt
    ) {
    }

    public record EmailHealth(
            String status,
            boolean smtpConfigured,
            String lastDeliveryStatus
    ) {
    }

    public record SecurityHealth(
            boolean bootstrapAvailable,
            boolean jwtStateless
    ) {
    }
}
