package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.Notification;
import com.vcube.customer_support.entity.User;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

public final class NotificationSpecification {

    private NotificationSpecification() {
    }

    public static Specification<Notification> withFilters(
            Integer userId,
            Boolean read,
            String eventType) {
        return withAgentFilters(userId, null, read, eventType);
    }

    public static Specification<Notification> withAgentFilters(
            Integer userId,
            String search,
            Boolean read,
            String eventType) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("user").get("userId"), userId));

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("message")), pattern)
                ));
            }

            if (Boolean.TRUE.equals(read)) {
                predicates.add(cb.isTrue(root.get("read")));
            } else if (Boolean.FALSE.equals(read)) {
                predicates.add(cb.isFalse(root.get("read")));
            }

            if (eventType != null && !eventType.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("eventType")),
                        eventType.trim().toUpperCase(Locale.ROOT)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    public static Specification<Notification> withAdminFilters(
            String search,
            Boolean read,
            String eventType,
            String recipientRole,
            LocalDateTime start,
            LocalDateTime end) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<Notification, User> userJoin = root.join("user", JoinType.INNER);

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("message")), pattern)
                ));
            }

            if (Boolean.TRUE.equals(read)) {
                predicates.add(cb.isTrue(root.get("read")));
            } else if (Boolean.FALSE.equals(read)) {
                predicates.add(cb.isFalse(root.get("read")));
            }

            if (eventType != null && !eventType.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("eventType")),
                        eventType.trim().toUpperCase(Locale.ROOT)
                ));
            }

            if (recipientRole != null && !recipientRole.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(userJoin.get("role")),
                        recipientRole.trim().toUpperCase(Locale.ROOT)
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
