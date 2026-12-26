package com.vcube.customer_support.repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.User;

import jakarta.persistence.criteria.Predicate;

public final class UserSpecification {

    private UserSpecification() {
    }

    public static Specification<User> withFilters(String search, String role, Boolean active) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String trimmed = search.trim();
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
                Predicate nameLike = cb.like(cb.lower(root.get("name")), pattern);
                Predicate emailLike = cb.like(cb.lower(root.get("email")), pattern);
                String numericCandidate = trimmed.startsWith("#") ? trimmed.substring(1).trim() : trimmed;
                if (numericCandidate.matches("\\d{1,9}")) {
                    try {
                        int parsedId = Integer.parseInt(numericCandidate);
                        predicates.add(cb.or(nameLike, emailLike, cb.equal(root.get("userId"), parsedId)));
                    } catch (NumberFormatException ignored) {
                        predicates.add(cb.or(nameLike, emailLike));
                    }
                } else {
                    predicates.add(cb.or(nameLike, emailLike));
                }
            }
            if (role != null && !role.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("role")), role.trim().toUpperCase(Locale.ROOT)));
            }
            if (active != null) {
                if (Boolean.TRUE.equals(active)) {
                    predicates.add(cb.or(cb.isTrue(root.get("active")), cb.isNull(root.get("active"))));
                } else {
                    predicates.add(cb.isFalse(root.get("active")));
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
