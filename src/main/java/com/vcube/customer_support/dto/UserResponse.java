package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class UserResponse {

    private final Integer userId;
    private final String name;
    private final String email;
    private final String role;
    private final String phone;
    private final Boolean active;
    private final LocalDateTime createdAt;
    private final String token;
    private final String tokenType;

    public UserResponse(Integer userId, String name, String email, String role) {
        this(userId, name, email, role, null, null, null, null, null);
    }

    public UserResponse(
            Integer userId,
            String name,
            String email,
            String role,
            String token,
            String tokenType) {
        this(userId, name, email, role, null, null, null, token, tokenType);
    }

    public UserResponse(
            Integer userId,
            String name,
            String email,
            String role,
            String phone,
            Boolean active,
            LocalDateTime createdAt,
            String token,
            String tokenType) {
        this.userId = userId;
        this.name = name;
        this.email = email;
        this.role = role;
        this.phone = phone;
        this.active = active;
        this.createdAt = createdAt;
        this.token = token;
        this.tokenType = tokenType;
    }

    public Integer getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public String getRole() {
        return role;
    }

    public String getPhone() {
        return phone;
    }

    public Boolean getActive() {
        return active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public String getToken() {
        return token;
    }

    public String getTokenType() {
        return tokenType;
    }
}
