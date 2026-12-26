package com.vcube.customer_support;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import com.vcube.customer_support.security.JwtService;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class AdminAssignmentsManagementTests {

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

    @Autowired
    private JwtService jwtService;

    private User admin;
    private User agentMaya;
    private User agentArjun;
    private User agentInactive;
    private User customerAlice;
    private Category billingCat;
    private Ticket openTicket;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        admin = saveUser("Root Admin", "admin@am.test", "ADMIN", true);
        agentMaya = saveUser("Maya Lin", "maya@am.test", "AGENT", true);
        agentArjun = saveUser("Arjun Nair", "arjun@am.test", "AGENT", true);
        agentInactive = saveUser("Inactive Agent", "inactive@am.test", "AGENT", false);
        customerAlice = saveUser("Alice Carter", "alice@am.test", "CUSTOMER", true);

        billingCat = new Category();
        billingCat.setCategoryName("Billing");
        billingCat = categoryRepository.save(billingCat);

        openTicket = new Ticket();
        openTicket.setCustomer(customerAlice);
        openTicket.setCategory(billingCat);
        openTicket.setSubject("Refund discrepancy");
        openTicket.setDescription("Double charge on invoice");
        openTicket.setPriority("HIGH");
        openTicket.setStatus("OPEN");
        openTicket = ticketRepository.save(openTicket);
    }

    private User saveUser(String name, String email, String role, boolean active) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("Pass1234!"));
        u.setRole(role);
        u.setActive(active);
        return userRepository.save(u);
    }

    private String login(String email) {
        User user = userRepository.findByEmail(email).orElseThrow();
        return jwtService.generateToken(user);
    }

    @Test
    void enforcesAdminOnlyRbacAndRejectsIneligibleAgents() throws Exception {
        if (admin == null) {
            throw new IllegalStateException("Admin user fixture missing");
        }
        String custToken = login("alice@am.test");
        String agentToken = login("maya@am.test");
        String adminToken = login("admin@am.test");

        mockMvc.perform(get("/api/assignments/paged")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/assignments/paged").header("Authorization", "Bearer " + custToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/assignments/paged").header("Authorization", "Bearer " + agentToken)).andExpect(status().isForbidden());

        // Inactive agent rejected
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openTicket.getTicketId(),
                                "agentId", agentInactive.getUserId()
                        ))))
                .andExpect(status().isBadRequest());

        // Customer rejected as assignment target
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openTicket.getTicketId(),
                                "agentId", customerAlice.getUserId()
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void tracksAssignmentHistoryPreviousAgentWorkloadAndServerSideFilters() throws Exception {
        String adminToken = login("admin@am.test");

        // Initial assignment OPEN -> IN_PROGRESS
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openTicket.getTicketId(),
                                "agentId", agentMaya.getUserId()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketStatus").value("IN_PROGRESS"));

        // Reassign Maya -> Arjun
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticketId", openTicket.getTicketId(),
                                "agentId", agentArjun.getUserId()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.agentId").value(agentArjun.getUserId()));

        // Paged history derives previousAgentName accurately (latest row first)
        mockMvc.perform(get("/api/assignments/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].agentName").value("Arjun Nair"))
                .andExpect(jsonPath("$.content[0].previousAgentName").value("Maya Lin"))
                .andExpect(jsonPath("$.content[0].assignmentStatus").value("ASSIGNED"))
                .andExpect(jsonPath("$.content[1].agentName").value("Maya Lin"))
                .andExpect(jsonPath("$.content[1].previousAgentName").value(nullValue()))
                .andExpect(jsonPath("$.content[1].assignmentStatus").value("REASSIGNED"));

        // Filter by assignmentStatus=REASSIGNED & priority=HIGH & search=#id
        mockMvc.perform(get("/api/assignments/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("assignmentStatus", "REASSIGNED")
                        .param("priority", "HIGH")
                        .param("categoryId", String.valueOf(billingCat.getCategoryId()))
                        .param("search", "#" + openTicket.getTicketId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].agentId").value(agentMaya.getUserId()));

        // Agent workload reflects 1 active IN_PROGRESS ticket on Arjun, 0 on Maya
        mockMvc.perform(get("/api/dashboard/agent-workload")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.agentEmail == 'arjun@am.test')].inProgressCount").value(1))
                .andExpect(jsonPath("$[?(@.agentEmail == 'maya@am.test')].inProgressCount").value(0));
    }
}
