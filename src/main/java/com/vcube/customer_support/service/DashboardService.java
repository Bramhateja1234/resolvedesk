package com.vcube.customer_support.service;

import java.time.LocalDate;
import java.util.List;

import com.vcube.customer_support.dto.AdminAnalyticsResponse;
import com.vcube.customer_support.dto.AdminDashboardOverviewResponse;
import com.vcube.customer_support.dto.AdminReportResponse;
import com.vcube.customer_support.dto.AgentDashboardResponse;
import com.vcube.customer_support.dto.AgentUnassignedSummaryResponse;
import com.vcube.customer_support.dto.AgentWorkloadResponse;
import com.vcube.customer_support.dto.DashboardResponse;

public interface DashboardService {

    DashboardResponse getDashboardStatistics();

    List<AgentWorkloadResponse> getAgentWorkload();

    AgentDashboardResponse getAgentDashboard();

    AgentUnassignedSummaryResponse getAgentUnassignedSummary();

    AdminDashboardOverviewResponse getAdminOverview(int days);

    AdminAnalyticsResponse getAdminAnalytics(LocalDate fromDate, LocalDate toDate);

    byte[] exportAdminAnalyticsCsv(LocalDate fromDate, LocalDate toDate);

    AdminReportResponse getAdminReport(String reportType, LocalDate fromDate, LocalDate toDate);

    byte[] exportAdminReportCsv(String reportType, LocalDate fromDate, LocalDate toDate);
}
