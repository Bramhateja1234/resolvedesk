package com.vcube.customer_support.service.impl;

import java.util.List;
import java.util.Optional;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import com.vcube.customer_support.dto.KnowledgeArticleResponse;
import com.vcube.customer_support.dto.SuggestedResponseDto;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.KnowledgeBaseService;
import com.vcube.customer_support.service.SuggestedResponseService;

@Service
public class SuggestedResponseServiceImpl implements SuggestedResponseService {

    private final TicketRepository ticketRepository;
    private final TicketCommentRepository commentRepository;
    private final KnowledgeBaseService knowledgeBaseService;
    private final AiService aiService;

    public SuggestedResponseServiceImpl(
            TicketRepository ticketRepository,
            TicketCommentRepository commentRepository,
            KnowledgeBaseService knowledgeBaseService,
            AiService aiService) {
        this.ticketRepository = ticketRepository;
        this.commentRepository = commentRepository;
        this.knowledgeBaseService = knowledgeBaseService;
        this.aiService = aiService;
    }

    @Override
    public SuggestedResponseDto generateSuggestedResponse(Long ticketId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only authorized support staff can generate suggested responses");
        }

        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        boolean isAssignedAgent = currentUser.isAgent()
                && ticket.getAssignedAgent() != null
                && ticket.getAssignedAgent().getUserId().equals(currentUser.getUserId());
        if (!currentUser.isAdmin() && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to generate suggestions for this ticket");
        }

        List<KnowledgeArticleResponse> articles = knowledgeBaseService.suggestForTicket(ticketId, 3);
        // Never transmit private internal notes or customer PII (name/email/phone) to external AI providers
        List<TicketComment> publicComments = commentRepository.findByTicket_TicketIdOrderByCreatedAtAsc(ticketId)
                .stream()
                .filter(c -> !"INTERNAL".equalsIgnoreCase(c.getCommentType()))
                .toList();

        StringBuilder context = new StringBuilder();
        context.append("Subject: ").append(aiService.sanitizeUntrusted(ticket.getSubject(), 250))
                .append("\nDescription: ").append(aiService.sanitizeUntrusted(ticket.getDescription(), 1200))
                .append("\nPriority: ").append(ticket.getPriority())
                .append("\nStatus: ").append(ticket.getStatus());

        if (!publicComments.isEmpty()) {
            context.append("\nRecent public ticket comments:");
            int start = Math.max(0, publicComments.size() - 6);
            for (int i = start; i < publicComments.size(); i++) {
                TicketComment c = publicComments.get(i);
                context.append("\n- ").append(aiService.sanitizeUntrusted(c.getComment(), 250));
            }
        }

        if (!articles.isEmpty()) {
            context.append("\nRelevant Knowledge Base Articles:");
            for (KnowledgeArticleResponse article : articles) {
                context.append("\n* [").append(aiService.sanitizeUntrusted(article.getTitle(), 120)).append("]: ")
                        .append(aiService.sanitizeUntrusted(article.getContent(), 400));
            }
        }

        String systemPrompt = "Draft a polite, accurate support reply grounded strictly in the provided ticket context "
                + "and knowledge base articles. Never claim to execute actions automatically. Return ONLY valid JSON: "
                + "{\"suggestedReply\":\"...\",\"troubleshootingSteps\":[\"...\"],\"possibleResolution\":\"...\"}.";

        Optional<AiSuggestionPayload> aiOpt = aiService.generateJson(
                "SUGGESTED_RESPONSE", systemPrompt, context.toString(), AiSuggestionPayload.class);

        if (aiOpt.isPresent()) {
            AiSuggestionPayload p = aiOpt.get();
            if (p.suggestedReply != null && !p.suggestedReply.isBlank()) {
                return new SuggestedResponseDto(
                        ticketId,
                        p.suggestedReply.trim(),
                        p.troubleshootingSteps != null && !p.troubleshootingSteps.isEmpty()
                                ? p.troubleshootingSteps.stream().filter(s -> s != null && !s.isBlank()).limit(5).toList()
                                : defaultSteps(articles),
                        p.possibleResolution != null && !p.possibleResolution.isBlank()
                                ? p.possibleResolution.trim()
                                : defaultResolution(articles),
                        articles,
                        true,
                        false
                );
            }
            aiService.recordFallback("SUGGESTED_RESPONSE", "EMPTY_SUGGESTION");
        } else {
            aiService.recordFallback("SUGGESTED_RESPONSE",
                    aiService.isConfigured() ? "PROVIDER_UNAVAILABLE" : "NOT_CONFIGURED");
        }

        return fallbackSuggestion(ticket, articles);
    }

    private SuggestedResponseDto fallbackSuggestion(Ticket ticket, List<KnowledgeArticleResponse> articles) {
        String customerName = ticket.getCustomer().getName() != null ? ticket.getCustomer().getName() : "there";
        String kbHint = articles.isEmpty()
                ? "We are currently reviewing your issue and will share an update shortly."
                : "Please review our guide \"" + articles.get(0).getTitle() + "\" while we assist you.";

        String reply = "Hi " + customerName + ",\n\n"
                + "Thank you for reaching out regarding \"" + ticket.getSubject() + "\". "
                + kbHint + "\n\n"
                + "Could you confirm if you have noticed any error codes or recent changes on your account?\n\n"
                + "Best regards,\nCustomer Support Team";

        return new SuggestedResponseDto(
                ticket.getTicketId(),
                reply,
                defaultSteps(articles),
                defaultResolution(articles),
                articles,
                false,
                true
        );
    }

    private List<String> defaultSteps(List<KnowledgeArticleResponse> articles) {
        if (!articles.isEmpty()) {
            return List.of(
                    "Check KB article: " + articles.get(0).getTitle(),
                    "Verify reproduction details with the customer",
                    "Confirm resolution before closing the ticket"
            );
        }
        return List.of(
                "Review ticket subject and description",
                "Check recent account or service logs",
                "Request missing reproduction details if needed"
        );
    }

    private String defaultResolution(List<KnowledgeArticleResponse> articles) {
        if (!articles.isEmpty()) {
            return "Apply steps from knowledge base article \"" + articles.get(0).getTitle() + "\".";
        }
        return "Investigate root cause and provide verified workaround or fix.";
    }

    static class AiSuggestionPayload {
        public String suggestedReply;
        public List<String> troubleshootingSteps;
        public String possibleResolution;
    }
}
