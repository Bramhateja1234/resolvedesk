package com.vcube.customer_support.controller;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AdminAnalyticsResponse;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse;
import com.vcube.customer_support.dto.AdminReportResponse;
import com.vcube.customer_support.dto.AgentDashboardResponse;
import com.vcube.customer_support.dto.AgentUnassignedSummaryResponse;
import com.vcube.customer_support.dto.AgentWorkloadResponse;
import com.vcube.customer_support.dto.DashboardResponse;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.DashboardService;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final DashboardService service;
    private final AuditLogService auditLogService;

    public DashboardController(DashboardService service, AuditLogService auditLogService) {
        this.service = service;
        this.auditLogService = auditLogService;
    }

    @GetMapping("/statistics")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'AGENT', 'ADMIN')")
    public DashboardResponse getStatistics() {
        return service.getDashboardStatistics();
    }

    @GetMapping("/agent-workload")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public List<AgentWorkloadResponse> getAgentWorkload() {
        return service.getAgentWorkload();
    }

    @GetMapping("/agent")
    @PreAuthorize("hasRole('AGENT')")
    public AgentDashboardResponse getAgentDashboard() {
        return service.getAgentDashboard();
    }

    @GetMapping("/agent/unassigned-summary")
    @PreAuthorize("hasRole('AGENT')")
    public AgentUnassignedSummaryResponse getAgentUnassignedSummary() {
        return service.getAgentUnassignedSummary();
    }

    @GetMapping("/admin-overview")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminDashboardOverviewResponse getAdminOverview(
            @RequestParam(defaultValue = "30") int days) {
        return service.getAdminOverview(days);
    }

    @GetMapping("/admin-analytics")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminAnalyticsResponse getAdminAnalytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.getAdminAnalytics(fromDate, toDate);
    }

    @GetMapping("/admin-analytics/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> exportAdminAnalyticsCsv(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        byte[] csv = service.exportAdminAnalyticsCsv(fromDate, toDate);
        SupportUserPrincipal currentAdmin = SecurityUtils.requireCurrentUser();
        auditLogService.recordSecurityEvent(
                currentAdmin.getUserId(), currentAdmin.getName(), "ADMIN",
                "REPORT_EXPORTED", "REPORT", "ANALYTICS",
                "Exported Support Analytics as CSV",
                "SUCCESS");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"resolvedesk-analytics.csv\"")
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/admin-reports")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminReportResponse getAdminReport(
            @RequestParam(defaultValue = "TICKET_SUMMARY") String reportType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return service.getAdminReport(reportType, fromDate, toDate);
    }

    @GetMapping("/admin-reports/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> exportAdminReport(
            @RequestParam(defaultValue = "TICKET_SUMMARY") String reportType,
            @RequestParam(defaultValue = "csv") String format,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        String normalizedFormat = format == null ? "csv" : format.trim().toLowerCase(Locale.ROOT);
        if (!normalizedFormat.equals("csv") && !normalizedFormat.equals("json")) {
            throw new IllegalArgumentException("Unsupported export format: " + format + ". Allowed: csv, json");
        }

        SupportUserPrincipal currentAdmin = SecurityUtils.requireCurrentUser();
        AdminReportResponse report = service.getAdminReport(reportType, fromDate, toDate);
        String slug = report.reportType().toLowerCase(Locale.ROOT).replace('_', '-');
        String ext = "json".equals(normalizedFormat) ? "json" : "csv";
        String filename = "resolvedesk-" + slug + "-" + report.fromDate() + "-to-" + report.toDate() + "." + ext;
        auditLogService.recordSecurityEvent(
                currentAdmin.getUserId(), currentAdmin.getName(), "ADMIN",
                "REPORT_EXPORTED", "REPORT", report.reportType(),
                "Exported " + report.title() + " as " + ext.toUpperCase(Locale.ROOT)
                        + " (" + report.fromDate() + " to " + report.toDate() + ")",
                "SUCCESS");
        if ("json".equals(normalizedFormat)) {
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                    .header("X-Content-Type-Options", "nosniff")
                    .contentType(MediaType.parseMediaType("application/json; charset=UTF-8"))
                    .body(report);
        }

        byte[] csv = formatReportCsv(report);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    private byte[] formatReportCsv(AdminReportResponse report) {
        StringBuilder csv = new StringBuilder();
        List<AdminReportResponse.ColumnDef> cols = report.columns();
        for (int i = 0; i < cols.size(); i++) {
            if (i > 0) csv.append(',');
            csv.append(csvCell(cols.get(i).label()));
        }
        csv.append("\r\n");
        for (Map<String, Object> row : report.rows()) {
            for (int i = 0; i < cols.size(); i++) {
                if (i > 0) csv.append(',');
                csv.append(csvCell(row.get(cols.get(i).key())));
            }
            csv.append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private String csvCell(Object value) {
        String text = value == null ? "" : String.valueOf(value);
        if (!text.isEmpty()) {
            char first = text.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                text = "'" + text;
            }
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
