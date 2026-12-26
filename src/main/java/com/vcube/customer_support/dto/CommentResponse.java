package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class CommentResponse {

    private final Long commentId;
    private final Long ticketId;
    private final Integer userId;
    private final String authorName;
    private final String authorRole;
    private final String comment;
    private final String commentType;
    private final Integer rating;
    private final LocalDateTime createdAt;

    public CommentResponse(
            Long commentId,
            Long ticketId,
            Integer userId,
            String comment,
            String commentType,
            Integer rating) {
        this(commentId, ticketId, userId, null, null, comment, commentType, rating, null);
    }

    public CommentResponse(
            Long commentId,
            Long ticketId,
            Integer userId,
            String authorName,
            String authorRole,
            String comment,
            String commentType,
            Integer rating,
            LocalDateTime createdAt) {
        this.commentId = commentId;
        this.ticketId = ticketId;
        this.userId = userId;
        this.authorName = authorName;
        this.authorRole = authorRole;
        this.comment = comment;
        this.commentType = commentType;
        this.rating = rating;
        this.createdAt = createdAt;
    }

    public Long getCommentId() {
        return commentId;
    }

    public Long getTicketId() {
        return ticketId;
    }

    public Integer getUserId() {
        return userId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public String getAuthorRole() {
        return authorRole;
    }

    public String getComment() {
        return comment;
    }

    public String getCommentType() {
        return commentType;
    }

    public Integer getRating() {
        return rating;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
