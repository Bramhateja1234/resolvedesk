package com.vcube.customer_support.controller;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AgentKnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeArticleRequest;
import com.vcube.customer_support.dto.KnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeBaseSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.service.KnowledgeBaseService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/kb")
public class KnowledgeBaseController {

    private final KnowledgeBaseService service;

    public KnowledgeBaseController(KnowledgeBaseService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public KnowledgeArticleResponse createArticle(@Valid @RequestBody KnowledgeArticleRequest request) {
        return service.createArticle(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public KnowledgeArticleResponse updateArticle(
            @PathVariable Long id,
            @Valid @RequestBody KnowledgeArticleRequest request) {
        return service.updateArticle(id, request);
    }

    @PatchMapping("/{id}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public KnowledgeArticleResponse setPublished(
            @PathVariable Long id,
            @RequestParam boolean published) {
        return service.setPublished(id, published);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public String deleteArticle(@PathVariable Long id) {
        service.deleteArticle(id);
        return "Knowledge article deleted successfully";
    }

    @GetMapping("/summary")
    @PreAuthorize("hasRole('ADMIN')")
    public KnowledgeBaseSummaryResponse getAdminSummary() {
        return service.getAdminSummary();
    }

    @GetMapping("/agent/articles")
    @PreAuthorize("hasRole('AGENT')")
    public PagedResponse<AgentKnowledgeArticleResponse> getAgentPublishedArticles(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return service.getAgentPublishedArticles(query, categoryId, page, size, sortBy, sortDirection);
    }

    @GetMapping("/agent/articles/{articleId}")
    @PreAuthorize("hasRole('AGENT')")
    public AgentKnowledgeArticleResponse getAgentPublishedArticleById(@PathVariable Long articleId) {
        return service.getAgentPublishedArticleById(articleId);
    }

    @GetMapping
    public PagedResponse<KnowledgeArticleResponse> searchArticles(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) Boolean published,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "updatedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {
        return service.searchArticles(query, categoryId, published, page, size, sortBy, sortDir);
    }

    @GetMapping("/suggest")
    public List<KnowledgeArticleResponse> suggestForQuery(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(defaultValue = "4") int limit) {
        return service.suggestForQuery(query, categoryId, limit);
    }

    @GetMapping("/ticket/{ticketId}")
    public List<KnowledgeArticleResponse> suggestForTicket(
            @PathVariable Long ticketId,
            @RequestParam(defaultValue = "4") int limit) {
        return service.suggestForTicket(ticketId, limit);
    }

    @GetMapping("/{id}")
    public KnowledgeArticleResponse getArticleById(@PathVariable Long id) {
        return service.getArticleById(id);
    }
}
