package com.vcube.customer_support;

import java.time.LocalDateTime;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AgentDashboardPhase1Tests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private TicketRepository ticketRepository;
    @Autowired
    private TicketCommentRepository commentRepository;
    @Autowired
    private TicketAssignmentRepository assignmentRepository;

    private User admin;
    private User agentA;
    private User agentB;
    private User customer;
    private Category cat;

    @BeforeEach
    void setUp() {
        admin = saveUser("AgAdmin", "admin@ag-p1.test", "ADMIN");
        agentA = saveUser("Agent Alpha", "alpha@ag-p1.test", "AGENT");
        agentB = saveUser("Agent Beta", "beta@ag-p1.test", "AGENT");
        customer = saveUser("Cust Secret", "cust-private@ag-p1.test", "CUSTOMER");

        cat = new Category();
        cat.setCategoryName("AgentP1 Cat");
        cat.setActive(true);
        cat = categoryRepository.save(cat);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp1");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, String subject, String priority, String status, Integer rating) {
        Ticket t = new Ticket();
        t.setCustomer(customer);
        t.setCategory(cat);
        t.setAssignedAgent(agent);
        t.setSubject(subject);
        t.setDescription("Body text for " + subject);
        t.setPriority(priority);
        t.setStatus(status);
        t.setFeedbackRating(rating);
        return ticketRepository.save(t);
    }

    @Test
    void enforcesAgentOnlyRbacAndEmptyDatasetDefaults() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String custToken = jwtService.generateToken(customer);
        String agentBToken = jwtService.generateToken(agentB);

        mockMvc.perform(get("/api/dashboard/agent")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/dashboard/agent").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/agent").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Empty agent dataset returns honest zeroes and null/unsupported metrics
        mockMvc.perform(get("/api/dashboard/agent").header("Authorization", "Bearer " + agentBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpi.assignedTickets").value(0))
                .andExpect(jsonPath("$.kpi.openTickets").value(0))
                .andExpect(jsonPath("$.kpi.overdueSupported").value(false))
                .andExpect(jsonPath("$.kpi.overdueTickets").value(nullValue()))
                .andExpect(jsonPath("$.kpi.avgResponseHours").value(nullValue()))
                .andExpect(jsonPath("$.kpi.avgResolutionHours").value(nullValue()))
                .andExpect(jsonPath("$.kpi.customerSatisfactionRating").value(nullValue()))
                .andExpect(jsonPath("$.kpi.customerRatingCount").value(0))
                .andExpect(jsonPath("$.weeklyTrend.length()").value(7))
                .andExpect(jsonPath("$.statusDistribution.length()").value(4));
    }

    @Test
    void scopesStrictlyToAuthenticatedAgentExcludesInternalNotesAndCustomerPii() throws Exception {
        Ticket openUrgent = saveTicket(agentA, "Alpha Urgent Issue", "URGENT", "OPEN", null);
        Ticket resolvedGood = saveTicket(agentA, "Alpha Resolved Issue", "MEDIUM", "RESOLVED", 5);
        resolvedGood.setResolvedAt(resolvedGood.getCreatedAt().plusHours(4));
        ticketRepository.save(resolvedGood);

        // Agent B ticket MUST NOT leak into Agent A dashboard
        saveTicket(agentB, "Beta Secret Ticket", "URGENT", "OPEN", 1);

        // Internal note MUST NOT count as first public agent response
        TicketComment internal = new TicketComment();
        internal.setTicket(openUrgent);
        internal.setUser(agentA);
        internal.setComment("Internal debug note");
        internal.setCommentType("INTERNAL");
        commentRepository.save(internal);

        // Public customer reply flags attention item and appears in recent activity
        TicketComment custReply = new TicketComment();
        custReply.setTicket(openUrgent);
        custReply.setUser(customer);
        custReply.setComment("Any update?");
        custReply.setCommentType("PUBLIC");
        commentRepository.save(custReply);

        // Assignment record populates 7-day trend and activity feed
        TicketAssignment assign = new TicketAssignment();
        assign.setTicket(openUrgent);
        assign.setAgent(agentA);
        assign.setAssignedBy(admin);
        assign.setAssignmentStatus("ASSIGNED");
        assign.setAssignedAt(LocalDateTime.now());
        assignmentRepository.save(assign);

        String agentAToken = jwtService.generateToken(agentA);
        mockMvc.perform(get("/api/dashboard/agent").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpi.assignedTickets").value(2))
                .andExpect(jsonPath("$.kpi.openTickets").value(1))
                .andExpect(jsonPath("$.kpi.resolvedTickets").value(1))
                .andExpect(jsonPath("$.kpi.overdueSupported").value(false))
                .andExpect(jsonPath("$.kpi.responseSampleCount").value(0))
                .andExpect(jsonPath("$.kpi.avgResolutionHours").value(4.0))
                .andExpect(jsonPath("$.kpi.resolutionSampleCount").value(1))
                .andExpect(jsonPath("$.kpi.customerSatisfactionRating").value(5.0))
                .andExpect(jsonPath("$.kpi.customerRatingCount").value(1))
                .andExpect(jsonPath("$.recentTickets[*].subject", hasItem("Alpha Urgent Issue")))
                .andExpect(jsonPath("$.recentTickets[*].subject", not(hasItem("Beta Secret Ticket"))))
                .andExpect(jsonPath("$.attentionTickets[0].reason", containsString("Urgent priority")))
                .andExpect(jsonPath("$.recentActivity[*].eventType", hasItem("TICKET_ASSIGNED")))
                .andExpect(jsonPath("$.recentActivity[*].eventType", hasItem("CUSTOMER_REPLIED")))
                .andExpect(content().string(not(containsString("cust-private@ag-p1.test"))))
                .andExpect(content().string(not(containsString("Beta Secret Ticket"))))
                .andExpect(content().string(not(containsString("Internal debug note"))));
    }
}
