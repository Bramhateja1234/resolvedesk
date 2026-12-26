package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AdminUserDetailResponse(
        Integer userId,
        String name,
        String email,
        String phone,
        String role,
        boolean active,
        LocalDateTime createdAt,
        TicketCounts submittedTickets,
        TicketCounts assignedTickets
) {
    public record TicketCounts(
            long total,
            long open,
            long inProgress,
            long resolved,
            long closed
    ) {
    }
}
