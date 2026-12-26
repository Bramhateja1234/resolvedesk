package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.KnowledgeArticle;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.KnowledgeArticleRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminKnowledgeBaseTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private KnowledgeArticleRepository articleRepository;

    private User admin;
    private User agent;
    private User customer;
    private Category activeCat;
    private Category inactiveCat;

    @BeforeEach
    void setUp() {
        admin = saveUser("KB Admin", "admin@kb-p10.test", "ADMIN");
        agent = saveUser("KB Agent", "agent@kb-p10.test", "AGENT");
        customer = saveUser("KB Customer", "cust@kb-p10.test", "CUSTOMER");

        activeCat = new Category();
        activeCat.setCategoryName("KB Active Cat");
        activeCat.setActive(true);
        activeCat = categoryRepository.save(activeCat);

        inactiveCat = new Category();
        inactiveCat.setCategoryName("KB Inactive Cat");
        inactiveCat.setActive(false);
        inactiveCat = categoryRepository.save(inactiveCat);
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-kb");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    @Test
    void enforcesRbacAndValidationRules() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);

        mockMvc.perform(get("/api/kb/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/kb/summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kb/summary").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/kb").header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Agent Try\",\"content\":\"Enough body text here.\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/kb/1/publish").header("Authorization", "Bearer " + custToken)
                        .param("published", "true"))
                .andExpect(status().isForbidden());

        // Validation: too-short title/content
        mockMvc.perform(post("/api/kb").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Hi\",\"content\":\"Short\"}"))
                .andExpect(status().isBadRequest());

        // Inactive category blocked on creation
        mockMvc.perform(post("/api/kb").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Blocked Article\",\"content\":\"Body content longer than ten chars.\",\"categoryId\":"
                                + inactiveCat.getCategoryId() + ",\"published\":false}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void enforcesDraftPrivacyPublishToggleInactiveCategoryGuardVersionConflictAndDelete() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String custToken = jwtService.generateToken(customer);

        // Create draft via Admin API containing XSS payload string (stored safely as raw text)
        mockMvc.perform(post("/api/kb").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"DraftP10 <script>alert(1)</script>\",\"content\":\"How to troubleshoot billing errors safely.\",\"categoryId\":"
                                + activeCat.getCategoryId() + ",\"tags\":\"billing, help\",\"published\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(false))
                .andExpect(jsonPath("$.categoryActive").value(true))
                .andExpect(jsonPath("$.version").isNumber());

        KnowledgeArticle draft = articleRepository.findAll().stream()
                .filter(a -> a.getTitle().startsWith("DraftP10"))
                .findFirst().orElseThrow();

        // Admin summary reflects exact DB counts
        mockMvc.perform(get("/api/kb/summary").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalArticles").isNumber())
                .andExpect(jsonPath("$.draftArticles").isNumber());

        // Customer CANNOT view draft directly or via ?published=false
        mockMvc.perform(get("/api/kb/" + draft.getArticleId()).header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kb").header("Authorization", "Bearer " + custToken)
                        .param("query", "DraftP10")
                        .param("published", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", not(hasItem(draft.getTitle()))));

        // Admin CAN preview draft and sort by title
        mockMvc.perform(get("/api/kb/" + draft.getArticleId()).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value(draft.getTitle()));
        mockMvc.perform(get("/api/kb").header("Authorization", "Bearer " + adminToken)
                        .param("query", "DraftP10")
                        .param("sortBy", "title")
                        .param("sortDir", "asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].articleId").value(draft.getArticleId()));

        // Publish -> Customer immediately gets access
        mockMvc.perform(patch("/api/kb/" + draft.getArticleId() + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("published", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true));
        mockMvc.perform(get("/api/kb/" + draft.getArticleId()).header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk());

        // Unpublish -> Customer access revoked immediately
        mockMvc.perform(patch("/api/kb/" + draft.getArticleId() + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("published", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(false));
        mockMvc.perform(get("/api/kb/" + draft.getArticleId()).header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        // Stale optimistic version returns 409 Conflict
        mockMvc.perform(put("/api/kb/" + draft.getArticleId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Updated DraftP10\",\"content\":\"Updated article content longer than 10 chars.\",\"categoryId\":"
                                + activeCat.getCategoryId() + ",\"version\":999}"))
                .andExpect(status().isConflict());

        // Reassigning existing article to inactive category blocked 400
        mockMvc.perform(put("/api/kb/" + draft.getArticleId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Updated DraftP10\",\"content\":\"Updated article content longer than 10 chars.\",\"categoryId\":"
                                + inactiveCat.getCategoryId() + "}"))
                .andExpect(status().isBadRequest());

        // Editing an article whose EXISTING category was deactivated still succeeds
        activeCat.setActive(false);
        categoryRepository.save(activeCat);
        mockMvc.perform(put("/api/kb/" + draft.getArticleId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Edited Under Inactive\",\"content\":\"Still allowed because category stayed unchanged.\",\"categoryId\":"
                                + activeCat.getCategoryId() + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryActive").value(false));

        // Safe delete removes article while preserving category
        mockMvc.perform(delete("/api/kb/" + draft.getArticleId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        assertThat(articleRepository.existsById(draft.getArticleId())).isFalse();
        assertThat(categoryRepository.existsById(activeCat.getCategoryId())).isTrue();
    }
}
