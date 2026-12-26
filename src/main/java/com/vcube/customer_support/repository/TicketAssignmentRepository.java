package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.TicketAssignment;

public interface TicketAssignmentRepository extends JpaRepository<TicketAssignment, Long>, JpaSpecificationExecutor<TicketAssignment> {

    List<TicketAssignment> findByAgent_UserId(Integer agentId);

    List<TicketAssignment> findByTicket_TicketIdOrderByAssignedAtDesc(Long ticketId);

    List<TicketAssignment> findByTicket_TicketIdInOrderByAssignedAtAscAssignmentIdAsc(Collection<Long> ticketIds);

    boolean existsByTicket_TicketIdAndAgent_UserId(Long ticketId, Integer agentId);

    List<TicketAssignment> findTop10ByOrderByAssignedAtDesc();

    @Query("""
            SELECT ta.assignedAt
            FROM TicketAssignment ta
            WHERE ta.agent.userId = :agentId
              AND ta.assignedAt >= :since
            """)
    List<LocalDateTime> findAssignmentTimestampsForAgentSince(
            @Param("agentId") Integer agentId,
            @Param("since") LocalDateTime since);

    @Query("""
            SELECT ta.assignmentId, t.ticketId, t.subject, ab.name, ta.assignedAt
            FROM TicketAssignment ta
            LEFT JOIN ta.ticket t
            LEFT JOIN ta.assignedBy ab
            WHERE ta.agent.userId = :agentId
              AND ta.assignedAt IS NOT NULL
            ORDER BY ta.assignedAt DESC, ta.assignmentId DESC
            """)
    List<Object[]> findRecentAssignmentActivityForAgent(
            @Param("agentId") Integer agentId,
            Pageable pageable);

    @Query("""
            SELECT ta.assignmentId, t.ticketId, t.subject, t.status, t.priority,
                   a.name, ab.name, ta.assignmentStatus, ta.assignedAt
            FROM TicketAssignment ta
            LEFT JOIN ta.ticket t
            LEFT JOIN ta.agent a
            LEFT JOIN ta.assignedBy ab
            WHERE ta.assignedAt BETWEEN :start AND :end
            ORDER BY ta.assignedAt DESC, ta.assignmentId DESC
            """)
    List<Object[]> findAssignmentReportRows(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            Pageable pageable);
}
