package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AiUsageLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.KnowledgeArticleRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.ai.openai.api-key=dummy-integration-test-placeholder",
        "app.ai.timeout-ms=2000"
})
class Module3AiIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private TicketAssignmentRepository assignmentRepository;

    @Autowired
    private TicketCommentRepository commentRepository;

    @Autowired
    private KnowledgeArticleRepository kbRepository;

    @Autowired
    private AiUsageLogRepository aiUsageLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private ChatClient chatClient;

    private ChatClient.CallResponseSpec callSpec;
    private Category billingCategory;
    private Category techCategory;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        kbRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();
        aiUsageLogRepository.deleteAll();

        Category billing = new Category();
        billing.setCategoryName("Billing");
        billing.setDescription("Payments and invoices");
        billingCategory = categoryRepository.save(billing);

        Category tech = new Category();
        tech.setCategoryName("Technical");
        tech.setDescription("Application bugs and outages");
        techCategory = categoryRepository.save(tech);

        ChatClient.ChatClientRequestSpec reqSpec = mock(ChatClient.ChatClientRequestSpec.class);
        callSpec = mock(ChatClient.CallResponseSpec.class);
        when(chatClient.prompt()).thenReturn(reqSpec);
        when(reqSpec.system(anyString())).thenReturn(reqSpec);
        when(reqSpec.user(anyString())).thenReturn(reqSpec);
        when(reqSpec.call()).thenReturn(callSpec);
    }

    private ChatResponse aiText(String text) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(text))));
    }

    private User createUser(String name, String email, String rawPassword, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode(rawPassword));
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }

    @Test
    void aiClassificationSuccessInvalidOutputFallbackAndSentimentIsolation() throws Exception {
        createUser("Cust", "cust@ai.test", "Pass1234!", "CUSTOMER");
        User agent = createUser("Agent", "agent@ai.test", "Pass1234!", "AGENT");
        String custToken = login("cust@ai.test", "Pass1234!");
        String agentToken = login("agent@ai.test", "Pass1234!");

        // 1. Valid AI classification & sentiment on ticket creation
        when(callSpec.chatResponse()).thenReturn(
                aiText("{\"category\":\"Billing\",\"priority\":\"CRITICAL\",\"issueSummary\":\"Double invoice charge\",\"suggestedDepartment\":\"Billing Ops\",\"keywords\":[\"invoice\",\"refund\"]}"),
                aiText("{\"sentiment\":\"FRUSTRATED_URGENT\"}")
        );

        MvcResult createRes = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", techCategory.getCategoryId(),
                                "subject", "Charged twice on invoice",
                                "description", "Please fix this urgent billing error immediately!",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.predictedCategoryName").value("Billing"))
                .andExpect(jsonPath("$.predictedPriority").value("CRITICAL"))
                // Customer MUST NOT see internal sentiment or suggestedDepartment
                .andExpect(jsonPath("$.sentiment").isEmpty())
                .andExpect(jsonPath("$.suggestedDepartment").isEmpty())
                .andReturn();

        long ticketId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .get("ticketId").asLong();

        // Agent claims and sees sentiment + suggestedDepartment
        mockMvc.perform(post("/api/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sentiment").value("FRUSTRATED_URGENT"))
                .andExpect(jsonPath("$.suggestedDepartment").value("Billing Ops"))
                .andExpect(jsonPath("$.assignedAgentId").value(agent.getUserId()));

        // Customer posts follow-up comment -> sentiment updates when AI responds POSITIVE
        when(callSpec.chatResponse()).thenReturn(aiText("{\"sentiment\":\"POSITIVE\"}"));
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Thank you so much for looking into this!"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sentiment").value("POSITIVE"));

        // 2. Invalid AI category + invalid priority + provider failure falls back without auto-creating category
        long categoriesBefore = categoryRepository.count();
        when(callSpec.chatResponse()).thenReturn(
                aiText("{\"category\":\"NonExistentAutoCategory\",\"priority\":\"INVALID_LEVEL\"}")
        );

        mockMvc.perform(post("/api/ai/classify-preview")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "subject", "System outage in production",
                                "description", "Everything is down right now!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fallbackUsed").value(true))
                .andExpect(jsonPath("$.predictedPriority").value("CRITICAL"));

        assertThat(categoryRepository.count()).isEqualTo(categoriesBefore);

        // 3. Provider exception during ticket creation preserves ticket creation via fallback
        when(callSpec.chatResponse()).thenThrow(new RuntimeException("Provider 429 rate limit"));
        mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", techCategory.getCategoryId(),
                                "subject", "Fallback ticket test",
                                "description", "Testing provider failure fallback during creation",
                                "priority", "MEDIUM"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.predictedPriority").isNotEmpty());
    }

    @Test
    void summaryCachingRegenerationSuggestedResponseAndStaffPermissions() throws Exception {
        createUser("Cust", "cust@sum.test", "Pass1234!", "CUSTOMER");
        createUser("Agent", "agent@sum.test", "Pass1234!", "AGENT");
        createUser("Admin", "admin@sum.test", "Pass1234!", "ADMIN");

        String custToken = login("cust@sum.test", "Pass1234!");
        String agentToken = login("agent@sum.test", "Pass1234!");
        String adminToken = login("admin@sum.test", "Pass1234!");

        // Admin creates a published KB article for grounding
        mockMvc.perform(post("/api/kb")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "How to fix 2FA login reset",
                                "content", "Clear browser cookies and request a fresh 2FA reset link from security settings.",
                                "categoryId", techCategory.getCategoryId(),
                                "tags", "2fa,login,reset",
                                "published", true
                        ))))
                .andExpect(status().isOk());

        when(callSpec.chatResponse()).thenReturn(
                aiText("{\"category\":\"Technical\",\"priority\":\"HIGH\",\"issueSummary\":\"2FA login issue\",\"suggestedDepartment\":\"Tech\",\"keywords\":[\"2fa\",\"login\"]}"),
                aiText("{\"sentiment\":\"NEGATIVE\"}")
        );

        MvcResult created = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", techCategory.getCategoryId(),
                                "subject", "2FA login problem",
                                "description", "Cannot verify 2FA token on login",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long ticketId = objectMapper.readTree(created.getResponse().getContentAsString())
                .get("ticketId").asLong();

        // Customer cannot access summary or suggested response
        mockMvc.perform(get("/api/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/tickets/" + ticketId + "/suggested-response")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        // First summary call invokes AI
        when(callSpec.chatResponse()).thenReturn(aiText(
                "{\"mainProblem\":\"User locked out of 2FA\",\"troubleshootingSteps\":[\"Check 2FA clock\"],\"actionsTaken\":[\"Claimed\"],\"currentStatus\":\"IN_PROGRESS\",\"pendingActions\":[\"Reply\"],\"suggestedNextStep\":\"Send KB guide\"}"
        ));
        mockMvc.perform(get("/api/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aiGenerated").value(true))
                .andExpect(jsonPath("$.cached").value(false))
                .andExpect(jsonPath("$.mainProblem").value("User locked out of 2FA"));

        // Second summary call returns cached result without calling ChatClient again
        mockMvc.perform(get("/api/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cached").value(true));

        // 2 classification/sentiment calls + 1 summary call = 3 total ChatClient calls so far
        verify(callSpec, times(3)).chatResponse();

        // Regenerate forces a fresh AI call
        mockMvc.perform(post("/api/tickets/" + ticketId + "/summary/regenerate")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cached").value(false));
        verify(callSpec, times(4)).chatResponse();

        // Suggested response uses KB grounding and does NOT auto-post a comment
        long commentsBefore = commentRepository.count();
        when(callSpec.chatResponse()).thenReturn(aiText(
                "{\"suggestedReply\":\"Please clear your browser cookies and request a new 2FA link.\",\"troubleshootingSteps\":[\"Clear cookies\"],\"possibleResolution\":\"2FA reset\"}"
        ));
        mockMvc.perform(post("/api/tickets/" + ticketId + "/suggested-response")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aiGenerated").value(true))
                .andExpect(jsonPath("$.suggestedReply").value("Please clear your browser cookies and request a new 2FA link."))
                .andExpect(jsonPath("$.relevantArticles[0].title").value("How to fix 2FA login reset"));

        assertThat(commentRepository.count()).isEqualTo(commentsBefore);

        // Staff overrides category & priority
        mockMvc.perform(put("/api/tickets/" + ticketId + "/classification")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", billingCategory.getCategoryId(),
                                "priority", "CRITICAL"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryName").value("Billing"))
                .andExpect(jsonPath("$.priority").value("CRITICAL"));
    }

    @Test
    void knowledgeBasePermissionsAndAiInsightsWithInsufficientAndRealData() throws Exception {
        createUser("Cust", "cust@kb.test", "Pass1234!", "CUSTOMER");
        createUser("Agent", "agent@kb.test", "Pass1234!", "AGENT");
        createUser("Admin", "admin@kb.test", "Pass1234!", "ADMIN");

        String custToken = login("cust@kb.test", "Pass1234!");
        String agentToken = login("agent@kb.test", "Pass1234!");
        String adminToken = login("admin@kb.test", "Pass1234!");

        // Customer cannot create KB articles
        mockMvc.perform(post("/api/kb")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Unauthorized KB",
                                "content", "Should be forbidden for customers"
                        ))))
                .andExpect(status().isForbidden());

        // Admin creates published and unpublished articles
        MvcResult pubRes = mockMvc.perform(post("/api/kb")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Refund Policy Guide",
                                "content", "Refunds are processed within 5 business days.",
                                "categoryId", billingCategory.getCategoryId(),
                                "tags", "refund,billing",
                                "published", true
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long pubId = objectMapper.readTree(pubRes.getResponse().getContentAsString()).get("articleId").asLong();

        MvcResult draftRes = mockMvc.perform(post("/api/kb")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Internal Escalation Runbook",
                                "content", "Staff-only draft runbook not visible to customers.",
                                "published", false
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long draftId = objectMapper.readTree(draftRes.getResponse().getContentAsString()).get("articleId").asLong();

        // Customer sees only published article and gets 403 on unpublished draft by ID
        mockMvc.perform(get("/api/kb")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].title").value("Refund Policy Guide"));

        mockMvc.perform(get("/api/kb/" + draftId)
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        // Agent can read draft/staff article and search KB
        mockMvc.perform(get("/api/kb/" + draftId)
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        // Admin edits and toggles publish, then deletes
        mockMvc.perform(patch("/api/kb/" + draftId + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("published", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true));

        mockMvc.perform(delete("/api/kb/" + pubId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // AI insights: customer 403, agent 403 on metrics, admin sees insufficientData when < 3 tickets
        mockMvc.perform(get("/api/ai/insights")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/ai/metrics")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/ai/insights")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.insufficientData").value(true))
                .andExpect(jsonPath("$.aiGenerated").value(true));

        // Create 3 tickets and verify real AI insights + admin metrics
        when(callSpec.chatResponse()).thenReturn(aiText("{\"sentiment\":\"NEGATIVE\"}"));
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(post("/api/tickets")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "categoryId", billingCategory.getCategoryId(),
                                    "subject", "Billing issue #" + i,
                                    "description", "Unable to download invoice PDF #" + i,
                                    "priority", "MEDIUM"
                            ))))
                    .andExpect(status().isOk());
        }

        when(callSpec.chatResponse()).thenReturn(aiText(
                "{\"commonProblems\":[\"Invoice PDF download failures\"],\"emergingTrends\":[\"Billing spike\"],\"commonResolutions\":[\"Regenerate invoice\"],\"suggestedKbTopics\":[\"Invoice PDF FAQ\"],\"repeatedComplaints\":[\"Repeated PDF error\"]}"
        ));

        mockMvc.perform(get("/api/ai/insights")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.insufficientData").value(false))
                .andExpect(jsonPath("$.totalTicketsAnalyzed").value(3))
                .andExpect(jsonPath("$.commonProblems", hasItem("Invoice PDF download failures")));

        mockMvc.perform(get("/api/ai/metrics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.totalCalls").isNumber());
    }
}
