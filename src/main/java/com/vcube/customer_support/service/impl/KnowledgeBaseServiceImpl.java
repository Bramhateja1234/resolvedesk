package com.vcube.customer_support.service.impl;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AgentKnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeArticleRequest;
import com.vcube.customer_support.dto.KnowledgeArticleResponse;
import com.vcube.customer_support.dto.KnowledgeBaseSummaryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.KnowledgeArticle;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.KnowledgeArticleRepository;
import com.vcube.customer_support.repository.KnowledgeArticleSpecification;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.KnowledgeBaseService;

@Service
public class KnowledgeBaseServiceImpl implements KnowledgeBaseService {

    private static final int MAX_AGENT_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_AGENT_SORT_FIELDS = Set.of(
            "title", "createdAt", "updatedAt"
    );
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "articleId", "title", "createdAt", "updatedAt", "published"
    );

    private final KnowledgeArticleRepository articleRepo;
    private final CategoryRepository categoryRepo;
    private final UserRepository userRepo;
    private final TicketRepository ticketRepo;
    private final AuditLogService auditLogService;

    public KnowledgeBaseServiceImpl(
            KnowledgeArticleRepository articleRepo,
            CategoryRepository categoryRepo,
            UserRepository userRepo,
            TicketRepository ticketRepo,
            AuditLogService auditLogService) {
        this.articleRepo = articleRepo;
        this.categoryRepo = categoryRepo;
        this.userRepo = userRepo;
        this.ticketRepo = ticketRepo;
        this.auditLogService = auditLogService;
    }

    @Override
    @Transactional
    public KnowledgeArticleResponse createArticle(KnowledgeArticleRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can create knowledge base articles");
        }

        User author = userRepo.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Author not found"));

        KnowledgeArticle article = new KnowledgeArticle();
        applyFields(article, request, true);
        article.setAuthor(author);
        if (request.getPublished() != null) {
            article.setPublished(request.getPublished());
        }

        KnowledgeArticle saved = articleRepo.save(article);
        auditLogService.recordBusinessEvent(
                "KB_ARTICLE_CREATED", "KB_ARTICLE", saved.getArticleId(),
                "Created KB article #" + saved.getArticleId(),
                null, "status=" + (saved.isPublished() ? "PUBLISHED" : "DRAFT"));
        return toResponse(saved);
    }

    @Override
    @Transactional
    public KnowledgeArticleResponse updateArticle(Long id, KnowledgeArticleRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can edit knowledge base articles");
        }

        KnowledgeArticle article = articleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Knowledge article not found"));

        if (request.getVersion() != null && article.getVersion() != null
                && !request.getVersion().equals(article.getVersion())) {
            throw new ConflictException(
                    "This article was modified by another administrator. Please refresh before saving.");
        }

        String oldStatus = article.isPublished() ? "PUBLISHED" : "DRAFT";
        applyFields(article, request, false);
        if (request.getPublished() != null) {
            article.setPublished(request.getPublished());
        }

        KnowledgeArticle saved = articleRepo.save(article);
        String newStatus = saved.isPublished() ? "PUBLISHED" : "DRAFT";
        auditLogService.recordBusinessEvent(
                "KB_ARTICLE_UPDATED", "KB_ARTICLE", saved.getArticleId(),
                "Updated KB article #" + saved.getArticleId(),
                "status=" + oldStatus, "status=" + newStatus);
        return toResponse(saved);
    }

    @Override
    @Transactional
    public KnowledgeArticleResponse setPublished(Long id, boolean published) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can publish or unpublish articles");
        }

        KnowledgeArticle article = articleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Knowledge article not found"));

        String oldStatus = article.isPublished() ? "PUBLISHED" : "DRAFT";
        String newStatus = published ? "PUBLISHED" : "DRAFT";
        article.setPublished(published);
        KnowledgeArticle saved = articleRepo.save(article);

        if (!oldStatus.equals(newStatus)) {
            auditLogService.recordBusinessEvent(
                    published ? "KB_ARTICLE_PUBLISHED" : "KB_ARTICLE_UNPUBLISHED",
                    "KB_ARTICLE",
                    saved.getArticleId(),
                    (published ? "Published" : "Unpublished") + " KB article #" + saved.getArticleId(),
                    oldStatus,
                    newStatus);
        }
        return toResponse(saved);
    }

    @Override
    @Transactional
    public void deleteArticle(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can delete knowledge base articles");
        }

        KnowledgeArticle article = articleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Knowledge article not found"));
        String oldStatus = article.isPublished() ? "PUBLISHED" : "DRAFT";
        articleRepo.delete(article);
        auditLogService.recordBusinessEvent(
                "KB_ARTICLE_DELETED", "KB_ARTICLE", id,
                "Deleted KB article #" + id,
                "status=" + oldStatus, null);
    }

    @Override
    @Transactional(readOnly = true)
    public KnowledgeArticleResponse getArticleById(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        KnowledgeArticle article = articleRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Knowledge article not found"));

        if (currentUser.isCustomer() && !article.isPublished()) {
            throw new AccessDeniedException("This knowledge base article is not published");
        }
        return toResponse(article);
    }

    @Override
    @Transactional(readOnly = true)
    public KnowledgeBaseSummaryResponse getAdminSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view knowledge base summary metrics");
        }
        long total = articleRepo.count();
        long published = articleRepo.countByPublishedTrue();
        long draft = articleRepo.countByPublishedFalse();
        return new KnowledgeBaseSummaryResponse(total, published, draft);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AgentKnowledgeArticleResponse> getAgentPublishedArticles(
            String query,
            Integer categoryId,
            int page,
            int size,
            String sortBy,
            String sortDirection) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent knowledge base");
        }
        if (page < 0) {
            throw new IllegalArgumentException("Page index must not be negative");
        }
        if (size < 1 || size > MAX_AGENT_PAGE_SIZE) {
            throw new IllegalArgumentException("Page size must be between 1 and " + MAX_AGENT_PAGE_SIZE);
        }
        if (categoryId != null && categoryId <= 0) {
            throw new IllegalArgumentException("categoryId must be a positive number");
        }

        String effectiveSort = (sortBy == null || sortBy.isBlank()) ? "updatedAt" : sortBy.trim();
        if (!ALLOWED_AGENT_SORT_FIELDS.contains(effectiveSort)) {
            throw new IllegalArgumentException("Unsupported sortBy field: " + effectiveSort);
        }
        String effectiveDir = (sortDirection == null || sortDirection.isBlank())
                ? "desc"
                : sortDirection.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(effectiveDir) && !"desc".equals(effectiveDir)) {
            throw new IllegalArgumentException("Unsupported sortDirection. Allowed: asc, desc");
        }

        Sort.Direction direction = "asc".equals(effectiveDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(direction, effectiveSort).and(Sort.by(Sort.Direction.DESC, "articleId"))
        );

        String cleanQuery = (query != null && !query.isBlank()) ? query.trim() : null;
        // Hard-coded published=TRUE: agents can never read drafts/unpublished articles through this endpoint
        Specification<KnowledgeArticle> spec = KnowledgeArticleSpecification.withFilters(
                cleanQuery, categoryId, Boolean.TRUE);
        Page<AgentKnowledgeArticleResponse> result = articleRepo.findAll(spec, pageable)
                .map(this::toAgentResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public AgentKnowledgeArticleResponse getAgentPublishedArticleById(Long articleId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent knowledge base");
        }
        if (articleId == null || articleId <= 0) {
            throw new IllegalArgumentException("Article ID must be a positive number");
        }

        KnowledgeArticle article = articleRepo.findById(articleId)
                .orElseThrow(() -> new ResourceNotFoundException("Knowledge article not found"));
        if (!article.isPublished()) {
            throw new AccessDeniedException("This knowledge base article is not published or is no longer available");
        }
        return toAgentResponse(article);
    }

    private AgentKnowledgeArticleResponse toAgentResponse(KnowledgeArticle article) {
        Category cat = article.getCategory();
        return new AgentKnowledgeArticleResponse(
                article.getArticleId(),
                article.getTitle(),
                buildSummary(article.getContent()),
                article.getContent(),
                cat != null ? cat.getCategoryId() : null,
                cat != null ? cat.getCategoryName() : null,
                parseTagList(article.getTags()),
                article.getCreatedAt(),
                article.getUpdatedAt()
        );
    }

    private String buildSummary(String content) {
        if (content == null || content.isBlank()) {
            return "";
        }
        String collapsed = content.replaceAll("(?m)^#{1,6}\\s+", "")
                .replaceAll("\\s+", " ")
                .trim();
        return collapsed.length() <= 180 ? collapsed : collapsed.substring(0, 177) + "...";
    }

    private List<String> parseTagList(String rawTags) {
        if (rawTags == null || rawTags.isBlank()) {
            return List.of();
        }
        return Arrays.stream(rawTags.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .limit(10)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<KnowledgeArticleResponse> searchArticles(
            String query,
            Integer categoryId,
            Boolean published,
            int page,
            int size) {
        return searchArticles(query, categoryId, published, page, size, "updatedAt", "desc");
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<KnowledgeArticleResponse> searchArticles(
            String query,
            Integer categoryId,
            Boolean published,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Boolean effectivePublished = currentUser.isCustomer() ? Boolean.TRUE : published;

        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        String safeSort = (sortBy != null && ALLOWED_SORT_FIELDS.contains(sortBy.trim()))
                ? sortBy.trim()
                : "updatedAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir)
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        PageRequest pageable = PageRequest.of(
                safePage,
                safeSize,
                Sort.by(direction, safeSort).and(Sort.by(Sort.Direction.DESC, "articleId"))
        );

        Specification<KnowledgeArticle> spec = KnowledgeArticleSpecification.withFilters(
                query, categoryId, effectivePublished);
        Page<KnowledgeArticleResponse> result = articleRepo.findAll(spec, pageable).map(this::toResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public List<KnowledgeArticleResponse> suggestForQuery(String query, Integer categoryId, int limit) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        int safeLimit = Math.min(10, Math.max(1, limit));
        Boolean publishedOnly = currentUser.isCustomer() ? Boolean.TRUE : null;

        Specification<KnowledgeArticle> spec = KnowledgeArticleSpecification.withFilters(
                query, categoryId, publishedOnly);
        PageRequest pageable = PageRequest.of(0, safeLimit, Sort.by(Sort.Direction.DESC, "updatedAt"));
        List<KnowledgeArticleResponse> matches = articleRepo.findAll(spec, pageable)
                .map(this::toResponse)
                .getContent();

        if (matches.isEmpty() && categoryId != null) {
            Specification<KnowledgeArticle> catOnly = KnowledgeArticleSpecification.withFilters(
                    null, categoryId, publishedOnly);
            return articleRepo.findAll(catOnly, pageable).map(this::toResponse).getContent();
        }
        return matches;
    }

    @Override
    @Transactional(readOnly = true)
    public List<KnowledgeArticleResponse> suggestForTicket(Long ticketId, int limit) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        boolean isOwner = ticket.getCustomer().getUserId().equals(currentUser.getUserId());
        boolean isAssignedAgent = currentUser.isAgent()
                && ticket.getAssignedAgent() != null
                && ticket.getAssignedAgent().getUserId().equals(currentUser.getUserId());
        if (!currentUser.isAdmin() && !isOwner && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to view suggestions for this ticket");
        }

        String searchText = (ticket.getSubject() != null ? ticket.getSubject() : "")
                + " "
                + (ticket.getAiKeywords() != null ? ticket.getAiKeywords() : "");
        Integer catId = ticket.getCategory() != null ? ticket.getCategory().getCategoryId() : null;
        return suggestForQuery(searchText, catId, limit);
    }

    private void applyFields(KnowledgeArticle article, KnowledgeArticleRequest request, boolean isCreate) {
        article.setTitle(request.getTitle().trim());
        article.setContent(request.getContent().trim());
        String rawTags = request.getTags();
        article.setTags(rawTags != null && !rawTags.trim().isEmpty() ? rawTags.trim() : null);

        if (request.getCategoryId() != null) {
            Integer existingCatId = article.getCategory() != null ? article.getCategory().getCategoryId() : null;
            boolean changingCategory = isCreate || !request.getCategoryId().equals(existingCatId);
            Category category = categoryRepo.findById(request.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
            if (changingCategory && !category.isActive()) {
                throw new IllegalArgumentException(
                        isCreate
                                ? "Cannot create an article under an inactive category"
                                : "Cannot reassign an article to an inactive category"
                );
            }
            article.setCategory(category);
        } else {
            article.setCategory(null);
        }
    }

    private KnowledgeArticleResponse toResponse(KnowledgeArticle article) {
        Category cat = article.getCategory();
        User author = article.getAuthor();
        return new KnowledgeArticleResponse(
                article.getArticleId(),
                article.getTitle(),
                article.getContent(),
                cat != null ? cat.getCategoryId() : null,
                cat != null ? cat.getCategoryName() : null,
                cat != null ? cat.isActive() : null,
                article.getTags(),
                article.isPublished(),
                author != null ? author.getUserId() : null,
                author != null ? author.getName() : null,
                article.getCreatedAt(),
                article.getUpdatedAt(),
                article.getVersion()
        );
    }
}
