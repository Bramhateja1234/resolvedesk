package com.vcube.customer_support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
class AgentKnowledgeBaseTests {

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
    private Category catVpn;
    private Category catBilling;
    private KnowledgeArticle pubVpn;
    private KnowledgeArticle pubBilling;
    private KnowledgeArticle draftSecret;

    @BeforeEach
    void setUp() {
        String tag = String.valueOf(System.nanoTime());
        admin = saveUser("P7 Admin Secret", "admin-" + tag + "@ag-p7.test", "ADMIN");
        agent = saveUser("P7 Agent", "agent-" + tag + "@ag-p7.test", "AGENT");
        customer = saveUser("P7 Customer", "cust-" + tag + "@ag-p7.test", "CUSTOMER");

        catVpn = new Category();
        catVpn.setCategoryName("AgP7 VPN " + tag);
        catVpn.setActive(true);
        catVpn = categoryRepository.save(catVpn);

        catBilling = new Category();
        catBilling.setCategoryName("AgP7 Billing " + tag);
        catBilling.setActive(true);
        catBilling = categoryRepository.save(catBilling);

        pubVpn = saveArticle(
                "Alpha VPN Troubleshooting Guide",
                "# Step 1\nReset your tunnel adapter and check DNS settings. <script>alert(1)</script> https://docs.example.test/vpn",
                catVpn,
                "vpn, network, macos",
                true
        );
        pubBilling = saveArticle(
                "Beta Invoice Refund Policy",
                "Use this verified refund workflow for duplicate charges on annual subscriptions.",
                catBilling,
                "billing, refund",
                true
        );
        draftSecret = saveArticle(
                "Internal Draft Security Rollout",
                "UNPUBLISHED_DRAFT_SECRET_P7 must never leak to agent KB endpoints.",
                catVpn,
                "draft, secret",
                false
        );
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-agp7");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    private KnowledgeArticle saveArticle(
            String title, String content, Category category, String tags, boolean published) {
        KnowledgeArticle a = new KnowledgeArticle();
        a.setTitle(title);
        a.setContent(content);
        a.setCategory(category);
        a.setAuthor(admin);
        a.setTags(tags);
        a.setPublished(published);
        return articleRepository.save(a);
    }

    @Test
    void enforcesRbacDraftExclusionValidationPrivacyAndFiltering() throws Exception {
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);
        String adminToken = jwtService.generateToken(admin);

        // RBAC: 401 unauthenticated, 403 CUSTOMER, 403 ADMIN
        mockMvc.perform(get("/api/kb/agent/articles")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/kb/agent/articles/" + pubVpn.getArticleId())).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kb/agent/articles/" + pubVpn.getArticleId())
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/kb/agent/articles/" + pubVpn.getArticleId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Validation: invalid params -> 400; missing ID -> 404
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + agentToken)
                        .param("categoryId", "0")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + agentToken)
                        .param("sortBy", "password")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + agentToken)
                        .param("sortDirection", "sideways")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + agentToken)
                        .param("size", "100")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles").header("Authorization", "Bearer " + agentToken)
                        .param("page", "-1")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles/0").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles/abc").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/kb/agent/articles/999999").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isNotFound());

        // Drafts strictly excluded even when client passes ?published=false
        mockMvc.perform(get("/api/kb/agent/articles")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("published", "false")
                        .param("sortBy", "title")
                        .param("sortDirection", "asc")
                        .param("categoryId", String.valueOf(catVpn.getCategoryId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].articleId").value(pubVpn.getArticleId()))
                .andExpect(jsonPath("$.content[0].title").value("Alpha VPN Troubleshooting Guide"))
                .andExpect(jsonPath("$.content[0].categoryId").value(catVpn.getCategoryId()))
                .andExpect(jsonPath("$.content[0].tags", hasItem("vpn")))
                .andExpect(jsonPath("$.content[0].authorId").doesNotExist())
                .andExpect(jsonPath("$.content[0].authorName").doesNotExist())
                .andExpect(jsonPath("$.content[0].version").doesNotExist())
                .andExpect(jsonPath("$.content[0].published").doesNotExist())
                .andExpect(content().string(not(containsString("UNPUBLISHED_DRAFT_SECRET_P7"))))
                .andExpect(content().string(not(containsString("P7 Admin Secret"))))
                .andExpect(content().string(not(containsString("secret-hash-agp7"))));

        // Direct detail access to draft returns 403
        mockMvc.perform(get("/api/kb/agent/articles/" + draftSecret.getArticleId())
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        // Search by content keyword works and returns sanitized DTO with raw text XSS string intact
        mockMvc.perform(get("/api/kb/agent/articles")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("query", "duplicate charges"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].articleId").value(pubBilling.getArticleId()));

        // Detail endpoint returns sanitized DTO with published content and zero author/version/published metadata
        mockMvc.perform(get("/api/kb/agent/articles/" + pubVpn.getArticleId())
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articleId").value(pubVpn.getArticleId()))
                .andExpect(jsonPath("$.title").value("Alpha VPN Troubleshooting Guide"))
                .andExpect(jsonPath("$.content", containsString("<script>alert(1)</script>")))
                .andExpect(jsonPath("$.tags", hasSize(3)))
                .andExpect(jsonPath("$.authorId").doesNotExist())
                .andExpect(jsonPath("$.authorName").doesNotExist())
                .andExpect(jsonPath("$.version").doesNotExist())
                .andExpect(jsonPath("$.published").doesNotExist());

        // Pagination + sortBy title asc across both categories (via query matching common words)
        mockMvc.perform(get("/api/kb/agent/articles")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("sortBy", "title")
                        .param("sortDirection", "asc")
                        .param("size", "1")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].title").value("Alpha VPN Troubleshooting Guide"));

        // Existing legacy /api/kb/{draftId} behavior preserved for AGENT compatibility
        mockMvc.perform(get("/api/kb/" + draftSecret.getArticleId())
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());
    }

    @Test
    void unpublishingArticleImmediatelyRevokesAgentEndpointAccess() throws Exception {
        String agentToken = jwtService.generateToken(agent);
        String adminToken = jwtService.generateToken(admin);

        // Initially accessible
        mockMvc.perform(get("/api/kb/agent/articles/" + pubBilling.getArticleId())
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk());

        // Admin unpublishes the article
        mockMvc.perform(patch("/api/kb/" + pubBilling.getArticleId() + "/publish")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("published", "false"))
                .andExpect(status().isOk());

        // Detail immediately returns 403 and listing excludes it
        mockMvc.perform(get("/api/kb/agent/articles/" + pubBilling.getArticleId())
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/kb/agent/articles")
                        .header("Authorization", "Bearer " + agentToken)
                        .param("categoryId", String.valueOf(catBilling.getCategoryId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
