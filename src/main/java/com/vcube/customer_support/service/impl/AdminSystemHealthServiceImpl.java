package com.vcube.customer_support.service.impl;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.OperatingSystemMXBean;
import java.lang.management.RuntimeMXBean;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import com.vcube.customer_support.dto.AdminSystemHealthResponse;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.AiHealth;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.ApiHealth;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.BackendHealth;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.DatabaseHealth;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.EmailHealth;
import com.vcube.customer_support.dto.AdminSystemHealthResponse.SecurityHealth;
import com.vcube.customer_support.entity.AiUsageLog;
import com.vcube.customer_support.repository.AiUsageLogRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AdminBootstrapService;
import com.vcube.customer_support.service.AdminSystemHealthService;
import com.vcube.customer_support.service.AiService;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;

/**
 * Produces a sanitized, Admin-only system health snapshot.
 * Deliberately excludes credentials, JDBC URLs, hostnames, API keys, SMTP settings, and payloads.
 * Never makes outbound paid OpenAI calls or test emails.
 */
@Service
public class AdminSystemHealthServiceImpl implements AdminSystemHealthService {

    private final DataSource dataSource;
    private final ObjectProvider<Flyway> flywayProvider;
    private final AiService aiService;
    private final AiUsageLogRepository aiUsageLogRepository;
    private final AdminBootstrapService bootstrapService;
    private final Environment environment;
    private final boolean smtpConfigured;

    public AdminSystemHealthServiceImpl(
            DataSource dataSource,
            ObjectProvider<Flyway> flywayProvider,
            AiService aiService,
            AiUsageLogRepository aiUsageLogRepository,
            AdminBootstrapService bootstrapService,
            Environment environment,
            @Value("${spring.mail.host:}") String smtpHost) {
        this.dataSource = dataSource;
        this.flywayProvider = flywayProvider;
        this.aiService = aiService;
        this.aiUsageLogRepository = aiUsageLogRepository;
        this.bootstrapService = bootstrapService;
        this.environment = environment;
        this.smtpConfigured = smtpHost != null && !smtpHost.isBlank();
    }

