package com.vcube.customer_support.repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.User;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

public final class AssignmentSpecification {

    private AssignmentSpecification() {
    }

    public static Specification<TicketAssignment> withFilters(
            Integer agentId,
            String assignmentStatus,
            String ticketStatus,
            String priority,
            Integer categoryId,
            String search) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<TicketAssignment, Ticket> ticketJoin = root.join("ticket", JoinType.LEFT);
            Join<TicketAssignment, User> agentJoin = root.join("agent", JoinType.LEFT);

            if (agentId != null) {
                predicates.add(cb.equal(agentJoin.get("userId"), agentId));
            }
            if (assignmentStatus != null && !assignmentStatus.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("assignmentStatus")),
                        assignmentStatus.trim().toUpperCase(Locale.ROOT)
                ));
            }
            if (ticketStatus != null && !ticketStatus.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(ticketJoin.get("status")),
                        ticketStatus.trim().toUpperCase(Locale.ROOT)
                ));
            }
            if (priority != null && !priority.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(ticketJoin.get("priority")),
                        priority.trim().toUpperCase(Locale.ROOT)
                ));
            }
            if (categoryId != null) {
                Join<Ticket, Category> categoryJoin = ticketJoin.join("category", JoinType.LEFT);
                predicates.add(cb.equal(categoryJoin.get("categoryId"), categoryId));
            }
            if (search != null && !search.isBlank()) {
                String trimmed = search.trim();
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";
                Join<Ticket, User> customerJoin = ticketJoin.join("customer", JoinType.LEFT);
                Join<TicketAssignment, User> actorJoin = root.join("assignedBy", JoinType.LEFT);

                List<Predicate> searchOrs = new ArrayList<>();
                searchOrs.add(cb.like(cb.lower(ticketJoin.get("subject")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("name")), pattern));
                searchOrs.add(cb.like(cb.lower(customerJoin.get("email")), pattern));
                searchOrs.add(cb.like(cb.lower(agentJoin.get("name")), pattern));
                searchOrs.add(cb.like(cb.lower(agentJoin.get("email")), pattern));
                searchOrs.add(cb.like(cb.lower(actorJoin.get("name")), pattern));

                String numericCandidate = trimmed.startsWith("#") ? trimmed.substring(1).trim() : trimmed;
                if (numericCandidate.matches("\\d{1,18}")) {
                    try {
                        long ticketId = Long.parseLong(numericCandidate);
                        searchOrs.add(cb.equal(ticketJoin.get("ticketId"), ticketId));
                    } catch (NumberFormatException ignored) {
                        // ignore out-of-range numeric strings
                    }
                }
                predicates.add(cb.or(searchOrs.toArray(new Predicate[0])));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
