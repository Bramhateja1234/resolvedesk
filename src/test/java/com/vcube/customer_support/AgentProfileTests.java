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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
class AgentProfileTests {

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
    private String originalHash;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        originalHash = passwordEncoder.encode("AgentPass1!");

        agentA = new User();
        agentA.setName("Maya Lin");
        agentA.setEmail("maya-" + tag + "@ag-p10.test");
        agentA.setPassword(originalHash);
        agentA.setPhone("+1 555 0101");
        agentA.setRole("AGENT");
        agentA.setActive(true);
        agentA.setResetToken("super-secret-reset-hash");
        agentA = userRepository.saveAndFlush(agentA);

        agentB = new User();
        agentB.setName("Other Agent");
        agentB.setEmail("other-" + tag + "@ag-p10.test");
        agentB.setPassword(originalHash);
        agentB.setPhone("+1 555 0202");
        agentB.setRole("AGENT");
        agentB.setActive(true);
        agentB = userRepository.saveAndFlush(agentB);
    }

    @Test
    void enforcesAuthSanitizedResponseValidationAndAntiEscalationForAgentProfile() throws Exception {
        String tokenA = jwtService.generateToken(agentA);

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/security-info")).andExpect(status().isUnauthorized());

        // GET /api/users/me returns sanitized profile without password hash, reset token, or JWT
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(agentA.getUserId()))
                .andExpect(jsonPath("$.name").value("Maya Lin"))
                .andExpect(jsonPath("$.email").value(agentA.getEmail()))
                .andExpect(jsonPath("$.phone").value("+1 555 0101"))
                .andExpect(jsonPath("$.role").value("AGENT"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.resetToken").doesNotExist())
                .andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(content().string(not(containsString("super-secret-reset-hash"))))
                .andExpect(content().string(not(containsString(originalHash))));

        // Security info accurately reports unsupported photo upload & email change
        mockMvc.perform(get("/api/users/me/security-info").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profilePhotoSupported").value(false))
                .andExpect(jsonPath("$.emailChangeSupported").value(false));

        // Validation errors -> 400
        mockMvc.perform(put("/api/users/me").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"A\",\"phone\":\"+1 555 0199\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Maya Lin\",\"phone\":\"invalid-phone\"}"))
                .andExpect(status().isBadRequest());

        // Attempt mass-assignment / horizontal privilege escalation / role escalation / status change / email hijack
        mockMvc.perform(put("/api/users/me").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{"
                                + "\"userId\":" + agentB.getUserId() + ","
                                + "\"name\":\"  Maya Lin Updated  \","
                                + "\"phone\":\"  +1 555 0999  \","
                                + "\"email\":\"hijacked@evil.test\","
                                + "\"role\":\"ADMIN\","
                                + "\"active\":false,"
                                + "\"password\":\"HackedPass1!\""
                                + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(agentA.getUserId()))
                .andExpect(jsonPath("$.name").value("Maya Lin Updated"))
                .andExpect(jsonPath("$.phone").value("+1 555 0999"))
                .andExpect(jsonPath("$.email").value(agentA.getEmail()))
                .andExpect(jsonPath("$.role").value("AGENT"))
                .andExpect(jsonPath("$.active").value(true));

        User reloadedA = userRepository.findById(agentA.getUserId()).orElseThrow();
        User reloadedB = userRepository.findById(agentB.getUserId()).orElseThrow();
        assertThat(reloadedA.getRole()).isEqualTo("AGENT");
        assertThat(reloadedA.isActive()).isTrue();
        assertThat(reloadedA.getEmail()).isEqualTo(agentA.getEmail());
        assertThat(reloadedA.getPassword()).isEqualTo(originalHash);
        assertThat(reloadedB.getName()).isEqualTo("Other Agent");

        // Clearing optional phone succeeds cleanly
        mockMvc.perform(put("/api/users/me").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Maya Lin Updated\",\"phone\":\"\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").doesNotExist());

        // Agent cannot access admin user endpoints for another agent
        mockMvc.perform(get("/api/users/" + agentB.getUserId()).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/users/" + agentB.getUserId() + "/status").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/users/" + agentA.getUserId() + "/role").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isForbidden());
    }
}
