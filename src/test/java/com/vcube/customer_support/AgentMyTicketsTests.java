package com.vcube.customer_support;

import java.time.LocalDate;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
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
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AgentMyTicketsTests {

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

    private User admin;
    private User agentA;
    private User agentB;
    private User custAlice;
    private User custBob;
    private Category catBilling;
    private Category catTech;

    @BeforeEach
    void setUp() {
        admin = saveUser("MT Admin", "admin@ag-p2.test", "ADMIN");
        agentA = saveUser("MT Agent A", "agenta@ag-p2.test", "AGENT");
        agentB = saveUser("MT Agent B", "agentb@ag-p2.test", "AGENT");
        custAlice = saveUser("Alice Wonderland", "alice-pii@ag-p2.test", "CUSTOMER");
        custBob = saveUser("Bob Builder", "bob-pii@ag-p2.test", "CUSTOMER");

        catBilling = new Category();
        catBilling.setCategoryName("AgP2 Billing");
        catBilling.setActive(true);
        catBilling = categoryRepository.save(catBilling);

        catTech = new Category();
        catTech.setCategoryName("AgP2 Tech");
        catTech.setActive(true);
        catTech = categoryRepository.save(catTech);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp2");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, User cust, Category cat, String subject, String desc, String priority, String status) {
        Ticket t = new Ticket();
        t.setAssignedAgent(agent);
        t.setCustomer(cust);
        t.setCategory(cat);
        t.setSubject(subject);
        t.setDescription(desc);
        t.setPriority(priority);
        t.setStatus(status);
        return ticketRepository.save(t);
    }

    @Test
    void enforcesRbacAndRejectsInvalidFiltersSortAndPageSize() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String custToken = jwtService.generateToken(custAlice);
        String agentAToken = jwtService.generateToken(agentA);

        mockMvc.perform(get("/api/tickets/agent/my-tickets")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Validation errors -> 400
        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("sortBy", "password"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("sortDirection", "sideways"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("size", "500"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("page", "-1"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("status", "UNKNOWN_STATUS"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("priority", "MEGA"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + agentAToken)
                        .param("fromDate", today.toString())
                        .param("toDate", today.minusDays(2).toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void enforcesCrossAgentIsolationSearchFiltersSortingPaginationAndExcludesPii() throws Exception {
        Ticket t1 = saveTicket(agentA, custAlice, catBilling, "Alpha Billing Failure", "Invoice double billed", "URGENT", "OPEN");
        Ticket t2 = saveTicket(agentA, custBob, catTech, "Beta VPN Issue", "Tunnel drops randomly", "LOW", "IN_PROGRESS");
        Ticket t3 = saveTicket(agentA, custAlice, catTech, "Gamma SSO Reset", "Token cache mismatch", "HIGH", "RESOLVED");
        Ticket otherAgentTicket = saveTicket(agentB, custAlice, catBilling, "AgentB Private Ticket", "Do not leak", "URGENT", "OPEN");

        TicketComment note = new TicketComment();
        note.setTicket(t1);
        note.setUser(agentA);
        note.setComment("Top-secret internal agent note");
        note.setCommentType("INTERNAL");
        commentRepository.save(note);

        String tokenA = jwtService.generateToken(agentA);
        String today = LocalDate.now().toString();

        // Cross-agent ticket detail access denied (403)
        mockMvc.perform(get("/api/tickets/" + otherAgentTicket.getTicketId())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // Agent A sees ONLY their 3 tickets, zero PII email, zero internal note text
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[*].subject", not(hasItem("AgentB Private Ticket"))))
                .andExpect(content().string(not(containsString("alice-pii@ag-p2.test"))))
                .andExpect(content().string(not(containsString("bob-pii@ag-p2.test"))))
                .andExpect(content().string(not(containsString("Top-secret internal agent note"))));

        // Search by ticket ID (with leading '#'), subject, description, customer name
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", "  #" + t1.getTicketId() + "  "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(t1.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", "Tunnel drops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].ticketId").value(t2.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", "Bob Builder"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].ticketId").value(t2.getTicketId()));
        // Searching by customer email must NOT match (PII enumeration protection)
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", "alice-pii@ag-p2.test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Status, priority, category, date filters
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("status", "RESOLVED")
                        .param("priority", "HIGH")
                        .param("categoryId", String.valueOf(catTech.getCategoryId()))
                        .param("fromDate", today)
                        .param("toDate", today))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(t3.getTicketId()));

        // Ascending sort by subject + pagination size=2 page=0/1
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "subject")
                        .param("sortDirection", "asc")
                        .param("size", "2")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].subject").value("Alpha Billing Failure"));

        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "subject")
                        .param("sortDirection", "asc")
                        .param("size", "2")
                        .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].subject").value("Gamma SSO Reset"));

        // Empty result for non-matching date window
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("fromDate", "2020-01-01")
                        .param("toDate", "2020-01-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.content", hasSize(0)));
    }
}
