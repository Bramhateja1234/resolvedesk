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

import com.vcube.customer_support.dto.AdminCategoryRow;
import com.vcube.customer_support.dto.AdminCategorySummaryResponse;
import com.vcube.customer_support.dto.CategoryRequest;
import com.vcube.customer_support.dto.CategoryResponse;
import com.vcube.customer_support.dto.CategoryStatusRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.service.CategoryService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryService service;

    public CategoryController(CategoryService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public CategoryResponse createCategory(@Valid @RequestBody CategoryRequest request) {
        return service.createCategory(request);
    }

    @GetMapping
    public List<CategoryResponse> getAllCategories(
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return service.getAllCategories(includeInactive);
    }

    @GetMapping("/summary")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminCategorySummaryResponse getAdminSummary() {
        return service.getAdminSummary();
    }

    @GetMapping("/paged")
    @PreAuthorize("hasRole('ADMIN')")
    public PagedResponse<AdminCategoryRow> getCategoriesPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            @RequestParam(defaultValue = "categoryName") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir) {
        return service.getCategoriesPaged(search, active, page, size, sortBy, sortDir);
    }

    @GetMapping("/{id}")
    public CategoryResponse getCategoryById(@PathVariable Integer id) {
        return service.getCategoryById(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public CategoryResponse updateCategory(
            @PathVariable Integer id,
            @Valid @RequestBody CategoryRequest request) {
        return service.updateCategory(id, request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public CategoryResponse updateCategoryStatus(
            @PathVariable Integer id,
            @Valid @RequestBody CategoryStatusRequest request) {
        return service.updateCategoryStatus(id, request.active());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public String deleteCategory(@PathVariable Integer id) {
        service.deleteCategory(id);
        return "Category deleted successfully";
    }
}
