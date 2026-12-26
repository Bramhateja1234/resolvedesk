package com.vcube.customer_support.service;

import java.time.LocalDate;

import com.vcube.customer_support.dto.AgentReportResponse;

public interface AgentReportService {

    AgentReportResponse getAgentReportOverview(String range, LocalDate fromDate, LocalDate toDate);
}
