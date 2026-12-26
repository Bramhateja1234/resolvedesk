package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public record AdminCategoryRow(
        Integer categoryId,
        String categoryName,
        String description,
        boolean active,
        long ticketCount,
        long articleCount,
        LocalDateTime createdAt,
        Long version
) {
}
