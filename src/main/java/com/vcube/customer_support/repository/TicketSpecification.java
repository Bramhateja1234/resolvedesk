package com.vcube.customer_support.repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

public final class TicketSpecification {

    private TicketSpecification() {
    }

    public static Specification<Ticket> withFilters(
            Integer customerId,
            Integer assignedAgentId,
            Boolean unassignedOnly,
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (customerId != null) {
                predicates.add(cb.equal(root.get("customer").get("userId"), customerId));
            }
            if (Boolean.TRUE.equals(unassignedOnly)) {
                predicates.add(cb.isNull(root.get("assignedAgent")));
            } else if (assignedAgentId != null) {
                predicates.add(cb.equal(root.get("assignedAgent").get("userId"), assignedAgentId));
            }
            if (search != null && !search.isBlank()) {
                String trimmed = search.trim();
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
                Join<Ticket, User> customerJoin = root.join("customer", JoinType.LEFT);
                Join<Ticket, User> agentJoin = root.join("assignedAgent", JoinType.LEFT);

                List<Predicate> searchOrs = new ArrayList<>();
                searchOrs.add(cb.like(cb.lower(root.get("subject")), pattern));
                searchOrs.add(cb.like(cb.lower(root.get("description")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("name")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("email")), pattern));
                searchOrs.add(cb.like(cb.lower(agentJoin.get("name")), pattern));
                searchOrs.add(cb.like(cb.lower(agentJoin.get("email")), pattern));

                String numericCandidate = trimmed.startsWith("#") ? trimmed.substring(1).trim() : trimmed;
                if (numericCandidate.matches("\\d{1,18}")) {
                    try {
                        long ticketId = Long.parseLong(numericCandidate);
                        searchOrs.add(cb.equal(root.get("ticketId"), ticketId));
                    } catch (NumberFormatException ignored) {
                        // ignore out-of-range numeric strings
                    }
                }
                predicates.add(cb.or(searchOrs.toArray(new Predicate[0])));
            }
            if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("status")), status.trim().toUpperCase(Locale.ROOT)));
            }
            if (priority != null && !priority.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("priority")), priority.trim().toUpperCase(Locale.ROOT)));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("categoryId"), categoryId));
            }
            if (fromDate != null) {
                LocalDateTime start = fromDate.atStartOfDay();
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), start));
            }
            if (toDate != null) {
                LocalDateTime end = toDate.atTime(LocalTime.MAX);
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), end));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    /**
     * Strictly scoped filter specification for Agent Portal My Tickets.
     * Excludes customer/agent email fields from search to prevent PII enumeration.
     */
    public static Specification<Ticket> forAgentMyTickets(
            Integer agentId,
            Integer customerId,
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("assignedAgent").get("userId"), agentId));
            if (customerId != null) {
                predicates.add(cb.equal(root.get("customer").get("userId"), customerId));
            }

            if (search != null && !search.isBlank()) {
                String trimmed = search.trim();
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
                Join<Ticket, User> customerJoin = root.join("customer", JoinType.LEFT);

                List<Predicate> searchOrs = new ArrayList<>();
                searchOrs.add(cb.like(cb.lower(root.get("subject")), pattern));
                searchOrs.add(cb.like(cb.lower(root.get("description")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("name")), pattern));

                String numericCandidate = trimmed.startsWith("#") ? trimmed.substring(1).trim() : trimmed;
                if (numericCandidate.matches("\\d{1,18}")) {
                    try {
                        long ticketId = Long.parseLong(numericCandidate);
                        searchOrs.add(cb.equal(root.get("ticketId"), ticketId));
                    } catch (NumberFormatException ignored) {
                        // ignore out-of-range numeric strings
                    }
                }
                predicates.add(cb.or(searchOrs.toArray(new Predicate[0])));
            }
            if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("status")), status.trim().toUpperCase(Locale.ROOT)));
            }
            if (priority != null && !priority.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("priority")), priority.trim().toUpperCase(Locale.ROOT)));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("categoryId"), categoryId));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromDate.atStartOfDay()));
            }
            if (toDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toDate.atTime(LocalTime.MAX)));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    /**
     * Strictly scoped filter specification for Agent Portal Unassigned Tickets.
     * Returns only tickets with assignedAgent IS NULL and eligible non-CLOSED status.
     * Excludes customer/agent email fields from search to prevent PII enumeration.
     */
    public static Specification<Ticket> forAgentUnassigned(
            String search,
            String status,
            Collection<String> priorities,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isNull(root.get("assignedAgent")));
            predicates.add(cb.notEqual(cb.upper(root.get("status")), "CLOSED"));

            if (search != null && !search.isBlank()) {
                String trimmed = search.trim();
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
                Join<Ticket, User> customerJoin = root.join("customer", JoinType.LEFT);

                List<Predicate> searchOrs = new ArrayList<>();
                searchOrs.add(cb.like(cb.lower(root.get("subject")), pattern));
                searchOrs.add(cb.like(cb.lower(root.get("description")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("name")), pattern));

                String numericCandidate = trimmed.startsWith("#") ? trimmed.substring(1).trim() : trimmed;
                if (numericCandidate.matches("\\d{1,18}")) {
                    try {
                        long ticketId = Long.parseLong(numericCandidate);
                        searchOrs.add(cb.equal(root.get("ticketId"), ticketId));
                    } catch (NumberFormatException ignored) {
                        // ignore out-of-range numeric strings
                    }
                }
                predicates.add(cb.or(searchOrs.toArray(new Predicate[0])));
            }
            if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("status")), status.trim().toUpperCase(Locale.ROOT)));
            }
            if (priorities != null && !priorities.isEmpty()) {
                List<String> upperPriorities = priorities.stream()
                        .map(p -> p.trim().toUpperCase(Locale.ROOT))
                        .toList();
                predicates.add(cb.upper(root.get("priority")).in(upperPriorities));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("categoryId"), categoryId));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromDate.atStartOfDay()));
            }
            if (toDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toDate.atTime(LocalTime.MAX)));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
