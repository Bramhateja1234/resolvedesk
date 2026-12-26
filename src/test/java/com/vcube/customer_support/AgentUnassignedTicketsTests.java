package com.vcube.customer_support;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.vcube.customer_support.dto.AgentClaimTicketResponse;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.NotificationRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.TicketService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AgentUnassignedTicketsTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private TicketService ticketService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private TicketRepository ticketRepository;
    @Autowired
    private TicketAssignmentRepository assignmentRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private User admin;
    private User agentA;
    private User agentB;
    private User customer;
    private Category catBilling;
    private Category catTech;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P4 Admin", "admin-" + tag + "@ag-p4.test", "ADMIN");
        agentA = saveUser("P4 Agent A", "agenta-" + tag + "@ag-p4.test", "AGENT");
        agentB = saveUser("P4 Agent B", "agentb-" + tag + "@ag-p4.test", "AGENT");
        customer = saveUser("Nora Customer", "nora-pii-" + tag + "@ag-p4.test", "CUSTOMER");

        catBilling = new Category();
        catBilling.setCategoryName("AgP4 Billing " + tag);
        catBilling.setActive(true);
        catBilling = categoryRepository.save(catBilling);

        catTech = new Category();
        catTech.setCategoryName("AgP4 Tech " + tag);
        catTech.setActive(true);
        catTech = categoryRepository.save(catTech);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp4");
        u.setRole(role);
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

    @Test
    @Transactional
    void listsOnlyClaimableUnassignedTicketsSupportsSearchFiltersPrioritySortPaginationAndRbac() throws Exception {
        // Isolate from unassigned tickets left committed by earlier non-transactional test classes.
        notificationRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();

        Ticket tLow = saveTicket(null, catBilling, "Minor receipt typo", "Comma missing on PDF", "LOW", "OPEN");
        Ticket tHigh = saveTicket(null, catTech, "API latency spike", "Timeouts under load", "HIGH", "OPEN");
        Ticket tUrgent = saveTicket(null, catTech, "SSO outage nationwide", "All logins blocked", "URGENT", "IN_PROGRESS");
        Ticket tCritical = saveTicket(null, catBilling, "Chargeback loop", "Double debit happening", "CRITICAL", "RESOLVED");
        saveTicket(null, catBilling, "Old closed unassigned", "Should not appear in claimable queue", "HIGH", "CLOSED");
        saveTicket(agentA, catTech, "Already assigned ticket", "Must never appear", "URGENT", "OPEN");

        // Also create a MEDIUM ticket to ensure CRITICAL,URGENT excludes HIGH, MEDIUM, and LOW
        saveTicket(null, catBilling, "Medium unassigned item", "Routine billing question", "MEDIUM", "OPEN");

        String agentAToken = jwtService.generateToken(agentA);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);
        String today = LocalDate.now().toString();

        // RBAC: 401 unauth, 403 CUSTOMER, 403 ADMIN on agent-only queue, summary, preview, and claim
        mockMvc.perform(get("/api/tickets/agent/unassigned")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + tLow.getTicketId() + "/preview")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/dashboard/agent/unassigned-summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/tickets/agent/" + tLow.getTicketId() + "/claim")).andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + tLow.getTicketId() + "/preview").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/agent/unassigned-summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/tickets/agent/" + tLow.getTicketId() + "/claim").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + tLow.getTicketId() + "/preview").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/agent/unassigned-summary").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/tickets/agent/" + tLow.getTicketId() + "/claim").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Validation errors -> 400
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("status", "CLOSED"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("priority", "EXTREME"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("priority", "CRITICAL,BOGUS"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("sortBy", "password"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("sortDirection", "up"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("size", "100"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("fromDate", today)
                        .param("toDate", LocalDate.now().minusDays(3).toString()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/tickets/agent/0/claim").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/tickets/agent/abc/claim").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/tickets/agent/999999/claim").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isNotFound());

        // Summary counts match real DB state (5 claimable: LOW, MEDIUM, HIGH, CRITICAL, URGENT)
        mockMvc.perform(get("/api/dashboard/agent/unassigned-summary").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUnassigned").value(5))
                .andExpect(jsonPath("$.highPriority").value(1))
                .andExpect(jsonPath("$.criticalOrUrgent").value(2))
                .andExpect(jsonPath("$.awaitingAssignment").value(3))
                .andExpect(jsonPath("$.closedUnassigned").value(1));

        // Unassigned queue excludes assigned and CLOSED, excludes customer email PII
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(5))
                .andExpect(jsonPath("$.content[*].subject", not(hasItem("Already assigned ticket"))))
                .andExpect(jsonPath("$.content[*].subject", not(hasItem("Old closed unassigned"))))
                .andExpect(content().string(not(containsString("nora-pii"))));

        // Multi-priority Critical/Urgent filter includes CRITICAL + URGENT, excludes HIGH/MEDIUM/LOW, accurate pagination
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("priority", "CRITICAL,URGENT")
                        .param("sortBy", "priority")
                        .param("sortDirection", "desc")
                        .param("size", "1")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].ticketId").value(tUrgent.getTicketId()));

        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("priority", "CRITICAL,URGENT")
                        .param("sortBy", "priority")
                        .param("sortDirection", "desc")
                        .param("size", "1")
                        .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].ticketId").value(tCritical.getTicketId()));

        // Semantic priority sort (URGENT -> CRITICAL -> HIGH -> MEDIUM -> LOW), NOT alphabetical
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("sortBy", "priority")
                        .param("sortDirection", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].ticketId").value(tUrgent.getTicketId()))
                .andExpect(jsonPath("$.content[1].ticketId").value(tCritical.getTicketId()))
                .andExpect(jsonPath("$.content[2].ticketId").value(tHigh.getTicketId()))
                .andExpect(jsonPath("$.content[3].subject").value("Medium unassigned item"))
                .andExpect(jsonPath("$.content[4].ticketId").value(tLow.getTicketId()));

        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("sortBy", "priority")
                        .param("sortDirection", "asc")
                        .param("size", "2")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].ticketId").value(tLow.getTicketId()))
                .andExpect(jsonPath("$.content[1].subject").value("Medium unassigned item"));

        // Search by #ticketId, subject, description, customer name; email excluded
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("search", "#" + tHigh.getTicketId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(tHigh.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("search", "Timeouts under load"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].ticketId").value(tHigh.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("search", "Nora Customer"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(5));
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("search", customer.getEmail()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Combined filters
        mockMvc.perform(get("/api/tickets/agent/unassigned").header("Authorization", "Bearer " + agentAToken)
                        .param("status", "OPEN")
                        .param("priority", "HIGH")
                        .param("categoryId", String.valueOf(catTech.getCategoryId()))
                        .param("fromDate", today)
                        .param("toDate", today))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].ticketId").value(tHigh.getTicketId()));
    }

    @Test
    @Transactional
    void claimDerivesAgentFromJwtIgnoresBodyPreservesHistoryAuditsAndNotifiesOnlyOnSuccess() throws Exception {
        Ticket ticket = saveTicket(null, catTech, "Unassigned login bug", "Cannot sign in", "HIGH", "OPEN");
        Ticket closedTicket = saveTicket(null, catTech, "Closed unassigned", "Already done", "LOW", "CLOSED");

        // Pre-existing historical assignment row must be preserved untouched
        TicketAssignment prior = new TicketAssignment();
        prior.setTicket(ticket);
        prior.setAgent(agentB);
        prior.setAssignedBy(admin);
        prior.setAssignmentStatus("REASSIGNED");
        assignmentRepository.save(prior);

        String agentAToken = jwtService.generateToken(agentA);
        String agentBToken = jwtService.generateToken(agentB);

        // Closed ticket cannot be claimed; preview endpoint reflects claimable=false
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + closedTicket.getTicketId() + "/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.claimable").value(false));

        mockMvc.perform(post("/api/tickets/agent/" + closedTicket.getTicketId() + "/claim")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());

        // Preview of genuinely unassigned ticket exposes ONLY safe read-only fields (zero email/phone/history/notes)
        mockMvc.perform(get("/api/tickets/agent/unassigned/0/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned/abc/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/tickets/agent/unassigned/999999/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + ticket.getTicketId() + "/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketId").value(ticket.getTicketId()))
                .andExpect(jsonPath("$.subject").value("Unassigned login bug"))
                .andExpect(jsonPath("$.description").value("Cannot sign in"))
                .andExpect(jsonPath("$.customerName").value("Nora Customer"))
                .andExpect(jsonPath("$.claimable").value(true))
                .andExpect(jsonPath("$.customerEmail").doesNotExist())
                .andExpect(jsonPath("$.customerPhone").doesNotExist())
                .andExpect(jsonPath("$.customerId").doesNotExist())
                .andExpect(jsonPath("$.assignmentHistory").doesNotExist())
                .andExpect(jsonPath("$.comments").doesNotExist())
                .andExpect(content().string(not(containsString("nora-pii"))))
                .andExpect(content().string(not(containsString("REASSIGNED"))));

        // Workspace endpoint remains strictly forbidden (403) before claiming
        mockMvc.perform(get("/api/tickets/agent/" + ticket.getTicketId() + "/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());

        long notifsBefore = notificationRepository.countByUser_UserId(customer.getUserId());

        // Attempt to spoof agentId in JSON body — backend MUST ignore it and assign to JWT principal (agentA)
        mockMvc.perform(post("/api/tickets/agent/" + ticket.getTicketId() + "/claim")
                        .header("Authorization", "Bearer " + agentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agentId\":" + agentB.getUserId() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketId").value(ticket.getTicketId()))
                .andExpect(jsonPath("$.assignedAgentId").value(agentA.getUserId()))
                .andExpect(jsonPath("$.assignedAgentName").value("P4 Agent A"))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.assignmentId").isNumber())
                .andExpect(jsonPath("$.message").value("Ticket #" + ticket.getTicketId() + " has been successfully assigned to you."));

        // Assignment history preserved (prior REASSIGNED + new ASSIGNED = 2)
        List<TicketAssignment> history = assignmentRepository.findByTicket_TicketIdOrderByAssignedAtDesc(ticket.getTicketId());
        assertThat(history).hasSize(2);
        assertThat(history).anyMatch(a -> "REASSIGNED".equals(a.getAssignmentStatus()) && a.getAgent().getUserId().equals(agentB.getUserId()));
        assertThat(history).anyMatch(a -> "ASSIGNED".equals(a.getAssignmentStatus()) && a.getAgent().getUserId().equals(agentA.getUserId()));

        // Exactly 1 notification sent to customer
        assertThat(notificationRepository.countByUser_UserId(customer.getUserId())).isEqualTo(notifsBefore + 1);

        // Audit event recorded without customer PII
        assertThat(auditLogRepository.findAll()).anyMatch(l ->
                "TICKET_ASSIGNED".equals(l.getActionType())
                        && l.getNewValue() != null
                        && l.getNewValue().contains("agentId=" + agentA.getUserId())
                        && l.getNewValue().contains("actorAgentId=" + agentA.getUserId())
                        && !l.getDescription().contains("nora-pii@ag-p4.test"));

        // Second claim by Agent B fails with 409 Conflict and sends NO extra notification
        mockMvc.perform(post("/api/tickets/agent/" + ticket.getTicketId() + "/claim")
                        .header("Authorization", "Bearer " + agentBToken))
                .andExpect(status().isConflict());
        assertThat(notificationRepository.countByUser_UserId(customer.getUserId())).isEqualTo(notifsBefore + 1);

        // Once claimed, unassigned preview endpoint rejects BOTH agents (403), while owning agent unlocks workspace (200)
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + ticket.getTicketId() + "/preview")
                        .header("Authorization", "Bearer " + agentBToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/unassigned/" + ticket.getTicketId() + "/preview")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/tickets/agent/" + ticket.getTicketId() + "/workspace")
                        .header("Authorization", "Bearer " + agentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket.ticketId").value(ticket.getTicketId()));
        mockMvc.perform(get("/api/tickets/agent/" + ticket.getTicketId() + "/workspace")
                        .header("Authorization", "Bearer " + agentBToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void preventsDuplicateAssignmentUnderSimultaneousRealTransactions() throws Exception {
        // Make customer email unique too so non-transactional concurrency test never collides
        Ticket ticket = saveTicket(null, catTech, "Race condition ticket", "Two agents claim at once", "URGENT", "OPEN");
        Long ticketId = ticket.getTicketId();
        long notifsBefore = notificationRepository.countByUser_UserId(customer.getUserId());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);

        Callable<String> taskA = () -> runClaimWithPrincipal(agentA, ticketId, ready, go);
        Callable<String> taskB = () -> runClaimWithPrincipal(agentB, ticketId, ready, go);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<String> resA = pool.submit(taskA);
            Future<String> resB = pool.submit(taskB);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            List<String> outcomes = List.of(resA.get(15, TimeUnit.SECONDS), resB.get(15, TimeUnit.SECONDS));
            long successes = outcomes.stream().filter("SUCCESS"::equals).count();
            long conflicts = outcomes.stream().filter("CONFLICT"::equals).count();

            assertThat(successes).as("Expected exactly 1 winning claim, outcomes=%s", outcomes).isEqualTo(1);
            assertThat(conflicts).as("Expected exactly 1 conflict claim, outcomes=%s", outcomes).isEqualTo(1);
        } finally {
            // Clean up non-transactional rows only after checking assertions below
        }

        // Database state: exactly 1 assigned agent, exactly 1 assignment history row, exactly 1 notification
        Ticket reloaded = ticketRepository.findById(ticketId).orElseThrow();
        assertThat(reloaded.getAssignedAgent()).isNotNull();
        assertThat(reloaded.getStatus()).isEqualTo("IN_PROGRESS");

        List<TicketAssignment> assignments = assignmentRepository.findByTicket_TicketIdOrderByAssignedAtDesc(ticketId);
        assertThat(assignments).hasSize(1);
        assertThat(assignments.get(0).getAgent().getUserId()).isEqualTo(reloaded.getAssignedAgent().getUserId());
        assertThat(notificationRepository.countByUser_UserId(customer.getUserId())).isEqualTo(notifsBefore + 1);

        // Clean up committed rows created solely by this concurrency test
        transactionTemplate.executeWithoutResult(status -> {
            notificationRepository.deleteAllByUserId(customer.getUserId());
            assignmentRepository.deleteAll(assignments);
            ticketRepository.deleteById(ticketId);
            categoryRepository.delete(catTech);
            categoryRepository.delete(catBilling);
            userRepository.deleteAll(List.of(customer, agentA, agentB, admin));
        });
    }

    private String runClaimWithPrincipal(User actor, Long ticketId, CountDownLatch ready, CountDownLatch go) {
        SupportUserPrincipal principal = new SupportUserPrincipal(actor);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            ready.countDown();
            go.await(5, TimeUnit.SECONDS);
            AgentClaimTicketResponse resp = ticketService.claimTicketForAgent(ticketId);
            return resp.assignedAgentId().equals(actor.getUserId()) ? "SUCCESS" : "UNEXPECTED";
        } catch (ConflictException ex) {
            return "CONFLICT";
        } catch (org.springframework.dao.OptimisticLockingFailureException
                 | org.springframework.dao.PessimisticLockingFailureException ex) {
            return "CONFLICT";
        } catch (Exception ex) {
            return "ERROR:" + ex.getClass().getSimpleName() + ":" + ex.getMessage();
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
