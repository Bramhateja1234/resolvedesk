package com.vcube.customer_support;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.SuggestedResponseDto;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.NotificationRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AiService;
import com.vcube.customer_support.service.KnowledgeBaseService;
import com.vcube.customer_support.service.impl.SuggestedResponseServiceImpl;
import com.vcube.customer_support.service.impl.TicketSummaryServiceImpl;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AgentTicketDetailsTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtService jwtService;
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
    private NotificationRepository notificationRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;

    private User admin;
    private User agentA;
    private User agentB;
    private User customer;
    private Category category;
    private Ticket ticketA;
    private Ticket ticketA2;
    private Ticket ticketB;

    @BeforeEach
    void setUp() {
        admin = saveUser("P3 Admin", "admin@ag-p3.test", "ADMIN", null);
        agentA = saveUser("P3 Agent A", "agenta@ag-p3.test", "AGENT", null);
        agentB = saveUser("P3 Agent B", "agentb@ag-p3.test", "AGENT", null);
        customer = saveUser("Priya Customer", "priya-secret@ag-p3.test", "CUSTOMER", "+1-555-0199");

        category = new Category();
        category.setCategoryName("AgP3 Support");
        category.setActive(true);
        category = categoryRepository.save(category);

        ticketA = saveTicket(agentA, customer, "Primary Workspace Issue", "Login fails after update", "HIGH", "OPEN");
        ticketA2 = saveTicket(agentA, customer, "Prior AgentA Ticket", "Billing history question", "LOW", "RESOLVED");
        ticketB = saveTicket(agentB, customer, "AgentB Confidential Ticket", "Belongs to Agent B only", "URGENT", "OPEN");

        TicketAssignment ta = new TicketAssignment();
        ta.setTicket(ticketA);
        ta.setAgent(agentA);
        ta.setAssignedBy(admin);
        ta.setAssignmentStatus("ASSIGNED");
        assignmentRepository.save(ta);
    }

    private User saveUser(String name, String email, String role, String phone) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("hashed-secret-p3");
        u.setRole(role);
        u.setPhone(phone);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, User cust, String subject, String desc, String priority, String status) {
        Ticket t = new Ticket();
        t.setAssignedAgent(agent);
        t.setCustomer(cust);
        t.setCategory(category);
        t.setSubject(subject);
        t.setDescription(desc);
        t.setPriority(priority);
        t.setStatus(status);
        return ticketRepository.save(t);
    }

    @Test
    void enforcesWorkspaceRbacOwnershipInvalidIdsAndZeroSecretLeakage() throws Exception {
        String agentAToken = jwtService.generateToken(agentA);
        String agentBToken = jwtService.generateToken(agentB);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);

        long idA = ticketA.getTicketId();
        long idB = ticketB.getTicketId();

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/tickets/agent/" + idA + "/workspace")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/comments").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "Hi", "commentType", "PUBLIC"))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/tickets/" + idA + "/priority").param("priority", "LOW"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/tickets/" + idA + "/suggested-response"))
                .andExpect(status().isUnauthorized());

        // Customer & Admin forbidden on agent workspace endpoint
        mockMvc.perform(get("/api/tickets/agent/" + idA + "/workspace")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/" + idA + "/workspace")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Cross-agent access denied across workspace, ticket, comments, status, priority, AI suggestion
        mockMvc.perform(get("/api/tickets/agent/" + idB + "/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/" + idB).header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/comments/ticket/" + idB).header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + idB + "/status").param("status", "IN_PROGRESS")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + idB + "/priority").param("priority", "LOW")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/tickets/" + idB + "/suggested-response")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "Sneak", "commentType", "INTERNAL"))))
                .andExpect(status().isForbidden());

        // Invalid ticket IDs
        mockMvc.perform(get("/api/tickets/agent/abc/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/0/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/999999/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isNotFound());

        // Assigned agent receives complete workspace with agent-scoped history & zero secrets
        mockMvc.perform(get("/api/tickets/agent/" + idA + "/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket.ticketId").value(idA))
                .andExpect(jsonPath("$.ticket.subject").value("Primary Workspace Issue"))
                .andExpect(jsonPath("$.customer.userId").value(customer.getUserId()))
                .andExpect(jsonPath("$.customer.name").value("Priya Customer"))
                .andExpect(jsonPath("$.customer.email").value("priya-secret@ag-p3.test"))
                .andExpect(jsonPath("$.customer.phone").value("+1-555-0199"))
                .andExpect(jsonPath("$.customer.active").value(true))
                .andExpect(jsonPath("$.customerTicketHistory", hasSize(1)))
                .andExpect(jsonPath("$.customerTicketHistory[0].ticketId").value(ticketA2.getTicketId()))
                .andExpect(jsonPath("$.customerTicketHistory[*].subject", not(hasItem("AgentB Confidential Ticket"))))
                .andExpect(jsonPath("$.assignmentHistory", hasSize(1)))
                .andExpect(jsonPath("$.assignmentHistory[0].agentName").value("P3 Agent A"))
                .andExpect(jsonPath("$.assignmentHistory[0].assignedByName").value("P3 Admin"))
                .andExpect(content().string(not(containsString("hashed-secret-p3"))))
                .andExpect(content().string(not(containsString("resetToken"))));
    }

    @Test
    void separatesPublicRepliesAndPrivateNotesWithNotificationsValidationAndAuditLogs() throws Exception {
        String agentAToken = jwtService.generateToken(agentA);
        String custToken = jwtService.generateToken(customer);
        long idA = ticketA.getTicketId();
        String secretInternalText = "ULTRA_PRIVATE_INTERNAL_NOTE_98765";

        // Customer blocked from creating INTERNAL note
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "Hack", "commentType", "INTERNAL"))))
                .andExpect(status().isForbidden());

        // Validation: empty, oversized, and invalid commentType rejected (400)
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "   ", "commentType", "PUBLIC"))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "x".repeat(3001), "commentType", "PUBLIC"))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ticketId", idA, "comment", "Bad type", "commentType", "FEEDBACK"))))
                .andExpect(status().isBadRequest());

        long notifsBeforeInternal = notificationRepository.countByUser_UserId(customer.getUserId());

        // Agent posts PRIVATE internal note -> zero customer notification & zero text in audit log
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", idA,
                                "comment", secretInternalText,
                                "commentType", "INTERNAL"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.commentType").value("INTERNAL"));

        assertThat(notificationRepository.countByUser_UserId(customer.getUserId()))
                .isEqualTo(notifsBeforeInternal);

        // Agent posts PUBLIC reply -> creates AGENT_REPLIED notification (without exposing body)
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", idA,
                                "comment", "Please try signing in again after clearing cache.",
                                "commentType", "PUBLIC"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.commentType").value("PUBLIC"));

        assertThat(notificationRepository.countByUser_UserId(customer.getUserId()))
                .isEqualTo(notifsBeforeInternal + 1);

        // Agent sees BOTH messages; Customer sees ONLY public reply across all customer APIs
        mockMvc.perform(get("/api/comments/ticket/" + idA).header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));
        mockMvc.perform(get("/api/comments/ticket/" + idA).header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(content().string(not(containsString(secretInternalText))));
        mockMvc.perform(get("/api/tickets/" + idA).header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(secretInternalText))));
        mockMvc.perform(get("/api/tickets/my/paged").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(secretInternalText))));
        mockMvc.perform(get("/api/notifications").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(secretInternalText))))
                .andExpect(content().string(not(containsString("Please try signing in again"))));

        // Audit logs contain action entries WITHOUT private note text
        var logs = auditLogRepository.findAll();
        assertThat(logs).anyMatch(l -> "INTERNAL_NOTE_ADDED".equals(l.getActionType()));
        assertThat(logs).anyMatch(l -> "TICKET_REPLY_ADDED".equals(l.getActionType()));
        assertThat(logs).noneMatch(l ->
                (l.getDescription() != null && l.getDescription().contains(secretInternalText))
                        || (l.getNewValue() != null && l.getNewValue().contains(secretInternalText)));
    }

    @Test
    void enforcesStatusTransitionsPriorityAuthorizationAiFallbackAndAuditLogging() throws Exception {
        String agentAToken = jwtService.generateToken(agentA);
        String custToken = jwtService.generateToken(customer);
        long idA = ticketA.getTicketId();

        // Status transitions + audit
        mockMvc.perform(put("/api/tickets/" + idA + "/status").param("status", "IN_PROGRESS")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));
        mockMvc.perform(put("/api/tickets/" + idA + "/status").param("status", "CLOSED")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
        // Invalid transitions from CLOSED rejected (400)
        mockMvc.perform(put("/api/tickets/" + idA + "/status").param("status", "IN_PROGRESS")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/tickets/" + idA + "/status").param("status", "RESOLVED")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/tickets/" + idA + "/status").param("status", "OPEN")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));

        // Priority authorization & validation
        mockMvc.perform(put("/api/tickets/" + idA + "/priority").param("priority", "URGENT")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + idA + "/priority").param("priority", "MEGA")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/tickets/" + idA + "/priority").param("priority", "CRITICAL")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priority").value("CRITICAL"));

        var logs = auditLogRepository.findAll();
        assertThat(logs).anyMatch(l -> "TICKET_STATUS_CHANGED".equals(l.getActionType()));
        assertThat(logs).anyMatch(l -> "TICKET_PRIORITY_CHANGED".equals(l.getActionType()));

        // AI suggestion authorization & honest unconfigured fallback (aiGenerated=false, fallbackUsed=true)
        mockMvc.perform(post("/api/tickets/" + idA + "/suggested-response")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/tickets/" + idA + "/suggested-response")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aiGenerated").value(false))
                .andExpect(jsonPath("$.fallbackUsed").value(true));
    }

    @Test
    void excludesInternalNotesAndCustomerPiiFromExternalAiPrompts() {
        TicketRepository tRepo = mock(TicketRepository.class);
        TicketCommentRepository cRepo = mock(TicketCommentRepository.class);
        KnowledgeBaseService kbSvc = mock(KnowledgeBaseService.class);
        AiService aiSvc = mock(AiService.class);

        TicketComment pub = new TicketComment();
        pub.setComment("Customer public message");
        pub.setCommentType("PUBLIC");
        pub.setUser(customer);

        TicketComment priv = new TicketComment();
        priv.setComment("CONFIDENTIAL_INTERNAL_NOTE_PROMPT_CHECK");
        priv.setCommentType("INTERNAL");
        priv.setUser(agentA);

        when(tRepo.findById(ticketA.getTicketId())).thenReturn(Optional.of(ticketA));
        when(cRepo.findByTicket_TicketIdOrderByCreatedAtAsc(ticketA.getTicketId())).thenReturn(List.of(pub, priv));
        when(kbSvc.suggestForTicket(ticketA.getTicketId(), 3)).thenReturn(List.of());
        when(aiSvc.sanitizeUntrusted(anyString(), eq(250))).thenAnswer(inv -> inv.getArgument(0));
        when(aiSvc.sanitizeUntrusted(anyString(), eq(1200))).thenAnswer(inv -> inv.getArgument(0));
        when(aiSvc.generateJson(anyString(), anyString(), anyString(), any())).thenReturn(Optional.empty());
        when(aiSvc.isConfigured()).thenReturn(true);

        SupportUserPrincipal principal = new SupportUserPrincipal(agentA);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            SuggestedResponseServiceImpl svc = new SuggestedResponseServiceImpl(tRepo, cRepo, kbSvc, aiSvc);
            SuggestedResponseDto result = svc.generateSuggestedResponse(ticketA.getTicketId());
            assertThat(result.isAiGenerated()).isFalse();
            assertThat(result.isFallbackUsed()).isTrue();

            ArgumentCaptor<String> promptCap = ArgumentCaptor.forClass(String.class);
            verify(aiSvc).generateJson(eq("SUGGESTED_RESPONSE"), anyString(), promptCap.capture(), any());
            String sentPrompt = promptCap.getValue();
            assertThat(sentPrompt).contains("Customer public message");
            assertThat(sentPrompt).doesNotContain("CONFIDENTIAL_INTERNAL_NOTE_PROMPT_CHECK");
            assertThat(sentPrompt).doesNotContain("Priya Customer");
            assertThat(sentPrompt).doesNotContain("priya-secret@ag-p3.test");
            assertThat(sentPrompt).doesNotContain("+1-555-0199");

            TicketSummaryServiceImpl sumSvc = new TicketSummaryServiceImpl(tRepo, cRepo, aiSvc, objectMapper);
            sumSvc.getOrGenerateSummary(ticketA.getTicketId(), true);
            ArgumentCaptor<String> sumPromptCap = ArgumentCaptor.forClass(String.class);
            verify(aiSvc).generateJson(eq("SUMMARY"), anyString(), sumPromptCap.capture(), any());
            assertThat(sumPromptCap.getValue()).doesNotContain("CONFIDENTIAL_INTERNAL_NOTE_PROMPT_CHECK");
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
