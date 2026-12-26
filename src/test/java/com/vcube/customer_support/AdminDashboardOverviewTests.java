package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.vcube.customer_support.entity.AiUsageLog;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AiUsageLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class AdminDashboardOverviewTests {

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
    private AiUsageLogRepository aiUsageLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        aiUsageLogRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();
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
    void adminOverviewEnforcesAdminOnlyAccessAndValidatesDays() throws Exception {
        createUser("Cust", "cust.ov@test.com", "Pass1234!", "CUSTOMER");
        createUser("Agent", "agent.ov@test.com", "Pass1234!", "AGENT");
        createUser("Admin", "admin.ov@test.com", "Pass1234!", "ADMIN");

        String custToken = login("cust.ov@test.com", "Pass1234!");
        String agentToken = login("agent.ov@test.com", "Pass1234!");
        String adminToken = login("admin.ov@test.com", "Pass1234!");

        mockMvc.perform(get("/api/dashboard/admin-overview"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/dashboard/admin-overview")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/dashboard/admin-overview")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/dashboard/admin-overview")
                        .param("days", "12")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminOverviewAggregatesRealMetricsWithoutExposingCommentBodiesOrSecrets() throws Exception {
        User cust = createUser("Alice Customer", "alice.ov@test.com", "Pass1234!", "CUSTOMER");
        User agent = createUser("Maya Agent", "maya.ov@test.com", "Pass1234!", "AGENT");
        User admin = createUser("Root Admin", "root.ov@test.com", "Pass1234!", "ADMIN");

        Category billing = new Category();
        billing.setCategoryName("Billing");
        billing = categoryRepository.save(billing);

        // Ticket 1: assigned, resolved after save (+1h -> valid duration), rated 5
        Ticket t1 = new Ticket();
        t1.setCustomer(cust);
        t1.setCategory(billing);
        t1.setAssignedAgent(agent);
        t1.setSubject("Invoice PDF error");
        t1.setDescription("Cannot download PDF");
        t1.setPriority("HIGH");
        t1.setStatus("RESOLVED");
        t1.setFeedbackRating(5);
        t1 = ticketRepository.save(t1);
        t1.setResolvedAt(t1.getCreatedAt().plusMinutes(60));
        t1 = ticketRepository.save(t1);

        // Ticket 2: assigned, closed after save (+2h -> valid duration), rated 4
        Ticket t2 = new Ticket();
        t2.setCustomer(cust);
        t2.setCategory(billing);
        t2.setAssignedAgent(agent);
        t2.setSubject("Refund status");
        t2.setDescription("Checking refund");
        t2.setPriority("MEDIUM");
        t2.setStatus("CLOSED");
        t2.setFeedbackRating(4);
        t2 = ticketRepository.save(t2);
        t2.setResolvedAt(t2.getCreatedAt().plusMinutes(120));
        t2.setClosedAt(t2.getCreatedAt().plusMinutes(150));
        t2 = ticketRepository.save(t2);

        // Ticket 3: unassigned, open, uncategorized, rated 2
        Ticket t3 = new Ticket();
        t3.setCustomer(cust);
        t3.setCategory(null);
        t3.setAssignedAgent(null);
        t3.setSubject("Login question");
        t3.setDescription("Need login help");
        t3.setPriority("LOW");
        t3.setStatus("OPEN");
        t3.setFeedbackRating(2);
        t3 = ticketRepository.save(t3);

        TicketAssignment assignment = new TicketAssignment();
        assignment.setTicket(t1);
        assignment.setAgent(agent);
        assignment.setAssignedBy(admin);
        assignment.setAssignmentStatus("ASSIGNED");
        assignmentRepository.save(assignment);

        TicketComment staffReply = new TicketComment();
        staffReply.setTicket(t1);
        staffReply.setUser(agent);
        staffReply.setCommentType("PUBLIC");
        staffReply.setComment("Secret comment body must not leak in overview");
        commentRepository.save(staffReply);

        AiUsageLog warningLog = new AiUsageLog();
        warningLog.setFeature("CHAT");
        warningLog.setModel("gpt-4o-mini");
        warningLog.setSuccess(false);
        warningLog.setFallbackUsed(true);
        warningLog.setLatencyMs(250L);
        warningLog.setErrorType("TIMEOUT");
        aiUsageLogRepository.save(warningLog);

        String adminToken = login("root.ov@test.com", "Pass1234!");

        MvcResult result = mockMvc.perform(get("/api/dashboard/admin-overview")
                        .param("days", "7")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.days").value(7))
                .andExpect(jsonPath("$.dailySeries.length()").value(7))
                .andExpect(jsonPath("$.kpi.newTickets").value(3))
                .andExpect(jsonPath("$.kpi.resolvedTickets").value(2))
                .andExpect(jsonPath("$.kpi.unresolvedTickets").value(1))
                .andExpect(jsonPath("$.kpi.openTickets").value(1))
                .andExpect(jsonPath("$.kpi.unassignedTickets").value(1))
                .andExpect(jsonPath("$.performance.resolvedSampleCount").value(2))
                .andExpect(jsonPath("$.performance.avgResolutionHours").value(1.5))
                .andExpect(jsonPath("$.performance.firstResponseSampleCount").value(1))
                .andExpect(jsonPath("$.performance.slaTargetConfigured").value(false))
                .andExpect(jsonPath("$.satisfaction.totalResponses").value(3))
                .andExpect(jsonPath("$.satisfaction.satisfactionPercent").value(66.7))
                .andExpect(jsonPath("$.agentPerformance.length()").value(1))
                .andExpect(jsonPath("$.agentPerformance[0].resolutionSharePercent").value(100.0))
                .andExpect(jsonPath("$.operationalOverview.backendStatus").value("UP"))
                .andExpect(jsonPath("$.operationalOverview.databaseStatus").value("UP"))
                .andExpect(jsonPath("$.operationalOverview.recentWarnings.length()").value(1))
                .andExpect(content().string(not(containsString("Secret comment body must not leak"))))
                .andExpect(content().string(not(containsString("password"))))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).contains("Uncategorized");
        assertThat(result.getResponse().getContentAsString()).contains("Billing");
        assertThat(result.getResponse().getContentAsString()).contains("TIMEOUT");
    }
}
