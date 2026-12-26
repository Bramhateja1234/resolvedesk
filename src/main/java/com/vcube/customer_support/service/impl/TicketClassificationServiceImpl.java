package com.vcube.customer_support.service.impl;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.vcube.customer_support.dto.TicketClassificationResponse;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.TicketClassificationService;

@Service
public class TicketClassificationServiceImpl implements TicketClassificationService {

    private static final Logger log = LoggerFactory.getLogger(TicketClassificationServiceImpl.class);
    private static final Set<String> ALLOWED_PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH", "CRITICAL");

    private final AiService aiService;
    private final CategoryRepository categoryRepository;

    public TicketClassificationServiceImpl(AiService aiService, CategoryRepository categoryRepository) {
        this.aiService = aiService;
        this.categoryRepository = categoryRepository;
    }

    @Override
    public TicketClassificationResponse previewClassification(String subject, String description) {
        List<Category> categories = categoryRepository.findAll();
        String categoryNames = categories.stream()
                .map(Category::getCategoryName)
                .collect(Collectors.joining(", "));

        String systemPrompt = "You are a support ticket classification engine. Return ONLY valid JSON with fields: "
                + "{\"category\":\"<exact category from allowed list>\",\"priority\":\"LOW|MEDIUM|HIGH|CRITICAL\","
                + "\"issueSummary\":\"<concise summary max 180 chars>\",\"suggestedDepartment\":\"<department>\","
                + "\"keywords\":[\"kw1\",\"kw2\",\"kw3\"]}. "
                + "Allowed categories: [" + categoryNames + "]. Do not invent new categories.";

        String userPrompt = "Subject: " + aiService.sanitizeUntrusted(subject, 300)
                + "\nDescription: " + aiService.sanitizeUntrusted(description, 2000);

        Optional<AiClassificationPayload> aiResult = aiService.generateJson(
                "CLASSIFICATION", systemPrompt, userPrompt, AiClassificationPayload.class);

        if (aiResult.isPresent()) {
            AiClassificationPayload payload = aiResult.get();
            Category matched = matchCategory(payload.category, categories);
            String priority = normalizePriority(payload.priority);

            if (priority != null) {
                Category finalCat = matched != null ? matched : heuristicCategory(subject, description, categories);
                String summary = sanitizeShort(payload.issueSummary, buildFallbackSummary(subject));
                String dept = sanitizeShort(payload.suggestedDepartment,
                        finalCat != null ? finalCat.getCategoryName() + " Support" : "General Support");
                List<String> keywords = cleanKeywords(payload.keywords, subject, description);

                return new TicketClassificationResponse(
                        finalCat != null ? finalCat.getCategoryId() : null,
                        finalCat != null ? finalCat.getCategoryName() : null,
                        priority,
                        summary,
                        dept,
                        keywords,
                        true,
                        false
                );
            }
            aiService.recordFallback("CLASSIFICATION", "INVALID_CLASSIFICATION_VALUES");
        } else {
            aiService.recordFallback("CLASSIFICATION", aiService.isConfigured() ? "PROVIDER_UNAVAILABLE" : "NOT_CONFIGURED");
        }

        return heuristicFallback(subject, description, categories);
    }

    @Override
    public void classifyAndAttach(Ticket ticket) {
        try {
            TicketClassificationResponse result = previewClassification(ticket.getSubject(), ticket.getDescription());
            ticket.setPredictedCategoryId(result.getPredictedCategoryId());
            ticket.setPredictedCategoryName(result.getPredictedCategoryName());
            ticket.setPredictedPriority(result.getPredictedPriority());
            ticket.setAiIssueSummary(result.getIssueSummary());
            ticket.setSuggestedDepartment(result.getSuggestedDepartment());
            if (result.getKeywords() != null && !result.getKeywords().isEmpty()) {
                ticket.setAiKeywords(String.join(", ", result.getKeywords()));
            }
        } catch (Exception ex) {
            log.warn("Ticket classification failed gracefully for ticket subject: {}", ex.getMessage());
        }
    }

