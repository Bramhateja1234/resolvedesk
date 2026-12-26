package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.mail.host=smtp.mock.local",
        "app.rate-limit.reset-max-requests=5",
        "app.rate-limit.auth-max-requests=40"
})
class Module4ProductionReadinessTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private TicketAssignmentRepository assignmentRepository;

    @Autowired
    private TicketCommentRepository commentRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private JavaMailSenderImpl mailSender;

    @BeforeEach
    void setUp() {
        commentRepository.deleteAll();
        assignmentRepository.deleteAll();
        ticketRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void initialAdminBootstrapIsOneTimeTokenProtectedAndCannotEscalateExistingUser() throws Exception {
        mockMvc.perform(get("/api/bootstrap/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bootstrapAvailable").value(true));

        // Existing customer cannot be escalated via bootstrap
        User existingCustomer = new User();
        existingCustomer.setName("Existing Customer");
        existingCustomer.setEmail("existing@corp.test");
        existingCustomer.setPassword(passwordEncoder.encode("Pass1234!"));
        existingCustomer.setRole("CUSTOMER");
        existingCustomer.setActive(true);
        userRepository.save(existingCustomer);

        // Wrong token rejected
        mockMvc.perform(post("/api/bootstrap/admin")
                        .header("X-Bootstrap-Token", "wrong-token-value")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Root Admin",
                                "email", "admin@corp.test",
                                "password", "AdminPass123!"
                        ))))
                .andExpect(status().isUnauthorized());

        // Escalating existing customer fails with 409 Conflict
        mockMvc.perform(post("/api/bootstrap/admin")
                        .header("X-Bootstrap-Token", "test-bootstrap-token-with-at-least-32-chars")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Existing Customer",
                                "email", "existing@corp.test",
                                "password", "AdminPass123!"
                        ))))
                .andExpect(status().isConflict());

        // Valid bootstrap creates first ADMIN and returns JWT
        mockMvc.perform(post("/api/bootstrap/admin")
                        .header("X-Bootstrap-Token", "test-bootstrap-token-with-at-least-32-chars")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Root Admin",
                                "email", "admin@corp.test",
                                "password", "AdminPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mockMvc.perform(get("/api/bootstrap/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bootstrapAvailable").value(false));

        // Second bootstrap attempt is blocked with 409 Conflict
        mockMvc.perform(post("/api/bootstrap/admin")
                        .header("X-Bootstrap-Token", "test-bootstrap-token-with-at-least-32-chars")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Second Admin",
                                "email", "admin2@corp.test",
                                "password", "AdminPass123!"
                        ))))
                .andExpect(status().isConflict());
    }

    @Test
    void passwordResetSendsHtmlEmailStoresHashedTokenIsSingleUseAndRateLimited() throws Exception {
        User user = new User();
        user.setName("Reset User");
        user.setEmail("reset@corp.test");
        user.setPassword(passwordEncoder.encode("OldPassword123!"));
        user.setRole("CUSTOMER");
        user.setActive(true);
        userRepository.save(user);

        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        // Non-existent email returns same 200 generic response
        mockMvc.perform(post("/api/users/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"nobody@corp.test\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("If the email exists, a reset link has been sent."));

        // Existing email sends reset link email and stores SHA-256 hash in DB
        mockMvc.perform(post("/api/users/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"reset@corp.test\"}"))
                .andExpect(status().isOk());

        ArgumentCaptor<MimeMessage> mailCaptor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        String htmlContent = extractMimeText(mailCaptor.getValue());
        Matcher matcher = Pattern.compile("/reset-password/([a-f0-9]{64})").matcher(htmlContent);
        assertThat(matcher.find()).isTrue();
        String rawToken = matcher.group(1);

        User updatedUser = userRepository.findByEmail("reset@corp.test").orElseThrow();
        String expectedHash = HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        assertThat(updatedUser.getResetToken()).isEqualTo(expectedHash);
        assertThat(updatedUser.getResetToken()).isNotEqualTo(rawToken);

        // Reset password succeeds once and invalidates token
        mockMvc.perform(post("/api/users/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawToken,
                                "password", "NewPassword123!"
                        ))))
                .andExpect(status().isOk());

        // Single-use: second attempt with same token fails
        mockMvc.perform(post("/api/users/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawToken,
                                "password", "AnotherPass123!"
                        ))))
                .andExpect(status().isBadRequest());

        // Login works with new password
        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "reset@corp.test",
                                "password", "NewPassword123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Mail provider failure is handled gracefully and 5th reset call trips rate limit (429)
        doThrow(new MailSendException("SMTP down")).when(mailSender).send(any(MimeMessage.class));
        mockMvc.perform(post("/api/users/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"reset@corp.test\"}"))
                .andExpect(status().isOk());

        // 5th call in window (2 forgot + 2 reset + 1 forgot = 5 > limit 4) -> 429 Too Many Requests
        mockMvc.perform(post("/api/users/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"reset@corp.test\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void actuatorHealthCorrelationIdAndOpenApiPermissionsWork() throws Exception {
        mockMvc.perform(get("/actuator/health")
                        .header("X-Correlation-ID", "trace-check-001"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Correlation-ID", "trace-check-001"))
                .andExpect(jsonPath("$.status").value("UP"));

        // Non-health actuator endpoints require ADMIN
        mockMvc.perform(get("/actuator/metrics"))
                .andExpect(status().isUnauthorized());

        MvcResult adminRes = mockMvc.perform(post("/api/bootstrap/admin")
                        .header("X-Bootstrap-Token", "test-bootstrap-token-with-at-least-32-chars")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Obs Admin",
                                "email", "obs@corp.test",
                                "password", "AdminPass123!"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = objectMapper.readTree(adminRes.getResponse().getContentAsString())
                .get("token").asString();

        mockMvc.perform(get("/actuator/metrics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth").exists());
    }

    private String extractMimeText(MimeMessage message) throws Exception {
        Object content = message.getContent();
        if (content instanceof String str) {
            return str;
        }
        jakarta.mail.Multipart multipart = (jakarta.mail.Multipart) content;
        for (int i = 0; i < multipart.getCount(); i++) {
            Object bodyPartContent = multipart.getBodyPart(i).getContent();
            if (bodyPartContent instanceof String s) {
                return s;
            }
            if (bodyPartContent instanceof jakarta.mail.Multipart nested) {
                for (int j = 0; j < nested.getCount(); j++) {
                    Object nestedContent = nested.getBodyPart(j).getContent();
                    if (nestedContent instanceof String ns) {
                        return ns;
                    }
                }
            }
        }
        return "";
    }
}
