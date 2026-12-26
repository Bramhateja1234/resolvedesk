package com.vcube.customer_support.security;

import java.util.Collection;
import java.util.List;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import com.vcube.customer_support.entity.User;

public class SupportUserPrincipal implements UserDetails {

    private final Integer userId;
    private final String name;
    private final String email;
    private final String password;
    private final Role role;
    private final boolean active;
    private final List<GrantedAuthority> authorities;

    public SupportUserPrincipal(User user) {
        this.userId = user.getUserId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.password = user.getPassword();
        this.role = Role.fromString(user.getRole() != null ? user.getRole() : Role.CUSTOMER.name());
        this.active = user.isActive();
        this.authorities = List.of(new SimpleGrantedAuthority(this.role.authority()));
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

    public Role getRole() {
        return role;
    }

    public boolean isAdmin() {
        return role == Role.ADMIN;
    }

    public boolean isAgent() {
        return role == Role.AGENT;
    }

    public boolean isCustomer() {
        return role == Role.CUSTOMER;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
