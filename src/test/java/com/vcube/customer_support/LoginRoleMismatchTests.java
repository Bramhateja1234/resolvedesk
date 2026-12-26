package com.vcube.customer_support;

import static org.hamcrest.Matchers.containsString;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LoginRoleMismatchTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User customer;
    private User agent;
    private User admin;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        String encoded = passwordEncoder.encode("SecretPass1!");

        customer = saveUser("Cust", "cust-" + tag + "@role-login.test", encoded, "CUSTOMER");
        agent = saveUser("Agent", "agent-" + tag + "@role-login.test", encoded, "AGENT");
        admin = saveUser("Admin", "admin-" + tag + "@role-login.test", encoded, "ADMIN");
    }

    private User saveUser(String name, String email, String encoded, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword(encoded);
        u.setRole(role);
        u.setActive(true);
        return userRepository.saveAndFlush(u);
    }

    @Test
    void enforcesExpectedWorkspaceRoleWithoutLeakingRoleOrBypassingAuth() throws Exception {
        // Matching roles succeed and issue JWT with trusted DB role
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + customer.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"CUSTOMER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + agent.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"AGENT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("AGENT"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Mismatched roles are rejected with 403 and NEVER issue a token
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + customer.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"ADMIN\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.message", containsString("Admin workspace")));

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + agent.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"CUSTOMER\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.token").doesNotExist());

        // Wrong password returns 401 (does NOT leak account role)
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + customer.getEmail() + "\",\"password\":\"WrongPass1!\",\"expectedRole\":\"ADMIN\"}"))
                .andExpect(status().isUnauthorized());

        // Invalid expectedRole returns 400
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + customer.getEmail() + "\",\"password\":\"SecretPass1!\",\"expectedRole\":\"SUPERUSER\"}"))
                .andExpect(status().isBadRequest());

        // Omitting expectedRole keeps backward compatibility
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + customer.getEmail() + "\",\"password\":\"SecretPass1!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("CUSTOMER"));
    }
}