    private TicketClassificationResponse heuristicFallback(
            String subject,
            String description,
            List<Category> categories) {
        Category matched = heuristicCategory(subject, description, categories);
        String priority = heuristicPriority(subject, description);
        String summary = buildFallbackSummary(subject);
        String dept = matched != null ? matched.getCategoryName() + " Support" : "General Support";
        List<String> keywords = extractFallbackKeywords(subject + " " + description);

        return new TicketClassificationResponse(
                matched != null ? matched.getCategoryId() : null,
                matched != null ? matched.getCategoryName() : null,
                priority,
                summary,
                dept,
                keywords,
                false,
                true
        );
    }

    private Category matchCategory(String suggestedName, List<Category> categories) {
        if (suggestedName == null || suggestedName.isBlank()) {
            return null;
        }
        String target = suggestedName.trim();
        for (Category cat : categories) {
            if (cat.getCategoryName().equalsIgnoreCase(target)) {
                return cat;
            }
        }
        return null;
    }

    private Category heuristicCategory(String subject, String description, List<Category> categories) {
        String text = ((subject != null ? subject : "") + " " + (description != null ? description : ""))
                .toLowerCase(Locale.ROOT);
        for (Category cat : categories) {
            String name = cat.getCategoryName().toLowerCase(Locale.ROOT);
            if (text.contains(name)) {
                return cat;
            }
        }
        for (Category cat : categories) {
            String name = cat.getCategoryName().toLowerCase(Locale.ROOT);
            if (name.contains("bill") && (text.contains("invoice") || text.contains("charge") || text.contains("refund") || text.contains("payment"))) {
                return cat;
            }
            if (name.contains("tech") && (text.contains("error") || text.contains("crash") || text.contains("bug") || text.contains("login") || text.contains("500"))) {
                return cat;
            }
            if (name.contains("account") && (text.contains("password") || text.contains("profile") || text.contains("access") || text.contains("2fa"))) {
                return cat;
            }
        }
        return categories.isEmpty() ? null : categories.get(0);
    }

    private String heuristicPriority(String subject, String description) {
        String text = ((subject != null ? subject : "") + " " + (description != null ? description : ""))
                .toLowerCase(Locale.ROOT);
        if (text.contains("outage") || text.contains("down") || text.contains("breach")
                || text.contains("critical") || text.contains("data loss") || text.contains("production")) {
            return "CRITICAL";
        }
        if (text.contains("urgent") || text.contains("crash") || text.contains("charged twice")
                || text.contains("cannot login") || text.contains("blocked")) {
            return "HIGH";
        }
        if (text.contains("question") || text.contains("minor") || text.contains("typo") || text.contains("how to")) {
            return "LOW";
        }
        return "MEDIUM";
    }

    private String normalizePriority(String raw) {
        if (raw == null) {
            return null;
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        if ("URGENT".equals(norm)) {
            return "CRITICAL";
        }
        return ALLOWED_PRIORITIES.contains(norm) ? norm : null;
    }

    private String sanitizeShort(String value, String fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        String clean = value.trim();
        return clean.length() > 200 ? clean.substring(0, 200) : clean;
    }

    private String buildFallbackSummary(String subject) {
        String clean = subject == null ? "Customer support request" : subject.trim();
        return clean.length() > 180 ? clean.substring(0, 180) : clean;
    }

    private List<String> cleanKeywords(List<String> keywords, String subject, String description) {
        if (keywords == null || keywords.isEmpty()) {
            return extractFallbackKeywords(subject + " " + description);
        }
        List<String> cleaned = new ArrayList<>();
        for (String kw : keywords) {
            if (kw != null && !kw.isBlank()) {
                cleaned.add(kw.trim().toLowerCase(Locale.ROOT));
                if (cleaned.size() >= 5) {
                    break;
                }
            }
        }
        return cleaned.isEmpty() ? extractFallbackKeywords(subject + " " + description) : cleaned;
    }

    private List<String> extractFallbackKeywords(String text) {
        if (text == null || text.isBlank()) {
            return List.of("support");
        }
        return Arrays.stream(text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s]", " ").split("\\s+"))
                .filter(w -> w.length() >= 4)
                .distinct()
                .limit(4)
                .toList();
    }

    static class AiClassificationPayload {
        public String category;
        public String priority;
        public String issueSummary;
        public String suggestedDepartment;
        public List<String> keywords;
    }
}
