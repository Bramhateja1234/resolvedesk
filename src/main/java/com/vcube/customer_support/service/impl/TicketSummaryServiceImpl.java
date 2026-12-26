package com.vcube.customer_support.service.impl;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.TicketSummaryResponse;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.TicketSummaryService;

import tools.jackson.databind.ObjectMapper;

@Service
public class TicketSummaryServiceImpl implements TicketSummaryService {

    private static final Logger log = LoggerFactory.getLogger(TicketSummaryServiceImpl.class);

    private final TicketRepository ticketRepository;
    private final TicketCommentRepository commentRepository;
    private final AiService aiService;
    private final ObjectMapper objectMapper;

    public TicketSummaryServiceImpl(
            TicketRepository ticketRepository,
            TicketCommentRepository commentRepository,
            AiService aiService,
            ObjectMapper objectMapper) {
        this.ticketRepository = ticketRepository;
        this.commentRepository = commentRepository;
        this.aiService = aiService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public TicketSummaryResponse getOrGenerateSummary(Long ticketId, boolean forceRegenerate) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only authorized support staff can view AI ticket summaries");
        }

        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        boolean isAssignedAgent = currentUser.isAgent()
                && ticket.getAssignedAgent() != null
                && ticket.getAssignedAgent().getUserId().equals(currentUser.getUserId());
        if (!currentUser.isAdmin() && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to summarize this ticket");
        }

        List<TicketComment> comments = commentRepository.findByTicket_TicketIdOrderByCreatedAtAsc(ticketId);
        // Never send private internal notes to external AI providers
        List<TicketComment> publicComments = comments.stream()
                .filter(c -> !"INTERNAL".equalsIgnoreCase(c.getCommentType()))
                .toList();
        int commentCount = publicComments.size();

        if (!forceRegenerate
                && ticket.getAiSummaryJson() != null
                && Objects.equals(ticket.getSummaryCommentCount(), commentCount)) {
            TicketSummaryResponse cached = deserializeCached(ticket, commentCount);
            if (cached != null) {
                cached.setCached(true);
                return cached;
            }
        }

