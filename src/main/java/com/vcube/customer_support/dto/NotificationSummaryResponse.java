package com.vcube.customer_support.dto;

public class NotificationSummaryResponse {

    private final long totalCount;
    private final long unreadCount;
    private final long readCount;

    public NotificationSummaryResponse(long totalCount, long unreadCount, long readCount) {
        this.totalCount = totalCount;
        this.unreadCount = unreadCount;
        this.readCount = readCount;
    }

    public long getTotalCount() {
        return totalCount;
    }

    public long getUnreadCount() {
        return unreadCount;
    }

    public long getReadCount() {
        return readCount;
    }
}
