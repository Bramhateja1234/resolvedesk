package com.vcube.customer_support.service;

import com.vcube.customer_support.entity.Ticket;

public interface SentimentAnalysisService {

    String analyzeAndAttach(Ticket ticket, String latestCustomerMessage);
}
