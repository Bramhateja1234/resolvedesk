package com.vcube.customer_support.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.TicketComment;

public interface TicketCommentRepository extends JpaRepository<TicketComment, Long> {

    List<TicketComment> findByTicket_TicketIdOrderByCreatedAtAsc(Long ticketId);

    boolean existsByTicket_TicketIdAndCommentTypeIgnoreCase(Long ticketId, String commentType);

    @Query("SELECT t.ticketId, MIN(c.createdAt) FROM TicketComment c JOIN c.ticket t JOIN c.user u WHERE UPPER(c.commentType) = 'PUBLIC' AND UPPER(u.role) IN ('AGENT', 'ADMIN') GROUP BY t.ticketId")
    List<Object[]> findFirstStaffPublicReplyTimes();

    @Query("""
            SELECT t.ticketId, MIN(c.createdAt)
            FROM TicketComment c
            JOIN c.ticket t
            JOIN c.user u
            WHERE t.assignedAgent.userId = :agentId
              AND UPPER(c.commentType) = 'PUBLIC'
              AND UPPER(u.role) = 'AGENT'
              AND c.createdAt IS NOT NULL
            GROUP BY t.ticketId
            """)
    List<Object[]> findFirstAgentPublicReplyTimesForAgent(@Param("agentId") Integer agentId);

    @Query("""
            SELECT t.ticketId, MIN(c.createdAt)
            FROM TicketComment c
            JOIN c.ticket t
            WHERE t.assignedAgent.userId = :agentId
              AND c.user.userId = :agentId
              AND UPPER(c.commentType) = 'PUBLIC'
              AND c.createdAt IS NOT NULL
            GROUP BY t.ticketId
            """)
    List<Object[]> findFirstSelfPublicReplyTimesForAgent(@Param("agentId") Integer agentId);

    @Query("""
            SELECT t.ticketId, MAX(c.createdAt)
            FROM TicketComment c
            JOIN c.ticket t
            JOIN c.user u
            WHERE t.assignedAgent.userId = :agentId
              AND UPPER(c.commentType) = 'PUBLIC'
              AND UPPER(u.role) = 'CUSTOMER'
              AND c.createdAt IS NOT NULL
            GROUP BY t.ticketId
            """)
    List<Object[]> findLatestCustomerPublicReplyTimesForAgent(@Param("agentId") Integer agentId);

    @Query("""
            SELECT c.commentId, t.ticketId, u.name, u.role, c.createdAt
            FROM TicketComment c
            JOIN c.ticket t
            JOIN c.user u
            WHERE t.assignedAgent.userId = :agentId
              AND UPPER(c.commentType) = 'PUBLIC'
              AND c.createdAt IS NOT NULL
            ORDER BY c.createdAt DESC
            """)
    List<Object[]> findRecentPublicCommentActivityForAgent(
            @Param("agentId") Integer agentId,
            Pageable pageable);

    @Query("SELECT c FROM TicketComment c JOIN c.user u WHERE UPPER(u.role) IN ('AGENT', 'ADMIN') AND c.createdAt IS NOT NULL ORDER BY c.createdAt DESC")
    List<TicketComment> findRecentStaffComments(Pageable pageable);
}
