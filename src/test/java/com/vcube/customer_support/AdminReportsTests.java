package com.vcube.customer_support;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
class AdminReportsTests {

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
    private User agent;
    private User customer;
    private Category billing;

    @BeforeEach
    void setUp() {
        admin = saveUser("Report Admin", "admin@rep.test", "ADMIN", true);
        agent = saveUser("Maya Lin", "maya@rep.test", "AGENT", true);
        customer = saveUser("Cust Rep", "cust@rep.test", "CUSTOMER", true);

        billing = new Category();
        billing.setCategoryName("Reports Billing");
        billing.setDescription("Billing issues");
        billing = categoryRepository.save(billing);
    }

    private User saveUser(String name, String email, String role, boolean active) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("hashed-secret-value");
        u.setRole(role);
        u.setActive(active);
        return userRepository.save(u);
    }

    @Test
    void enforcesAdminOnlyAccessAndValidatesParameters() throws Exception {
        String custToken = jwtService.generateToken(customer);
        String agentToken = jwtService.generateToken(agent);
        String adminToken = jwtService.generateToken(admin);

        mockMvc.perform(get("/api/dashboard/admin-reports"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/dashboard/admin-reports/export"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/dashboard/admin-reports")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/admin-reports")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/admin-reports/export")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("format", "csv"))
                .andExpect(status().isForbidden());

        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/dashboard/admin-reports")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("reportType", "UNKNOWN_TYPE"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/dashboard/admin-reports/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("reportType", "TICKET_SUMMARY")
                        .param("format", "xlsx"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/dashboard/admin-reports")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.toString())
                        .param("toDate", today.minusDays(2).toString()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/dashboard/admin-reports")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.minusDays(400).toString())
                        .param("toDate", today.toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void generatesAllSevenReportsAndSafeCsvJsonExports() throws Exception {
        LocalDateTime now = LocalDateTime.now();

        Ticket t1 = new Ticket();
        t1.setSubject("=CMD|' /C calc'!A0, \"Quoted\"\nLine2");
        t1.setDescription("Billing inquiry");
        t1.setCustomer(customer);
        t1.setCategory(billing);
        t1.setAssignedAgent(agent);
        t1.setPriority("URGENT");
        t1.setStatus("RESOLVED");
        t1.setResolvedAt(now);
        t1.setFeedbackRating(5);
        t1.setFeedbackComment("Private comment text should not leak");
        t1 = ticketRepository.save(t1);
        t1.setResolvedAt(t1.getCreatedAt().plusHours(2));
        ticketRepository.save(t1);

        TicketComment secretNote = new TicketComment();
        secretNote.setTicket(t1);
        secretNote.setUser(agent);
        secretNote.setCommentType("INTERNAL");
        secretNote.setComment("TOP_SECRET_INTERNAL_NOTE");
        commentRepository.save(secretNote);

        TicketAssignment ta = new TicketAssignment();
        ta.setTicket(t1);
        ta.setAgent(agent);
        ta.setAssignedBy(admin);
        ta.setAssignmentStatus("REASSIGNED");
        assignmentRepository.save(ta);

        String adminToken = jwtService.generateToken(admin);
        LocalDate today = LocalDate.now();
        String from = today.minusDays(6).toString();
        String to = today.toString();

        for (String type : new String[]{
                "TICKET_SUMMARY",
                "TICKET_STATUS",
                "TICKET_PRIORITY",
                "CATEGORY",
                "AGENT_PERFORMANCE",
                "ASSIGNMENT",
                "CUSTOMER_SATISFACTION"
        }) {
            mockMvc.perform(get("/api/dashboard/admin-reports")
                            .header("Authorization", "Bearer " + adminToken)
                            .param("reportType", type)
                            .param("fromDate", from)
                            .param("toDate", to))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.reportType").value(type))
                    .andExpect(jsonPath("$.rangeDays").value(7))
                    .andExpect(jsonPath("$.calculationDefinition").isNotEmpty());
        }

        // Verify Assignment CSV export escapes quotes/commas/newlines and neutralizes formula injection
        MvcResult csvRes = mockMvc.perform(get("/api/dashboard/admin-reports/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("reportType", "ASSIGNMENT")
                        .param("format", "csv")
                        .param("fromDate", from)
                        .param("toDate", to))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-assignment-")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn();

        String csvBody = csvRes.getResponse().getContentAsString();
        assertThat(csvBody)
                .contains("\"'=CMD|' /C calc'!A0, \"\"Quoted\"\"\nLine2\"")
                .doesNotContain("TOP_SECRET_INTERNAL_NOTE")
                .doesNotContain("hashed-secret-value")
                .doesNotContain("cust@rep.test");

        // Verify Agent Performance JSON export excludes secrets, internal notes, and emails
        MvcResult jsonRes = mockMvc.perform(get("/api/dashboard/admin-reports/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("reportType", "AGENT_PERFORMANCE")
                        .param("format", "json")
                        .param("fromDate", from)
                        .param("toDate", to))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-agent-performance-")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().contentTypeCompatibleWith("application/json"))
                .andExpect(jsonPath("$.rows[?(@.agentId == " + agent.getUserId() + ")].assignedCount").value(org.hamcrest.Matchers.contains(1)))
                .andExpect(jsonPath("$.rows[?(@.agentId == " + agent.getUserId() + ")].email").isEmpty())
                .andExpect(content().string(not(containsString("hashed-secret-value"))))
                .andExpect(content().string(not(containsString("TOP_SECRET_INTERNAL_NOTE"))))
                .andExpect(content().string(not(containsString("cust@rep.test"))))
                .andExpect(content().string(not(containsString("maya@rep.test"))))
                .andReturn();

        assertThat(jsonRes.getResponse().getContentAsString())
                .contains("\"reportType\":\"AGENT_PERFORMANCE\"")
                .doesNotContain("Private comment text should not leak");
    }
}
