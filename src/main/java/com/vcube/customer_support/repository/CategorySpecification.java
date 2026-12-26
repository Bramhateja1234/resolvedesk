package com.vcube.customer_support.repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.Category;

import jakarta.persistence.criteria.Predicate;

public final class CategorySpecification {

    private CategorySpecification() {
    }

    public static Specification<Category> withFilters(String search, Boolean active) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("categoryName")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern)
                ));
            }

            if (Boolean.TRUE.equals(active)) {
                predicates.add(cb.isTrue(root.get("active")));
            } else if (Boolean.FALSE.equals(active)) {
                predicates.add(cb.isFalse(root.get("active")));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
