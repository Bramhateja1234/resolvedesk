package com.vcube.customer_support.service;

import com.vcube.customer_support.dto.TicketClassificationResponse;
import com.vcube.customer_support.entity.Ticket;

public interface TicketClassificationService {

    TicketClassificationResponse previewClassification(String subject, String description);

    void classifyAndAttach(Ticket ticket);
}
