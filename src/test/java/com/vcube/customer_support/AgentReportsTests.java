package com.vcube.customer_support;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.AuditLog;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AuditLogRepository;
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
class AgentReportsTests {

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
    @Autowired
    private AuditLogRepository auditLogRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User admin;
    private User agentA;
    private User agentB;
    private User agentEmpty;
    private User customer;
    private Category catNet;
    private Category catBill;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P8 Admin", "admin-" + tag + "@ag-p8.test", "ADMIN");
        agentA = saveUser("P8 Agent A", "agenta-" + tag + "@ag-p8.test", "AGENT");
        agentB = saveUser("P8 Agent B", "agentb-" + tag + "@ag-p8.test", "AGENT");
        agentEmpty = saveUser("P8 Agent Empty", "agente-" + tag + "@ag-p8.test", "AGENT");
        customer = saveUser("Secret Customer PII", "secret-pii-" + tag + "@ag-p8.test", "CUSTOMER");

        catNet = new Category();
        catNet.setCategoryName("AgP8 Network " + tag);
        catNet.setActive(true);
        catNet = categoryRepository.save(catNet);

        catBill = new Category();
        catBill.setCategoryName("AgP8 Billing " + tag);
        catBill.setActive(true);
        catBill = categoryRepository.save(catBill);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp8");
        u.setRole(role);
        u.setPhone("+1-555-9999");
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, Category category, String priority, String status,
            LocalDateTime createdAt, LocalDateTime resolvedAt) {
        Ticket t = new Ticket();
        t.setCustomer(customer);
        t.setAssignedAgent(agent);
        t.setCategory(category);
        t.setSubject("Report ticket " + priority);
        t.setDescription("Confidential body text");
        t.setPriority(priority);
        t.setStatus(status);
        t.setResolvedAt(resolvedAt);
        t = ticketRepository.saveAndFlush(t);
        if (createdAt != null) {
            jdbcTemplate.update("UPDATE tickets SET created_at = ? WHERE ticket_id = ?", createdAt, t.getTicketId());
        }
        return t;
    }

    private void addComment(Ticket ticket, User author, String type, String body, LocalDateTime createdAt) {
        TicketComment c = new TicketComment();
        c.setTicket(ticket);
        c.setUser(author);
        c.setCommentType(type);
        c.setComment(body);
        c = commentRepository.saveAndFlush(c);
        jdbcTemplate.update("UPDATE ticket_comments SET created_at = ? WHERE comment_id = ?", createdAt, c.getCommentId());
    }

    private void addAssignment(Ticket ticket, User agent, String status) {
        TicketAssignment a = new TicketAssignment();
        a.setTicket(ticket);
        a.setAgent(agent);
        a.setAssignedBy(admin);
        a.setAssignmentStatus(status);
        assignmentRepository.saveAndFlush(a);
    }

    private void addStatusAudit(Long ticketId, User actor, String oldVal, String newVal, LocalDateTime when) {
        AuditLog log = new AuditLog();
        log.setActorUserId(actor.getUserId());
        log.setActorNameSnapshot(actor.getName());
        log.setActorRole(actor.getRole());
        log.setActionType("TICKET_STATUS_CHANGED");
        log.setResourceType("TICKET");
        log.setResourceId(String.valueOf(ticketId));
        log.setDescription("Changed ticket status");
        log.setOldValue(oldVal);
        log.setNewValue(newVal);
        log.setOutcome("SUCCESS");
        log.setCreatedAt(when);
        auditLogRepository.saveAndFlush(log);
    }

    @Test
    void enforcesRbacValidationAndEmptyState() throws Exception {
        String tokenEmpty = jwtService.generateToken(agentEmpty);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);

        // RBAC
        mockMvc.perform(get("/api/reports/agent/overview")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Validation errors -> 400
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + tokenEmpty)
                        .param("range", "YEARLY")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + tokenEmpty)
                        .param("range", "CUSTOM")
                        .param("fromDate", "2026-12-01")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + tokenEmpty)
                        .param("range", "CUSTOM")
                        .param("fromDate", "2026-12-10")
                        .param("toDate", "2026-12-01")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + tokenEmpty)
                        .param("range", "CUSTOM")
                        .param("fromDate", "2025-01-01")
                        .param("toDate", "2026-12-31")).andExpect(status().isBadRequest());

        // Empty dataset returns zeros and null averages (not fabricated 0s)
        mockMvc.perform(get("/api/reports/agent/overview").header("Authorization", "Bearer " + tokenEmpty)
                        .param("range", "LAST_7_DAYS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.range").value("LAST_7_DAYS"))
                .andExpect(jsonPath("$.summary.totalAssigned").value(0))
                .andExpect(jsonPath("$.summary.resolvedInPeriod").value(0))
                .andExpect(jsonPath("$.summary.avgResolutionHours").value(nullValue()))
                .andExpect(jsonPath("$.summary.avgFirstResponseHours").value(nullValue()));
    }

    @Test
    void enforcesIsolationAttributionPublicResponseOnlyNoDuplicatesAndPrivacy() throws Exception {
        LocalDateTime now = LocalDateTime.now().withHour(10).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime twoDaysAgo = now.minusDays(2);

        // Ticket 1: Owned by Agent A, multiple assignment-history rows (must count ONCE),
        // INTERNAL note at +15min (must be ignored!), PUBLIC self reply at +2h,
        // resolved by Agent A with audit record at +4h (after creation).
        Ticket t1 = saveTicket(agentA, catNet, "HIGH", "RESOLVED", twoDaysAgo, twoDaysAgo.plusHours(4));
        addAssignment(t1, agentB, "REASSIGNED");
        addAssignment(t1, agentA, "ASSIGNED");
        addComment(t1, agentA, "INTERNAL", "INTERNAL_SECRET_NOTE_P8", twoDaysAgo.plusMinutes(15));
        addComment(t1, agentB, "PUBLIC", "Other agent reply", twoDaysAgo.plusMinutes(30));
        addComment(t1, agentA, "PUBLIC", "Agent A first public reply", twoDaysAgo.plusHours(2));
        addStatusAudit(t1.getTicketId(), agentA, "IN_PROGRESS", "RESOLVED", twoDaysAgo.plusHours(4));

        // Ticket 2: Resolved by Agent A 1 day ago, THEN reassigned to Agent B!
        // Must STILL be credited to Agent A in resolvedInPeriod, NOT to Agent B!
        Ticket t2 = saveTicket(agentB, catNet, "URGENT", "RESOLVED", twoDaysAgo, twoDaysAgo.plusHours(6));
        addStatusAudit(t2.getTicketId(), agentA, "OPEN", "RESOLVED", twoDaysAgo.plusHours(6));

        // Ticket 3: Legacy resolved ticket owned by Agent A with NO audit row -> legacyFallbackResolutions = 1
        Ticket t3 = saveTicket(agentA, catBill, "LOW", "RESOLVED", twoDaysAgo, twoDaysAgo.plusHours(2));

        // Ticket 4: Owned by Agent A, currently OPEN, reopened once from RESOLVED in audit_logs (resolvedAt null)
        Ticket t4 = saveTicket(agentA, catNet, "MEDIUM", "OPEN", twoDaysAgo, null);
        addStatusAudit(t4.getTicketId(), customer, "RESOLVED", "OPEN", now.minusDays(1));

        // Ticket 5: Owned by Agent B and resolved by Agent B (must NOT count for Agent A)
        Ticket t5 = saveTicket(agentB, catBill, "HIGH", "RESOLVED", twoDaysAgo, twoDaysAgo.plusHours(1));
        addStatusAudit(t5.getTicketId(), agentB, "IN_PROGRESS", "RESOLVED", twoDaysAgo.plusHours(1));

        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);

        // Agent A report (with spoofed agentId param & header that must be ignored)
        mockMvc.perform(get("/api/reports/agent/overview")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Agent-Id", String.valueOf(agentB.getUserId()))
                        .param("agentId", String.valueOf(agentB.getUserId()))
                        .param("range", "LAST_7_DAYS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.totalAssigned").value(3)) // t1, t3, t4 (no dupes!)
                .andExpect(jsonPath("$.summary.openTickets").value(1))   // t4
                .andExpect(jsonPath("$.summary.resolvedTickets").value(2)) // t1, t3
                .andExpect(jsonPath("$.summary.createdInPeriod").value(3))
                .andExpect(jsonPath("$.summary.resolvedInPeriod").value(3)) // t1 (audit), t2 (audit even though reassigned!), t3 (legacy)
                .andExpect(jsonPath("$.summary.auditAttributedResolutions").value(2)) // t1, t2
                .andExpect(jsonPath("$.summary.legacyFallbackResolutions").value(1))  // t3
                .andExpect(jsonPath("$.summary.reopenedInPeriod").value(1))           // t4
                .andExpect(jsonPath("$.summary.avgResolutionHours").value(4.0))       // (4 + 6 + 2) / 3
                .andExpect(jsonPath("$.summary.resolutionSampleCount").value(3))
                .andExpect(jsonPath("$.summary.avgFirstResponseHours").value(2.0))    // t1: +2h self PUBLIC only!
                .andExpect(jsonPath("$.summary.firstResponseSampleCount").value(1))
                .andExpect(content().string(not(containsString("Secret Customer PII"))))
                .andExpect(content().string(not(containsString("secret-pii"))))
                .andExpect(content().string(not(containsString("+1-555-9999"))))
                .andExpect(content().string(not(containsString("INTERNAL_SECRET_NOTE_P8"))))
                .andExpect(content().string(not(containsString("Confidential body text"))));

        // Agent B report: t2 is currently owned by Agent B, but resolved by Agent A -> MUST NOT count as Agent B's resolution!
        mockMvc.perform(get("/api/reports/agent/overview")
                        .header("Authorization", "Bearer " + tokenB)
                        .param("range", "LAST_7_DAYS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.totalAssigned").value(2))     // t2, t5
                .andExpect(jsonPath("$.summary.resolvedInPeriod").value(1))  // t5 ONLY (NOT t2!)
                .andExpect(jsonPath("$.summary.auditAttributedResolutions").value(1))
                .andExpect(jsonPath("$.summary.legacyFallbackResolutions").value(0));

        // TODAY range returns 0 created/resolved for older tickets and null averages
        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/reports/agent/overview")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("range", "CUSTOM")
                        .param("fromDate", today.toString())
                        .param("toDate", today.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.createdInPeriod").value(0))
                .andExpect(jsonPath("$.summary.resolvedInPeriod").value(0))
                .andExpect(jsonPath("$.summary.avgResolutionHours").value(nullValue()))
                .andExpect(jsonPath("$.summary.avgFirstResponseHours").value(nullValue()));
    }
}
