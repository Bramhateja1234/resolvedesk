package com.vcube.customer_support;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vcube.customer_support.entity.AuditLog;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.service.UserService;
import com.vcube.customer_support.service.impl.AuditLogWriter;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminAuditLogsTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;
    @Autowired
    private UserService userService;
    @Autowired
    private AuditLogWriter auditLogWriter;

    private User ensureUser(String name, String email, String role, String rawPassword) {
        return userRepository.findByEmail(email).orElseGet(() -> {
            User u = new User();
            u.setName(name);
            u.setEmail(email);
            u.setPassword(passwordEncoder.encode(rawPassword));
            u.setRole(role);
            u.setActive(true);
            return userRepository.save(u);
        });
    }

    @Test
    void enforcesRbacImmutabilityAndParameterValidation() throws Exception {
        User admin = ensureUser("Audit Admin", "admin@audit-p8.test", "ADMIN", "AdminPass!1");
        User agent = ensureUser("Audit Agent", "agent@audit-p8.test", "AGENT", "AgentPass!1");
        User customer = ensureUser("Audit Customer", "cust@audit-p8.test", "CUSTOMER", "CustPass!1");

        String adminToken = jwtService.generateToken(admin);
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/audit-logs/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/audit-logs/paged")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/audit-logs/export")).andExpect(status().isUnauthorized());

        // CUSTOMER / AGENT -> 403 (and records ACCESS_DENIED independently)
        mockMvc.perform(get("/api/audit-logs/summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/audit-logs/paged").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/audit-logs/export").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        // Immutability: non-GET mutations denied even for ADMIN
        mockMvc.perform(post("/api/audit-logs").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/audit-logs/1").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/audit-logs/1").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/audit-logs/1").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Invalid filter params -> 400
        LocalDate today = LocalDate.now();
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("actionType", "FAKE_ACTION"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("resourceType", "FAKE_RESOURCE"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("actorRole", "SUPERUSER"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("outcome", "MAYBE"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("sortDir", "random"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.toString())
                        .param("toDate", today.minusDays(2).toString()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today.minusDays(400).toString())
                        .param("toDate", today.toString()))
                .andExpect(status().isBadRequest());

        // Confirm ACCESS_DENIED security event was persisted independently
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("actionType", "ACCESS_DENIED")
                        .param("outcome", "FAILURE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].actionType", hasItem("ACCESS_DENIED")));
    }

    @Test
    void recordsAuthBusinessChangesFormulaSafeCsvAndHandlesWriterFailuresSafely() throws Exception {
        User admin = ensureUser("Audit Ops Admin", "ops@audit-p8.test", "ADMIN", "OpsPass!123");
        User target = ensureUser("=CMD|' /C calc'!A0", "target@audit-p8.test", "CUSTOMER", "TargetPass!1");
        String adminToken = jwtService.generateToken(admin);

        // Failed login throws BadCredentialsException YET persists LOGIN_FAILED via REQUIRES_NEW
        assertThatThrownBy(() -> userService.login("target@audit-p8.test", "WrongPass"))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> userService.login("nobody-xyz@audit-p8.test", "WrongPass"))
                .isInstanceOf(BadCredentialsException.class);

        // Successful login persists LOGIN_SUCCESS without password/JWT
        userService.login("target@audit-p8.test", "TargetPass!1");

        // Ensure a category exists for ticket creation smoke check
        if (categoryRepository.count() == 0) {
            Category c = new Category();
            c.setCategoryName("Audit General");
            c.setDescription("General");
            categoryRepository.save(c);
        }

        // Admin changes target role CUSTOMER -> AGENT via HTTP so JWT principal is set
        mockMvc.perform(put("/api/users/" + target.getUserId() + "/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"AGENT\"}"))
                .andExpect(status().isOk());

        // Admin deactivates target
        mockMvc.perform(patch("/api/users/" + target.getUserId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());

        String today = LocalDate.now().toString();
        mockMvc.perform(get("/api/audit-logs/summary")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEvents").isNumber())
                .andExpect(jsonPath("$.successfulEvents").isNumber())
                .andExpect(jsonPath("$.failedEvents").isNumber())
                .andExpect(jsonPath("$.uniqueActors").isNumber());

        // Verify before/after values captured for USER_ROLE_CHANGED and zero secrets leaked
        mockMvc.perform(get("/api/audit-logs/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("actionType", "USER_ROLE_CHANGED")
                        .param("fromDate", today)
                        .param("toDate", today)
                        .param("search", String.valueOf(target.getUserId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].oldValue").value("CUSTOMER"))
                .andExpect(jsonPath("$.content[0].newValue").value("AGENT"))
                .andExpect(content().string(not(containsString("TargetPass!1"))))
                .andExpect(content().string(not(containsString("nobody-xyz@audit-p8.test"))));

        // Verify CSV export escapes formula chars, excludes secrets, and records AUDIT_EXPORTED
        MvcResult csvRes = mockMvc.perform(get("/api/audit-logs/export")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("fromDate", today)
                        .param("toDate", today))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("resolvedesk-audit-logs.csv")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn();

        assertThat(csvRes.getResponse().getContentAsString())
                .contains("Audit ID,Timestamp,Actor ID,Actor Name")
                .contains("'=CMD|' /C calc'!A0")
                .doesNotContain("TargetPass!1")
                .doesNotContain("WrongPass");

        assertThat(auditLogRepository.findAll().stream()
                .anyMatch(a -> "AUDIT_EXPORTED".equals(a.getActionType()))).isTrue();

        // Confirm analytics, users, and tickets CSV exports also emit REPORT_EXPORTED audit events
        mockMvc.perform(get("/api/dashboard/admin-analytics/export")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/users/export")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/tickets/export")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        assertThat(auditLogRepository.findAll().stream()
                .filter(a -> "REPORT_EXPORTED".equals(a.getActionType()))
                .map(AuditLog::getResourceId))
                .contains("ANALYTICS", "USERS_EXPORT", "TICKETS_EXPORT");

        // Confirm service-layer AccessDeniedException is captured as ACCESS_DENIED via GlobalExceptionHandler
        User activeCust = ensureUser("Audit Active Cust", "active-cust@audit-p8.test", "CUSTOMER", "ActivePass!1");
        String custToken = jwtService.generateToken(activeCust);
        mockMvc.perform(get("/api/tickets/user/" + admin.getUserId())
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        assertThat(auditLogRepository.findAll().stream()
                .anyMatch(a -> "ACCESS_DENIED".equals(a.getActionType())
                        && ("/api/tickets/user/" + admin.getUserId()).equals(a.getResourceId()))).isTrue();

        // Confirm AuditLogWriter swallows invalid entity persistence errors instead of throwing
        AuditLog invalid = new AuditLog();
        invalid.setActionType("LOGIN_FAILED");
        // Missing required NOT NULL fields -> DB constraint error swallowed safely
        auditLogWriter.writeIndependent(invalid);
    }
}
