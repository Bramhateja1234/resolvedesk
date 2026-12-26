package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class AdminUsersManagementTests {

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
    private User agentActive;
    private User agentInactive;
    private User customerAlice;
    private User customerBob;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        admin = saveUser("Root Admin", "admin@um.test", "ADMIN", true, "+1 555-0100");
        agentActive = saveUser("Maya Lin", "maya@um.test", "AGENT", true, "+1 555-0101");
        agentInactive = saveUser("Old Agent", "old@um.test", "AGENT", false, null);
        customerAlice = saveUser("Alice Carter", "alice@um.test", "CUSTOMER", true, "+1 555-0102");
        customerBob = saveUser("=Bob Risk", "bob@um.test", "CUSTOMER", true, null);
    }

    private User saveUser(String name, String email, String role, boolean active, String phone) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("Pass1234!"));
        u.setRole(role);
        u.setActive(active);
        u.setPhone(phone);
        return userRepository.save(u);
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
    void enforcesAdminOnlyAuthorizationAcrossUserManagementEndpoints() throws Exception {
        String custToken = login("alice@um.test");
        String agentToken = login("maya@um.test");

        for (String path : new String[]{
                "/api/users/summary",
                "/api/users/paged",
                "/api/users/export",
                "/api/users/" + customerAlice.getUserId()
        }) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(path).header("Authorization", "Bearer " + custToken)).andExpect(status().isForbidden());
            mockMvc.perform(get(path).header("Authorization", "Bearer " + agentToken)).andExpect(status().isForbidden());
        }
    }

    @Test
    void supportsSummarySearchByIdSortingDetailStatsCsvExportAndPrivilegeEscalationGuard() throws Exception {
        Category cat = new Category();
        cat.setCategoryName("Billing");
        cat = categoryRepository.save(cat);

        Ticket t1 = new Ticket();
        t1.setCustomer(customerAlice);
        t1.setAssignedAgent(agentActive);
        t1.setCategory(cat);
        t1.setSubject("Invoice help");
        t1.setDescription("Need PDF");
        t1.setPriority("HIGH");
        t1.setStatus("RESOLVED");
        ticketRepository.save(t1);

        Ticket t2 = new Ticket();
        t2.setCustomer(customerAlice);
        t2.setCategory(cat);
        t2.setSubject("Account question");
        t2.setDescription("How to update?");
        t2.setPriority("LOW");
        t2.setStatus("OPEN");
        ticketRepository.save(t2);

        String adminToken = login("admin@um.test");

        // Summary KPIs
        mockMvc.perform(get("/api/users/summary")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(5))
                .andExpect(jsonPath("$.totalCustomers").value(2))
                .andExpect(jsonPath("$.activeAgents").value(1))
                .andExpect(jsonPath("$.inactiveUsers").value(1));

        // Search by numeric user ID with '#'
        mockMvc.perform(get("/api/users/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "#" + customerAlice.getUserId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].email").value("alice@um.test"))
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("resetToken"))));

        // Sort + pagination + safe fallback on unknown sortBy
        mockMvc.perform(get("/api/users/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("role", "CUSTOMER")
                        .param("sortBy", "email")
                        .param("sortDir", "asc")
                        .param("page", "0")
                        .param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content[0].email").value("alice@um.test"));

        mockMvc.perform(get("/api/users/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("sortBy", "password; DROP TABLE users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(5));

        // User details with ticket stats and zero secrets
        mockMvc.perform(get("/api/users/" + customerAlice.getUserId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(customerAlice.getUserId()))
                .andExpect(jsonPath("$.phone").value("+1 555-0102"))
                .andExpect(jsonPath("$.submittedTickets.total").value(2))
                .andExpect(jsonPath("$.submittedTickets.open").value(1))
                .andExpect(jsonPath("$.submittedTickets.resolved").value(1))
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("resetToken"))))
                .andExpect(content().string(not(containsString("token"))));

        mockMvc.perform(get("/api/users/" + agentActive.getUserId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedTickets.total").value(1))
                .andExpect(jsonPath("$.assignedTickets.resolved").value(1));

        // CSV export neutralizes leading '=' and exposes no secrets
        MvcResult csvRes = mockMvc.perform(get("/api/users/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("role", "CUSTOMER")
                        .param("sortBy", "email")
                        .param("sortDir", "asc"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-users.csv")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andReturn();
        String csv = csvRes.getResponse().getContentAsString();
        assertThat(csv).contains("User ID,Name,Email,Phone,Role,Status,Member Since");
        assertThat(csv).contains("\"'=Bob Risk\"");
        assertThat(csv).doesNotContain("password").doesNotContain("Pass1234").doesNotContain("resetToken");

        // Guard against privilege escalation (CUSTOMER -> ADMIN blocked)
        mockMvc.perform(put("/api/users/" + customerBob.getUserId() + "/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isForbidden());

        // Guard against self-deactivation
        mockMvc.perform(patch("/api/users/" + admin.getUserId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        // Reactivate inactive agent succeeds
        mockMvc.perform(patch("/api/users/" + agentInactive.getUserId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));
    }
}
