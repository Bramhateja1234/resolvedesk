package com.vcube.customer_support;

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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Notification;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.NotificationRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.service.NotificationService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AgentNotificationsTests {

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
    private NotificationRepository notificationRepository;
    @Autowired
    private NotificationService notificationService;

    private User admin;
    private User agentA;
    private User agentB;
    private User customer;
    private Category category;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P9 Admin", "admin-" + tag + "@ag-p9.test", "ADMIN");
        agentA = saveUser("P9 Agent A", "agenta-" + tag + "@ag-p9.test", "AGENT");
        agentB = saveUser("P9 Agent B", "agentb-" + tag + "@ag-p9.test", "AGENT");
        customer = saveUser("P9 Secret Cust", "secret-cust-" + tag + "@ag-p9.test", "CUSTOMER");

        category = new Category();
        category.setCategoryName("AgP9 Support " + tag);
        category.setActive(true);
        category = categoryRepository.save(category);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp9");
        u.setRole(role);
        u.setPhone("+1-555-8888");
        u.setActive(true);
        return userRepository.save(u);
    }

    private Ticket saveTicket(User agent, String subject) {
        Ticket t = new Ticket();
        t.setCustomer(customer);
        t.setAssignedAgent(agent);
        t.setCategory(category);
        t.setSubject(subject);
        t.setDescription("Ticket body text");
        t.setPriority("MEDIUM");
        t.setStatus("OPEN");
        return ticketRepository.saveAndFlush(t);
    }

    private Notification saveNotif(User recipient, Ticket ticket, String eventType, String title, String msg, boolean read) {
        Notification n = new Notification();
        n.setUser(recipient);
        n.setTicket(ticket);
        n.setEventType(eventType);
        n.setTitle(title);
        n.setMessage(msg);
        n.setRead(read);
        return notificationRepository.saveAndFlush(n);
    }

    @Test
    void enforcesRbacOwnershipIsolationIdempotencyFiltersAndPrivacy() throws Exception {
        Ticket t = saveTicket(agentA, "VPN dropout issue");
        Notification a1 = saveNotif(agentA, t, "TICKET_ASSIGNED", "Ticket assigned Alpha", "Assigned to your queue", false);
        Notification a2 = saveNotif(agentA, t, "CUSTOMER_REPLIED", "Customer replied Beta", "A customer posted a public reply", false);
        saveNotif(agentA, t, "STATUS_CHANGED", "Status changed Gamma", "Moved to In Progress", true);
        Notification b1 = saveNotif(agentB, t, "TICKET_ASSIGNED", "Agent B Private Notif", "Only Agent B should see this", false);

        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);

        // RBAC: 401 unauth, 403 CUSTOMER, 403 ADMIN
        mockMvc.perform(get("/api/notifications/agent")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/notifications/agent/unread-count")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/notifications/agent/" + a1.getNotificationId() + "/read")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/notifications/agent/read-all")).andExpect(status().isUnauthorized());

        for (String deniedToken : new String[]{custToken, adminToken}) {
            mockMvc.perform(get("/api/notifications/agent").header("Authorization", "Bearer " + deniedToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/notifications/agent/unread-count").header("Authorization", "Bearer " + deniedToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(patch("/api/notifications/agent/" + a1.getNotificationId() + "/read")
                            .header("Authorization", "Bearer " + deniedToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(patch("/api/notifications/agent/read-all").header("Authorization", "Bearer " + deniedToken))
                    .andExpect(status().isForbidden());
        }

        // Cross-agent isolation: Agent A cannot read B's notif or spoof agentId
        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Agent-Id", String.valueOf(agentB.getUserId()))
                        .param("agentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[*].title", not(hasItem("Agent B Private Notif"))))
                .andExpect(content().string(not(containsString("secret-cust"))))
                .andExpect(content().string(not(containsString("+1-555-8888"))));

        // Cross-agent mark-read returns safe 404 without modifying Agent B's notification
        mockMvc.perform(patch("/api/notifications/agent/" + b1.getNotificationId() + "/read")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound());
        assertThat(notificationRepository.findById(b1.getNotificationId()).orElseThrow().isRead()).isFalse();

        // Agent-specific unread count
        mockMvc.perform(get("/api/notifications/agent/unread-count")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(3))
                .andExpect(jsonPath("$.unreadCount").value(2))
                .andExpect(jsonPath("$.readCount").value(1));

        // Filter by read=false, eventType, search, invalid eventType -> 400
        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("read", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("search", "beta"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].eventType").value("CUSTOMER_REPLIED"));

        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenA)
                        .param("eventType", "BOGUS_EVENT"))
                .andExpect(status().isBadRequest());

        // Mark-one-read is idempotent
        mockMvc.perform(patch("/api/notifications/agent/" + a1.getNotificationId() + "/read")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));
        mockMvc.perform(patch("/api/notifications/agent/" + a1.getNotificationId() + "/read")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));
        assertThat(notificationRepository.findById(a2.getNotificationId()).orElseThrow().isRead()).isFalse();

        // Mark-all-read updates ONLY Agent A, leaving Agent B untouched
        mockMvc.perform(patch("/api/notifications/agent/read-all")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(0))
                .andExpect(jsonPath("$.readCount").value(3));

        mockMvc.perform(get("/api/notifications/agent/unread-count")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(1));
    }

    @Test
    void generatesAgentNotificationsSafelyWithoutDuplicatesOrInternalNoteLeaks() throws Exception {
        Ticket t = saveTicket(null, "Billing double charge");
        String adminToken = jwtService.generateToken(admin);
        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);
        String custToken = jwtService.generateToken(customer);

        // 1. Admin assigns ticket to Agent A -> Agent A receives TICKET_ASSIGNED
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":" + t.getTicketId() + ",\"agentId\":" + agentA.getUserId() + "}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].eventType").value("TICKET_ASSIGNED"));

        // Duplicate prevention: immediate second call for same event creates NO duplicate row
        notificationService.notifyTicketAssigned(t, agentA);
        assertThat(notificationRepository.countByUser_UserId(agentA.getUserId())).isEqualTo(1);

        // 2. Reassign Agent A -> Agent B: Agent B notified; Agent A does NOT get another notification
        long agentABeforeReassign = notificationRepository.countByUser_UserId(agentA.getUserId());
        mockMvc.perform(post("/api/tickets/" + t.getTicketId() + "/reassign")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("agentId", String.valueOf(agentB.getUserId())))
                .andExpect(status().isOk());

        assertThat(notificationRepository.countByUser_UserId(agentA.getUserId())).isEqualTo(agentABeforeReassign);
        assertThat(notificationRepository.countByUser_UserId(agentB.getUserId())).isEqualTo(1);

        // 3. Customer posts PUBLIC reply -> Agent B gets CUSTOMER_REPLIED without raw body or PII
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":" + t.getTicketId() + ",\"comment\":\"SECRET_CUSTOMER_BODY_P9\",\"commentType\":\"PUBLIC\"}"))
                .andExpect(status().isOk());

        // 4. Agent B posts INTERNAL note -> must NOT generate reply notification
        long beforeInternal = notificationRepository.countByUser_UserId(agentB.getUserId());
        mockMvc.perform(post("/api/comments")
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":" + t.getTicketId() + ",\"comment\":\"PRIVATE_INTERNAL_NOTE_P9\",\"commentType\":\"INTERNAL\"}"))
                .andExpect(status().isOk());
        assertThat(notificationRepository.countByUser_UserId(agentB.getUserId())).isEqualTo(beforeInternal);

        // 5. Admin changes priority -> Agent B notified (PRIORITY_CHANGED)
        mockMvc.perform(put("/api/tickets/" + t.getTicketId() + "/priority")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("priority", "URGENT"))
                .andExpect(status().isOk());

        // 6. Agent B updates own status -> NO self-notification noise
        long beforeSelfStatus = notificationRepository.countByUser_UserId(agentB.getUserId());
        mockMvc.perform(put("/api/tickets/" + t.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + tokenB)
                        .param("status", "RESOLVED"))
                .andExpect(status().isOk());
        assertThat(notificationRepository.countByUser_UserId(agentB.getUserId())).isEqualTo(beforeSelfStatus);

        // 7. Customer submits feedback -> Agent B notified with rating only (no private comment text)
        mockMvc.perform(post("/api/tickets/" + t.getTicketId() + "/feedback")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"PRIVATE_FEEDBACK_TEXT_P9\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/agent")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].eventType", hasItem("TICKET_ASSIGNED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("CUSTOMER_REPLIED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("PRIORITY_CHANGED")))
                .andExpect(jsonPath("$.content[*].eventType", hasItem("FEEDBACK_SUBMITTED")))
                .andExpect(content().string(not(containsString("SECRET_CUSTOMER_BODY_P9"))))
                .andExpect(content().string(not(containsString("PRIVATE_INTERNAL_NOTE_P9"))))
                .andExpect(content().string(not(containsString("PRIVATE_FEEDBACK_TEXT_P9"))))
                .andExpect(content().string(not(containsString("secret-cust"))));
    }
}
