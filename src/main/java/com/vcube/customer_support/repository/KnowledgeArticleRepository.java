package com.vcube.customer_support.repository;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.KnowledgeArticle;

public interface KnowledgeArticleRepository
        extends JpaRepository<KnowledgeArticle, Long>, JpaSpecificationExecutor<KnowledgeArticle> {

    long countByPublishedTrue();

    long countByPublishedFalse();

    long countByCategory_CategoryId(Integer categoryId);

    @Query("SELECT DISTINCT k.category.categoryId FROM KnowledgeArticle k WHERE k.category IS NOT NULL")
    List<Integer> findDistinctCategoryIds();

    @Query("SELECT k.category.categoryId, COUNT(k) FROM KnowledgeArticle k WHERE k.category.categoryId IN :categoryIds GROUP BY k.category.categoryId")
    List<Object[]> findArticleCountsByCategoryIds(@Param("categoryIds") Collection<Integer> categoryIds);
}
