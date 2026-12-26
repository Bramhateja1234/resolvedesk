package com.vcube.customer_support.dto;

import jakarta.validation.constraints.Pattern;

public class ClassificationOverrideRequest {

    private Integer categoryId;

    @Pattern(regexp = "(?i)LOW|MEDIUM|HIGH|CRITICAL|URGENT", message = "Priority must be LOW, MEDIUM, HIGH, CRITICAL, or URGENT")
    private String priority;

    public Integer getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(Integer categoryId) {
        this.categoryId = categoryId;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }
}
