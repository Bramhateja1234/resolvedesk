package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class AdminTicketsManagementTests {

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

    private User admin;
    private User agentOne;
    private User agentTwo;
    private User customerAlice;
    private User customerBob;
    private Category billingCat;
    private Category techCat;
    private Ticket openUnassigned;
    private Ticket assignedInProgress;
    private Ticket closedTicket;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        admin = saveUser("Root Admin", "admin@tm.test", "ADMIN");
        agentOne = saveUser("Maya Lin", "maya@tm.test", "AGENT");
        agentTwo = saveUser("Arjun Nair", "arjun@tm.test", "AGENT");
        customerAlice = saveUser("Alice Carter", "alice@tm.test", "CUSTOMER");
        customerBob = saveUser("Bob Other", "bob@tm.test", "CUSTOMER");

        billingCat = saveCategory("Billing");
        techCat = saveCategory("Technical");

        openUnassigned = saveTicket(customerAlice, billingCat, null, "=Formula Refund", "Need invoice refund", "HIGH", "OPEN");
        assignedInProgress = saveTicket(customerAlice, techCat, agentOne, "VPN outage", "Cannot connect VPN", "URGENT", "IN_PROGRESS");
        closedTicket = saveTicket(customerAlice, billingCat, agentOne, "Old receipt", "Receipt sent", "LOW", "CLOSED");

        TicketComment internal = new TicketComment();
        internal.setTicket(assignedInProgress);
        internal.setUser(agentOne);
        internal.setComment("PRIVATE_INTERNAL_SECRET_NOTE");
        internal.setCommentType("INTERNAL");
        commentRepository.save(internal);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("Pass1234!"));
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Category saveCategory(String name) {
        Category c = new Category();
        c.setCategoryName(name);
        c.setDescription(name + " support");
        return categoryRepository.save(c);
    }

    private Ticket saveTicket(User cust, Category cat, User agent, String subject, String desc, String priority, String status) {
        Ticket t = new Ticket();
        t.setCustomer(cust);
        t.setCategory(cat);
        t.setAssignedAgent(agent);
        t.setSubject(subject);
        t.setDescription(desc);
        t.setPriority(priority);
        t.setStatus(status);
        return ticketRepository.save(t);
    }

    private String login(String email) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "Pass1234!"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    void enforcesRbacForAdminTicketExportAssignmentsAndInternalNotes() throws Exception {
        String custToken = login("alice@tm.test");
        String agentToken = login("maya@tm.test");
        String adminToken = login("admin@tm.test");

        mockMvc.perform(get("/api/tickets/export")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/export").header("Authorization", "Bearer " + custToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/export").header("Authorization", "Bearer " + agentToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/paged").header("Authorization", "Bearer " + custToken)).andExpect(status().isForbidden());

        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openUnassigned.getTicketId(),
                                "agentId", agentOne.getUserId()
                        ))))
                .andExpect(status().isForbidden());

        // Customer never sees internal notes; Admin does
        mockMvc.perform(get("/api/comments/ticket/" + assignedInProgress.getTicketId())
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("PRIVATE_INTERNAL_SECRET_NOTE"))));

        mockMvc.perform(get("/api/comments/ticket/" + assignedInProgress.getTicketId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("PRIVATE_INTERNAL_SECRET_NOTE")));
    }

    @Test
    void supportsSearchByIdCustomerAndAgentFiltersLifecycleValidationAssignmentAndCsvExport() throws Exception {
        String adminToken = login("admin@tm.test");
        assertThat(admin.getUserId()).isNotNull();

        // Search by numeric #id
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "#" + openUnassigned.getTicketId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].ticketId").value(openUnassigned.getTicketId()));

        // Search by customer email STILL includes unassigned ticket (LEFT JOIN safety)
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "alice@tm.test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3));

        // Search by assigned agent name returns only Maya's tickets
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "Maya Lin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        // Filter unassignedOnly + categoryId
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("unassignedOnly", "true")
                        .param("categoryId", String.valueOf(billingCat.getCategoryId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].ticketId").value(openUnassigned.getTicketId()));

        // Sort + pagination
        mockMvc.perform(get("/api/tickets/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("sortBy", "subject")
                        .param("sortDir", "asc")
                        .param("page", "0")
                        .param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content", hasSize(2)));

        // Assign unassigned ticket -> moves OPEN to IN_PROGRESS, then reassign to Agent Two
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openUnassigned.getTicketId(),
                                "agentId", agentOne.getUserId()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketStatus").value("IN_PROGRESS"));

        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openUnassigned.getTicketId(),
                                "agentId", agentTwo.getUserId()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.agentId").value(agentTwo.getUserId()));

        // Priority update
        mockMvc.perform(put("/api/tickets/" + assignedInProgress.getTicketId() + "/priority")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("priority", "CRITICAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priority").value("CRITICAL"));

        // Invalid lifecycle transition CLOSED -> RESOLVED rejected with 400
        mockMvc.perform(put("/api/tickets/" + closedTicket.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("status", "RESOLVED"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("reopened to OPEN")));

        // Valid reopen CLOSED -> OPEN
        mockMvc.perform(put("/api/tickets/" + closedTicket.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("status", "OPEN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));

        // Export CSV neutralizes leading '=' and omits internal notes / secrets
        MvcResult csvRes = mockMvc.perform(get("/api/tickets/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("sortBy", "ticketId")
                        .param("sortDir", "asc"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-tickets.csv")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andReturn();

        String csv = csvRes.getResponse().getContentAsString();
        assertThat(csv).contains("Ticket ID,Subject,Customer,Customer Email,Category,Priority,Status,Assigned Agent,Created At,Updated At");
        assertThat(csv).contains("\"'=Formula Refund\"");
        assertThat(csv).doesNotContain("PRIVATE_INTERNAL_SECRET_NOTE").doesNotContain("password").doesNotContain("Pass1234");
    }

    @Test
    void verifiesAuthorizationAcrossAllSevenTicketEndpointsAndDocumentsHardDeleteCascade() throws Exception {
        String custAliceToken = login("alice@tm.test");
        String custBobToken = login("bob@tm.test");
        String agentOneToken = login("maya@tm.test");
        String agentTwoToken = login("arjun@tm.test");
        String adminToken = login("admin@tm.test");

        long assignedId = assignedInProgress.getTicketId();

        // 1. GET /api/tickets/{id}
        mockMvc.perform(get("/api/tickets/" + assignedId)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/" + assignedId).header("Authorization", "Bearer " + custBobToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/" + assignedId).header("Authorization", "Bearer " + agentTwoToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/" + assignedId).header("Authorization", "Bearer " + custAliceToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/tickets/" + assignedId).header("Authorization", "Bearer " + agentOneToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/tickets/" + assignedId).header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());

        // 2. GET /api/comments/ticket/{id}
        mockMvc.perform(get("/api/comments/ticket/" + assignedId)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/comments/ticket/" + assignedId).header("Authorization", "Bearer " + custBobToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/comments/ticket/" + assignedId).header("Authorization", "Bearer " + agentTwoToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/comments/ticket/" + assignedId).header("Authorization", "Bearer " + custAliceToken))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("PRIVATE_INTERNAL_SECRET_NOTE"))));
        mockMvc.perform(get("/api/comments/ticket/" + assignedId).header("Authorization", "Bearer " + agentOneToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("PRIVATE_INTERNAL_SECRET_NOTE")));
        mockMvc.perform(get("/api/comments/ticket/" + assignedId).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("PRIVATE_INTERNAL_SECRET_NOTE")));

        // 3. GET /api/tickets/{id}/summary
        mockMvc.perform(get("/api/tickets/" + assignedId + "/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/" + assignedId + "/summary").header("Authorization", "Bearer " + custAliceToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/" + assignedId + "/summary").header("Authorization", "Bearer " + agentTwoToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/" + assignedId + "/summary").header("Authorization", "Bearer " + agentOneToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/tickets/" + assignedId + "/summary").header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());

        // 4. POST /api/assignments
        String assignBody = objectMapper.writeValueAsString(Map.of("ticketId", assignedId, "agentId", agentTwo.getUserId()));
        mockMvc.perform(post("/api/assignments").contentType(MediaType.APPLICATION_JSON).content(assignBody)).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/assignments").header("Authorization", "Bearer " + custAliceToken).contentType(MediaType.APPLICATION_JSON).content(assignBody)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/assignments").header("Authorization", "Bearer " + agentOneToken).contentType(MediaType.APPLICATION_JSON).content(assignBody)).andExpect(status().isForbidden());

        // 5. PUT /api/tickets/{id}/priority
        mockMvc.perform(put("/api/tickets/" + assignedId + "/priority").param("priority", "HIGH")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/priority").header("Authorization", "Bearer " + custAliceToken).param("priority", "HIGH")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/priority").header("Authorization", "Bearer " + agentTwoToken).param("priority", "HIGH")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/priority").header("Authorization", "Bearer " + agentOneToken).param("priority", "HIGH")).andExpect(status().isOk());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/priority").header("Authorization", "Bearer " + adminToken).param("priority", "CRITICAL")).andExpect(status().isOk());

        // 6. PUT /api/tickets/{id}/status
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").param("status", "RESOLVED")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").header("Authorization", "Bearer " + custBobToken).param("status", "CLOSED")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").header("Authorization", "Bearer " + custAliceToken).param("status", "IN_PROGRESS")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").header("Authorization", "Bearer " + agentTwoToken).param("status", "RESOLVED")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").header("Authorization", "Bearer " + agentOneToken).param("status", "RESOLVED")).andExpect(status().isOk());
        mockMvc.perform(put("/api/tickets/" + assignedId + "/status").header("Authorization", "Bearer " + adminToken).param("status", "CLOSED")).andExpect(status().isOk());

        // Create an assignment so cascade deletion is explicitly verified
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(assignBody))
                .andExpect(status().isOk());
        assertThat(assignmentRepository.findByTicket_TicketIdOrderByAssignedAtDesc(assignedId)).isNotEmpty();
        assertThat(commentRepository.findByTicket_TicketIdOrderByCreatedAtAsc(assignedId)).isNotEmpty();

        // 7. DELETE /api/tickets/{id} (ADMIN only; permanent hard delete cascades to comments & assignments)
        mockMvc.perform(delete("/api/tickets/" + assignedId)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/tickets/" + assignedId).header("Authorization", "Bearer " + custAliceToken)).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/tickets/" + assignedId).header("Authorization", "Bearer " + custBobToken)).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/tickets/" + assignedId).header("Authorization", "Bearer " + agentOneToken)).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/tickets/" + assignedId).header("Authorization", "Bearer " + agentTwoToken)).andExpect(status().isForbidden());
        assertThat(ticketRepository.existsById(assignedId)).isTrue();

        mockMvc.perform(delete("/api/tickets/" + assignedId).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        assertThat(ticketRepository.existsById(assignedId)).isFalse();
        assertThat(commentRepository.findByTicket_TicketIdOrderByCreatedAtAsc(assignedId)).isEmpty();
        assertThat(assignmentRepository.findByTicket_TicketIdOrderByAssignedAtDesc(assignedId)).isEmpty();
    }
}
