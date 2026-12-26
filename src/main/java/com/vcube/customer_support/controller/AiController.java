package com.vcube.customer_support.controller;

import java.util.Map;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.AiChatRequest;
import com.vcube.customer_support.dto.AiInsightsResponse;
import com.vcube.customer_support.dto.AiUsageMetricsResponse;
import com.vcube.customer_support.dto.ClassificationPreviewRequest;
import com.vcube.customer_support.dto.TicketClassificationResponse;
import com.vcube.customer_support.service.AiInsightsService;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.TicketClassificationService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;
    private final TicketClassificationService classificationService;
    private final AiInsightsService insightsService;

    public AiController(
            AiService aiService,
            TicketClassificationService classificationService,
            AiInsightsService insightsService) {
        this.aiService = aiService;
        this.classificationService = classificationService;
        this.insightsService = insightsService;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of(
                "configured", aiService.isConfigured(),
                "model", aiService.getModelName()
        );
    }

    @PostMapping("/chat")
    public Map<String, String> chat(@Valid @RequestBody AiChatRequest request) {
        String message = request.getMessage().trim();
        if (message.isEmpty()) {
            throw new IllegalArgumentException("Message cannot be empty");
        }
        if (!aiService.isConfigured()) {
            throw new IllegalStateException("AI assistant is not configured. Set OPENAI_API_KEY and restart Spring Boot.");
        }

        String response = aiService.generateText(
                "CHAT",
                "You are a concise and helpful customer support assistant. Do not claim to modify accounts, roles, or databases.",
                message
        ).orElseThrow(() -> new IllegalStateException("AI assistant is temporarily unavailable. Please try again later."));

        return Map.of("response", response);
    }

    @PostMapping("/classify-preview")
    public TicketClassificationResponse classifyPreview(@Valid @RequestBody ClassificationPreviewRequest request) {
        return classificationService.previewClassification(request.getSubject(), request.getDescription());
    }

    @GetMapping("/insights")
    @PreAuthorize("hasAnyRole('AGENT', 'ADMIN')")
    public AiInsightsResponse getInsights() {
        return insightsService.getInsights();
    }

    @GetMapping("/metrics")
    @PreAuthorize("hasRole('ADMIN')")
    public AiUsageMetricsResponse getUsageMetrics() {
        return aiService.getUsageMetrics();
    }
}
