package com.vcube.customer_support;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.NotificationRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class NotificationIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private TicketCommentRepository commentRepository;

    @Autowired
    private TicketAssignmentRepository assignmentRepository;

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private Category supportCategory;

    @BeforeEach
    void setUp() {
        notificationRepository.deleteAll();
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        Category category = new Category();
        category.setCategoryName("Technical Support");
        category.setDescription("Technical issues and outages");
        supportCategory = categoryRepository.save(category);
    }

    private User createUser(String name, String email, String rawPassword, String role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        user.setActive(true);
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

    private long createTicket(String token, String subject) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "categoryId", supportCategory.getCategoryId(),
                                "subject", subject,
                                "description", "Detailed reproduction steps for notification test.",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .get("ticketId").asLong();
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mockMvc.perform(get("/api/notifications")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/notifications/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/notifications/read-all")).andExpect(status().isUnauthorized());
    }

    @Test
    void lifecycleEventsCreateCustomerNotificationsWithoutLeakingInternalNotesAndEnforceOwnership()
            throws Exception {
        createUser("Alice Customer", "alice.notif@test.local", "Pass1234!", "CUSTOMER");
        createUser("Bob Customer", "bob.notif@test.local", "Pass1234!", "CUSTOMER");
        createUser("Agent Maya", "maya.notif@test.local", "Pass1234!", "AGENT");

        String aliceToken = login("alice.notif@test.local", "Pass1234!");
        String bobToken = login("bob.notif@test.local", "Pass1234!");
        String agentToken = login("maya.notif@test.local", "Pass1234!");

        long aliceTicketId = createTicket(aliceToken, "VPN gateway disconnects randomly");

        // 1. Ticket created -> TICKET_CREATED notification persisted for Alice
        mockMvc.perform(get("/api/notifications/summary")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(1))
                .andExpect(jsonPath("$.unreadCount").value(1))
                .andExpect(jsonPath("$.readCount").value(0));

        // 2. Agent claims ticket -> TICKET_ASSIGNED notification
        mockMvc.perform(post("/api/tickets/" + aliceTicketId + "/claim")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        // 3. Agent posts INTERNAL note -> MUST NOT notify customer or expose content
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", aliceTicketId,
                                "comment", "INTERNAL_SECRET_DIAGNOSTIC_NOTE",
                                "commentType", "INTERNAL"
                        ))))
                .andExpect(status().isOk());

        // 4. Agent posts PUBLIC reply -> AGENT_REPLIED notification
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", aliceTicketId,
                                "comment", "We refreshed your VPN tunnel configuration.",
                                "commentType", "PUBLIC"
                        ))))
                .andExpect(status().isOk());

        // 5. Agent resolves ticket -> TICKET_RESOLVED notification
        mockMvc.perform(put("/api/tickets/" + aliceTicketId + "/status")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("status", "RESOLVED"))
                .andExpect(status().isOk());

        // 6. Customer submits feedback -> FEEDBACK_SUBMITTED notification
        mockMvc.perform(post("/api/tickets/" + aliceTicketId + "/feedback")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rating", 5,
                                "comment", "Very helpful!"
                        ))))
                .andExpect(status().isOk());

        // 7. Customer reopens -> TICKET_REOPENED; Customer closes -> TICKET_CLOSED
        mockMvc.perform(post("/api/tickets/" + aliceTicketId + "/reopen")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/tickets/" + aliceTicketId + "/close")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());

        // Expect 7 persisted lifecycle notifications for Alice (none for INTERNAL note)
        mockMvc.perform(get("/api/notifications/summary")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(7))
                .andExpect(jsonPath("$.unreadCount").value(7))
                .andExpect(jsonPath("$.readCount").value(0));

        MvcResult listRes = mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(7)))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_CREATED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_ASSIGNED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("AGENT_REPLIED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_RESOLVED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("FEEDBACK_SUBMITTED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_REOPENED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_CLOSED")))
                .andExpect(jsonPath("$.content[*].message", not(hasItem("INTERNAL_SECRET_DIAGNOSTIC_NOTE"))))
                .andReturn();

        long firstNotificationId = objectMapper.readTree(listRes.getResponse().getContentAsString())
                .get("content").get(0).get("notificationId").asLong();

        // Bob must have 0 notifications and receive 403 on Alice's notification
        mockMvc.perform(get("/api/notifications/summary")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(0));

        mockMvc.perform(patch("/api/notifications/" + firstNotificationId + "/read")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/notifications/" + firstNotificationId)
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        // Filter by eventType and invalid eventType 400
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("eventType", "AGENT_REPLIED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].eventType").value("AGENT_REPLIED"));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("eventType", "INVALID_TYPE"))
                .andExpect(status().isBadRequest());

        // Alice marks 1 notification as read (idempotent) -> unreadCount=6, readCount=1
        mockMvc.perform(patch("/api/notifications/" + firstNotificationId + "/read")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + aliceToken)
                        .param("read", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(6));

        mockMvc.perform(get("/api/notifications/summary")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(7))
                .andExpect(jsonPath("$.unreadCount").value(6))
                .andExpect(jsonPath("$.readCount").value(1));

        // Alice marks all as read -> unreadCount=0, readCount=7
        mockMvc.perform(patch("/api/notifications/read-all")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(7))
                .andExpect(jsonPath("$.unreadCount").value(0))
                .andExpect(jsonPath("$.readCount").value(7));

        // Missing notification returns 404
        mockMvc.perform(patch("/api/notifications/999999/read")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isNotFound());

        // Delete one notification -> totalCount=6
        mockMvc.perform(delete("/api/notifications/" + firstNotificationId)
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(6));

        // Clear all notifications -> totalCount=0
        mockMvc.perform(delete("/api/notifications")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(0))
                .andExpect(jsonPath("$.unreadCount").value(0))
                .andExpect(jsonPath("$.readCount").value(0));
    }
}
