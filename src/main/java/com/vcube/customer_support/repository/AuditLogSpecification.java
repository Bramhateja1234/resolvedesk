package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.AuditLog;

import jakarta.persistence.criteria.Predicate;

public final class AuditLogSpecification {

    private AuditLogSpecification() {
    }

    public static Specification<AuditLog> withFilters(
            String search,
            String actionType,
            String resourceType,
            String actorRole,
            String outcome,
            LocalDateTime start,
            LocalDateTime end) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("actorNameSnapshot")), pattern),
                        cb.like(cb.lower(root.get("actionType")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("resourceId"), "")), pattern),
                        cb.like(cb.lower(root.get("description")), pattern)
                ));
            }

            if (actionType != null && !actionType.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("actionType")),
                        actionType.trim().toUpperCase(Locale.ROOT)
                ));
            }

            if (resourceType != null && !resourceType.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("resourceType")),
                        resourceType.trim().toUpperCase(Locale.ROOT)
                ));
            }

            if (actorRole != null && !actorRole.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("actorRole")),
                        actorRole.trim().toUpperCase(Locale.ROOT)
                ));
            }

            if (outcome != null && !outcome.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("outcome")),
                        outcome.trim().toUpperCase(Locale.ROOT)
                ));
            }

            if (start != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
            }

            if (end != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
