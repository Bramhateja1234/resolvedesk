package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;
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

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityIntegrationTests {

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
    private PasswordEncoder passwordEncoder;

    private Category defaultCategory;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        Category cat = new Category();
        cat.setCategoryName("Billing");
        cat.setDescription("Billing and invoices");
        defaultCategory = categoryRepository.save(cat);
    }

    private User createUserWithRole(String name, String email, String rawPassword, String role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        return userRepository.save(user);
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("token").asText();
    }

    @Test
    void unauthenticatedRequestsToProtectedEndpointsReturn401() throws Exception {
        mockMvc.perform(get("/api/tickets"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(get("/api/tickets/my"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/dashboard/statistics"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/assignments"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"Tech\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidJwtTokenIsRejectedWith401() throws Exception {
        mockMvc.perform(get("/api/tickets/my")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void registrationHashesPasswordIssuesJwtAndValidatesInput() throws Exception {
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "A",
                                "email", "not-an-email",
                                "password", "short"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());

        MvcResult regResult = mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Alice Customer",
                                "email", "Alice@Example.com",
                                "phone", "555-0100",
                                "password", "Password123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        JsonNode body = objectMapper.readTree(regResult.getResponse().getContentAsString());
        assertThat(body.get("email").asText()).isEqualTo("alice@example.com");

        User saved = userRepository.findByEmail("alice@example.com").orElseThrow();
        assertThat(saved.getPassword()).isNotEqualTo("Password123!");
        assertThat(passwordEncoder.matches("Password123!", saved.getPassword())).isTrue();

        // Duplicate registration returns 409 Conflict
        mockMvc.perform(post("/api/users/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Alice Duplicate",
                                "email", "alice@example.com",
                                "password", "Password123!"
                        ))))
                .andExpect(status().isConflict());

        // Wrong password returns 401
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "alice@example.com",
                                "password", "WrongPassword!"
                        ))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void customerCannotAccessAdminAgentOrOtherCustomerTickets() throws Exception {
        User customerA = createUserWithRole("Alice", "alice@test.com", "Pass1234!", "CUSTOMER");
        User customerB = createUserWithRole("Bob", "bob@test.com", "Pass1234!", "CUSTOMER");
        String tokenA = loginAndGetToken("alice@test.com", "Pass1234!");
        String tokenB = loginAndGetToken("bob@test.com", "Pass1234!");

        // Customer A cannot spoof customerId on ticket creation
        mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "customerId", customerB.getUserId(),
                                "categoryId", defaultCategory.getCategoryId(),
                                "subject", "Spoofed ticket",
                                "description", "Attempting IDOR on create",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isForbidden());

        // Customer A creates their own ticket
        MvcResult ticketRes = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", defaultCategory.getCategoryId(),
                                "subject", "Invoice mismatch",
                                "description", "Charged twice for subscription",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerId").value(customerA.getUserId()))
                .andReturn();

        long ticketId = objectMapper.readTree(ticketRes.getResponse().getContentAsString())
                .get("ticketId").asLong();

        // Customer B cannot read Customer A's ticket by ID or by userId
        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/tickets/user/" + customerA.getUserId())
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isForbidden());

        // Customer B cannot comment on Customer A's ticket
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Snooping comment"
                        ))))
                .andExpect(status().isForbidden());

        // Customer A cannot access admin/agent endpoints
        mockMvc.perform(get("/api/tickets")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"Unauthorized\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // Customer dashboard stats are scoped (no global user counts leaked)
        mockMvc.perform(get("/api/dashboard/statistics")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(0))
                .andExpect(jsonPath("$.totalTickets").value(1));
    }

    @Test
    void rbacAssignmentFlowAndAgentTicketScopingWorkEndToEnd() throws Exception {
        User customer = createUserWithRole("Cust", "cust@test.com", "Pass1234!", "CUSTOMER");
        User agent1 = createUserWithRole("Agent One", "agent1@test.com", "Pass1234!", "AGENT");
        createUserWithRole("Agent Two", "agent2@test.com", "Pass1234!", "AGENT");
        createUserWithRole("Admin User", "admin@test.com", "Pass1234!", "ADMIN");

        String custToken = loginAndGetToken("cust@test.com", "Pass1234!");
        String agent1Token = loginAndGetToken("agent1@test.com", "Pass1234!");
        String agent2Token = loginAndGetToken("agent2@test.com", "Pass1234!");
        String adminToken = loginAndGetToken("admin@test.com", "Pass1234!");

        MvcResult created = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "customerId", customer.getUserId(),
                                "categoryId", defaultCategory.getCategoryId(),
                                "subject", "Login issue",
                                "description", "Cannot reset 2FA",
                                "priority", "MEDIUM"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long ticketId = objectMapper.readTree(created.getResponse().getContentAsString())
                .get("ticketId").asLong();

        // Agent cannot assign tickets or create categories
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + agent1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "agentId", agent1.getUserId()
                        ))))
                .andExpect(status().isForbidden());

        // Admin assigns ticket to Agent 1; response is DTO without sensitive fields
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "agentId", agent1.getUserId()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.agentId").value(agent1.getUserId()))
                .andExpect(jsonPath("$.ticketStatus").value("IN_PROGRESS"))
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("resetToken"))));

        // Unassigned Agent 2 cannot view or update Agent 1's ticket
        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + agent2Token))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + agent2Token)
                        .param("status", "RESOLVED"))
                .andExpect(status().isForbidden());

        // Agent 1 can update ticket status and post internal + public comments
        mockMvc.perform(put("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + agent1Token)
                        .param("status", "RESOLVED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agent1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Internal escalation note",
                                "commentType", "INTERNAL"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agent1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Issue resolved for you",
                                "commentType", "PUBLIC"
                        ))))
                .andExpect(status().isOk());

        // Customer only sees PUBLIC comments, never INTERNAL notes
        mockMvc.perform(get("/api/comments/ticket/" + ticketId)
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].comment").value("Issue resolved for you"));

        // Admin sees global dashboard stats
        mockMvc.perform(get("/api/dashboard/statistics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(4))
                .andExpect(jsonPath("$.resolvedTickets").value(1));
    }

    @Test
    void dashboardStatisticsAndWorkloadAreStrictlyScopedByRole() throws Exception {
        Category techCategory = new Category();
        techCategory.setCategoryName("Technical");
        techCategory.setDescription("Technical support");
        categoryRepository.save(techCategory);

        User customerA = createUserWithRole("Alice", "alice.scope@test.com", "Pass1234!", "CUSTOMER");
        User customerB = createUserWithRole("Bob", "bob.scope@test.com", "Pass1234!", "CUSTOMER");
        User agent1 = createUserWithRole("Agent One", "agent1.scope@test.com", "Pass1234!", "AGENT");
        User agent2 = createUserWithRole("Agent Two", "agent2.scope@test.com", "Pass1234!", "AGENT");
        createUserWithRole("Admin User", "admin.scope@test.com", "Pass1234!", "ADMIN");

        Ticket tAliceOpen = new Ticket();
        tAliceOpen.setCustomer(customerA);
        tAliceOpen.setCategory(defaultCategory);
        tAliceOpen.setSubject("Alice open unassigned");
        tAliceOpen.setDescription("Needs triage");
        tAliceOpen.setPriority("MEDIUM");
        tAliceOpen.setStatus("OPEN");
        ticketRepository.save(tAliceOpen);

        Ticket tBobResolved = new Ticket();
        tBobResolved.setCustomer(customerB);
        tBobResolved.setCategory(defaultCategory);
        tBobResolved.setAssignedAgent(agent1);
        tBobResolved.setSubject("Bob resolved by Agent 1");
        tBobResolved.setDescription("Done");
        tBobResolved.setPriority("HIGH");
        tBobResolved.setStatus("RESOLVED");
        tBobResolved.setFeedbackRating(4);
        ticketRepository.save(tBobResolved);

        Ticket tBobClosed = new Ticket();
        tBobClosed.setCustomer(customerB);
        tBobClosed.setCategory(techCategory);
        tBobClosed.setAssignedAgent(agent2);
        tBobClosed.setSubject("Bob closed by Agent 2");
        tBobClosed.setDescription("Archived");
        tBobClosed.setPriority("LOW");
        tBobClosed.setStatus("CLOSED");
        tBobClosed.setFeedbackRating(2);
        ticketRepository.save(tBobClosed);

        String custAToken = loginAndGetToken("alice.scope@test.com", "Pass1234!");
        String agent1Token = loginAndGetToken("agent1.scope@test.com", "Pass1234!");
        String adminToken = loginAndGetToken("admin.scope@test.com", "Pass1234!");

        // Customer A receives ONLY Customer A's ticket counts; platform/user/agent/unassigned/rating fields are zeroed/null
        mockMvc.perform(get("/api/dashboard/statistics")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(0))
                .andExpect(jsonPath("$.totalCustomers").value(0))
                .andExpect(jsonPath("$.totalAgents").value(0))
                .andExpect(jsonPath("$.totalTickets").value(1))
                .andExpect(jsonPath("$.openTickets").value(1))
                .andExpect(jsonPath("$.inProgressTickets").value(0))
                .andExpect(jsonPath("$.resolvedTickets").value(0))
                .andExpect(jsonPath("$.closedTickets").value(0))
                .andExpect(jsonPath("$.unassignedTickets").value(0))
                .andExpect(jsonPath("$.totalCategories").value(0))
                .andExpect(jsonPath("$.averageRating").value(nullValue()));

        // Customer cannot call staff/admin metrics, workload, insights, queue, or agent list
        mockMvc.perform(get("/api/dashboard/agent-workload")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/ai/insights")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/ai/metrics")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/users/agents")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());

        // Agent 1 receives assigned-only counts + shared unassigned count + own rating (4.0, not global 3.0)
        mockMvc.perform(get("/api/dashboard/statistics")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(0))
                .andExpect(jsonPath("$.totalCustomers").value(0))
                .andExpect(jsonPath("$.totalAgents").value(0))
                .andExpect(jsonPath("$.totalTickets").value(1))
                .andExpect(jsonPath("$.resolvedTickets").value(1))
                .andExpect(jsonPath("$.closedTickets").value(0))
                .andExpect(jsonPath("$.unassignedTickets").value(1))
                .andExpect(jsonPath("$.totalCategories").value(2))
                .andExpect(jsonPath("$.averageRating").value(4.0));

        // Agent workload returns ONLY Agent 1 (never other agents' emails or counts)
        mockMvc.perform(get("/api/dashboard/agent-workload")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].agentId").value(agent1.getUserId()))
                .andExpect(jsonPath("$[0].averageRating").value(4.0))
                .andExpect(content().string(not(containsString("agent2.scope@test.com"))));

        // Agent remains denied on admin-only AI metrics, user list, and assignment audit log
        mockMvc.perform(get("/api/ai/metrics")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/assignments")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isForbidden());

        // Admin receives full global overview statistics and all agents in workload
        mockMvc.perform(get("/api/dashboard/statistics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(5))
                .andExpect(jsonPath("$.totalCustomers").value(2))
                .andExpect(jsonPath("$.totalAgents").value(2))
                .andExpect(jsonPath("$.totalTickets").value(3))
                .andExpect(jsonPath("$.openTickets").value(1))
                .andExpect(jsonPath("$.resolvedTickets").value(1))
                .andExpect(jsonPath("$.closedTickets").value(1))
                .andExpect(jsonPath("$.unassignedTickets").value(1))
                .andExpect(jsonPath("$.totalCategories").value(2))
                .andExpect(jsonPath("$.averageRating").value(3.0));

        mockMvc.perform(get("/api/dashboard/agent-workload")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));
    }

    @Test
    void invalidPathVariableTypesReturn400ApiErrorResponse() throws Exception {
        createUserWithRole("AdminErr", "admin.err@test.com", "Pass1234!", "ADMIN");
        String adminToken = loginAndGetToken("admin.err@test.com", "Pass1234!");

        mockMvc.perform(get("/api/tickets/not-a-number")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").value("Invalid value for parameter 'id'"))
                .andExpect(jsonPath("$.path").value("/api/tickets/not-a-number"))
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(content().string(not(containsString("NumberFormatException"))))
                .andExpect(content().string(not(containsString("MethodArgumentTypeMismatchException"))));

        mockMvc.perform(get("/api/kb/invalid-kb-id")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Invalid value for parameter 'id'"))
                .andExpect(jsonPath("$.path").value("/api/kb/invalid-kb-id"));

        mockMvc.perform(put("/api/users/bad-user-id/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"AGENT\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Invalid value for parameter 'id'"))
                .andExpect(jsonPath("$.path").value("/api/users/bad-user-id/role"));
    }

    @Test
    void expiredPasswordResetTokenIsRejectedAndPasswordUnchanged() throws Exception {
        String rawExpiredToken = "expired-token-value-1234567890abcdef";
        String hashedToken = HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(rawExpiredToken.getBytes(StandardCharsets.UTF_8)));

        User user = createUserWithRole("Expired Reset", "expired.reset@test.com", "OriginalPass123!", "CUSTOMER");
        user.setResetToken(hashedToken);
        user.setResetTokenExpiry(LocalDateTime.now().minusMinutes(5));
        userRepository.save(user);

        mockMvc.perform(post("/api/users/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawExpiredToken,
                                "password", "AttemptNewPass123!"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid or expired reset token"));

        // Original password remains intact and attacker password cannot log in
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "expired.reset@test.com",
                                "password", "AttemptNewPass123!"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "expired.reset@test.com",
                                "password", "OriginalPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void customerProfileReadUpdateValidationAndSecurity() throws Exception {
        User customerA = createUserWithRole("Alice Profile", "alice.profile@test.com", "Pass1234!", "CUSTOMER");
        customerA.setPhone("+1 555-0101");
        userRepository.save(customerA);
        String originalHash = customerA.getPassword();

        User customerB = createUserWithRole("Bob Profile", "bob.profile@test.com", "Pass1234!", "CUSTOMER");
        customerB.setPhone("+1 555-0202");
        userRepository.save(customerB);

        // Unauthenticated requests return 401
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Unauth User\"}"))
                .andExpect(status().isUnauthorized());

        String tokenA = loginAndGetToken("alice.profile@test.com", "Pass1234!");

        // Customer A reads own profile without password, reset tokens, or JWT fields
        mockMvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(customerA.getUserId()))
                .andExpect(jsonPath("$.name").value("Alice Profile"))
                .andExpect(jsonPath("$.email").value("alice.profile@test.com"))
                .andExpect(jsonPath("$.phone").value("+1 555-0101"))
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("resetToken"))))
                .andExpect(content().string(not(containsString("token"))));

        // Customer A cannot access admin/other-user profile management endpoints
        mockMvc.perform(get("/api/users")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/users/" + customerB.getUserId() + "/role")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isForbidden());

        // Validation rejects too-short name and invalid phone format
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "A",
                                "phone", "abc!!!"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.phone").exists());

        // Valid update ignores spoofed userId, email, role, active, and password fields
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", customerB.getUserId(),
                                "name", "  Alice Updated  ",
                                "phone", "  +1 555-0199  ",
                                "email", "hacked@evil.com",
                                "role", "ADMIN",
                                "active", false,
                                "password", "HackedPassword123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(customerA.getUserId()))
                .andExpect(jsonPath("$.name").value("Alice Updated"))
                .andExpect(jsonPath("$.phone").value("+1 555-0199"))
                .andExpect(jsonPath("$.email").value("alice.profile@test.com"))
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andExpect(jsonPath("$.active").value(true));

        User reloadedA = userRepository.findById(customerA.getUserId()).orElseThrow();
        assertThat(reloadedA.getName()).isEqualTo("Alice Updated");
        assertThat(reloadedA.getPhone()).isEqualTo("+1 555-0199");
        assertThat(reloadedA.getEmail()).isEqualTo("alice.profile@test.com");
        assertThat(reloadedA.getRole()).isEqualTo("CUSTOMER");
        assertThat(reloadedA.isActive()).isTrue();
        assertThat(reloadedA.getPassword()).isEqualTo(originalHash);

        User reloadedB = userRepository.findById(customerB.getUserId()).orElseThrow();
        assertThat(reloadedB.getName()).isEqualTo("Bob Profile");
        assertThat(reloadedB.getPhone()).isEqualTo("+1 555-0202");

        // Blank phone clears optional phone number to null cleanly
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Alice Final",
                                "phone", "   "
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Alice Final"))
                .andExpect(jsonPath("$.phone").doesNotExist());

        User clearedPhoneA = userRepository.findById(customerA.getUserId()).orElseThrow();
        assertThat(clearedPhoneA.getPhone()).isNull();
    }
}
