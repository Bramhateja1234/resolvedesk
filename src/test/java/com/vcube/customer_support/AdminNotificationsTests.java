package com.vcube.customer_support;

import java.time.LocalDate;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminNotificationsTests {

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

    private User admin;
    private User agent;
    private User customer;
    private Notification customerNotif;
    private Notification adminNotif;

    @BeforeEach
    void setUp() {
        admin = saveUser("Notif Admin", "admin@notif-p7.test", "ADMIN");
        agent = saveUser("Notif Agent", "agent@notif-p7.test", "AGENT");
        customer = saveUser("Notif Customer", "cust@notif-p7.test", "CUSTOMER");

        Category cat = new Category();
        cat.setCategoryName("Notifications Audit Cat");
        cat.setDescription("Isolated test category");
        cat = categoryRepository.save(cat);

        Ticket t = new Ticket();
        t.setSubject("Billing login timeout");
        t.setDescription("Issue description");
        t.setCustomer(customer);
        t.setCategory(cat);
        t.setAssignedAgent(agent);
        t.setPriority("HIGH");
        t.setStatus("OPEN");
        t = ticketRepository.save(t);

        customerNotif = new Notification();
        customerNotif.setUser(customer);
        customerNotif.setTicket(t);
        customerNotif.setEventType("TICKET_CREATED");
        customerNotif.setTitle("UniqueAlpha Ticket Created");
        customerNotif.setMessage("Your billing timeout ticket has been logged.");
        customerNotif.setRead(false);
        customerNotif = notificationRepository.save(customerNotif);

        adminNotif = new Notification();
        adminNotif.setUser(admin);
        adminNotif.setTicket(t);
        adminNotif.setEventType("FEEDBACK_SUBMITTED");
        adminNotif.setTitle("UniqueBeta Admin Copy");
        adminNotif.setMessage("Personal admin unread update.");
        adminNotif.setRead(false);
        adminNotif = notificationRepository.save(adminNotif);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-notif");
        u.setPhone("555-0199");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    @Test
    void enforcesRbacParameterValidationAndCrossUserOwnership() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/notifications/admin/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/notifications/admin/paged")).andExpect(status().isUnauthorized());

        // CUSTOMER / AGENT -> 403
        mockMvc.perform(get("/api/notifications/admin/summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/notifications/admin/summary").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/notifications/admin/paged").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/notifications/admin/paged").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        // Cross-user protection: ADMIN must NOT mutate another user's notification
        mockMvc.perform(patch("/api/notifications/" + customerNotif.getNotificationId() + "/read")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/notifications/" + customerNotif.getNotificationId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Parameter validation -> 400
        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("eventType", "INVALID_EVENT"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("recipientRole", "SUPERUSER"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("sortDir", "random"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.toString())
                        .param("toDate", today.minusDays(5).toString()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.minusDays(400).toString())
                        .param("toDate", today.toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listsFiltersSortsExcludesPiiAndAllowsOnlyOwnAdminActions() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String today = LocalDate.now().toString();

        // Summary returns honest null for unsupported system notifications
        mockMvc.perform(get("/api/notifications/admin/summary")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.systemNotifications").value(nullValue()))
                .andExpect(jsonPath("$.systemNotificationsSupported").value(false))
                .andExpect(jsonPath("$.myUnreadNotifications").value(1));

        // Search + role + eventType + date filter + zero PII check
        mockMvc.perform(get("/api/notifications/admin/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "UniqueAlpha")
                        .param("read", "false")
                        .param("eventType", "TICKET_CREATED")
                        .param("recipientRole", "CUSTOMER")
                        .param("fromDate", today)
                        .param("toDate", today)
                        .param("sortDir", "asc")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", hasItem("UniqueAlpha Ticket Created")))
                .andExpect(jsonPath("$.content[0].ownedByCurrentUser").value(false))
                .andExpect(jsonPath("$.content[0].recipientRole").value("CUSTOMER"))
                .andExpect(content().string(not(containsString("cust@notif-p7.test"))))
                .andExpect(content().string(not(containsString("555-0199"))))
                .andExpect(content().string(not(containsString("secret-hash-notif"))));

        // Admin marks own notification as read -> 200 and updates myUnreadNotifications to 0
        mockMvc.perform(patch("/api/notifications/" + adminNotif.getNotificationId() + "/read")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));

        mockMvc.perform(get("/api/notifications/admin/summary")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.myUnreadNotifications").value(0));

        // Admin deletes own notification -> 200
        mockMvc.perform(delete("/api/notifications/" + adminNotif.getNotificationId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }
}
