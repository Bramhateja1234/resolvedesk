package com.vcube.customer_support.service.impl;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminCategoryRow;
import com.vcube.customer_support.dto.AdminCategorySummaryResponse;
import com.vcube.customer_support.dto.CategoryRequest;
import com.vcube.customer_support.dto.CategoryResponse;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.CategorySpecification;
import com.vcube.customer_support.repository.KnowledgeArticleRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.CategoryService;

@Service
public class CategoryServiceImpl implements CategoryService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "categoryId", "categoryName", "active", "createdAt"
    );

    private final CategoryRepository repository;
    private final TicketRepository ticketRepository;
    private final KnowledgeArticleRepository articleRepository;
    private final AuditLogService auditLogService;

    public CategoryServiceImpl(
            CategoryRepository repository,
            TicketRepository ticketRepository,
            KnowledgeArticleRepository articleRepository,
            AuditLogService auditLogService) {
        this.repository = repository;
        this.ticketRepository = ticketRepository;
        this.articleRepository = articleRepository;
        this.auditLogService = auditLogService;
    }

    @Override
    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        requireAdmin();
        String name = request.getCategoryName().trim();
        if (repository.existsByCategoryNameIgnoreCase(name)) {
            throw new ConflictException("Category already exists");
        }

        String desc = normalizeDescription(request.getDescription());
        boolean active = request.getActive() == null || request.getActive();

        Category category = new Category();
        category.setCategoryName(name);
        category.setDescription(desc);
        category.setActive(active);

        Category saved = repository.save(category);
        auditLogService.recordBusinessEvent(
                "CATEGORY_CREATED", "CATEGORY", saved.getCategoryId(),
                "Created category \"" + saved.getCategoryName() + "\"",
                null, "status=" + (saved.isActive() ? "ACTIVE" : "INACTIVE"));
        return toResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories(boolean includeInactive) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        boolean returnAll = includeInactive && currentUser.isAdmin();
        List<Category> items = returnAll
                ? repository.findAll(Sort.by(Sort.Direction.ASC, "categoryName"))
                : repository.findByActiveTrueOrderByCategoryNameAsc();
        return items.stream().map(this::toResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public AdminCategorySummaryResponse getAdminSummary() {
        requireAdmin();
        long total = repository.count();
        long active = repository.countByActiveTrue();
        long inactive = repository.countByActiveFalse();
        Set<Integer> usedIds = new HashSet<>();
        usedIds.addAll(ticketRepository.findDistinctCategoryIds());
        usedIds.addAll(articleRepository.findDistinctCategoryIds());
        return new AdminCategorySummaryResponse(total, active, inactive, usedIds.size());
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AdminCategoryRow> getCategoriesPaged(
            String search,
            Boolean active,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        requireAdmin();

        String safeSort = (sortBy != null && ALLOWED_SORT_FIELDS.contains(sortBy.trim()))
                ? sortBy.trim()
                : "categoryName";
        Sort.Direction direction = "desc".equalsIgnoreCase(sortDir)
                ? Sort.Direction.DESC
                : Sort.Direction.ASC;
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));

        Page<Category> pageResult = repository.findAll(
                CategorySpecification.withFilters(search, active),
                PageRequest.of(safePage, safeSize, Sort.by(direction, safeSort).and(Sort.by(Sort.Direction.ASC, "categoryId")))
        );

        List<Category> rows = pageResult.getContent();
        List<Integer> ids = rows.stream().map(Category::getCategoryId).toList();

        Map<Integer, Long> ticketCounts = new HashMap<>();
        Map<Integer, Long> articleCounts = new HashMap<>();
        if (!ids.isEmpty()) {
            for (Object[] r : ticketRepository.findTicketCountsByCategoryIds(ids)) {
                ticketCounts.put((Integer) r[0], ((Number) r[1]).longValue());
            }
            for (Object[] r : articleRepository.findArticleCountsByCategoryIds(ids)) {
                articleCounts.put((Integer) r[0], ((Number) r[1]).longValue());
            }
        }

        List<AdminCategoryRow> content = rows.stream()
                .map(c -> new AdminCategoryRow(
                        c.getCategoryId(),
                        c.getCategoryName(),
                        c.getDescription(),
                        c.isActive(),
                        ticketCounts.getOrDefault(c.getCategoryId(), 0L),
                        articleCounts.getOrDefault(c.getCategoryId(), 0L),
                        c.getCreatedAt(),
                        c.getVersion()
                ))
                .toList();

        return new PagedResponse<>(
                content,
                pageResult.getNumber(),
                pageResult.getSize(),
                pageResult.getTotalElements(),
                pageResult.getTotalPages(),
                pageResult.isFirst(),
                pageResult.isLast()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public CategoryResponse getCategoryById(Integer id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Category category = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (!category.isActive() && !currentUser.isAdmin()) {
            throw new AccessDeniedException("This category is inactive");
        }
        return toResponse(category);
    }

    @Override
    @Transactional
    public CategoryResponse updateCategory(Integer id, CategoryRequest request) {
        requireAdmin();
        Category existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        String name = request.getCategoryName().trim();
        if (!existing.getCategoryName().equalsIgnoreCase(name)
                && repository.existsByCategoryNameIgnoreCase(name)) {
            throw new ConflictException("Category already exists");
        }

        String oldSnapshot = "name=" + existing.getCategoryName()
                + ", status=" + (existing.isActive() ? "ACTIVE" : "INACTIVE");

        existing.setCategoryName(name);
        existing.setDescription(normalizeDescription(request.getDescription()));
        if (request.getActive() != null) {
            existing.setActive(request.getActive());
        }

        Category saved = repository.save(existing);
        String newSnapshot = "name=" + saved.getCategoryName()
                + ", status=" + (saved.isActive() ? "ACTIVE" : "INACTIVE");
        auditLogService.recordBusinessEvent(
                "CATEGORY_UPDATED", "CATEGORY", saved.getCategoryId(),
                "Updated category #" + saved.getCategoryId(),
                oldSnapshot, newSnapshot);
        return toResponse(saved);
    }

    @Override
    @Transactional
    public CategoryResponse updateCategoryStatus(Integer id, boolean active) {
        requireAdmin();
        Category existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        String oldStatus = existing.isActive() ? "ACTIVE" : "INACTIVE";
        String newStatus = active ? "ACTIVE" : "INACTIVE";
        existing.setActive(active);
        Category saved = repository.save(existing);

        if (!oldStatus.equals(newStatus)) {
            auditLogService.recordBusinessEvent(
                    "CATEGORY_STATUS_CHANGED", "CATEGORY", saved.getCategoryId(),
                    (active ? "Activated" : "Deactivated") + " category \"" + saved.getCategoryName() + "\"",
                    oldStatus, newStatus);
        }
        return toResponse(saved);
    }

    @Override
    @Transactional
    public void deleteCategory(Integer id) {
        requireAdmin();
        Category existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        long ticketCount = ticketRepository.countByCategory_CategoryId(id);
        long articleCount = articleRepository.countByCategory_CategoryId(id);
        if (ticketCount > 0 || articleCount > 0) {
            throw new ConflictException(
                    "Cannot delete category while linked to " + ticketCount + " ticket(s) and "
                            + articleCount + " Knowledge Base article(s). Deactivate it instead.");
        }

        String nameSnapshot = existing.getCategoryName();
        repository.delete(existing);
        auditLogService.recordBusinessEvent(
                "CATEGORY_DELETED", "CATEGORY", id,
                "Deleted unused category \"" + nameSnapshot + "\"",
                "name=" + nameSnapshot, null);
    }

    private void requireAdmin() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can manage categories");
        }
    }

    private String normalizeDescription(String description) {
        if (description == null) return null;
        String trimmed = description.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private CategoryResponse toResponse(Category category) {
        return new CategoryResponse(
                category.getCategoryId(),
                category.getCategoryName(),
                category.getDescription(),
                category.isActive(),
                category.getCreatedAt()
        );
    }
}
