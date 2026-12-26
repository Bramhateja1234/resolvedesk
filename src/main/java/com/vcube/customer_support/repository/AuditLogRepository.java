package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.AuditLog;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog> {

    long countByOutcomeIgnoreCase(String outcome);

    @Query("SELECT COUNT(DISTINCT a.actorUserId) FROM AuditLog a WHERE a.actorUserId IS NOT NULL")
    long countDistinctActors();

    Optional<AuditLog> findTopByActorUserIdAndActionTypeOrderByCreatedAtDesc(Integer actorUserId, String actionType);

    @Query("""
            SELECT a.resourceId, a.actorUserId, a.createdAt
            FROM AuditLog a
            WHERE a.resourceType = 'TICKET'
              AND a.actionType = 'TICKET_STATUS_CHANGED'
              AND UPPER(a.outcome) = 'SUCCESS'
              AND UPPER(a.newValue) = 'RESOLVED'
              AND a.createdAt BETWEEN :start AND :end
            ORDER BY a.createdAt ASC, a.auditId ASC
            """)
    List<Object[]> findResolvedTicketEventsBetween(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);

    @Query("""
            SELECT a.resourceId, a.actorUserId
            FROM AuditLog a
            WHERE a.resourceType = 'TICKET'
              AND a.actionType = 'TICKET_STATUS_CHANGED'
              AND UPPER(a.outcome) = 'SUCCESS'
              AND UPPER(a.newValue) = 'RESOLVED'
              AND a.resourceId IN :resourceIds
            ORDER BY a.createdAt ASC, a.auditId ASC
            """)
    List<Object[]> findResolvedActorsByResourceIds(@Param("resourceIds") Collection<String> resourceIds);

    @Query("""
            SELECT DISTINCT a.resourceId
            FROM AuditLog a
            WHERE a.resourceType = 'TICKET'
              AND a.actionType = 'TICKET_STATUS_CHANGED'
              AND UPPER(a.outcome) = 'SUCCESS'
              AND UPPER(a.oldValue) IN ('RESOLVED', 'CLOSED')
              AND UPPER(a.newValue) = 'OPEN'
              AND a.createdAt BETWEEN :start AND :end
            """)
    List<String> findReopenedTicketResourceIdsBetween(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);
}
