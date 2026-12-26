package com.vcube.customer_support.service.impl;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AgentCustomerOverviewResponse;
import com.vcube.customer_support.dto.AgentCustomerSummaryRow;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AgentCustomerService;

import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;

@Service
public class AgentCustomerServiceImpl implements AgentCustomerService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_STATUSES = Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED");
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("name", "customerId", "latestActivity", "totalTickets");

    private final EntityManager entityManager;
    private final TicketRepository ticketRepository;

    public AgentCustomerServiceImpl(EntityManager entityManager, TicketRepository ticketRepository) {
        this.entityManager = entityManager;
        this.ticketRepository = ticketRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AgentCustomerSummaryRow> getAssignedCustomers(
            String search,
            String status,
            int page,
            int size,
            String sortBy,
            String sortDirection) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent customer directory");
        }
        if (page < 0) {
            throw new IllegalArgumentException("Page index must not be negative");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("Page size must be between 1 and " + MAX_PAGE_SIZE);
        }

        String normalizedStatus = null;
        if (status != null && !status.isBlank()) {
            normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_STATUSES.contains(normalizedStatus)) {
                throw new IllegalArgumentException("Status must be one of: OPEN, IN_PROGRESS, RESOLVED, CLOSED");
            }
        }

        String effectiveSort = (sortBy == null || sortBy.isBlank()) ? "latestActivity" : sortBy.trim();
        if (!ALLOWED_SORT_FIELDS.contains(effectiveSort)) {
            throw new IllegalArgumentException("Unsupported sortBy field: " + effectiveSort);
        }

        String effectiveDir = (sortDirection == null || sortDirection.isBlank())
                ? "desc"
                : sortDirection.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(effectiveDir) && !"desc".equals(effectiveDir)) {
            throw new IllegalArgumentException("Unsupported sortDirection. Allowed: asc, desc");
        }

        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Integer numericCustomerId = parseNumericId(cleanSearch);

        Integer agentId = currentUser.getUserId();

        // Count query: distinct customers with qualifying current assignment (+ optional status & search)
        StringBuilder countJpql = new StringBuilder("""
                SELECT COUNT(DISTINCT c.userId)
                FROM Ticket t
                JOIN t.customer c
                WHERE t.assignedAgent.userId = :agentId
                """);
        if (normalizedStatus != null) {
            countJpql.append(" AND UPPER(t.status) = :statusFilter ");
        }
        if (cleanSearch != null) {
            countJpql.append(" AND (LOWER(c.name) LIKE :searchPattern ");
            if (numericCustomerId != null) {
                countJpql.append(" OR c.userId = :numericCustomerId ");
            }
            countJpql.append(") ");
        }

        TypedQuery<Long> countQuery = entityManager.createQuery(countJpql.toString(), Long.class);
        countQuery.setParameter("agentId", agentId);
        if (normalizedStatus != null) {
            countQuery.setParameter("statusFilter", normalizedStatus);
        }
        if (cleanSearch != null) {
            countQuery.setParameter("searchPattern", "%" + cleanSearch.toLowerCase(Locale.ROOT) + "%");
            if (numericCustomerId != null) {
                countQuery.setParameter("numericCustomerId", numericCustomerId);
            }
        }
        long total = countQuery.getSingleResult();
        if (total == 0) {
            return new PagedResponse<>(List.of(), page, size, 0, 0, page == 0, true);
        }

        // Single GROUP BY aggregate projection query — zero N+1, zero duplicate customers, zero PII email/phone
        StringBuilder dataJpql = new StringBuilder("""
                SELECT c.userId,
                       c.name,
                       c.active,
                       COUNT(t.ticketId),
                       SUM(CASE WHEN UPPER(t.status) = 'OPEN' THEN 1L ELSE 0L END),
                       SUM(CASE WHEN UPPER(t.status) = 'IN_PROGRESS' THEN 1L ELSE 0L END),
                       SUM(CASE WHEN UPPER(t.status) = 'RESOLVED' THEN 1L ELSE 0L END),
                       SUM(CASE WHEN UPPER(t.status) = 'CLOSED' THEN 1L ELSE 0L END),
                       MAX(COALESCE(t.updatedAt, t.createdAt))
                FROM Ticket t
                JOIN t.customer c
                WHERE t.assignedAgent.userId = :agentId
                """);
        if (cleanSearch != null) {
            dataJpql.append(" AND (LOWER(c.name) LIKE :searchPattern ");
            if (numericCustomerId != null) {
                dataJpql.append(" OR c.userId = :numericCustomerId ");
            }
            dataJpql.append(") ");
        }
        dataJpql.append(" GROUP BY c.userId, c.name, c.active ");
        if (normalizedStatus != null) {
            dataJpql.append(" HAVING SUM(CASE WHEN UPPER(t.status) = :statusFilter THEN 1L ELSE 0L END) > 0 ");
        }
        dataJpql.append(buildOrderBy(effectiveSort, effectiveDir));

        TypedQuery<Object[]> dataQuery = entityManager.createQuery(dataJpql.toString(), Object[].class);
        dataQuery.setParameter("agentId", agentId);
        if (normalizedStatus != null) {
            dataQuery.setParameter("statusFilter", normalizedStatus);
        }
        if (cleanSearch != null) {
            dataQuery.setParameter("searchPattern", "%" + cleanSearch.toLowerCase(Locale.ROOT) + "%");
            if (numericCustomerId != null) {
                dataQuery.setParameter("numericCustomerId", numericCustomerId);
            }
        }
        dataQuery.setFirstResult(page * size);
        dataQuery.setMaxResults(size);

        List<AgentCustomerSummaryRow> rows = dataQuery.getResultList().stream()
                .map(r -> new AgentCustomerSummaryRow(
                        (Integer) r[0],
                        (String) r[1],
                        !Boolean.FALSE.equals(r[2]),
                        r[3] instanceof Number n ? n.longValue() : 0L,
                        r[4] instanceof Number n ? n.longValue() : 0L,
                        r[5] instanceof Number n ? n.longValue() : 0L,
                        r[6] instanceof Number n ? n.longValue() : 0L,
                        r[7] instanceof Number n ? n.longValue() : 0L,
                        (LocalDateTime) r[8]
                ))
                .toList();

        int totalPages = (int) Math.ceil((double) total / size);
        return new PagedResponse<>(
                rows,
                page,
                size,
                total,
                totalPages,
                page == 0,
                page + 1 >= totalPages
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AgentCustomerOverviewResponse getAssignedCustomerSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent customer summary");
        }
        Integer agentId = currentUser.getUserId();
        return new AgentCustomerOverviewResponse(
                ticketRepository.countDistinctCustomersAssignedToAgent(agentId),
                ticketRepository.countDistinctCustomersAssignedToAgentByStatus(agentId, "OPEN"),
                ticketRepository.countDistinctCustomersAssignedToAgentByStatus(agentId, "IN_PROGRESS"),
                ticketRepository.countDistinctCustomersAssignedToAgentByStatus(agentId, "RESOLVED")
        );
    }

    private String buildOrderBy(String sortBy, String dir) {
        String direction = "asc".equals(dir) ? "ASC" : "DESC";
        return switch (sortBy) {
            case "name" -> " ORDER BY LOWER(c.name) " + direction + ", c.userId DESC ";
            case "customerId" -> " ORDER BY c.userId " + direction + " ";
            case "totalTickets" -> " ORDER BY COUNT(t.ticketId) " + direction + ", c.userId DESC ";
            default -> " ORDER BY MAX(COALESCE(t.updatedAt, t.createdAt)) " + direction + ", c.userId DESC ";
        };
    }

    private Integer parseNumericId(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String candidate = raw.startsWith("#") ? raw.substring(1).trim() : raw;
        if (!candidate.matches("\\d{1,9}")) {
            return null;
        }
        try {
            return Integer.parseInt(candidate);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }
}
