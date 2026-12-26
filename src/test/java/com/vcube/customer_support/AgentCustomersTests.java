package com.vcube.customer_support;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
class AgentCustomersTests {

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
    private User custCharlie;
    private User custUnassigned;
    private Category category;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P6 Admin", "admin-" + tag + "@ag-p6.test", "ADMIN", null);
        agentA = saveUser("P6 Agent A", "agenta-" + tag + "@ag-p6.test", "AGENT", null);
        agentB = saveUser("P6 Agent B", "agentb-" + tag + "@ag-p6.test", "AGENT", null);
        custAlice = saveUser("Alice Mercer", "alice-secret-" + tag + "@ag-p6.test", "CUSTOMER", "+1-555-0101");
        custBob = saveUser("Bob Lin", "bob-secret-" + tag + "@ag-p6.test", "CUSTOMER", "+1-555-0102");
        custCharlie = saveUser("Charlie Other", "charlie-secret-" + tag + "@ag-p6.test", "CUSTOMER", "+1-555-0103");
        custUnassigned = saveUser("Dana Unassigned", "dana-secret-" + tag + "@ag-p6.test", "CUSTOMER", "+1-555-0104");

        category = new Category();
        category.setCategoryName("AgP6 Support " + tag);
        category.setActive(true);
        category = categoryRepository.save(category);
    }

    private User saveUser(String name, String email, String role, String phone) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp6");
        u.setRole(role);
        u.setPhone(phone);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, User cust, String subject, String priority, String status) {
        Ticket t = new Ticket();
        t.setAssignedAgent(agent);
        t.setCustomer(cust);
        t.setCategory(category);
        t.setSubject(subject);
        t.setDescription("Details for " + subject);
        t.setPriority(priority);
        t.setStatus(status);
        return ticketRepository.save(t);
    }

    @Test
    void enforcesVisibilityAggregationSearchFiltersSortingPaginationAntiSpoofingAndPrivacy() throws Exception {
        // Alice has 3 tickets with Agent A (OPEN, IN_PROGRESS, RESOLVED) -> must appear ONCE with accurate counts
        Ticket a1 = saveTicket(agentA, custAlice, "Alice Open", "HIGH", "OPEN");
        saveTicket(agentA, custAlice, "Alice Progress", "MEDIUM", "IN_PROGRESS");
        saveTicket(agentA, custAlice, "Alice Resolved", "LOW", "RESOLVED");
        // Bob has 1 ticket with Agent A (CLOSED)
        saveTicket(agentA, custBob, "Bob Closed", "LOW", "CLOSED");
        // Charlie only has a ticket with Agent B (must NOT appear for Agent A)
        saveTicket(agentB, custCharlie, "Charlie AgentB Only", "URGENT", "OPEN");
        // Dana only has an unassigned ticket (must NOT appear for Agent A)
        saveTicket(null, custUnassigned, "Dana Unassigned", "HIGH", "OPEN");

        TicketComment secretNote = new TicketComment();
        secretNote.setTicket(a1);
        secretNote.setUser(agentA);
        secretNote.setComment("ULTRA_SECRET_INTERNAL_P6");
        secretNote.setCommentType("INTERNAL");
        commentRepository.save(secretNote);

        String tokenA = jwtService.generateToken(agentA);
        String custToken = jwtService.generateToken(custAlice);
        String adminToken = jwtService.generateToken(admin);

        // RBAC: 401 unauth, 403 CUSTOMER, 403 ADMIN
        mockMvc.perform(get("/api/customers/agent")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/customers/agent/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/customers/agent/summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/customers/agent/summary").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Validation errors -> 400
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("status", "UNKNOWN")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "email")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("sortDirection", "sideways")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("size", "200")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("page", "-1")).andExpect(status().isBadRequest());

        // Summary strictly scoped to Agent A
        mockMvc.perform(get("/api/customers/agent/summary").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCustomers").value(2))
                .andExpect(jsonPath("$.customersWithOpenTickets").value(1))
                .andExpect(jsonPath("$.customersWithInProgressTickets").value(1))
                .andExpect(jsonPath("$.customersWithResolvedTickets").value(1));

        // Directory: spoofed agentId param & header ignored; no duplicates; zero PII/secrets/internal notes
        mockMvc.perform(get("/api/customers/agent")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Agent-Id", String.valueOf(agentB.getUserId()))
                        .param("agentId", String.valueOf(agentB.getUserId()))
                        .param("sortBy", "totalTickets")
                        .param("sortDirection", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].customerId").value(custAlice.getUserId()))
                .andExpect(jsonPath("$.content[0].totalTickets").value(3))
                .andExpect(jsonPath("$.content[0].openTickets").value(1))
                .andExpect(jsonPath("$.content[0].inProgressTickets").value(1))
                .andExpect(jsonPath("$.content[0].resolvedTickets").value(1))
                .andExpect(jsonPath("$.content[0].closedTickets").value(0))
                .andExpect(jsonPath("$.content[1].customerId").value(custBob.getUserId()))
                .andExpect(jsonPath("$.content[1].closedTickets").value(1))
                .andExpect(jsonPath("$.content[*].customerName", not(hasItem("Charlie Other"))))
                .andExpect(jsonPath("$.content[*].customerName", not(hasItem("Dana Unassigned"))))
                .andExpect(content().string(not(containsString("alice-secret"))))
                .andExpect(content().string(not(containsString("+1-555-0101"))))
                .andExpect(content().string(not(containsString("secret-hash-agp6"))))
                .andExpect(content().string(not(containsString("ULTRA_SECRET_INTERNAL_P6"))));

        // Search by name and #customerId; email search returns 0
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("search", "Alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custAlice.getUserId()));
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("search", "#" + custBob.getUserId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custBob.getUserId()));
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("search", custAlice.getEmail()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Status filter returns customers having >= 1 ticket with that status while keeping full counts
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("status", "OPEN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custAlice.getUserId()))
                .andExpect(jsonPath("$.content[0].totalTickets").value(3));

        // Name ascending sort + pagination size=1
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "name")
                        .param("sortDirection", "asc")
                        .param("size", "1")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content[0].customerName").value("Alice Mercer"));
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "name")
                        .param("sortDirection", "asc")
                        .param("size", "1")
                        .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].customerName").value("Bob Lin"));

        // Filtered ticket list by customerId strictly enforces current-agent ownership
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("customerId", String.valueOf(custAlice.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3));
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("customerId", String.valueOf(custCharlie.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void reassignmentImmediatelyUpdatesCustomerVisibilityAndCounts() throws Exception {
        Ticket bobTicket = saveTicket(agentA, custBob, "Bob Single Ticket", "HIGH", "OPEN");
        Ticket alice1 = saveTicket(agentA, custAlice, "Alice Ticket 1", "HIGH", "OPEN");
        saveTicket(agentA, custAlice, "Alice Ticket 2", "LOW", "RESOLVED");

        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);

        // Reassign Bob's only ticket from Agent A -> Agent B
        mockMvc.perform(post("/api/tickets/" + bobTicket.getTicketId() + "/reassign")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("agentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk());

        // Bob disappears from Agent A and appears in Agent B; filtered tickets return 0 for Agent A
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custAlice.getUserId()));
        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custBob.getUserId()));
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("customerId", String.valueOf(custBob.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Reassign one of Alice's two tickets -> Alice remains visible to Agent A with count=1
        mockMvc.perform(post("/api/tickets/" + alice1.getTicketId() + "/reassign")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("agentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/customers/agent").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].customerId").value(custAlice.getUserId()))
                .andExpect(jsonPath("$.content[0].totalTickets").value(1))
                .andExpect(jsonPath("$.content[0].resolvedTickets").value(1))
                .andExpect(jsonPath("$.content[0].openTickets").value(0));
    }
}
