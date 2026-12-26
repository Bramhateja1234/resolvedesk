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
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AgentSettingsTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User agentA;
    private User agentB;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        String encoded = passwordEncoder.encode("AgentOld1!");

        agentA = new User();
        agentA.setName("P11 Agent A");
        agentA.setEmail("agenta-" + tag + "@ag-p11.test");
        agentA.setPassword(encoded);
        agentA.setRole("AGENT");
        agentA.setActive(true);
        agentA = userRepository.saveAndFlush(agentA);

        agentB = new User();
        agentB.setName("P11 Agent B");
        agentB.setEmail("agentb-" + tag + "@ag-p11.test");
        agentB.setPassword(encoded);
        agentB.setRole("AGENT");
        agentB.setActive(true);
        agentB = userRepository.saveAndFlush(agentB);
    }

    @Test
    void enforcesAuthValidationIsolationAndPasswordChangeForAgentSettings() throws Exception {
        String tokenA = jwtService.generateToken(agentA);
        String tokenB = jwtService.generateToken(agentB);

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/users/me/preferences")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/users/me/preferences")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/change-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // Agent cannot access Admin system health
        mockMvc.perform(get("/api/admin/system-health").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // Defaults returned cleanly
        mockMvc.perform(get("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("LIGHT"))
                .andExpect(jsonPath("$.language").value("en"))
                .andExpect(jsonPath("$.timezone").value("UTC"))
                .andExpect(jsonPath("$.dateFormat").value("YYYY-MM-DD"))
                .andExpect(jsonPath("$.emailNotifications").value(true));

        // Invalid preferences rejected -> 400
        mockMvc.perform(put("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"DARK\",\"language\":\"en\",\"timezone\":\"UTC\",\"dateFormat\":\"YYYY-MM-DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"LIGHT\",\"language\":\"fr\",\"timezone\":\"UTC\",\"dateFormat\":\"YYYY-MM-DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"LIGHT\",\"language\":\"en\",\"timezone\":\"Mars/Olympus\",\"dateFormat\":\"YYYY-MM-DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"LIGHT\",\"language\":\"en\",\"timezone\":\"UTC\",\"dateFormat\":\"YYYY/MM/DD\",\"emailNotifications\":true,\"inAppNotifications\":true,\"ticketAssignmentAlerts\":true,\"ticketStatusAlerts\":true,\"systemAlerts\":true}"))
                .andExpect(status().isBadRequest());

        // Valid update ignores spoofed userId/role/active and isolates Agent B
        mockMvc.perform(put("/api/users/me/preferences").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{"
                                + "\"userId\":" + agentB.getUserId() + ","
                                + "\"role\":\"ADMIN\","
                                + "\"active\":false,"
                                + "\"theme\":\"COMPACT\","
                                + "\"language\":\"en\","
                                + "\"timezone\":\"Asia/Kolkata\","
                                + "\"dateFormat\":\"DD/MM/YYYY\","
                                + "\"emailNotifications\":false,"
                                + "\"inAppNotifications\":true,"
                                + "\"ticketAssignmentAlerts\":false,"
                                + "\"ticketStatusAlerts\":true,"
                                + "\"systemAlerts\":false"
                                + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("COMPACT"))
                .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.dateFormat").value("DD/MM/YYYY"))
                .andExpect(jsonPath("$.emailNotifications").value(false))
                .andExpect(jsonPath("$.ticketAssignmentAlerts").value(false));

        // Agent B remains on defaults
        mockMvc.perform(get("/api/users/me/preferences").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.theme").value("LIGHT"))
                .andExpect(jsonPath("$.timezone").value("UTC"))
                .andExpect(jsonPath("$.emailNotifications").value(true));

        User reloadedA = userRepository.findById(agentA.getUserId()).orElseThrow();
        assertThat(reloadedA.getRole()).isEqualTo("AGENT");
        assertThat(reloadedA.isActive()).isTrue();

        // Password change validation -> 400 (NOT 401!)
        mockMvc.perform(post("/api/users/change-password").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"WrongPass1!\",\"newPassword\":\"AgentNew1!\",\"confirmPassword\":\"AgentNew1!\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/users/change-password").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"AgentOld1!\",\"newPassword\":\"weak\",\"confirmPassword\":\"weak\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/users/change-password").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"AgentOld1!\",\"newPassword\":\"AgentNew1!\",\"confirmPassword\":\"Mismatch1!\"}"))
                .andExpect(status().isBadRequest());

        // Valid password change updates BCrypt hash and never leaks secrets
        mockMvc.perform(post("/api/users/change-password").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"AgentOld1!\",\"newPassword\":\"AgentNew1!\",\"confirmPassword\":\"AgentNew1!\"}"))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("AgentNew1!"))))
                .andExpect(content().string(not(containsString("AgentOld1!"))));

        User afterPwd = userRepository.findById(agentA.getUserId()).orElseThrow();
        assertThat(passwordEncoder.matches("AgentNew1!", afterPwd.getPassword())).isTrue();
    }
}
