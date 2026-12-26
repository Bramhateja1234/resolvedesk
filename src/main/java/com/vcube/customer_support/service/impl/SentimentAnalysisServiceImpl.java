package com.vcube.customer_support.service.impl;

import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.SentimentAnalysisService;

@Service
public class SentimentAnalysisServiceImpl implements SentimentAnalysisService {

    private static final Logger log = LoggerFactory.getLogger(SentimentAnalysisServiceImpl.class);
    private static final Set<String> ALLOWED_SENTIMENTS = Set.of(
            "POSITIVE", "NEUTRAL", "NEGATIVE", "FRUSTRATED_URGENT");

    private final AiService aiService;

    public SentimentAnalysisServiceImpl(AiService aiService) {
        this.aiService = aiService;
    }

    @Override
    public String analyzeAndAttach(Ticket ticket, String latestCustomerMessage) {
        String combinedText = (ticket.getSubject() != null ? ticket.getSubject() : "")
                + "\n"
                + (ticket.getDescription() != null ? ticket.getDescription() : "")
                + (latestCustomerMessage != null && !latestCustomerMessage.isBlank()
                        ? "\nLatest message: " + latestCustomerMessage
                        : "");

        String sentiment = detectSentiment(combinedText);
        ticket.setSentiment(sentiment);
        ticket.setSentimentAnalyzedAt(LocalDateTime.now());
        return sentiment;
    }

    private String detectSentiment(String text) {
        try {
            String systemPrompt = "You are a customer support sentiment classifier. Return ONLY valid JSON: "
                    + "{\"sentiment\":\"POSITIVE|NEUTRAL|NEGATIVE|FRUSTRATED_URGENT\"}. "
                    + "Use FRUSTRATED_URGENT if the customer sounds angry, urgent, or blocked.";
            Optional<AiSentimentPayload> aiOpt = aiService.generateJson(
                    "SENTIMENT", systemPrompt, text, AiSentimentPayload.class);
            if (aiOpt.isPresent()) {
                String normalized = normalizeSentiment(aiOpt.get().sentiment);
                if (normalized != null) {
                    return normalized;
                }
                aiService.recordFallback("SENTIMENT", "INVALID_SENTIMENT_LABEL");
            } else {
                aiService.recordFallback("SENTIMENT", aiService.isConfigured() ? "PROVIDER_UNAVAILABLE" : "NOT_CONFIGURED");
            }
        } catch (Exception ex) {
            log.warn("Sentiment analysis fallback triggered: {}", ex.getMessage());
        }
        return heuristicSentiment(text);
    }

    private String normalizeSentiment(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        if (ALLOWED_SENTIMENTS.contains(norm)) {
            return norm;
        }
        if (norm.contains("FRUSTRATED") || norm.contains("URGENT") || norm.contains("ANGRY")) {
            return "FRUSTRATED_URGENT";
        }
        return null;
    }

    private String heuristicSentiment(String rawText) {
        String lower = rawText == null ? "" : rawText.toLowerCase(Locale.ROOT);
        if (lower.contains("urgent") || lower.contains("asap") || lower.contains("unacceptable")
                || lower.contains("furious") || lower.contains("immediately") || lower.contains("broken")
                || lower.contains("still waiting") || lower.contains("!!!")) {
            return "FRUSTRATED_URGENT";
        }
        if (lower.contains("crash") || lower.contains("error") || lower.contains("fail")
                || lower.contains("wrong") || lower.contains("charged twice") || lower.contains("problem")) {
            return "NEGATIVE";
        }
        if (lower.contains("thank") || lower.contains("great") || lower.contains("appreciate")
                || lower.contains("awesome") || lower.contains("helpful")) {
            return "POSITIVE";
        }
        return "NEUTRAL";
    }

    static class AiSentimentPayload {
        public String sentiment;
    }
}
