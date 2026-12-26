package com.vcube.customer_support.service.impl;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import com.vcube.customer_support.dto.AiInsightsResponse;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AiInsightsService;
import com.vcube.customer_support.service.AiService;

@Service
public class AiInsightsServiceImpl implements AiInsightsService {

    private static final int MIN_TICKETS_FOR_INSIGHTS = 3;

    private final TicketRepository ticketRepository;
    private final AiService aiService;

    public AiInsightsServiceImpl(TicketRepository ticketRepository, AiService aiService) {
        this.ticketRepository = ticketRepository;
        this.aiService = aiService;
    }

    @Override
    public AiInsightsResponse getInsights() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only support staff can view AI operational insights");
        }

        List<Ticket> tickets = currentUser.isAdmin()
                ? ticketRepository.findAll()
                : ticketRepository.findAll().stream()
                        .filter(t -> t.getAssignedAgent() == null
                                || t.getAssignedAgent().getUserId().equals(currentUser.getUserId()))
                        .toList();

        Map<String, Long> categoryDist = new LinkedHashMap<>();
        Map<String, Long> sentimentDist = new LinkedHashMap<>();
        for (Ticket t : tickets) {
            String cat = t.getCategory() != null ? t.getCategory().getCategoryName() : "Uncategorized";
            categoryDist.merge(cat, 1L, Long::sum);
            String sent = t.getSentiment() != null ? t.getSentiment() : "UNANALYZED";
            sentimentDist.merge(sent, 1L, Long::sum);
        }

        if (tickets.size() < MIN_TICKETS_FOR_INSIGHTS) {
            return new AiInsightsResponse(
                    true,
                    "Insufficient ticket data (" + tickets.size() + " of " + MIN_TICKETS_FOR_INSIGHTS
                            + " minimum tickets required) to generate reliable AI trend insights.",
                    tickets.size(),
                    categoryDist,
                    sentimentDist,
                    List.of(),
                    List.of(),
                    List.of(),
                    List.of(),
                    List.of(),
                    true,
                    false,
                    LocalDateTime.now()
            );
        }

        StringBuilder dbSnapshot = new StringBuilder();
        dbSnapshot.append("Total tickets: ").append(tickets.size())
                .append("\nCategories: ").append(categoryDist)
                .append("\nSentiments: ").append(sentimentDist)
                .append("\nSample recent ticket subjects:");
        tickets.stream()
                .limit(20)
                .forEach(t -> dbSnapshot.append("\n- [").append(t.getStatus()).append("/")
                        .append(t.getPriority()).append("] ")
                        .append(aiService.sanitizeUntrusted(t.getSubject(), 120)));

        String systemPrompt = "Analyze these real support ticket aggregates and return ONLY valid JSON: "
                + "{\"commonProblems\":[\"...\"],\"emergingTrends\":[\"...\"],\"commonResolutions\":[\"...\"],"
                + "\"suggestedKbTopics\":[\"...\"],\"repeatedComplaints\":[\"...\"]}. "
                + "Ground every point strictly in the provided data.";

        Optional<AiInsightsPayload> aiOpt = aiService.generateJson(
                "INSIGHTS", systemPrompt, dbSnapshot.toString(), AiInsightsPayload.class);

        if (aiOpt.isPresent()) {
            AiInsightsPayload p = aiOpt.get();
            return new AiInsightsResponse(
                    false,
                    "AI-generated operational insights based on " + tickets.size() + " ticket(s).",
                    tickets.size(),
                    categoryDist,
                    sentimentDist,
                    cleanList(p.commonProblems, fallbackProblems(categoryDist)),
                    cleanList(p.emergingTrends, fallbackTrends(sentimentDist)),
                    cleanList(p.commonResolutions, List.of("Guided troubleshooting and ticket reassignment")),
                    cleanList(p.suggestedKbTopics, fallbackKbTopics(categoryDist)),
                    cleanList(p.repeatedComplaints, fallbackComplaints(sentimentDist)),
                    true,
                    false,
                    LocalDateTime.now()
            );
        }

        aiService.recordFallback("INSIGHTS", aiService.isConfigured() ? "PROVIDER_UNAVAILABLE" : "NOT_CONFIGURED");
        return new AiInsightsResponse(
                false,
                "AI-generated operational summary (deterministic database fallback) across " + tickets.size() + " ticket(s).",
                tickets.size(),
                categoryDist,
                sentimentDist,
                fallbackProblems(categoryDist),
                fallbackTrends(sentimentDist),
                List.of("Standard agent resolution and status lifecycle workflows"),
                fallbackKbTopics(categoryDist),
                fallbackComplaints(sentimentDist),
                true,
                true,
                LocalDateTime.now()
        );
    }

    private List<String> fallbackProblems(Map<String, Long> categoryDist) {
        return categoryDist.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
                .limit(3)
                .map(e -> e.getKey() + " (" + e.getValue() + " ticket(s))")
                .toList();
    }

    private List<String> fallbackTrends(Map<String, Long> sentimentDist) {
        long negative = sentimentDist.getOrDefault("NEGATIVE", 0L)
                + sentimentDist.getOrDefault("FRUSTRATED_URGENT", 0L);
        return List.of(negative + " ticket(s) currently flagged with negative or frustrated sentiment");
    }

    private List<String> fallbackKbTopics(Map<String, Long> categoryDist) {
        return categoryDist.entrySet().stream()
                .sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
                .limit(3)
                .map(e -> "Self-service troubleshooting guide for " + e.getKey())
                .toList();
    }

    private List<String> fallbackComplaints(Map<String, Long> sentimentDist) {
        long frustrated = sentimentDist.getOrDefault("FRUSTRATED_URGENT", 0L);
        if (frustrated > 0) {
            return List.of(frustrated + " urgent/frustrated customer thread(s) requiring priority follow-up");
        }
        return List.of("No concentrated urgent complaint spikes detected");
    }

    private List<String> cleanList(List<String> list, List<String> fallback) {
        if (list == null || list.isEmpty()) {
            return fallback;
        }
        List<String> cleaned = list.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .limit(5)
                .toList();
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    static class AiInsightsPayload {
        public List<String> commonProblems;
        public List<String> emergingTrends;
        public List<String> commonResolutions;
        public List<String> suggestedKbTopics;
        public List<String> repeatedComplaints;
    }
}
