package com.vcube.customer_support.dto;

public record AgentCustomerOverviewResponse(
        long totalCustomers,
        long customersWithOpenTickets,
        long customersWithInProgressTickets,
        long customersWithResolvedTickets
) {
}
