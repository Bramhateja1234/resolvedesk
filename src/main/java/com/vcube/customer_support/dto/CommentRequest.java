package com.vcube.customer_support.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class CommentRequest {

    @NotNull(message = "Ticket ID is required")
    private Long ticketId;

    private Integer userId;

    @NotBlank(message = "Comment cannot be empty")
    @Size(max = 3000, message = "Comment must be at most 3000 characters")
    private String comment;

    @Pattern(regexp = "(?i)PUBLIC|INTERNAL|FEEDBACK", message = "Comment type must be PUBLIC, INTERNAL, or FEEDBACK")
    private String commentType;

    @Min(value = 1, message = "Rating must be between 1 and 5")
    @Max(value = 5, message = "Rating must be between 1 and 5")
    private Integer rating;

    public Long getTicketId() {
        return ticketId;
    }

    public void setTicketId(Long ticketId) {
        this.ticketId = ticketId;
    }

    public Integer getUserId() {
        return userId;
    }

    public void setUserId(Integer userId) {
        this.userId = userId;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }

    public String getCommentType() {
        return commentType;
    }

    public void setCommentType(String commentType) {
        this.commentType = commentType;
    }

    public Integer getRating() {
        return rating;
    }

    public void setRating(Integer rating) {
        this.rating = rating;
    }
}
