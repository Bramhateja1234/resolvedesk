package com.vcube.customer_support;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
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
class Module2WorkflowIntegrationTests {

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

    private Category billingCategory;
    private Category techCategory;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        Category billing = new Category();
        billing.setCategoryName("Billing");
        billing.setDescription("Payments and invoices");
        billingCategory = categoryRepository.save(billing);

        Category tech = new Category();
        tech.setCategoryName("Technical");
        tech.setDescription("Product bugs and outages");
        techCategory = categoryRepository.save(tech);
    }

    private User createUser(String name, String email, String rawPassword, String role, boolean active) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        user.setActive(active);
        return userRepository.save(user);
    }

    private String login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .get("token").asString();
    }

    private long createTicket(String token, Integer categoryId, String subject, String description, String priority)
            throws Exception {
        MvcResult res = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", categoryId,
                                "subject", subject,
                                "description", description,
                                "priority", priority
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .get("ticketId").asLong();
    }

    @Test
    void agentClaimConflictAndReassignmentRevokesPreviousAgentAccess() throws Exception {
        createUser("Cust", "cust@m2.test", "Pass1234!", "CUSTOMER", true);
        User agent1 = createUser("Agent One", "agent1@m2.test", "Pass1234!", "AGENT", true);
        User agent2 = createUser("Agent Two", "agent2@m2.test", "Pass1234!", "AGENT", true);

        String custToken = login("cust@m2.test", "Pass1234!");
        String agent1Token = login("agent1@m2.test", "Pass1234!");
        String agent2Token = login("agent2@m2.test", "Pass1234!");

        long ticketId = createTicket(custToken, billingCategory.getCategoryId(),
                "Duplicate charge", "Charged twice on card", "HIGH");

        // Unassigned queue shows the ticket
        mockMvc.perform(get("/api/tickets/queue")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].ticketId").value(ticketId));

        // Agent 1 claims ticket
        mockMvc.perform(post("/api/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedAgentId").value(agent1.getUserId()))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        // Second claim attempt returns 409 Conflict
        mockMvc.perform(post("/api/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + agent2Token))
                .andExpect(status().isConflict());

        // Agent 1 updates priority and reassigns to Agent 2
        mockMvc.perform(put("/api/tickets/" + ticketId + "/priority")
                        .header("Authorization", "Bearer " + agent1Token)
                        .param("priority", "URGENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priority").value("URGENT"));

        mockMvc.perform(post("/api/tickets/" + ticketId + "/reassign")
                        .header("Authorization", "Bearer " + agent1Token)
                        .param("agentId", agent2.getUserId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedAgentId").value(agent2.getUserId()));

        // Agent 1 no longer has access after reassignment; Agent 2 now has access
        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + agent1Token))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + agent2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerEmail").value("cust@m2.test"));
    }

    @Test
    void customerLifecycleCloseReopenFeedbackAndInternalNoteIsolation() throws Exception {
        createUser("Alice", "alice@m2.test", "Pass1234!", "CUSTOMER", true);
        createUser("Bob", "bob@m2.test", "Pass1234!", "CUSTOMER", true);
        User agent = createUser("Agent", "agent@m2.test", "Pass1234!", "AGENT", true);
        createUser("Admin", "admin@m2.test", "Pass1234!", "ADMIN", true);

        String aliceToken = login("alice@m2.test", "Pass1234!");
        String bobToken = login("bob@m2.test", "Pass1234!");
        String agentToken = login("agent@m2.test", "Pass1234!");
        String adminToken = login("admin@m2.test", "Pass1234!");

        long ticketId = createTicket(aliceToken, techCategory.getCategoryId(),
                "App crash", "Crashes on checkout screen", "HIGH");

        // Customer cannot set arbitrary IN_PROGRESS or RESOLVED statuses
        mockMvc.perform(put("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("status", "RESOLVED"))
                .andExpect(status().isForbidden());

        // Customer cannot submit feedback before RESOLVED/CLOSED
        mockMvc.perform(post("/api/tickets/" + ticketId + "/feedback")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("rating", 5, "comment", "Great"))))
                .andExpect(status().isBadRequest());

        // Agent claims, posts internal note + public reply, resolves ticket
        mockMvc.perform(post("/api/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Staff only root cause",
                                "commentType", "INTERNAL"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", ticketId,
                                "comment", "Fix deployed, please verify",
                                "commentType", "PUBLIC"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("status", "RESOLVED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        // Customer sees only PUBLIC comment; Admin sees INTERNAL + PUBLIC
        mockMvc.perform(get("/api/comments/ticket/" + ticketId)
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].comment", hasItem("Fix deployed, please verify")))
                .andExpect(jsonPath("$[*].comment", not(hasItem("Staff only root cause"))));

        mockMvc.perform(get("/api/comments/ticket/" + ticketId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].comment", hasItem("Staff only root cause")));

        // Another customer cannot close or rate Alice's ticket
        mockMvc.perform(post("/api/tickets/" + ticketId + "/close")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/tickets/" + ticketId + "/feedback")
                        .header("Authorization", "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("rating", 1))))
                .andExpect(status().isForbidden());

        // Alice submits 5-star feedback, then closes and reopens
        mockMvc.perform(post("/api/tickets/" + ticketId + "/feedback")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("rating", 5, "comment", "Fast fix!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feedbackRating").value(5));

        // Duplicate feedback is rejected with 409 Conflict
        mockMvc.perform(post("/api/tickets/" + ticketId + "/feedback")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("rating", 4))))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/tickets/" + ticketId + "/close")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));

        mockMvc.perform(post("/api/tickets/" + ticketId + "/reopen")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));

        // Agent workload reflects real database counts and 5.0 average rating
        mockMvc.perform(get("/api/dashboard/agent-workload")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.agentId==" + agent.getUserId() + ")].averageRating").value(hasItem(5.0)));
    }

    @Test
    void userActivationDeactivationAndRoleEscalationPrevention() throws Exception {
        User customer = createUser("Cust", "cust@admin.test", "Pass1234!", "CUSTOMER", true);
        User agent = createUser("Agent", "agent@admin.test", "Pass1234!", "AGENT", true);
        User admin = createUser("Admin", "admin@admin.test", "Pass1234!", "ADMIN", true);
        User secondAdmin = createUser("Admin Two", "admin2@admin.test", "Pass1234!", "ADMIN", true);

        String custToken = login("cust@admin.test", "Pass1234!");
        String agentToken = login("agent@admin.test", "Pass1234!");
        String adminToken = login("admin@admin.test", "Pass1234!");

        // Non-admin cannot change roles or user status
        mockMvc.perform(put("/api/users/" + customer.getUserId() + "/role")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/users/" + customer.getUserId() + "/status")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        // Admin cannot deactivate an ADMIN account or self, and cannot change own role
        mockMvc.perform(patch("/api/users/" + secondAdmin.getUserId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/users/" + admin.getUserId() + "/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"CUSTOMER\"}"))
                .andExpect(status().isForbidden());

        // Admin promotes customer to AGENT and deactivates agent
        mockMvc.perform(put("/api/users/" + customer.getUserId() + "/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"AGENT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("AGENT"));

        mockMvc.perform(patch("/api/users/" + agent.getUserId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Deactivated user's existing JWT is immediately rejected (401) and login is blocked
        mockMvc.perform(get("/api/tickets/my")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "agent@admin.test",
                                "password", "Pass1234!"
                        ))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void databasePaginationAndFilteringForTicketsAndUsers() throws Exception {
        createUser("Alice", "alice@page.test", "Pass1234!", "CUSTOMER", true);
        createUser("Bob", "bob@page.test", "Pass1234!", "CUSTOMER", true);
        createUser("Admin", "admin@page.test", "Pass1234!", "ADMIN", true);

        String aliceToken = login("alice@page.test", "Pass1234!");
        String bobToken = login("bob@page.test", "Pass1234!");
        String adminToken = login("admin@page.test", "Pass1234!");

        createTicket(aliceToken, billingCategory.getCategoryId(), "Invoice Alpha", "Billing error 1", "HIGH");
        createTicket(aliceToken, techCategory.getCategoryId(), "Bug Beta", "UI freeze", "LOW");
        createTicket(aliceToken, billingCategory.getCategoryId(), "Refund Gamma", "Need refund", "URGENT");
        createTicket(bobToken, billingCategory.getCategoryId(), "Bob Secret", "Bob billing", "HIGH");

        String today = LocalDate.now().toString();

        // Customer paged endpoint returns only Alice's matching tickets
        MvcResult paged = mockMvc.perform(get("/api/tickets/my/paged")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("categoryId", billingCategory.getCategoryId().toString())
                        .param("fromDate", today)
                        .param("toDate", today)
                        .param("page", "0")
                        .param("size", "1")
                        .param("sortBy", "ticketId")
                        .param("sortDir", "asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andReturn();

        JsonNode pageJson = objectMapper.readTree(paged.getResponse().getContentAsString());
        org.assertj.core.api.Assertions.assertThat(pageJson.get("content").get(0).get("subject").asString())
                .isEqualTo("Invoice Alpha");

        // Search filter across admin paged tickets
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "Refund")
                        .param("priority", "URGENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].subject").value("Refund Gamma"));

        // Admin user pagination & filtering
        mockMvc.perform(get("/api/users/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("role", "CUSTOMER")
                        .param("search", "bob")
                        .param("page", "0")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].email").value("bob@page.test"));
    }
}
