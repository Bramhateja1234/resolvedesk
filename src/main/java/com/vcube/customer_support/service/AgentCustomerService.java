package com.vcube.customer_support.service;

import com.vcube.customer_support.dto.AgentCustomerOverviewResponse;
import com.vcube.customer_support.dto.AgentCustomerSummaryRow;
import com.vcube.customer_support.dto.PagedResponse;

public interface AgentCustomerService {

    PagedResponse<AgentCustomerSummaryRow> getAssignedCustomers(
            String search,
            String status,
            int page,
            int size,
            String sortBy,
            String sortDirection);

    AgentCustomerOverviewResponse getAssignedCustomerSummary();
}
