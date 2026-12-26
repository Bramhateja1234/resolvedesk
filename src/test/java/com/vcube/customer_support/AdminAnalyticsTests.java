package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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

@SpringBootTest
@AutoConfigureMockMvc
class AdminAnalyticsTests {

    @Autowired
    private MockMvc mockMvc;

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
    private User agentIdle;
    private User customerAlice;
    private Category billing;
    private Category technical;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        admin = saveUser("Root Admin", "admin@an.test", "ADMIN");
        agentMaya = saveUser("Maya Lin", "maya@an.test", "AGENT");
        agentIdle = saveUser("Idle Agent", "idle@an.test", "AGENT");
        customerAlice = saveUser("Alice Carter", "alice@an.test", "CUSTOMER");

        billing = saveCategory("Billing");
        technical = saveCategory("Technical");
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode("Pass1234!"));
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private Category saveCategory(String name) {
        Category c = new Category();
        c.setCategoryName(name);
        c.setDescription(name);
        return categoryRepository.save(c);
    }

    @Test
    void enforcesAdminOnlyAuthorizationAndDateRangeValidation() throws Exception {
        String custToken = jwtService.generateToken(customerAlice);
        String agentToken = jwtService.generateToken(agentMaya);
        String adminToken = jwtService.generateToken(admin);

        for (String path : new String[]{"/api/dashboard/admin-analytics", "/api/dashboard/admin-analytics/export"}) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(path).header("Authorization", "Bearer " + custToken)).andExpect(status().isForbidden());
            mockMvc.perform(get(path).header("Authorization", "Bearer " + agentToken)).andExpect(status().isForbidden());
        }

        // Invalid range: fromDate > toDate
        mockMvc.perform(get("/api/dashboard/admin-analytics")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", "2026-12-20")
                        .param("toDate", "2026-12-10"))
                .andExpect(status().isBadRequest());

        // Range > 366 days rejected
        mockMvc.perform(get("/api/dashboard/admin-analytics")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", "2024-01-01")
                        .param("toDate", "2026-12-20"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aggregatesExactMetricsDistributionsAgentPerformanceCsatAndCsvExport() throws Exception {
        Ticket t1 = new Ticket();
        t1.setCustomer(customerAlice);
        t1.setCategory(billing);
        t1.setAssignedAgent(agentMaya);
        t1.setSubject("Billing error");
        t1.setDescription("Double billed");
        t1.setPriority("HIGH");
        t1.setStatus("RESOLVED");
        t1.setFeedbackRating(5);
        t1 = ticketRepository.save(t1);
        t1.setResolvedAt(t1.getCreatedAt().plusMinutes(90));
        ticketRepository.save(t1);

        Ticket t2 = new Ticket();
        t2.setCustomer(customerAlice);
        t2.setCategory(technical);
        t2.setAssignedAgent(agentMaya);
        t2.setSubject("Login timeout");
        t2.setDescription("Slow auth");
        t2.setPriority("URGENT");
        t2.setStatus("OPEN");
        t2.setFeedbackRating(3);
        ticketRepository.save(t2);

        String adminToken = jwtService.generateToken(admin);
        LocalDate today = LocalDate.now();
        String from = today.minusDays(6).toString();
        String to = today.toString();

        mockMvc.perform(get("/api/dashboard/admin-analytics")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", from)
                        .param("toDate", to))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rangeDays").value(7))
                .andExpect(jsonPath("$.kpi.totalTickets").value(2))
                .andExpect(jsonPath("$.kpi.resolvedTickets").value(1))
                .andExpect(jsonPath("$.kpi.openTickets").value(1))
                .andExpect(jsonPath("$.kpi.resolutionRatePercent").value(50.0))
                .andExpect(jsonPath("$.kpi.avgResolutionHours").value(1.5))
                .andExpect(jsonPath("$.kpi.avgCustomerRating").value(4.0))
                .andExpect(jsonPath("$.kpi.totalRatings").value(2))
                .andExpect(jsonPath("$.trend.length()").value(7))
                .andExpect(jsonPath("$.statusDistribution[?(@.label == 'OPEN')].count").value(1))
                .andExpect(jsonPath("$.priorityDistribution[?(@.label == 'URGENT')].count").value(1))
                .andExpect(jsonPath("$.categoryDistribution[?(@.label == 'Billing')].count").value(1))
                .andExpect(jsonPath("$.agentPerformance[?(@.agentEmail == 'maya@an.test')].resolutionRatePercent").value(50.0))
                .andExpect(jsonPath("$.agentPerformance[?(@.agentEmail == 'maya@an.test')].avgResolutionHours").value(1.5))
                .andExpect(jsonPath("$.agentPerformance[?(@.agentEmail == 'idle@an.test')].resolutionRatePercent").value(org.hamcrest.Matchers.contains(nullValue())))
                .andExpect(jsonPath("$.agentPerformance[?(@.agentEmail == 'idle@an.test')].avgResolutionHours").value(org.hamcrest.Matchers.contains(nullValue())))
                .andExpect(jsonPath("$.satisfaction.totalResponses").value(2));

        // Verify empty date range returns honest null rates/averages instead of fake zeroes
        String pastFrom = today.minusDays(60).toString();
        String pastTo = today.minusDays(50).toString();
        mockMvc.perform(get("/api/dashboard/admin-analytics")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", pastFrom)
                        .param("toDate", pastTo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kpi.totalTickets").value(0))
                .andExpect(jsonPath("$.kpi.resolutionRatePercent").value(nullValue()))
                .andExpect(jsonPath("$.kpi.avgResolutionHours").value(nullValue()))
                .andExpect(jsonPath("$.kpi.avgCustomerRating").value(nullValue()));

        // Verify CSV export
        MvcResult csvRes = mockMvc.perform(get("/api/dashboard/admin-analytics/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", from)
                        .param("toDate", to))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-analytics.csv")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andReturn();
        assertThat(csvRes.getResponse().getContentAsString())
                .contains("Section,Label,Metric,Value")
                .contains("Total Tickets (Created)")
                .contains("Maya Lin");
    }
}
