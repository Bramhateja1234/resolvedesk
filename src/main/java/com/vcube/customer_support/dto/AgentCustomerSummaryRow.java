package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

/**
 * Privacy-minimized customer directory row for the Agent Portal.
 * Excludes email, phone, password hashes, tokens, addresses, and internal notes.
 */
public record AgentCustomerSummaryRow(
        Integer customerId,
        String customerName,
        boolean active,
        long totalTickets,
        long openTickets,
        long inProgressTickets,
        long resolvedTickets,
        long closedTickets,
        LocalDateTime latestActivity
) {
}
