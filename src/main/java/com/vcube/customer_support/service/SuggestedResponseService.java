package com.vcube.customer_support.service;

import com.vcube.customer_support.dto.SuggestedResponseDto;

public interface SuggestedResponseService {

    SuggestedResponseDto generateSuggestedResponse(Long ticketId);
}
