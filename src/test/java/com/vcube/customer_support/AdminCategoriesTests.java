package com.vcube.customer_support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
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
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.KnowledgeArticleRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminCategoriesTests {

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
    private KnowledgeArticleRepository articleRepository;

    private User admin;
    private User agent;
    private User customer;

    @BeforeEach
    void setUp() {
        admin = saveUser("Cat Admin", "admin@cat-p9.test", "ADMIN");
        agent = saveUser("Cat Agent", "agent@cat-p9.test", "AGENT");
        customer = saveUser("Cat Customer", "cust@cat-p9.test", "CUSTOMER");
    }

    private User saveUser(String name, String email, String role) {
        User u = new User();
        u.setName(name);
        u.setEmail(email);
        u.setPassword("secret-hash-cat");
        u.setRole(role);
        u.setActive(true);
        return userRepository.save(u);
    }

    @Test
    void enforcesAdminOnlyRbacAndValidation() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String agentToken = jwtService.generateToken(agent);
        String custToken = jwtService.generateToken(customer);

        mockMvc.perform(get("/api/categories/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/categories/paged")).andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/categories/summary").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/categories/paged").header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/categories").header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"Agent Cat\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/categories/1/status").header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        // Validation: 1-char name rejected
        mockMvc.perform(post("/api/categories").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"X\"}"))
                .andExpect(status().isBadRequest());

        // Validation: description > 255 rejected
        String tooLong = "A".repeat(260);
        mockMvc.perform(post("/api/categories").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"Valid Cat\",\"description\":\"" + tooLong + "\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void managesLifecycleProtectsReferencesAndBlocksInactiveTicketCreation() throws Exception {
        String adminToken = jwtService.generateToken(admin);
        String custToken = jwtService.generateToken(customer);

        // Create two categories
        mockMvc.perform(post("/api/categories").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"P9 Ticketed\",\"description\":\"Linked to tickets\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        // Duplicate name rejected (case-insensitive)
        mockMvc.perform(post("/api/categories").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryName\":\"p9 ticketed\",\"description\":\"Duplicate\"}"))
                .andExpect(status().isConflict());

        Category ticketedCat = categoryRepository.findAll().stream()
                .filter(c -> "P9 Ticketed".equals(c.getCategoryName()))
                .findFirst().orElseThrow();

        Category kbCat = new Category();
        kbCat.setCategoryName("P9 KB Only");
        kbCat.setDescription("Linked to KB article");
        kbCat.setActive(true);
        kbCat = categoryRepository.save(kbCat);

        Category unusedCat = new Category();
        unusedCat.setCategoryName("P9 Unused");
        unusedCat.setDescription("Safe to remove");
        unusedCat.setActive(true);
        unusedCat = categoryRepository.save(unusedCat);

        Ticket t = new Ticket();
        t.setCustomer(customer);
        t.setCategory(ticketedCat);
        t.setAssignedAgent(agent);
        t.setSubject("Existing issue");
        t.setDescription("Created while active");
        t.setPriority("MEDIUM");
        t.setStatus("OPEN");
        t = ticketRepository.save(t);

        KnowledgeArticle kb = new KnowledgeArticle();
        kb.setTitle("Guide for P9");
        kb.setContent("Helpful steps");
        kb.setCategory(kbCat);
        kb.setAuthor(admin);
        kb.setPublished(true);
        articleRepository.save(kb);

        // Deactivate ticketed category
        mockMvc.perform(patch("/api/categories/" + ticketedCat.getCategoryId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Customer GET /api/categories omits inactive category; Admin ?includeInactive=true includes it
        mockMvc.perform(get("/api/categories").header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].categoryName", not(hasItem("P9 Ticketed"))))
                .andExpect(jsonPath("$[*].categoryName", hasItem("P9 KB Only")));

        mockMvc.perform(get("/api/categories")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("includeInactive", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].categoryName", hasItem("P9 Ticketed")));

        // Direct inactive category lookup denied for CUSTOMER, allowed for ADMIN
        mockMvc.perform(get("/api/categories/" + ticketedCat.getCategoryId())
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/categories/" + ticketedCat.getCategoryId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Server-side block: creating ticket with inactive category fails 400
        mockMvc.perform(post("/api/tickets").header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + ticketedCat.getCategoryId()
                                + ",\"priority\":\"LOW\",\"subject\":\"New issue\",\"description\":\"Should fail\"}"))
                .andExpect(status().isBadRequest());

        // Existing ticket linked to deactivated category can still change priority without changing category
        mockMvc.perform(put("/api/tickets/" + t.getTicketId() + "/classification")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":" + ticketedCat.getCategoryId() + ",\"priority\":\"HIGH\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priority").value("HIGH"));

        // Paged listing shows accurate batch ticketCount & articleCount
        mockMvc.perform(get("/api/categories/paged")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("search", "P9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.categoryName == 'P9 Ticketed')].ticketCount").value(org.hamcrest.Matchers.contains(1)))
                .andExpect(jsonPath("$.content[?(@.categoryName == 'P9 KB Only')].articleCount").value(org.hamcrest.Matchers.contains(1)));

        // Summary returns real counts
        mockMvc.perform(get("/api/categories/summary").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCategories").isNumber())
                .andExpect(jsonPath("$.inactiveCategories").value(1))
                .andExpect(jsonPath("$.categoriesInUse").isNumber());

        // Referenced deletion blocked with 409 Conflict for both ticket & KB references
        mockMvc.perform(delete("/api/categories/" + ticketedCat.getCategoryId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("Deactivate it instead")));

        mockMvc.perform(delete("/api/categories/" + kbCat.getCategoryId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isConflict());

        // Unused category deletion succeeds cleanly
        mockMvc.perform(delete("/api/categories/" + unusedCat.getCategoryId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        assertThat(categoryRepository.existsById(unusedCat.getCategoryId())).isFalse();
        assertThat(ticketRepository.existsById(t.getTicketId())).isTrue();
    }
}