    @Override
    public AdminSystemHealthResponse getSystemHealth() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can access system health");
        }

        BackendHealth backend = collectBackendHealth();
        long startNs = System.nanoTime();
        DatabaseHealth db = collectDatabaseHealth();
        long dbLatencyMs = Math.max(0L, (System.nanoTime() - startNs) / 1_000_000L);
        ApiHealth api = new ApiHealth("UP".equals(db.status()) ? "UP" : "DEGRADED", dbLatencyMs);
        AiHealth ai = collectAiHealth();
        EmailHealth email = new EmailHealth(
                smtpConfigured ? "UP" : "NOT_CONFIGURED",
                smtpConfigured,
                "NOT_TRACKED"
        );
        SecurityHealth security = new SecurityHealth(
                bootstrapService.isBootstrapAvailable(),
                true
        );

        String overall;
        if ("DOWN".equals(db.status())) {
            overall = "DOWN";
        } else if ("DEGRADED".equals(db.status()) || "DEGRADED".equals(ai.status())) {
            overall = "DEGRADED";
        } else {
            overall = "UP";
        }

        return new AdminSystemHealthResponse(
                overall,
                backend,
                db,
                api,
                ai,
                email,
                security,
                LocalDateTime.now()
        );
    }

    private BackendHealth collectBackendHealth() {
        RuntimeMXBean rt = ManagementFactory.getRuntimeMXBean();
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        OperatingSystemMXBean os = ManagementFactory.getOperatingSystemMXBean();

        long heapUsedMb = mem.getHeapMemoryUsage().getUsed() / (1024L * 1024L);
        long heapMaxRaw = mem.getHeapMemoryUsage().getMax();
        long heapMaxMb = heapMaxRaw > 0 ? heapMaxRaw / (1024L * 1024L) : 0L;

        Double cpuPercent = null;
        if (os instanceof com.sun.management.OperatingSystemMXBean sunOs) {
            double raw = sunOs.getCpuLoad();
            if (raw >= 0.0 && raw <= 1.0) {
                cpuPercent = Math.round(raw * 1000.0) / 10.0;
            }
        }

        String pkgVersion = AdminSystemHealthServiceImpl.class.getPackage().getImplementationVersion();
        String appVersion = (pkgVersion != null && !pkgVersion.isBlank()) ? pkgVersion : "0.0.1-SNAPSHOT";
        String[] profiles = environment.getActiveProfiles();
        List<String> safeProfiles = profiles.length > 0 ? Arrays.asList(profiles) : List.of("default");

        return new BackendHealth(
                "UP",
                Math.max(0L, rt.getUptime() / 1000L),
                appVersion,
                safeProfiles,
                rt.getVmName(),
                System.getProperty("java.version", "unknown"),
                heapUsedMb,
                heapMaxMb,
                os.getAvailableProcessors(),
                cpuPercent
        );
    }

    private DatabaseHealth collectDatabaseHealth() {
        String status = "DOWN";
        String productName = null;
        String productVersion = null;
        try (Connection conn = dataSource.getConnection()) {
            if (conn.isValid(2)) {
                status = "UP";
            }
            DatabaseMetaData meta = conn.getMetaData();
            productName = meta.getDatabaseProductName();
            productVersion = meta.getDatabaseProductVersion();
        } catch (Exception ex) {
            status = "DOWN";
        }

        Integer poolActive = null;
        Integer poolIdle = null;
        Integer poolTotal = null;
        Integer poolMax = null;
        if (dataSource instanceof HikariDataSource hikari) {
            HikariPoolMXBean pool = hikari.getHikariPoolMXBean();
            if (pool != null) {
                poolActive = pool.getActiveConnections();
                poolIdle = pool.getIdleConnections();
                poolTotal = pool.getTotalConnections();
            }
            poolMax = hikari.getMaximumPoolSize();
        }

        String flywayStatus = "UNKNOWN";
        String schemaVersion = null;
        Flyway flyway = flywayProvider.getIfAvailable();
        if (flyway != null) {
            try {
                MigrationInfo current = flyway.info().current();
                if (current != null) {
                    schemaVersion = current.getVersion() != null ? current.getVersion().getVersion() : null;
                    flywayStatus = current.getState() != null ? current.getState().getDisplayName() : "OK";
                } else {
                    flywayStatus = "NOT_APPLIED";
                }
            } catch (Exception ex) {
                flywayStatus = "UNKNOWN";
            }
        }

        return new DatabaseHealth(
                status,
                productName,
                productVersion,
                poolActive,
                poolIdle,
                poolTotal,
                poolMax,
                flywayStatus,
                schemaVersion
        );
    }

    private AiHealth collectAiHealth() {
        boolean configured = aiService.isConfigured();
        long total = aiUsageLogRepository.count();
        long succeeded = aiUsageLogRepository.countBySuccessTrue();
        long failed = aiUsageLogRepository.countBySuccessFalse();
        long fallbacks = aiUsageLogRepository.countByFallbackUsedTrue();

        String lastErr = null;
        LocalDateTime lastErrAt = null;
        List<AiUsageLog> warnings = aiUsageLogRepository.findRecentWarnings(PageRequest.of(0, 1));
        if (!warnings.isEmpty()) {
            AiUsageLog latest = warnings.get(0);
            lastErr = (latest.getErrorType() != null && !latest.getErrorType().isBlank())
                    ? latest.getErrorType()
                    : (latest.isFallbackUsed() ? "FALLBACK_USED" : "PROVIDER_FAILURE");
            lastErrAt = latest.getCreatedAt();
        }

        String status;
        if (!configured) {
            status = "NOT_CONFIGURED";
        } else if (failed > 0 && succeeded == 0) {
            status = "DEGRADED";
        } else {
            status = "UP";
        }

        return new AiHealth(
                status,
                configured,
                aiService.getModelName(),
                !configured,
                total,
                succeeded,
                failed,
                fallbacks,
                lastErr,
                lastErrAt
        );
    }
}
