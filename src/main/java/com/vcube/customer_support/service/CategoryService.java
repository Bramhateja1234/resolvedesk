package com.vcube.customer_support.service;

import java.util.List;

import com.vcube.customer_support.dto.AdminCategoryRow;
import com.vcube.customer_support.dto.AdminCategorySummaryResponse;
import com.vcube.customer_support.dto.CategoryRequest;
import com.vcube.customer_support.dto.CategoryResponse;
import com.vcube.customer_support.dto.PagedResponse;

public interface CategoryService {

    CategoryResponse createCategory(CategoryRequest request);

    List<CategoryResponse> getAllCategories(boolean includeInactive);

    AdminCategorySummaryResponse getAdminSummary();

    PagedResponse<AdminCategoryRow> getCategoriesPaged(
            String search,
            Boolean active,
            int page,
            int size,
            String sortBy,
            String sortDir);

    CategoryResponse getCategoryById(Integer id);

    CategoryResponse updateCategory(Integer id, CategoryRequest request);

    CategoryResponse updateCategoryStatus(Integer id, boolean active);

    void deleteCategory(Integer id);
}
