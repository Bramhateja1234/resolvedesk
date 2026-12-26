package com.vcube.customer_support.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Sanitized published-article DTO for Agent Portal Knowledge Base.
 * Excludes drafts, author identity, optimistic-lock version, and internal/audit metadata.
 */
public record AgentKnowledgeArticleResponse(
        Long articleId,
        String title,
        String summary,
        String content,
        Integer categoryId,
        String categoryName,
        List<String> tags,
        LocalDateTime publishedAt,
        LocalDateTime updatedAt
) {
}
