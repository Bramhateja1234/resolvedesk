package com.vcube.customer_support.dto;

public record AdminUserSummaryResponse(
        long totalUsers,
        long totalCustomers,
        long activeAgents,
        long inactiveUsers
) {
}
