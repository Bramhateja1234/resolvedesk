package com.vcube.customer_support.service.impl;

import java.util.List;
import java.util.Locale;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.CommentRequest;
import com.vcube.customer_support.dto.CommentResponse;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.CommentService;
import com.vcube.customer_support.service.NotificationService;
import com.vcube.customer_support.service.SentimentAnalysisService;

@Service
public class CommentServiceImpl implements CommentService {

    private static final int MAX_COMMENT_LENGTH = 3000;

    private final TicketCommentRepository commentRepo;
    private final TicketRepository ticketRepo;
    private final UserRepository userRepo;
    private final SentimentAnalysisService sentimentAnalysisService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public CommentServiceImpl(
            TicketCommentRepository commentRepo,
            TicketRepository ticketRepo,
            UserRepository userRepo,
            SentimentAnalysisService sentimentAnalysisService,
            NotificationService notificationService,
            AuditLogService auditLogService) {
        this.commentRepo = commentRepo;
        this.ticketRepo = ticketRepo;
        this.userRepo = userRepo;
        this.sentimentAnalysisService = sentimentAnalysisService;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Override
    @Transactional
    public CommentResponse addComment(CommentRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();

        if (request.getUserId() != null && !currentUser.isAdmin()
                && !request.getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("Cannot post a comment on behalf of another user");
        }

        String rawComment = request.getComment() == null ? "" : request.getComment().trim();
        if (rawComment.isEmpty()) {
            throw new IllegalArgumentException("Comment cannot be empty");
        }
        if (rawComment.length() > MAX_COMMENT_LENGTH) {
            throw new IllegalArgumentException("Comment must be at most " + MAX_COMMENT_LENGTH + " characters");
        }

        Ticket ticket = ticketRepo.findById(request.getTicketId())
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!canAccessTicket(currentUser, ticket)) {
            throw new AccessDeniedException("You do not have permission to comment on this ticket");
        }

        String commentType = request.getCommentType() != null && !request.getCommentType().isBlank()
                ? request.getCommentType().trim().toUpperCase(Locale.ROOT)
                : "PUBLIC";

        if (!"PUBLIC".equals(commentType) && !"INTERNAL".equals(commentType)) {
            throw new IllegalArgumentException("Comment type must be PUBLIC or INTERNAL");
        }

        if (currentUser.isCustomer() && "INTERNAL".equals(commentType)) {
            throw new AccessDeniedException("Customers cannot create internal comments");
        }

        Integer authorId = currentUser.isAdmin() && request.getUserId() != null
                ? request.getUserId()
                : currentUser.getUserId();

        User user = userRepo.findById(authorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        TicketComment comment = new TicketComment();
        comment.setTicket(ticket);
        comment.setUser(user);
        comment.setComment(rawComment);
        comment.setCommentType(commentType);
        comment.setRating(request.getRating());

        TicketComment saved = commentRepo.save(comment);
        if (currentUser.isCustomer() && "PUBLIC".equalsIgnoreCase(commentType)) {
            sentimentAnalysisService.analyzeAndAttach(ticket, saved.getComment());
            ticketRepo.save(ticket);
        }
        if ("PUBLIC".equalsIgnoreCase(commentType)
                && ticket.getCustomer() != null
                && !user.getUserId().equals(ticket.getCustomer().getUserId())) {
            notificationService.notifyAgentReplied(ticket, user);
        } else if ("PUBLIC".equalsIgnoreCase(commentType)
                && ticket.getCustomer() != null
                && user.getUserId().equals(ticket.getCustomer().getUserId())) {
            notificationService.notifyCustomerReplied(ticket, user);
        }
        // Record safe audit metadata only (never persist private note or reply text in audit logs)
        auditLogService.recordBusinessEvent(
                "INTERNAL".equals(commentType) ? "INTERNAL_NOTE_ADDED" : "TICKET_REPLY_ADDED",
                "TICKET",
                ticket.getTicketId(),
                "INTERNAL".equals(commentType)
                        ? "Added private internal note on ticket #" + ticket.getTicketId()
                        : "Added public reply on ticket #" + ticket.getTicketId(),
                null,
                "commentId=" + saved.getCommentId() + ", type=" + commentType
        );
        return convertToResponse(saved);
    }

    @Override
    public List<CommentResponse> getCommentsByTicket(Long ticketId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepo.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!canAccessTicket(currentUser, ticket)) {
            throw new AccessDeniedException("You do not have permission to view comments for this ticket");
        }

        return commentRepo.findByTicket_TicketIdOrderByCreatedAtAsc(ticketId).stream()
                .filter(comment -> !currentUser.isCustomer()
                        || !"INTERNAL".equalsIgnoreCase(comment.getCommentType()))
                .map(this::convertToResponse)
                .toList();
    }

    @Override
    @Transactional
    public void deleteComment(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        TicketComment comment = commentRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));

        if (!currentUser.isAdmin() && !comment.getUser().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to delete this comment");
        }

        commentRepo.delete(comment);
    }

    private boolean canAccessTicket(SupportUserPrincipal currentUser, Ticket ticket) {
        if (currentUser.isAdmin()) {
            return true;
        }
        if (ticket.getCustomer().getUserId().equals(currentUser.getUserId())) {
            return true;
        }
        return currentUser.isAgent()
                && ticket.getAssignedAgent() != null
                && ticket.getAssignedAgent().getUserId().equals(currentUser.getUserId());
    }

    private CommentResponse convertToResponse(TicketComment comment) {
        User author = comment.getUser();
        return new CommentResponse(
                comment.getCommentId(),
                comment.getTicket().getTicketId(),
                author.getUserId(),
                author.getName(),
                author.getRole(),
                comment.getComment(),
                comment.getCommentType(),
                comment.getRating(),
                comment.getCreatedAt()
        );
    }
}
