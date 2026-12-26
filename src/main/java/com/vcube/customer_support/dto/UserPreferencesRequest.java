package com.vcube.customer_support.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class UserPreferencesRequest {

    @NotBlank(message = "Theme is required")
    @Size(max = 16)
    private String theme;

    @NotBlank(message = "Language is required")
    @Size(max = 16)
    private String language;

    @NotBlank(message = "Timezone is required")
    @Size(max = 64)
    private String timezone;

    @NotBlank(message = "Date format is required")
    @Size(max = 16)
    private String dateFormat;

    @NotNull(message = "Email notification preference is required")
    private Boolean emailNotifications;

    @NotNull(message = "In-app notification preference is required")
    private Boolean inAppNotifications;

    @NotNull(message = "Ticket assignment alert preference is required")
    private Boolean ticketAssignmentAlerts;

    @NotNull(message = "Ticket status alert preference is required")
    private Boolean ticketStatusAlerts;

    @NotNull(message = "System alert preference is required")
    private Boolean systemAlerts;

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

    public Boolean getEmailNotifications() {
        return emailNotifications;
    }

    public void setEmailNotifications(Boolean emailNotifications) {
        this.emailNotifications = emailNotifications;
    }

    public Boolean getInAppNotifications() {
        return inAppNotifications;
    }

    public void setInAppNotifications(Boolean inAppNotifications) {
        this.inAppNotifications = inAppNotifications;
    }

    public Boolean getTicketAssignmentAlerts() {
        return ticketAssignmentAlerts;
    }

    public void setTicketAssignmentAlerts(Boolean ticketAssignmentAlerts) {
        this.ticketAssignmentAlerts = ticketAssignmentAlerts;
    }

    public Boolean getTicketStatusAlerts() {
        return ticketStatusAlerts;
    }

    public void setTicketStatusAlerts(Boolean ticketStatusAlerts) {
        this.ticketStatusAlerts = ticketStatusAlerts;
    }

    public Boolean getSystemAlerts() {
        return systemAlerts;
    }

    public void setSystemAlerts(Boolean systemAlerts) {
        this.systemAlerts = systemAlerts;
    }
}
