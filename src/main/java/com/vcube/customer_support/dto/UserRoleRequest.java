package com.vcube.customer_support.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public class UserRoleRequest {

    @NotBlank(message = "Role is required")
    @Pattern(regexp = "(?i)CUSTOMER|AGENT|ADMIN", message = "Role must be CUSTOMER, AGENT, or ADMIN")
    private String role;

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }
}