        TicketSummaryResponse generated = buildSummary(ticket, publicComments);
        try {
            ticket.setAiSummaryJson(objectMapper.writeValueAsString(generated));
            ticket.setSummaryGeneratedAt(generated.getGeneratedAt());
            ticket.setSummaryCommentCount(commentCount);
            ticketRepository.save(ticket);
        } catch (Exception ex) {
            log.warn("Unable to persist cached summary for ticketId={}: {}", ticketId, ex.getMessage());
        }
        return generated;
    }

    private TicketSummaryResponse buildSummary(Ticket ticket, List<TicketComment> comments) {
        StringBuilder context = new StringBuilder();
        context.append("Ticket #").append(ticket.getTicketId())
                .append(" | Status: ").append(ticket.getStatus())
                .append(" | Priority: ").append(ticket.getPriority())
                .append("\nSubject: ").append(aiService.sanitizeUntrusted(ticket.getSubject(), 250))
                .append("\nDescription: ").append(aiService.sanitizeUntrusted(ticket.getDescription(), 1200))
                .append("\nConversation:\n");

        int startIdx = Math.max(0, comments.size() - 12);
        for (int i = startIdx; i < comments.size(); i++) {
            TicketComment c = comments.get(i);
            String authorRole = c.getUser() != null ? c.getUser().getRole() : "USER";
            context.append("- [").append(authorRole).append(" / ").append(c.getCommentType()).append("]: ")
                    .append(aiService.sanitizeUntrusted(c.getComment(), 250)).append("\n");
        }

        String systemPrompt = "Summarize this support ticket conversation for support staff. Return ONLY valid JSON: "
                + "{\"mainProblem\":\"...\",\"troubleshootingSteps\":[\"...\"],\"actionsTaken\":[\"...\"],"
                + "\"currentStatus\":\"...\",\"pendingActions\":[\"...\"],\"suggestedNextStep\":\"...\"}.";

        Optional<AiSummaryPayload> aiOpt = aiService.generateJson(
                "SUMMARY", systemPrompt, context.toString(), AiSummaryPayload.class);

        LocalDateTime now = LocalDateTime.now();
        if (aiOpt.isPresent()) {
            AiSummaryPayload p = aiOpt.get();
            if (p.mainProblem != null && !p.mainProblem.isBlank()) {
                return new TicketSummaryResponse(
                        ticket.getTicketId(),
                        p.mainProblem.trim(),
                        cleanList(p.troubleshootingSteps, List.of("Review ticket description and logs")),
                        cleanList(p.actionsTaken, buildActionsTaken(ticket, comments)),
                        ticket.getStatus(),
                        cleanList(p.pendingActions, defaultPendingActions(ticket)),
                        p.suggestedNextStep != null && !p.suggestedNextStep.isBlank()
                                ? p.suggestedNextStep.trim()
                                : defaultNextStep(ticket),
                        true,
                        false,
                        false,
                        now
                );
            }
            aiService.recordFallback("SUMMARY", "EMPTY_SUMMARY_FIELDS");
        } else {
            aiService.recordFallback("SUMMARY", aiService.isConfigured() ? "PROVIDER_UNAVAILABLE" : "NOT_CONFIGURED");
        }

        return new TicketSummaryResponse(
                ticket.getTicketId(),
                ticket.getAiIssueSummary() != null ? ticket.getAiIssueSummary() : ticket.getSubject(),
                List.of("Verify customer account and reproduce reported behavior"),
                buildActionsTaken(ticket, comments),
                ticket.getStatus(),
                defaultPendingActions(ticket),
                defaultNextStep(ticket),
                true,
                true,
                false,
                now
        );
    }

    private TicketSummaryResponse deserializeCached(Ticket ticket, int commentCount) {
        try {
            TicketSummaryResponse resp = objectMapper.readValue(
                    ticket.getAiSummaryJson(), TicketSummaryResponse.class);
            resp.setCurrentStatus(ticket.getStatus());
            return resp;
        } catch (Exception ex) {
            return null;
        }
    }

    private List<String> buildActionsTaken(Ticket ticket, List<TicketComment> comments) {
        List<String> actions = new ArrayList<>();
        if (ticket.getAssignedAgent() != null) {
            actions.add("Assigned to agent " + ticket.getAssignedAgent().getName());
        }
        long staffReplies = comments.stream()
                .filter(c -> c.getUser() != null && !"CUSTOMER".equalsIgnoreCase(c.getUser().getRole()))
                .count();
        actions.add(comments.size() + " comment(s) recorded (" + staffReplies + " from staff)");
        return actions;
    }

    private List<String> defaultPendingActions(Ticket ticket) {
        if ("RESOLVED".equalsIgnoreCase(ticket.getStatus()) || "CLOSED".equalsIgnoreCase(ticket.getStatus())) {
            return List.of("Await customer confirmation or feedback");
        }
        return List.of("Provide troubleshooting update to customer");
    }

    private String defaultNextStep(Ticket ticket) {
        if ("OPEN".equalsIgnoreCase(ticket.getStatus())) {
            return "Move ticket to IN_PROGRESS and send initial diagnostic response.";
        }
        if ("IN_PROGRESS".equalsIgnoreCase(ticket.getStatus())) {
            return "Confirm resolution steps with customer and mark RESOLVED once verified.";
        }
        return "Monitor for customer follow-up.";
    }

    private List<String> cleanList(List<String> input, List<String> fallback) {
        if (input == null || input.isEmpty()) {
            return fallback;
        }
        List<String> out = input.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .limit(5)
                .toList();
        return out.isEmpty() ? fallback : out;
    }

    static class AiSummaryPayload {
        public String mainProblem;
        public List<String> troubleshootingSteps;
        public List<String> actionsTaken;
        public String currentStatus;
        public List<String> pendingActions;
        public String suggestedNextStep;
    }
}
