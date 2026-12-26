package com.vcube.customer_support.dto;

public record KnowledgeBaseSummaryResponse(
        long totalArticles,
        long publishedArticles,
        long draftArticles
) {
}
