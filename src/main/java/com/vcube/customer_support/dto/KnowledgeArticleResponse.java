package com.vcube.customer_support.dto;

import java.time.LocalDateTime;

public class KnowledgeArticleResponse {

    private final Long articleId;
    private final String title;
    private final String content;
    private final Integer categoryId;
    private final String categoryName;
    private final Boolean categoryActive;
    private final String tags;
    private final boolean published;
    private final Integer authorId;
    private final String authorName;
    private final LocalDateTime createdAt;
    private final LocalDateTime updatedAt;
    private final Long version;

    public KnowledgeArticleResponse(
            Long articleId,
            String title,
            String content,
            Integer categoryId,
            String categoryName,
            String tags,
            boolean published,
            Integer authorId,
            String authorName,
            LocalDateTime createdAt,
            LocalDateTime updatedAt) {
        this(articleId, title, content, categoryId, categoryName, null, tags, published, authorId, authorName, createdAt, updatedAt, null);
    }

    public KnowledgeArticleResponse(
            Long articleId,
            String title,
            String content,
            Integer categoryId,
            String categoryName,
            Boolean categoryActive,
            String tags,
            boolean published,
            Integer authorId,
            String authorName,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            Long version) {
        this.articleId = articleId;
        this.title = title;
        this.content = content;
        this.categoryId = categoryId;
        this.categoryName = categoryName;
        this.categoryActive = categoryActive;
        this.tags = tags;
        this.published = published;
        this.authorId = authorId;
        this.authorName = authorName;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.version = version;
    }

    public Long getArticleId() {
        return articleId;
    }

    public String getTitle() {
        return title;
    }

    public String getContent() {
        return content;
    }

    public Integer getCategoryId() {
        return categoryId;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public Boolean getCategoryActive() {
        return categoryActive;
    }

    public String getTags() {
        return tags;
    }

    public boolean isPublished() {
        return published;
    }

    public Integer getAuthorId() {
        return authorId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Long getVersion() {
        return version;
    }
}
