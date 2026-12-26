package com.vcube.customer_support.service.impl;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AgentClaimTicketResponse;
import com.vcube.customer_support.dto.AgentTicketSummaryResponse;
import com.vcube.customer_support.dto.AgentTicketWorkspaceResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketPreviewResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketResponse;
import com.vcube.customer_support.dto.ClassificationOverrideRequest;
import com.vcube.customer_support.dto.FeedbackRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.dto.TicketRequest;
import com.vcube.customer_support.dto.TicketResponse;
import com.vcube.customer_support.entity.Category;
import com.vcube.customer_support.entity.Ticket;
import com.vcube.customer_support.entity.TicketAssignment;
import com.vcube.customer_support.entity.TicketComment;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.CategoryRepository;
import com.vcube.customer_support.repository.TicketAssignmentRepository;
import com.vcube.customer_support.repository.TicketCommentRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.TicketSpecification;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.security.Role;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.NotificationService;
import com.vcube.customer_support.service.SentimentAnalysisService;
import com.vcube.customer_support.service.TicketClassificationService;
import com.vcube.customer_support.service.TicketService;

@Service
public class TicketServiceImpl implements TicketService {

    private static final int MAX_EXPORT_ROWS = 5000;
    private static final int MAX_AGENT_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_STATUSES = Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED");
    private static final Set<String> CLAIMABLE_STATUSES = Set.of("OPEN", "IN_PROGRESS", "RESOLVED");
    private static final Set<String> ALLOWED_PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT");
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "ticketId", "createdAt", "updatedAt", "priority", "status", "subject");
    private static final Set<String> ALLOWED_UNASSIGNED_SORT_FIELDS = Set.of(
            "ticketId", "createdAt", "updatedAt", "priority");

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final TicketAssignmentRepository assignmentRepository;
    private final TicketCommentRepository commentRepository;
    private final TicketClassificationService classificationService;
    private final SentimentAnalysisService sentimentAnalysisService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final jakarta.persistence.EntityManager entityManager;

    public TicketServiceImpl(
            TicketRepository ticketRepository,
            UserRepository userRepository,
            CategoryRepository categoryRepository,
            TicketAssignmentRepository assignmentRepository,
            TicketCommentRepository commentRepository,
            TicketClassificationService classificationService,
            SentimentAnalysisService sentimentAnalysisService,
            NotificationService notificationService,
            AuditLogService auditLogService,
            jakarta.persistence.EntityManager entityManager) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.categoryRepository = categoryRepository;
        this.assignmentRepository = assignmentRepository;
        this.commentRepository = commentRepository;
        this.classificationService = classificationService;
        this.sentimentAnalysisService = sentimentAnalysisService;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.entityManager = entityManager;
    }

    private TicketResponse convertToResponse(Ticket ticket) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        boolean isStaff = currentUser.isAdmin() || currentUser.isAgent();

        User customer = ticket.getCustomer();
        Category category = ticket.getCategory();
        User assignedAgent = ticket.getAssignedAgent();

        return new TicketResponse(
                ticket.getTicketId(),
                customer.getUserId(),
                customer.getName(),
                customer.getEmail(),
                category != null ? category.getCategoryId() : null,
                category != null ? category.getCategoryName() : null,
                assignedAgent != null ? assignedAgent.getUserId() : null,
                assignedAgent != null ? assignedAgent.getName() : null,
                ticket.getSubject(),
                ticket.getDescription(),
                ticket.getPriority(),
                ticket.getStatus(),
                ticket.getFeedbackRating(),
                ticket.getFeedbackComment(),
                ticket.getCreatedAt(),
                ticket.getUpdatedAt(),
                ticket.getResolvedAt(),
                ticket.getClosedAt(),
                ticket.getPredictedCategoryId(),
                ticket.getPredictedCategoryName(),
                ticket.getPredictedPriority(),
                ticket.getAiIssueSummary(),
                isStaff ? ticket.getSuggestedDepartment() : null,
                ticket.getAiKeywords(),
                isStaff ? ticket.getSentiment() : null,
                isStaff ? ticket.getSentimentAnalyzedAt() : null,
                isStaff ? ticket.getSummaryGeneratedAt() : null
        );
    }

    @Override
    @Transactional
    public TicketResponse createTicket(TicketRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();

        Integer targetCustomerId = currentUser.getUserId();
        if (currentUser.isAdmin() && request.getCustomerId() != null) {
            targetCustomerId = request.getCustomerId();
        } else if (request.getCustomerId() != null && !request.getCustomerId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("Cannot create a ticket on behalf of another user");
        }

        User customer = userRepository.findById(targetCustomerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));

        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (!category.isActive()) {
            throw new IllegalArgumentException("Cannot create a ticket with an inactive category");
        }

        Ticket ticket = new Ticket();
        ticket.setCustomer(customer);
        ticket.setCategory(category);
        ticket.setSubject(request.getSubject().trim());
        ticket.setDescription(request.getDescription().trim());
        ticket.setPriority(normalizePriority(request.getPriority()));
        ticket.setStatus("OPEN");

        classificationService.classifyAndAttach(ticket);
        sentimentAnalysisService.analyzeAndAttach(ticket, null);

        Ticket savedTicket = ticketRepository.save(ticket);
        notificationService.notifyTicketCreated(savedTicket);
        auditLogService.recordBusinessEvent(
                "TICKET_CREATED", "TICKET", savedTicket.getTicketId(),
                "Created ticket #" + savedTicket.getTicketId(),
                null, "status=" + savedTicket.getStatus() + ", priority=" + savedTicket.getPriority());
        return convertToResponse(savedTicket);
    }

    @Override
    public List<TicketResponse> getAllTickets() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (currentUser.isAdmin()) {
            return ticketRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                    .map(this::convertToResponse)
                    .toList();
        }
        if (currentUser.isAgent()) {
            Specification<Ticket> spec = TicketSpecification.withFilters(
                    null, currentUser.getUserId(), false, null, null, null, null, null, null);
            return ticketRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                    .map(this::convertToResponse)
                    .toList();
        }
        throw new AccessDeniedException("You do not have permission to list all tickets");
    }

    @Override
    public PagedResponse<TicketResponse> getTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer assignedAgentId,
            Boolean unassignedOnly,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("You do not have permission to browse all tickets");
        }

        Integer effectiveAgentId = assignedAgentId;
        Boolean effectiveUnassignedOnly = unassignedOnly;
        if (currentUser.isAgent()) {
            effectiveAgentId = currentUser.getUserId();
            effectiveUnassignedOnly = false;
        }

        Pageable pageable = buildPageable(page, size, sortBy, sortDir);
        Specification<Ticket> spec = TicketSpecification.withFilters(
                null,
                effectiveAgentId,
                effectiveUnassignedOnly,
                search,
                status,
                priority,
                categoryId,
                fromDate,
                toDate
        );

        Page<TicketResponse> result = ticketRepository.findAll(spec, pageable).map(this::convertToResponse);
        return PagedResponse.from(result);
    }

    @Override
    public List<TicketResponse> getMyTickets() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (currentUser.isAdmin()) {
            return ticketRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                    .map(this::convertToResponse)
                    .toList();
        }
        if (currentUser.isAgent()) {
            Specification<Ticket> spec = TicketSpecification.withFilters(
                    null, currentUser.getUserId(), false, null, null, null, null, null, null);
            return ticketRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                    .map(this::convertToResponse)
                    .toList();
        }
        return ticketRepository.findByCustomer_UserId(currentUser.getUserId()).stream()
                .map(this::convertToResponse)
                .toList();
    }

    @Override
    public PagedResponse<TicketResponse> getMyTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Pageable pageable = buildPageable(page, size, sortBy, sortDir);

        Integer customerFilter = currentUser.isCustomer() ? currentUser.getUserId() : null;
        Integer agentFilter = currentUser.isAgent() ? currentUser.getUserId() : null;

        Specification<Ticket> spec = TicketSpecification.withFilters(
                customerFilter,
                agentFilter,
                false,
                search,
                status,
                priority,
                categoryId,
                fromDate,
                toDate
        );

        Page<TicketResponse> result = ticketRepository.findAll(spec, pageable).map(this::convertToResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public AgentTicketWorkspaceResponse getAgentTicketWorkspace(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access the agent ticket workspace");
        }
        if (id == null || id <= 0) {
            throw new IllegalArgumentException("Ticket ID must be a positive number");
        }

        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!isAssignedTo(ticket, currentUser.getUserId())) {
            throw new AccessDeniedException("You do not have permission to access this ticket");
        }

        User customer = ticket.getCustomer();
        AgentTicketWorkspaceResponse.CustomerSummary customerSummary = new AgentTicketWorkspaceResponse.CustomerSummary(
                customer.getUserId(),
                customer.getName(),
                customer.getEmail(),
                customer.getPhone(),
                customer.isActive(),
                customer.getCreatedAt()
        );

        // Strictly scope related customer tickets to those assigned to THIS authenticated agent
        jakarta.persistence.criteria.CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        jakarta.persistence.criteria.CriteriaQuery<AgentTicketWorkspaceResponse.CustomerTicketItem> historyQuery =
                cb.createQuery(AgentTicketWorkspaceResponse.CustomerTicketItem.class);
        jakarta.persistence.criteria.Root<Ticket> root = historyQuery.from(Ticket.class);
        historyQuery.select(cb.construct(
                AgentTicketWorkspaceResponse.CustomerTicketItem.class,
                root.get("ticketId"),
                root.get("subject"),
                root.get("status"),
                root.get("priority"),
                root.get("updatedAt")
        ));
        historyQuery.where(
                cb.equal(root.get("customer").get("userId"), customer.getUserId()),
                cb.equal(root.get("assignedAgent").get("userId"), currentUser.getUserId()),
                cb.notEqual(root.get("ticketId"), id)
        );
        historyQuery.orderBy(cb.desc(root.get("updatedAt")), cb.desc(root.get("ticketId")));

        List<AgentTicketWorkspaceResponse.CustomerTicketItem> customerTicketHistory = entityManager
                .createQuery(historyQuery)
                .setMaxResults(5)
                .getResultList();

        List<AgentTicketWorkspaceResponse.AssignmentHistoryItem> assignmentHistory = assignmentRepository
                .findByTicket_TicketIdOrderByAssignedAtDesc(id)
                .stream()
                .map(ta -> new AgentTicketWorkspaceResponse.AssignmentHistoryItem(
                        ta.getAssignmentId(),
                        ta.getAgent() != null ? ta.getAgent().getName() : "Unknown agent",
                        ta.getAssignedBy() != null ? ta.getAssignedBy().getName() : "System",
                        ta.getAssignmentStatus(),
                        ta.getAssignedAt()
                ))
                .toList();

        return new AgentTicketWorkspaceResponse(
                convertToResponse(ticket),
                customerSummary,
                customerTicketHistory,
                assignmentHistory
        );
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AgentUnassignedTicketResponse> getAgentUnassignedTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDirection) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access unassigned tickets");
        }
        if (page < 0) {
            throw new IllegalArgumentException("Page index must not be negative");
        }
        if (size < 1 || size > MAX_AGENT_PAGE_SIZE) {
            throw new IllegalArgumentException("Page size must be between 1 and " + MAX_AGENT_PAGE_SIZE);
        }

        String normalizedStatus = null;
        if (status != null && !status.isBlank()) {
            normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
            if (!CLAIMABLE_STATUSES.contains(normalizedStatus)) {
                throw new IllegalArgumentException("Status must be one of the claimable statuses: OPEN, IN_PROGRESS, RESOLVED");
            }
        }
        List<String> normalizedPriorities = parsePriorityFilterList(priority);
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new IllegalArgumentException("fromDate must not be after toDate");
        }

        String effectiveSort = (sortBy == null || sortBy.isBlank()) ? "createdAt" : sortBy.trim();
        if (!ALLOWED_UNASSIGNED_SORT_FIELDS.contains(effectiveSort)) {
            throw new IllegalArgumentException("Unsupported sortBy field: " + effectiveSort);
        }
        String effectiveDir = (sortDirection == null || sortDirection.isBlank())
                ? "desc"
                : sortDirection.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(effectiveDir) && !"desc".equals(effectiveDir)) {
            throw new IllegalArgumentException("Unsupported sortDirection. Allowed: asc, desc");
        }

        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Specification<Ticket> spec = TicketSpecification.forAgentUnassigned(
                cleanSearch,
                normalizedStatus,
                normalizedPriorities,
                categoryId,
                fromDate,
                toDate
        );

        jakarta.persistence.criteria.CriteriaBuilder cb = entityManager.getCriteriaBuilder();

        // Count query
        jakarta.persistence.criteria.CriteriaQuery<Long> countQuery = cb.createQuery(Long.class);
        jakarta.persistence.criteria.Root<Ticket> countRoot = countQuery.from(Ticket.class);
        jakarta.persistence.criteria.Predicate countPred = spec.toPredicate(countRoot, countQuery, cb);
        countQuery.select(cb.count(countRoot));
        if (countPred != null) {
            countQuery.where(countPred);
        }
        long total = entityManager.createQuery(countQuery).getSingleResult();

        // Scalar DTO projection query (no customer email/phone, no LOB description)
        jakarta.persistence.criteria.CriteriaQuery<AgentUnassignedTicketResponse> dataQuery =
                cb.createQuery(AgentUnassignedTicketResponse.class);
        jakarta.persistence.criteria.Root<Ticket> root = dataQuery.from(Ticket.class);
        jakarta.persistence.criteria.Join<Ticket, User> customerJoin =
                root.join("customer", jakarta.persistence.criteria.JoinType.LEFT);
        jakarta.persistence.criteria.Join<Ticket, Category> categoryJoin =
                root.join("category", jakarta.persistence.criteria.JoinType.LEFT);

        jakarta.persistence.criteria.Predicate dataPred = spec.toPredicate(root, dataQuery, cb);
        dataQuery.select(cb.construct(
                AgentUnassignedTicketResponse.class,
                root.get("ticketId"),
                root.get("subject"),
                customerJoin.get("name"),
                categoryJoin.get("categoryName"),
                root.get("priority"),
                root.get("status"),
                root.get("createdAt"),
                root.get("updatedAt")
        ));
        if (dataPred != null) {
            dataQuery.where(dataPred);
        }

        boolean asc = "asc".equals(effectiveDir);
        if ("priority".equals(effectiveSort)) {
            jakarta.persistence.criteria.Expression<Integer> severityRank = buildPrioritySeverityRank(cb, root);
            dataQuery.orderBy(
                    asc ? cb.asc(severityRank) : cb.desc(severityRank),
                    cb.desc(root.get("ticketId"))
            );
        } else if ("ticketId".equals(effectiveSort)) {
            dataQuery.orderBy(asc ? cb.asc(root.get("ticketId")) : cb.desc(root.get("ticketId")));
        } else {
            dataQuery.orderBy(
                    asc ? cb.asc(root.get(effectiveSort)) : cb.desc(root.get(effectiveSort)),
                    cb.desc(root.get("ticketId"))
            );
        }

        List<AgentUnassignedTicketResponse> content = total == 0
                ? List.of()
                : entityManager.createQuery(dataQuery)
                        .setFirstResult(page * size)
                        .setMaxResults(size)
                        .getResultList();

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedResponse<>(
                content,
                page,
                size,
                total,
                totalPages,
                page == 0,
                totalPages == 0 || page + 1 >= totalPages
        );
    }

    @Override
    @Transactional
    public AgentClaimTicketResponse claimTicketForAgent(Long ticketId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can self-claim unassigned tickets");
        }
        if (ticketId == null || ticketId <= 0) {
            throw new IllegalArgumentException("Ticket ID must be a positive number");
        }

        Ticket ticket = ticketRepository.findByIdForUpdate(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (ticket.getAssignedAgent() != null) {
            throw new ConflictException("This ticket has already been claimed by another agent. Refreshing the list...");
        }
        if ("CLOSED".equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalArgumentException("Closed tickets cannot be claimed");
        }

        User agent = userRepository.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found"));
        if (!agent.isActive()) {
            throw new AccessDeniedException("Deactivated accounts cannot claim tickets");
        }

        ticket.setAssignedAgent(agent);
        if ("OPEN".equalsIgnoreCase(ticket.getStatus())) {
            ticket.setStatus("IN_PROGRESS");
        }
        Ticket saved = ticketRepository.saveAndFlush(ticket);

        // Preserve any prior historical TicketAssignment rows; append a new ASSIGNED record
        TicketAssignment assignment = new TicketAssignment();
        assignment.setTicket(saved);
        assignment.setAgent(agent);
        assignment.setAssignedBy(agent);
        assignment.setAssignmentStatus("ASSIGNED");
        TicketAssignment savedAssignment = assignmentRepository.saveAndFlush(assignment);

        // Metadata-only audit event (zero customer PII, zero message bodies)
        auditLogService.recordBusinessEvent(
                "TICKET_ASSIGNED",
                "TICKET",
                saved.getTicketId(),
                "Claimed unassigned ticket #" + saved.getTicketId(),
                "Unassigned",
                "agentId=" + agent.getUserId() + ", actorAgentId=" + agent.getUserId() + ", status=" + saved.getStatus()
        );
        notificationService.notifyTicketAssigned(saved, agent);

        return new AgentClaimTicketResponse(
                saved.getTicketId(),
                savedAssignment.getAssignmentId(),
                agent.getUserId(),
                agent.getName(),
                saved.getStatus(),
                savedAssignment.getAssignedAt(),
                "Ticket #" + saved.getTicketId() + " has been successfully assigned to you."
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AgentUnassignedTicketPreviewResponse getAgentUnassignedTicketPreview(Long ticketId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can preview unassigned tickets");
        }
        if (ticketId == null || ticketId <= 0) {
            throw new IllegalArgumentException("Ticket ID must be a positive number");
        }

        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        // Strictly reject already-assigned tickets so cross-agent ownership protection is never weakened
        if (ticket.getAssignedAgent() != null) {
            throw new AccessDeniedException("This ticket is already assigned and cannot be previewed as unassigned");
        }

        boolean claimable = !"CLOSED".equalsIgnoreCase(ticket.getStatus());
        return new AgentUnassignedTicketPreviewResponse(
                ticket.getTicketId(),
                ticket.getSubject(),
                ticket.getDescription(),
                ticket.getCategory() != null ? ticket.getCategory().getCategoryName() : null,
                ticket.getPriority(),
                ticket.getStatus(),
                ticket.getCustomer() != null ? ticket.getCustomer().getName() : "Customer",
                ticket.getCreatedAt(),
                ticket.getUpdatedAt(),
                claimable
        );
    }

    private jakarta.persistence.criteria.Expression<Integer> buildPrioritySeverityRank(
            jakarta.persistence.criteria.CriteriaBuilder cb,
            jakarta.persistence.criteria.Root<Ticket> root) {
        return cb.<Integer>selectCase()
                .when(cb.equal(cb.upper(root.get("priority")), "URGENT"), 5)
                .when(cb.equal(cb.upper(root.get("priority")), "CRITICAL"), 4)
                .when(cb.equal(cb.upper(root.get("priority")), "HIGH"), 3)
                .when(cb.equal(cb.upper(root.get("priority")), "MEDIUM"), 2)
                .when(cb.equal(cb.upper(root.get("priority")), "LOW"), 1)
                .otherwise(0);
    }

    private List<String> parsePriorityFilterList(String rawPriority) {
        if (rawPriority == null || rawPriority.isBlank()) {
            return List.of();
        }
        java.util.LinkedHashSet<String> out = new java.util.LinkedHashSet<>();
        for (String token : rawPriority.split(",")) {
            String trimmed = token.trim();
            if (!trimmed.isEmpty()) {
                out.add(normalizePriority(trimmed));
            }
        }
        return List.copyOf(out);
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<AgentTicketSummaryResponse> getAgentMyTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer customerId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDirection) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent()) {
            throw new AccessDeniedException("Only support agents can access agent ticket listings");
        }
        if (page < 0) {
            throw new IllegalArgumentException("Page index must not be negative");
        }
        if (size < 1 || size > MAX_AGENT_PAGE_SIZE) {
            throw new IllegalArgumentException("Page size must be between 1 and " + MAX_AGENT_PAGE_SIZE);
        }

        String normalizedStatus = null;
        if (status != null && !status.isBlank()) {
            normalizedStatus = normalizeStatus(status);
        }
        String normalizedPriority = null;
        if (priority != null && !priority.isBlank()) {
            normalizedPriority = normalizePriority(priority);
        }
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new IllegalArgumentException("fromDate must not be after toDate");
        }

        String effectiveSort = (sortBy == null || sortBy.isBlank()) ? "updatedAt" : sortBy.trim();
        if (!ALLOWED_SORT_FIELDS.contains(effectiveSort)) {
            throw new IllegalArgumentException("Unsupported sortBy field: " + effectiveSort);
        }
        String effectiveDir = (sortDirection == null || sortDirection.isBlank())
                ? "desc"
                : sortDirection.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(effectiveDir) && !"desc".equals(effectiveDir)) {
            throw new IllegalArgumentException("Unsupported sortDirection. Allowed: asc, desc");
        }

        if (customerId != null && customerId <= 0) {
            throw new IllegalArgumentException("customerId must be a positive number");
        }
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Specification<Ticket> spec = TicketSpecification.forAgentMyTickets(
                currentUser.getUserId(),
                customerId,
                cleanSearch,
                normalizedStatus,
                normalizedPriority,
                categoryId,
                fromDate,
                toDate
        );

        jakarta.persistence.criteria.CriteriaBuilder cb = entityManager.getCriteriaBuilder();

        // Count query
        jakarta.persistence.criteria.CriteriaQuery<Long> countQuery = cb.createQuery(Long.class);
        jakarta.persistence.criteria.Root<Ticket> countRoot = countQuery.from(Ticket.class);
        jakarta.persistence.criteria.Predicate countPred = spec.toPredicate(countRoot, countQuery, cb);
        countQuery.select(cb.count(countRoot));
        if (countPred != null) {
            countQuery.where(countPred);
        }
        long total = entityManager.createQuery(countQuery).getSingleResult();

        // Scalar DTO projection query (single query, zero entity hydration, zero LOB description, zero email PII)
        jakarta.persistence.criteria.CriteriaQuery<AgentTicketSummaryResponse> dataQuery =
                cb.createQuery(AgentTicketSummaryResponse.class);
        jakarta.persistence.criteria.Root<Ticket> root = dataQuery.from(Ticket.class);
        jakarta.persistence.criteria.Join<Ticket, User> customerJoin =
                root.join("customer", jakarta.persistence.criteria.JoinType.LEFT);
        jakarta.persistence.criteria.Join<Ticket, Category> categoryJoin =
                root.join("category", jakarta.persistence.criteria.JoinType.LEFT);

        jakarta.persistence.criteria.Predicate dataPred = spec.toPredicate(root, dataQuery, cb);
        dataQuery.select(cb.construct(
                AgentTicketSummaryResponse.class,
                root.get("ticketId"),
                root.get("subject"),
                customerJoin.get("name"),
                categoryJoin.get("categoryName"),
                root.get("priority"),
                root.get("status"),
                root.get("createdAt"),
                root.get("updatedAt")
        ));
        if (dataPred != null) {
            dataQuery.where(dataPred);
        }

        boolean asc = "asc".equals(effectiveDir);
        if ("priority".equals(effectiveSort)) {
            jakarta.persistence.criteria.Expression<Integer> severityRank = buildPrioritySeverityRank(cb, root);
            dataQuery.orderBy(
                    asc ? cb.asc(severityRank) : cb.desc(severityRank),
                    cb.desc(root.get("ticketId"))
            );
        } else if ("ticketId".equals(effectiveSort)) {
            dataQuery.orderBy(asc ? cb.asc(root.get("ticketId")) : cb.desc(root.get("ticketId")));
        } else {
            dataQuery.orderBy(
                    asc ? cb.asc(root.get(effectiveSort)) : cb.desc(root.get(effectiveSort)),
                    cb.desc(root.get("ticketId"))
            );
        }

        List<AgentTicketSummaryResponse> content = total == 0
                ? List.of()
                : entityManager.createQuery(dataQuery)
                        .setFirstResult(page * size)
                        .setMaxResults(size)
                        .getResultList();

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedResponse<>(
                content,
                page,
                size,
                total,
                totalPages,
                page == 0,
                totalPages == 0 || page + 1 >= totalPages
        );
    }

    @Override
    public PagedResponse<TicketResponse> getUnassignedQueuePaged(
            String search,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only support staff can view the unassigned queue");
        }

        Pageable pageable = buildPageable(page, size, sortBy, sortDir);
        Specification<Ticket> spec = TicketSpecification.withFilters(
                null,
                null,
                true,
                search,
                null,
                priority,
                categoryId,
                fromDate,
                toDate
        );

        Page<TicketResponse> result = ticketRepository.findAll(spec, pageable).map(this::convertToResponse);
        return PagedResponse.from(result);
    }

    @Override
    public TicketResponse getTicketById(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!canAccessTicket(currentUser, ticket)) {
            throw new AccessDeniedException("You do not have permission to access this ticket");
        }

        return convertToResponse(ticket);
    }

    @Override
    public List<TicketResponse> getTicketsByCustomer(Integer customerId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.getUserId().equals(customerId)) {
            throw new AccessDeniedException("You do not have permission to access another customer's tickets");
        }

        return ticketRepository.findByCustomer_UserId(customerId).stream()
                .map(this::convertToResponse)
                .toList();
    }

    @Override
    @Transactional
    public TicketResponse claimTicket(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAgent() && !currentUser.isAdmin()) {
            throw new AccessDeniedException("Only support agents or administrators can claim tickets");
        }

        Ticket ticket = ticketRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (ticket.getAssignedAgent() != null) {
            throw new ConflictException("Ticket is already assigned");
        }
        if ("CLOSED".equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalArgumentException("Closed tickets cannot be claimed");
        }

        User agent = userRepository.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found"));
        if (!agent.isActive()) {
            throw new AccessDeniedException("Deactivated accounts cannot claim tickets");
        }

        ticket.setAssignedAgent(agent);
        if ("OPEN".equalsIgnoreCase(ticket.getStatus())) {
            ticket.setStatus("IN_PROGRESS");
        }
        Ticket saved = ticketRepository.save(ticket);

        TicketAssignment assignment = new TicketAssignment();
        assignment.setTicket(saved);
        assignment.setAgent(agent);
        assignment.setAssignedBy(agent);
        assignment.setAssignmentStatus("ASSIGNED");
        assignmentRepository.save(assignment);

        notificationService.notifyTicketAssigned(saved, agent);
        auditLogService.recordBusinessEvent(
                "TICKET_ASSIGNED", "TICKET", saved.getTicketId(),
                "Claimed ticket #" + saved.getTicketId(),
                "Unassigned", agent.getName());
        return convertToResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse reassignTicket(Long id, Integer agentId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only support staff can reassign tickets");
        }
        if (agentId == null) {
            throw new IllegalArgumentException("Agent ID is required");
        }

        Ticket ticket = ticketRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (currentUser.isAgent() && !isAssignedTo(ticket, currentUser.getUserId())) {
            throw new AccessDeniedException("Agents can only reassign tickets currently assigned to them");
        }

        User targetAgent = userRepository.findById(agentId)
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found"));
        if (Role.fromString(targetAgent.getRole()) != Role.AGENT) {
            throw new IllegalArgumentException("Target user must have AGENT role");
        }
        if (!targetAgent.isActive()) {
            throw new IllegalArgumentException("Target agent account is deactivated");
        }

        User actor = userRepository.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        List<TicketAssignment> previous = assignmentRepository.findByTicket_TicketIdOrderByAssignedAtDesc(id);
        for (TicketAssignment prev : previous) {
            if ("ASSIGNED".equalsIgnoreCase(prev.getAssignmentStatus())
                    || "IN_PROGRESS".equalsIgnoreCase(prev.getAssignmentStatus())) {
                prev.setAssignmentStatus("REASSIGNED");
                assignmentRepository.save(prev);
            }
        }

        String previousAgentName = ticket.getAssignedAgent() != null ? ticket.getAssignedAgent().getName() : "Unassigned";
        ticket.setAssignedAgent(targetAgent);
        if ("OPEN".equalsIgnoreCase(ticket.getStatus())) {
            ticket.setStatus("IN_PROGRESS");
        }
        Ticket saved = ticketRepository.save(ticket);

        TicketAssignment assignment = new TicketAssignment();
        assignment.setTicket(saved);
        assignment.setAgent(targetAgent);
        assignment.setAssignedBy(actor);
        assignment.setAssignmentStatus("ASSIGNED");
        assignmentRepository.save(assignment);

        notificationService.notifyTicketAssigned(saved, targetAgent);
        auditLogService.recordBusinessEvent(
                "TICKET_REASSIGNED", "TICKET", saved.getTicketId(),
                "Reassigned ticket #" + saved.getTicketId(),
                previousAgentName, targetAgent.getName());
        return convertToResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse updateTicketStatus(Long id, String status) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        String targetStatus = normalizeStatus(status);

        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (currentUser.isCustomer()) {
            if (!ticket.getCustomer().getUserId().equals(currentUser.getUserId())) {
                throw new AccessDeniedException("You do not have permission to update this ticket");
            }
            if ("CLOSED".equals(targetStatus)) {
                return applyClose(ticket);
            }
            if ("OPEN".equals(targetStatus)) {
                return applyReopen(ticket);
            }
            throw new AccessDeniedException("Customers can only close or reopen their own tickets");
        }

        boolean isAssignedAgent = currentUser.isAgent() && isAssignedTo(ticket, currentUser.getUserId());
        if (!currentUser.isAdmin() && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to update this ticket's status");
        }

        String currentStatus = ticket.getStatus() != null
                ? ticket.getStatus().toUpperCase(Locale.ROOT)
                : "OPEN";

        if ("CLOSED".equals(currentStatus) && !"OPEN".equals(targetStatus) && !"CLOSED".equals(targetStatus)) {
            throw new IllegalArgumentException("Closed tickets must be reopened to OPEN before moving to " + targetStatus);
        }

        ticket.setStatus(targetStatus);
        if ("RESOLVED".equals(targetStatus)) {
            ticket.setResolvedAt(LocalDateTime.now());
            ticket.setClosedAt(null);
        } else if ("CLOSED".equals(targetStatus)) {
            ticket.setClosedAt(LocalDateTime.now());
        } else if ("OPEN".equals(targetStatus)) {
            ticket.setResolvedAt(null);
            ticket.setClosedAt(null);
        } else {
            ticket.setClosedAt(null);
        }

        Ticket savedTicket = ticketRepository.save(ticket);
        if (!currentStatus.equals(targetStatus)) {
            auditLogService.recordBusinessEvent(
                    "TICKET_STATUS_CHANGED", "TICKET", savedTicket.getTicketId(),
                    "Changed ticket #" + savedTicket.getTicketId() + " status",
                    currentStatus, targetStatus);
            if ("OPEN".equals(targetStatus)
                    && ("RESOLVED".equals(currentStatus) || "CLOSED".equals(currentStatus))) {
                notificationService.notifyTicketReopened(savedTicket);
            } else {
                notificationService.notifyStatusChanged(savedTicket, targetStatus);
            }
        }
        return convertToResponse(savedTicket);
    }

    @Override
    @Transactional
    public TicketResponse closeTicket(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!canAccessTicket(currentUser, ticket)) {
            throw new AccessDeniedException("You do not have permission to close this ticket");
        }

        return applyClose(ticket);
    }

    @Override
    @Transactional
    public TicketResponse reopenTicket(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!canAccessTicket(currentUser, ticket)) {
            throw new AccessDeniedException("You do not have permission to reopen this ticket");
        }

        return applyReopen(ticket);
    }

    @Override
    @Transactional
    public TicketResponse updateTicketPriority(Long id, String priority) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        String normalizedPriority = normalizePriority(priority);

        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        boolean isAssignedAgent = currentUser.isAgent() && isAssignedTo(ticket, currentUser.getUserId());
        if (!currentUser.isAdmin() && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to update this ticket's priority");
        }

        String oldPriority = ticket.getPriority();
        ticket.setPriority(normalizedPriority);
        Ticket saved = ticketRepository.save(ticket);
        if (!normalizedPriority.equalsIgnoreCase(oldPriority)) {
            notificationService.notifyPriorityChanged(saved, oldPriority, normalizedPriority);
            auditLogService.recordBusinessEvent(
                    "TICKET_PRIORITY_CHANGED", "TICKET", saved.getTicketId(),
                    "Changed ticket #" + saved.getTicketId() + " priority",
                    oldPriority, normalizedPriority);
        }
        return convertToResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse overrideClassification(Long id, ClassificationOverrideRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        boolean isAssignedAgent = currentUser.isAgent() && isAssignedTo(ticket, currentUser.getUserId());
        if (!currentUser.isAdmin() && !isAssignedAgent) {
            throw new AccessDeniedException("You do not have permission to override ticket classification");
        }

        String oldClass = "category=" + (ticket.getCategory() != null ? ticket.getCategory().getCategoryName() : "None")
                + ", priority=" + ticket.getPriority();
        if (request.getCategoryId() != null) {
            Integer currentCatId = ticket.getCategory() != null ? ticket.getCategory().getCategoryId() : null;
            if (!request.getCategoryId().equals(currentCatId)) {
                Category category = categoryRepository.findById(request.getCategoryId())
                        .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
                if (!category.isActive()) {
                    throw new IllegalArgumentException("Cannot assign a ticket to an inactive category");
                }
                ticket.setCategory(category);
            }
        }
        if (request.getPriority() != null && !request.getPriority().isBlank()) {
            ticket.setPriority(normalizePriority(request.getPriority()));
        }

        Ticket saved = ticketRepository.save(ticket);
        String newClass = "category=" + (saved.getCategory() != null ? saved.getCategory().getCategoryName() : "None")
                + ", priority=" + saved.getPriority();
        if (!oldClass.equals(newClass)) {
            auditLogService.recordBusinessEvent(
                    "TICKET_CLASSIFICATION_CHANGED", "TICKET", saved.getTicketId(),
                    "Updated classification for ticket #" + saved.getTicketId(),
                    oldClass, newClass);
        }
        return convertToResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse submitFeedback(Long id, FeedbackRequest request) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isCustomer()) {
            throw new AccessDeniedException("Only customers can submit ticket feedback");
        }

        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        if (!ticket.getCustomer().getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("You can only rate your own tickets");
        }

        String status = ticket.getStatus() != null ? ticket.getStatus().toUpperCase(Locale.ROOT) : "";
        if (!"RESOLVED".equals(status) && !"CLOSED".equals(status)) {
            throw new IllegalArgumentException("Feedback can only be submitted after the ticket is resolved or closed");
        }

        if (ticket.getFeedbackRating() != null) {
            throw new ConflictException("Feedback has already been submitted for this ticket");
        }

        String feedbackText = request.getComment() != null && !request.getComment().isBlank()
                ? request.getComment().trim()
                : "Rated " + request.getRating() + "/5";

        ticket.setFeedbackRating(request.getRating());
        ticket.setFeedbackComment(feedbackText);
        Ticket savedTicket = ticketRepository.save(ticket);

        User customer = userRepository.findById(currentUser.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        TicketComment feedbackEntry = new TicketComment();
        feedbackEntry.setTicket(savedTicket);
        feedbackEntry.setUser(customer);
        feedbackEntry.setComment(feedbackText);
        feedbackEntry.setCommentType("FEEDBACK");
        feedbackEntry.setRating(request.getRating());
        commentRepository.save(feedbackEntry);
        notificationService.notifyFeedbackSubmitted(savedTicket, request.getRating());

        return convertToResponse(savedTicket);
    }

    @Override
    @Transactional
    public void deleteTicket(Long id) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can delete tickets");
        }

        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found"));

        String snapshot = "status=" + ticket.getStatus() + ", priority=" + ticket.getPriority();
        ticketRepository.delete(ticket);
        auditLogService.recordBusinessEvent(
                "TICKET_DELETED", "TICKET", id,
                "Deleted ticket #" + id,
                snapshot, null);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportTicketsCsv(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer assignedAgentId,
            Boolean unassignedOnly,
            LocalDate fromDate,
            LocalDate toDate,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can export tickets");
        }

        Pageable pageable = PageRequest.of(0, MAX_EXPORT_ROWS, buildSafeSort(sortBy, sortDir));
        Specification<Ticket> spec = TicketSpecification.withFilters(
                null,
                assignedAgentId,
                unassignedOnly,
                search,
                status,
                priority,
                categoryId,
                fromDate,
                toDate
        );

        List<Ticket> rows = ticketRepository.findAll(spec, pageable).getContent();
        StringBuilder csv = new StringBuilder();
        csv.append("Ticket ID,Subject,Customer,Customer Email,Category,Priority,Status,Assigned Agent,Created At,Updated At\r\n");
        for (Ticket t : rows) {
            User cust = t.getCustomer();
            User agent = t.getAssignedAgent();
            csv.append(csvCell(t.getTicketId()))
                    .append(',').append(csvCell(t.getSubject()))
                    .append(',').append(csvCell(cust != null ? cust.getName() : ""))
                    .append(',').append(csvCell(cust != null ? cust.getEmail() : ""))
                    .append(',').append(csvCell(t.getCategory() != null ? t.getCategory().getCategoryName() : ""))
                    .append(',').append(csvCell(t.getPriority()))
                    .append(',').append(csvCell(t.getStatus()))
                    .append(',').append(csvCell(agent != null ? agent.getName() : "Unassigned"))
                    .append(',').append(csvCell(t.getCreatedAt() != null ? t.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) : ""))
                    .append(',').append(csvCell(t.getUpdatedAt() != null ? t.getUpdatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) : ""))
                    .append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private String csvCell(Object value) {
        String text = value == null ? "" : String.valueOf(value);
        if (!text.isEmpty()) {
            char first = text.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                text = "'" + text;
            }
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }

    private TicketResponse applyClose(Ticket ticket) {
        String currentStatus = ticket.getStatus() != null
                ? ticket.getStatus().toUpperCase(Locale.ROOT)
                : "OPEN";
        if ("CLOSED".equals(currentStatus)) {
            throw new IllegalArgumentException("Ticket is already closed");
        }
        ticket.setStatus("CLOSED");
        ticket.setClosedAt(LocalDateTime.now());
        Ticket saved = ticketRepository.save(ticket);
        auditLogService.recordBusinessEvent(
                "TICKET_STATUS_CHANGED", "TICKET", saved.getTicketId(),
                "Closed ticket #" + saved.getTicketId(),
                currentStatus, "CLOSED");
        notificationService.notifyStatusChanged(saved, "CLOSED");
        return convertToResponse(saved);
    }

    private TicketResponse applyReopen(Ticket ticket) {
        String currentStatus = ticket.getStatus() != null
                ? ticket.getStatus().toUpperCase(Locale.ROOT)
                : "OPEN";
        if (!"RESOLVED".equals(currentStatus) && !"CLOSED".equals(currentStatus)) {
            throw new IllegalArgumentException("Only resolved or closed tickets can be reopened");
        }
        ticket.setStatus("OPEN");
        ticket.setResolvedAt(null);
        ticket.setClosedAt(null);
        Ticket saved = ticketRepository.save(ticket);
        auditLogService.recordBusinessEvent(
                "TICKET_STATUS_CHANGED", "TICKET", saved.getTicketId(),
                "Reopened ticket #" + saved.getTicketId(),
                currentStatus, "OPEN");
        notificationService.notifyTicketReopened(saved);
        return convertToResponse(saved);
    }

    private boolean canAccessTicket(SupportUserPrincipal currentUser, Ticket ticket) {
        if (currentUser.isAdmin()) {
            return true;
        }
        if (ticket.getCustomer().getUserId().equals(currentUser.getUserId())) {
            return true;
        }
        return currentUser.isAgent() && isAssignedTo(ticket, currentUser.getUserId());
    }

    private boolean isAssignedTo(Ticket ticket, Integer userId) {
        return ticket.getAssignedAgent() != null
                && ticket.getAssignedAgent().getUserId().equals(userId);
    }

    private String normalizeStatus(String status) {
        String normalized = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_STATUSES.contains(normalized)) {
            throw new IllegalArgumentException("Status must be one of: OPEN, IN_PROGRESS, RESOLVED, CLOSED");
        }
        return normalized;
    }

    private String normalizePriority(String priority) {
        String normalized = priority == null ? "" : priority.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_PRIORITIES.contains(normalized)) {
            throw new IllegalArgumentException("Priority must be one of: LOW, MEDIUM, HIGH, CRITICAL, URGENT");
        }
        return normalized;
    }

    private Sort buildSafeSort(String sortBy, String sortDir) {
        String safeSort = (sortBy != null && ALLOWED_SORT_FIELDS.contains(sortBy)) ? sortBy : "createdAt";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return Sort.by(direction, safeSort);
    }

    private Pageable buildPageable(int page, int size, String sortBy, String sortDir) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        return PageRequest.of(safePage, safeSize, buildSafeSort(sortBy, sortDir));
    }
}
