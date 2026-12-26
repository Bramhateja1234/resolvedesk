package com.vcube.customer_support.service;

import com.vcube.customer_support.dto.TicketSummaryResponse;

public interface TicketSummaryService {

    TicketSummaryResponse getOrGenerateSummary(Long ticketId, boolean forceRegenerate);
}
