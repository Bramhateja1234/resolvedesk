package com.vcube.customer_support.dto;

public record AdminCategorySummaryResponse(
        long totalCategories,
        long activeCategories,
        long inactiveCategories,
        long categoriesInUse
) {
}
