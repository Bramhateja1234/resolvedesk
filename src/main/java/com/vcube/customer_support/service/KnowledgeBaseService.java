package com.vcube.customer_support.service;

import java.util.List;

import com.vcube.customer_support.dto.AgentKnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeArticleRequest;
import com.vcube.customer_support.dto.KnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeBaseSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;

public interface KnowledgeBaseService {

    KnowledgeArticleResponse createArticle(KnowledgeArticleRequest request);

    KnowledgeArticleResponse updateArticle(Long id, KnowledgeArticleRequest request);

    KnowledgeArticleResponse setPublished(Long id, boolean published);

    void deleteArticle(Long id);

    KnowledgeArticleResponse getArticleById(Long id);

    KnowledgeBaseSummaryResponse getAdminSummary();

    PagedResponse<AgentKnowledgeArticleResponse> getAgentPublishedArticles(
            String query,
            Integer categoryId,
            int page,
            int size,
            String sortBy,
            String sortDirection);

    AgentKnowledgeArticleResponse getAgentPublishedArticleById(Long articleId);

    PagedResponse<KnowledgeArticleResponse> searchArticles(
            String query,
            Integer categoryId,
            Boolean published,
            int page,
            int size);

    PagedResponse<KnowledgeArticleResponse> searchArticles(
            String query,
            Integer categoryId,
            Boolean published,
            int page,
            int size,
            String sortBy,
            String sortDir);

    List<KnowledgeArticleResponse> suggestForQuery(String query, Integer categoryId, int limit);

    List<KnowledgeArticleResponse> suggestForTicket(Long ticketId, int limit);
}
