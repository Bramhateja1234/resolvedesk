package com.vcube.customer_support.dto;

public class DashboardResponse {

    private final long totalUsers;
    private final long totalCustomers;
    private final long totalAgents;
    private final long totalTickets;
    private final long openTickets;
    private final long inProgressTickets;
    private final long resolvedTickets;
    private final long closedTickets;
    private final long unassignedTickets;
    private final long totalCategories;
    private final Double averageRating;

    public DashboardResponse(
            long totalUsers,
            long totalCustomers,
            long totalAgents,
            long totalTickets,
            long openTickets,
            long inProgressTickets,
            long resolvedTickets,
            long totalCategories) {
        this(
                totalUsers,
                totalCustomers,
                totalAgents,
                totalTickets,
                openTickets,
                inProgressTickets,
                resolvedTickets,
                0L,
                0L,
                totalCategories,
                null
        );
    }

    public DashboardResponse(
            long totalUsers,
            long totalCustomers,
            long totalAgents,
            long totalTickets,
            long openTickets,
            long inProgressTickets,
            long resolvedTickets,
            long closedTickets,
            long unassignedTickets,
            long totalCategories,
            Double averageRating) {
        this.totalUsers = totalUsers;
        this.totalCustomers = totalCustomers;
        this.totalAgents = totalAgents;
        this.totalTickets = totalTickets;
        this.openTickets = openTickets;
        this.inProgressTickets = inProgressTickets;
        this.resolvedTickets = resolvedTickets;
        this.closedTickets = closedTickets;
        this.unassignedTickets = unassignedTickets;
        this.totalCategories = totalCategories;
        this.averageRating = averageRating;
    }

    public long getTotalUsers() {
        return totalUsers;
    }

    public long getTotalCustomers() {
        return totalCustomers;
    }

    public long getTotalAgents() {
        return totalAgents;
    }

    public long getTotalTickets() {
        return totalTickets;
    }

    public long getOpenTickets() {
        return openTickets;
    }

    public long getInProgressTickets() {
        return inProgressTickets;
    }

    public long getResolvedTickets() {
        return resolvedTickets;
    }

    public long getClosedTickets() {
        return closedTickets;
    }

    public long getUnassignedTickets() {
        return unassignedTickets;
    }

    public long getTotalCategories() {
        return totalCategories;
    }

    public Double getAverageRating() {
        return averageRating;
    }
}
