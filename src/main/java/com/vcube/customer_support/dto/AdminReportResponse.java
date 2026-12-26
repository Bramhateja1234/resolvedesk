package com.vcube.customer_support.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record AdminReportResponse(
        String reportType,
        String title,
        String description,
        String calculationDefinition,
        LocalDate fromDate,
        LocalDate toDate,
        long rangeDays,
        LocalDateTime generatedAt,
        long totalRecords,
        boolean truncated,
        List<SummaryMetric> summaryMetrics,
        List<ColumnDef> columns,
        List<Map<String, Object>> rows
) {
    public record SummaryMetric(
            String label,
            String value,
            String detail
    ) {
    }

    public record ColumnDef(
            String key,
            String label
    ) {
    }
}
