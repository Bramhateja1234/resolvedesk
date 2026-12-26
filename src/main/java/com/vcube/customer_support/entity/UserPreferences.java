package com.vcube.customer_support.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "user_preferences")
public class UserPreferences {

    @Id
    @Column(name = "user_id", nullable = false)
    private Integer userId;

    @Column(nullable = false, length = 16)
    private String theme = "LIGHT";

    @Column(nullable = false, length = 16)
    private String language = "en";

    @Column(nullable = false, length = 64)
    private String timezone = "UTC";

    @Column(name = "date_format", nullable = false, length = 16)
    private String dateFormat = "YYYY-MM-DD";

    @Column(name = "email_notifications", nullable = false)
    private Boolean emailNotifications = true;

    @Column(name = "in_app_notifications", nullable = false)
    private Boolean inAppNotifications = true;

    @Column(name = "ticket_assignment_alerts", nullable = false)
    private Boolean ticketAssignmentAlerts = true;

    @Column(name = "ticket_status_alerts", nullable = false)
    private Boolean ticketStatusAlerts = true;

    @Column(name = "system_alerts", nullable = false)
    private Boolean systemAlerts = true;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    public void touch() {
        updatedAt = LocalDateTime.now();
    }

    public Integer getUserId() {
        return userId;
    }

    public void setUserId(Integer userId) {
        this.userId = userId;
    }

    public String getTheme() {
        return theme;
    }

    public void setTheme(String theme) {
        this.theme = theme;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public String getDateFormat() {
        return dateFormat;
    }

    public void setDateFormat(String dateFormat) {
        this.dateFormat = dateFormat;
    }

    public boolean isEmailNotifications() {
        return Boolean.TRUE.equals(emailNotifications);
    }

    public void setEmailNotifications(Boolean emailNotifications) {
        this.emailNotifications = emailNotifications;
    }

    public boolean isInAppNotifications() {
        return Boolean.TRUE.equals(inAppNotifications);
    }

    public void setInAppNotifications(Boolean inAppNotifications) {
        this.inAppNotifications = inAppNotifications;
    }

    public boolean isTicketAssignmentAlerts() {
        return Boolean.TRUE.equals(ticketAssignmentAlerts);
    }

    public void setTicketAssignmentAlerts(Boolean ticketAssignmentAlerts) {
        this.ticketAssignmentAlerts = ticketAssignmentAlerts;
    }

    public boolean isTicketStatusAlerts() {
        return Boolean.TRUE.equals(ticketStatusAlerts);
    }

    public void setTicketStatusAlerts(Boolean ticketStatusAlerts) {
        this.ticketStatusAlerts = ticketStatusAlerts;
    }

    public boolean isSystemAlerts() {
        return Boolean.TRUE.equals(systemAlerts);
    }

    public void setSystemAlerts(Boolean systemAlerts) {
        this.systemAlerts = systemAlerts;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
