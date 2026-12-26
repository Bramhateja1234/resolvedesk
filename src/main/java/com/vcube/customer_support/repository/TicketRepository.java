package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.Ticket;

import jakarta.persistence.LockModeType;

public interface TicketRepository extends JpaRepository<Ticket, Long>, JpaSpecificationExecutor<Ticket> {

    long countByStatusIgnoreCase(String status);

    long countByStatusInIgnoreCase(Collection<String> statuses);

    long countByAssignedAgentIsNull();

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedAgent IS NULL AND UPPER(t.status) <> 'CLOSED'")
    long countClaimableUnassigned();

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedAgent IS NULL AND UPPER(t.status) <> 'CLOSED' AND UPPER(t.priority) = 'HIGH'")
    long countClaimableUnassignedHighPriority();

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedAgent IS NULL AND UPPER(t.status) <> 'CLOSED' AND UPPER(t.priority) IN ('CRITICAL', 'URGENT')")
    long countClaimableUnassignedCriticalOrUrgent();

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedAgent IS NULL AND UPPER(t.status) = 'OPEN'")
    long countUnassignedAwaitingAssignment();

    @Query("SELECT COUNT(DISTINCT t.customer.userId) FROM Ticket t WHERE t.assignedAgent.userId = :agentId")
    long countDistinctCustomersAssignedToAgent(@Param("agentId") Integer agentId);

    @Query("SELECT COUNT(DISTINCT t.customer.userId) FROM Ticket t WHERE t.assignedAgent.userId = :agentId AND UPPER(t.status) = UPPER(:status)")
    long countDistinctCustomersAssignedToAgentByStatus(@Param("agentId") Integer agentId, @Param("status") String status);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedAgent IS NULL AND UPPER(t.status) = 'CLOSED'")
    long countUnassignedClosed();

    long countByAssignedAgent_UserId(Integer agentId);

    long countByAssignedAgent_UserIdAndStatusIgnoreCase(Integer agentId, String status);

    long countByCreatedAtBetween(LocalDateTime start, LocalDateTime end);

    long countByResolvedAtBetween(LocalDateTime start, LocalDateTime end);

    List<Ticket> findByCustomer_UserId(Integer customerId);

    long countByCustomer_UserId(Integer customerId);

    long countByCustomer_UserIdAndStatusIgnoreCase(Integer customerId, String status);

    @Query("SELECT AVG(t.feedbackRating) FROM Ticket t WHERE t.feedbackRating IS NOT NULL")
    Double findGlobalAverageRating();

    long countByFeedbackRatingIsNotNull();

    @Query("SELECT AVG(t.feedbackRating) FROM Ticket t WHERE t.assignedAgent.userId = :agentId AND t.feedbackRating IS NOT NULL")
    Double findAverageRatingByAgent(@Param("agentId") Integer agentId);

    long countByAssignedAgent_UserIdAndFeedbackRatingIsNotNull(Integer agentId);

    @Query("""
            SELECT t.ticketId, t.subject, cust.name, t.priority, t.status,
                   t.createdAt, t.updatedAt, t.resolvedAt, t.closedAt
            FROM Ticket t
            LEFT JOIN t.customer cust
            WHERE t.assignedAgent.userId = :agentId
            """)
    List<Object[]> findAgentTicketLifecycleRows(@Param("agentId") Integer agentId);

    @Query("""
            SELECT t.ticketId, t.status, t.priority, COALESCE(c.categoryName, 'Uncategorized'),
                   t.createdAt, t.resolvedAt, t.closedAt
            FROM Ticket t
            LEFT JOIN t.category c
            WHERE t.assignedAgent.userId = :agentId
            """)
    List<Object[]> findAgentReportTicketRows(@Param("agentId") Integer agentId);

    @Query("""
            SELECT t.ticketId, t.createdAt, t.resolvedAt
            FROM Ticket t
            WHERE t.ticketId IN :ticketIds
            """)
    List<Object[]> findTicketTimestampsByIds(@Param("ticketIds") Collection<Long> ticketIds);

    @Query("SELECT COALESCE(c.categoryName, 'Uncategorized'), COUNT(t) FROM Ticket t LEFT JOIN t.category c GROUP BY c.categoryName ORDER BY COUNT(t) DESC")
    List<Object[]> findCategoryCounts();

    long countByCategory_CategoryId(Integer categoryId);

    @Query("SELECT DISTINCT t.category.categoryId FROM Ticket t WHERE t.category IS NOT NULL")
    List<Integer> findDistinctCategoryIds();

    @Query("SELECT t.category.categoryId, COUNT(t) FROM Ticket t WHERE t.category.categoryId IN :categoryIds GROUP BY t.category.categoryId")
    List<Object[]> findTicketCountsByCategoryIds(@Param("categoryIds") Collection<Integer> categoryIds);

    @Query("SELECT t.feedbackRating, COUNT(t) FROM Ticket t WHERE t.feedbackRating IS NOT NULL GROUP BY t.feedbackRating ORDER BY t.feedbackRating DESC")
    List<Object[]> findRatingDistribution();

    @Query("SELECT t.ticketId, t.status, a.userId, t.createdAt, t.resolvedAt, t.closedAt FROM Ticket t LEFT JOIN t.assignedAgent a")
    List<Object[]> findTicketLifecycleRows();

    @Query("""
            SELECT t.ticketId, t.status, t.priority, COALESCE(c.categoryName, 'Uncategorized'),
                   a.userId, t.createdAt, t.resolvedAt, t.closedAt, t.feedbackRating
            FROM Ticket t
            LEFT JOIN t.category c
            LEFT JOIN t.assignedAgent a
            WHERE (t.createdAt BETWEEN :start AND :end)
               OR (t.resolvedAt BETWEEN :start AND :end)
            """)
    List<Object[]> findAnalyticsRowsByDateWindow(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);

    @Query("SELECT t FROM Ticket t WHERE t.createdAt IS NOT NULL ORDER BY t.createdAt DESC")
    List<Ticket> findRecentCreated(Pageable pageable);

    @Query("SELECT t FROM Ticket t WHERE t.resolvedAt IS NOT NULL ORDER BY t.resolvedAt DESC")
    List<Ticket> findRecentResolved(Pageable pageable);

    @Query("SELECT t FROM Ticket t WHERE t.closedAt IS NOT NULL ORDER BY t.closedAt DESC")
    List<Ticket> findRecentClosed(Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Ticket t WHERE t.ticketId = :id")
    Optional<Ticket> findByIdForUpdate(@Param("id") Long id);
}
