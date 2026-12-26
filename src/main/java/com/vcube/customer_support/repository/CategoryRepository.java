package com.vcube.customer_support.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.vcube.customer_support.entity.Category;

public interface CategoryRepository
        extends JpaRepository<Category, Integer>, JpaSpecificationExecutor<Category> {

    boolean existsByCategoryNameIgnoreCase(String categoryName);

    List<Category> findByActiveTrueOrderByCategoryNameAsc();

    long countByActiveTrue();

    long countByActiveFalse();
}
