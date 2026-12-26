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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
class AgentAssignedTicketsTests {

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
    private TicketAssignmentRepository assignmentRepository;
    @Autowired
    private TicketCommentRepository commentRepository;

    private User admin;
    private User agentA;
    private User agentB;
    private User customer;
    private Category catBilling;
    private Category catTech;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P5 Admin", "admin-" + tag + "@ag-p5.test", "ADMIN", null);
        agentA = saveUser("P5 Agent A", "agenta-" + tag + "@ag-p5.test", "AGENT", null);
        agentB = saveUser("P5 Agent B", "agentb-" + tag + "@ag-p5.test", "AGENT", null);
        customer = saveUser("Elena Customer", "elena-pii-" + tag + "@ag-p5.test", "CUSTOMER", "+1-555-0177");

        catBilling = new Category();
        catBilling.setCategoryName("AgP5 Billing " + tag);
        catBilling.setActive(true);
        catBilling = categoryRepository.save(catBilling);

        catTech = new Category();
        catTech.setCategoryName("AgP5 Tech " + tag);
        catTech.setActive(true);
        catTech = categoryRepository.save(catTech);
    }

    private User saveUser(String name, String email, String role, String phone) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp5");
        u.setRole(role);
        u.setPhone(phone);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, Category cat, String subject, String desc, String priority, String status) {
        Ticket t = new Ticket();
        t.setAssignedAgent(agent);
        t.setCustomer(customer);
        t.setCategory(cat);
        t.setSubject(subject);
        t.setDescription(desc);
        t.setPriority(priority);
        t.setStatus(status);
        return ticketRepository.save(t);
    }

    private void addHistory(Ticket ticket, User agent, User assignedBy, String status) {
        TicketAssignment ta = new TicketAssignment();
        ta.setTicket(ticket);
        ta.setAgent(agent);
        ta.setAssignedBy(assignedBy);
        ta.setAssignmentStatus(status);
        assignmentRepository.save(ta);
    }

    @Test
    void enforcesOwnershipRbacAntiSpoofingNoDuplicatesAndPrivacy() throws Exception {
        Ticket tOpen = saveTicket(agentA, catTech, "Open Urgent Issue", "VPN outage details", "URGENT", "OPEN");
        Ticket tProg = saveTicket(agentA, catBilling, "In Progress Critical", "Card double charge", "CRITICAL", "IN_PROGRESS");
        Ticket tRes = saveTicket(agentA, catTech, "Resolved High", "Fixed SSO metadata", "HIGH", "RESOLVED");
        Ticket tClosed = saveTicket(agentA, catBilling, "Closed Low", "Old receipt updated", "LOW", "CLOSED");
        Ticket tMed = saveTicket(agentA, catTech, "Open Medium", "Minor font glitch", "MEDIUM", "OPEN");
        saveTicket(agentB, catTech, "AgentB Ticket", "Not visible to A", "URGENT", "OPEN");
        saveTicket(null, catTech, "Unassigned Ticket", "Not assigned yet", "HIGH", "OPEN");

        // Multiple historical assignment rows on tOpen must NEVER duplicate it in the listing
        addHistory(tOpen, agentB, admin, "REASSIGNED");
        addHistory(tOpen, agentA, admin, "REASSIGNED");
        addHistory(tOpen, agentA, admin, "ASSIGNED");

        TicketComment note = new TicketComment();
        note.setTicket(tOpen);
        note.setUser(agentA);
        note.setComment("PRIVATE_NOTE_NEVER_EXPOSE_P5");
        note.setCommentType("INTERNAL");
        commentRepository.save(note);

        String tokenA = jwtService.generateToken(agentA);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);
        String today = LocalDate.now().toString();

        // RBAC
        mockMvc.perform(get("/api/tickets/agent/my-tickets")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Agent summary statistics include accurate CLOSED count scoped to Agent A
        mockMvc.perform(get("/api/dashboard/statistics").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalTickets").value(5))
                .andExpect(jsonPath("$.openTickets").value(2))
                .andExpect(jsonPath("$.inProgressTickets").value(1))
                .andExpect(jsonPath("$.resolvedTickets").value(1))
                .andExpect(jsonPath("$.closedTickets").value(1));

        // Spoofed agentId query param & header MUST be ignored; zero duplicate rows, zero PII/internal notes/history
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Agent-Id", String.valueOf(agentB.getUserId()))
                        .param("agentId", String.valueOf(agentB.getUserId()))
                        .param("assignedAgentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(5))
                .andExpect(jsonPath("$.content[*].subject", hasItem("Resolved High")))
                .andExpect(jsonPath("$.content[*].subject", hasItem("Closed Low")))
                .andExpect(jsonPath("$.content[*].subject", not(hasItem("AgentB Ticket"))))
                .andExpect(jsonPath("$.content[*].subject", not(hasItem("Unassigned Ticket"))))
                .andExpect(content().string(not(containsString("elena-pii"))))
                .andExpect(content().string(not(containsString("+1-555-0177"))))
                .andExpect(content().string(not(containsString("secret-hash-agp5"))))
                .andExpect(content().string(not(containsString("PRIVATE_NOTE_NEVER_EXPOSE_P5"))))
                .andExpect(content().string(not(containsString("REASSIGNED"))));

        // Semantic priority sorting (URGENT -> CRITICAL -> HIGH -> MEDIUM -> LOW)
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "priority")
                        .param("sortDirection", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].ticketId").value(tOpen.getTicketId()))
                .andExpect(jsonPath("$.content[1].ticketId").value(tProg.getTicketId()))
                .andExpect(jsonPath("$.content[2].ticketId").value(tRes.getTicketId()))
                .andExpect(jsonPath("$.content[3].ticketId").value(tMed.getTicketId()))
                .andExpect(jsonPath("$.content[4].ticketId").value(tClosed.getTicketId()));

        // Filters, search, pagination, and email-search exclusion
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("status", "CLOSED")
                        .param("priority", "LOW")
                        .param("categoryId", String.valueOf(catBilling.getCategoryId()))
                        .param("fromDate", today)
                        .param("toDate", today))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(tClosed.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", customer.getEmail()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/tickets/agent/my-tickets")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "priority")
                        .param("sortDirection", "asc")
                        .param("size", "2")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].ticketId").value(tClosed.getTicketId()))
                .andExpect(jsonPath("$.content[1].ticketId").value(tMed.getTicketId()));

        // Invalid params -> 400
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("status", "BOGUS")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("sortBy", "password")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("size", "99")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA)
                        .param("fromDate", today)
                        .param("toDate", LocalDate.now().minusDays(2).toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void claimAndReassignmentImmediatelyUpdateAssignedListsAndWorkspaceAuthorization() throws Exception {
        Ticket ticket = saveTicket(null, catTech, "Lifecycle Ticket", "Track ownership end to end", "HIGH", "OPEN");
        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);

        // Agent A claims via Phase 4 API
        mockMvc.perform(post("/api/tickets/agent/" + ticket.getTicketId() + "/claim")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk());

        // Gone from unassigned; appears in Agent A assigned; absent from Agent B assigned
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].ticketId", not(hasItem(ticket.getTicketId().intValue()))));
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(ticket.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Reassign from Agent A -> Agent B
        mockMvc.perform(post("/api/tickets/" + ticket.getTicketId() + "/reassign")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("agentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk());

        // Former agent A no longer sees it in Assigned Tickets AND gets 403 on Phase 3 workspace
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/tickets/agent/" + ticket.getTicketId() + "/workspace")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // New agent B now sees it in Assigned Tickets AND can open Phase 3 workspace
        mockMvc.perform(get("/api/tickets/agent/my-tickets").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(ticket.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/" + ticket.getTicketId() + "/workspace")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk());
    }
}
