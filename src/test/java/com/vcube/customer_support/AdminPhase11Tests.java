package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminPhase11Tests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;

    private User admin;
    private User agent;
    private User customer;

    @BeforeEach
    void setUp() {
        admin = saveUser("P11 Admin", "admin@p11.test", "ADMIN", "OldPass!123");
        agent = saveUser("P11 Agent", "agent@p11.test", "AGENT", "AgentPass!1");
        customer = saveUser("P11 Customer", "cust@p11.test", "CUSTOMER", "CustPass!1");
    }

    private User saveUser(String name, String email, String role, String rawPassword) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(passwordEncoder.encode(rawPassword));
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    @Test
    void enforcesAdminOnlySystemHealthAndSanitizesSecrets() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);

        mockMvc.perform(get("/api/admin/system-health")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/system-health").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/system-health").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/system-health").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallStatus").value("UP"))
                .andExpect(jsonPath("$.backend.status").value("UP"))
                .andExpect(jsonPath("$.backend.uptimeSeconds").isNumber())
                .andExpect(jsonPath("$.database.status").value("UP"))
                .andExpect(jsonPath("$.database.schemaVersion").value("6"))
                .andExpect(jsonPath("$.ai.status").value("NOT_CONFIGURED"))
                .andExpect(jsonPath("$.ai.fallbackActive").value(true))
                .andExpect(jsonPath("$.email.status").value("NOT_CONFIGURED"))
                .andExpect(jsonPath("$.email.smtpConfigured").value(false))
                .andExpect(content().string(not(containsString("jdbc:"))))
                .andExpect(content().string(not(containsString("test-only-signing-key"))))
                .andExpect(content().string(not(containsString("password"))));
    }

    @Test
    void supportsSecureAdminPasswordChangeAndPreventsLeakageOrWeakPasswords() throws Exception {
        String adminToken = jwtService.generateToken(admin);

        mockMvc.perform(post("/api/users/change-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass!123\",\"newPassword\":\"NewPass!123\",\"confirmPassword\":\"NewPass!123\"}"))
                .andExpect(status().isUnauthorized());

        // Wrong current password returns 400 (not 401, so active session is not wiped client-side)
        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"WrongPass!1\",\"newPassword\":\"NewPass!123\",\"confirmPassword\":\"NewPass!123\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("incorrect")));

        // Mismatch rejected
        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass!123\",\"newPassword\":\"NewPass!123\",\"confirmPassword\":\"Other!123\"}"))
                .andExpect(status().isBadRequest());

        // Weak password rejected
        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass!123\",\"newPassword\":\"lowercaseonly\",\"confirmPassword\":\"lowercaseonly\"}"))
                .andExpect(status().isBadRequest());

        // Reusing current password rejected
        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass!123\",\"newPassword\":\"OldPass!123\",\"confirmPassword\":\"OldPass!123\"}"))
                .andExpect(status().isBadRequest());

        // Valid change succeeds, encodes with BCrypt, audits without exposing passwords
        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass!123\",\"newPassword\":\"NewPass!123\",\"confirmPassword\":\"NewPass!123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Password changed successfully."));

        User reloaded = userRepository.findById(admin.getUserId()).orElseThrow();
        assertThat(passwordEncoder.matches("NewPass!123", reloaded.getPassword())).isTrue();
        assertThat(passwordEncoder.matches("OldPass!123", reloaded.getPassword())).isFalse();
        assertThat(auditLogRepository.findAll().stream()
                .anyMatch(a -> "PASSWORD_CHANGED".equals(a.getActionType())
                        && !a.getDescription().contains("NewPass!123")
                        && !a.getDescription().contains("OldPass!123"))).isTrue();

        // Profile update ignores mass-assignment fields (role/active/email)
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Updated Admin\",\"phone\":\"+1 555 0100\",\"role\":\"CUSTOMER\",\"active\":false,\"email\":\"hack@evil.test\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Updated Admin"))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.email").value("admin@p11.test"));

        // Security metadata returns honest capability flags
        mockMvc.perform(get("/api/users/me/security-info")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passwordChangeSupported").value(true))
                .andExpect(jsonPath("$.twoFactorSupported").value(false))
                .andExpect(jsonPath("$.sessionManagementSupported").value(false));
    }

    @Test
    void persistsIsolatedUserPreferencesAndValidatesInputs() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String custToken = jwtService.generateToken(customer);

        mockMvc.perform(get("/api/users/me/preferences")).andExpect(status().isUnauthorized());

        // Defaults returned before first save
        mockMvc.perform(get("/api/users/me/preferences").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("LIGHT"))
                .andExpect(jsonPath("$.timezone").value("UTC"))
                .andExpect(jsonPath("$.dateFormat").value("YYYY-MM-DD"));

        // Invalid timezone rejected
        mockMvc.perform(put("/api/users/me/preferences")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"LIGHT\",\"language\":\"en\",\"timezone\":\"Mars/Olympus\",\"dateFormat\":\"YYYY-MM-DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());

        // Invalid theme rejected
        mockMvc.perform(put("/api/users/me/preferences")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"NEON\",\"language\":\"en\",\"timezone\":\"UTC\",\"dateFormat\":\"YYYY-MM-DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());

        // Valid save persists for ADMIN without affecting CUSTOMER
        mockMvc.perform(put("/api/users/me/preferences")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"COMPACT\",\"language\":\"en\",\"timezone\":\"Asia/Kolkata\",\"dateFormat\":\"DD/MM/YYYY\",\"emailNotifications\":false,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":false,\"systemAlerts\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("COMPACT"))
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.dateFormat").value("DD/MM/YYYY"))
                .andExpect(jsonPath("$.emailNotifications").value(false));

        mockMvc.perform(get("/api/users/me/preferences").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("LIGHT"))
                .andExpect(jsonPath("$.timezone").value("UTC"))
                .andExpect(jsonPath("$.emailNotifications").value(true));
    }
}
