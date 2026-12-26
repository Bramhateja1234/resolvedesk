package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class CategoryResponse {

    private final Integer categoryId;
    private final String categoryName;
    private final String description;
    private final boolean active;
    private final LocalDateTime createdAt;

    public CategoryResponse(Integer categoryId, String categoryName, String description) {
        this(categoryId, categoryName, description, true, null);
    }

    public CategoryResponse(
            Integer categoryId,
            String categoryName,
            String description,
            boolean active,
            LocalDateTime createdAt) {
        this.categoryId = categoryId;
        this.categoryName = categoryName;
        this.description = description;
        this.active = active;
        this.createdAt = createdAt;
    }

    public Integer getCategoryId() {
        return categoryId;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public String getDescription() {
        return description;
    }

    public boolean isActive() {
        return active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
