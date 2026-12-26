package com.vcube.customer_support.service.impl;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.vcube.customer_support.dto.AdminUserDetailResponse;
import com.vcube.customer_support.dto.AdminUserSummaryResponse;
import com.vcube.customer_support.dto.ChangePasswordRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.dto.UpdateProfileRequest;
import com.vcube.customer_support.dto.UserPreferencesRequest;
import com.vcube.customer_support.dto.UserPreferencesResponse;
import com.vcube.customer_support.dto.UserRequest;
import com.vcube.customer_support.dto.UserResponse;
import com.vcube.customer_support.dto.UserSecurityInfoResponse;
import com.vcube.customer_support.entity.AuditLog;
import com.vcube.customer_support.entity.User;
import com.vcube.customer_support.entity.UserPreferences;
import com.vcube.customer_support.exception.ConflictException;
import com.vcube.customer_support.exception.ResourceNotFoundException;
import com.vcube.customer_support.repository.AuditLogRepository;
import com.vcube.customer_support.repository.TicketRepository;
import com.vcube.customer_support.repository.UserPreferencesRepository;
import com.vcube.customer_support.repository.UserRepository;
import com.vcube.customer_support.repository.UserSpecification;
import com.vcube.customer_support.security.JwtService;
import com.vcube.customer_support.security.Role;
import com.vcube.customer_support.security.SecurityUtils;
import com.vcube.customer_support.security.SupportUserPrincipal;
import com.vcube.customer_support.service.AuditLogService;
import com.vcube.customer_support.service.EmailService;
import com.vcube.customer_support.service.UserService;

@Service
public class UserServiceImpl implements UserService {

    private static final Logger log = LoggerFactory.getLogger(UserServiceImpl.class);
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "userId", "name", "email", "role", "active", "createdAt"
    );
    private static final int MAX_EXPORT_ROWS = 5000;
    private static final Set<String> ALLOWED_THEMES = Set.of("LIGHT", "COMPACT");
    private static final Set<String> ALLOWED_LANGUAGES = Set.of("en");
    private static final Set<String> ALLOWED_DATE_FORMATS = Set.of("YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY");
    private static final Pattern PASSWORD_STRENGTH = Pattern.compile("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).{8,100}$");

    private final UserRepository repo;
    private final TicketRepository ticketRepository;
    private final UserPreferencesRepository preferencesRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final AuditLogService auditLogService;
    private final String resetBaseUrl;
    private final SecureRandom secureRandom = new SecureRandom();

    public UserServiceImpl(
            UserRepository repo,
            TicketRepository ticketRepository,
            UserPreferencesRepository preferencesRepository,
            AuditLogRepository auditLogRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            EmailService emailService,
            AuditLogService auditLogService,
            @Value("${app.reset.base-url:http://localhost:5173}") String resetBaseUrl) {
        this.repo = repo;
        this.ticketRepository = ticketRepository;
        this.preferencesRepository = preferencesRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.emailService = emailService;
        this.auditLogService = auditLogService;
        this.resetBaseUrl = resetBaseUrl == null ? "http://localhost:5173" : resetBaseUrl.replaceAll("/+$", "");
    }

    @Override
    @Transactional
    public UserResponse register(UserRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());

        if (repo.existsByEmail(normalizedEmail)) {
            throw new ConflictException("Email already registered");
        }

        User user = new User();
        user.setName(request.getName().trim());
        user.setEmail(normalizedEmail);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setPhone(request.getPhone() != null ? request.getPhone().trim() : null);
        user.setRole(Role.CUSTOMER.name());
        user.setActive(true);

        User savedUser = repo.save(user);
        String token = jwtService.generateToken(savedUser);

        return toAuthResponse(savedUser, token);
    }

    @Override
    public UserResponse login(String email, String password) {
        return login(email, password, null);
    }

    @Override
    public UserResponse login(String email, String password, String expectedRole) {
        String normalizedExpected = null;
        if (expectedRole != null && !expectedRole.isBlank()) {
            final Role parsed;
            try {
                parsed = Role.fromString(expectedRole.trim());
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException(
                        "Invalid workspace role. Allowed: CUSTOMER, AGENT, ADMIN");
            }
            normalizedExpected = parsed.name();
        }

        String normalizedEmail = normalizeEmail(email);
        User user = repo.findByEmail(normalizedEmail).orElse(null);
        if (user == null) {
            auditLogService.recordSecurityEvent(
                    null, "Anonymous", "ANONYMOUS",
                    "LOGIN_FAILED", "USER", null,
                    "Failed login attempt for unrecognized account", "FAILURE");
            throw new BadCredentialsException("Invalid email or password");
        }

        if (!passwordEncoder.matches(password, user.getPassword())) {
            auditLogService.recordSecurityEvent(
                    user.getUserId(), user.getName(), user.getRole(),
                    "LOGIN_FAILED", "USER", user.getUserId(),
                    "Failed login attempt due to invalid credentials", "FAILURE");
            throw new BadCredentialsException("Invalid email or password");
        }

        if (!user.isActive()) {
            auditLogService.recordSecurityEvent(
                    user.getUserId(), user.getName(), user.getRole(),
                    "LOGIN_FAILED", "USER", user.getUserId(),
                    "Blocked login attempt for deactivated account", "FAILURE");
            throw new DisabledException("Your account is deactivated. Please contact an administrator.");
        }

        Role actualRole = Role.fromString(user.getRole());
        if (normalizedExpected != null && (actualRole == null || !normalizedExpected.equals(actualRole.name()))) {
            String workspaceLabel = normalizedExpected.charAt(0)
                    + normalizedExpected.substring(1).toLowerCase(Locale.ROOT);
            auditLogService.recordSecurityEvent(
                    user.getUserId(), user.getName(), user.getRole(),
                    "LOGIN_FAILED", "USER", user.getUserId(),
                    "Rejected login due to workspace role mismatch (selected=" + normalizedExpected + ")",
                    "FAILURE");
            throw new AccessDeniedException(
                    "This account is not authorized for the " + workspaceLabel
                            + " workspace. Please select the correct workspace.");
        }

        String token = jwtService.generateToken(user);
        auditLogService.recordSecurityEvent(
                user.getUserId(), user.getName(), user.getRole(),
                "LOGIN_SUCCESS", "USER", user.getUserId(),
                "User signed in successfully", "SUCCESS");
        return toAuthResponse(user, token);
    }

    @Override
    @Transactional
    public void forgotPassword(String email) {
        String normalizedEmail = normalizeEmail(email);
        repo.findByEmail(normalizedEmail).ifPresent(user -> {
            byte[] bytes = new byte[32];
            secureRandom.nextBytes(bytes);
            String rawToken = HexFormat.of().formatHex(bytes);
            String hashedToken = sha256Hex(rawToken);
            user.setResetToken(hashedToken);
            user.setResetTokenExpiry(LocalDateTime.now().plusMinutes(30));
            repo.save(user);

            String resetLink = resetBaseUrl + "/reset-password/" + rawToken;
            log.info("Password reset token generated for userId={}", user.getUserId());
            emailService.sendPasswordResetEmail(user.getEmail(), user.getName(), resetLink);
        });
    }

    @Override
    @Transactional
    public void resetPassword(String token, String password) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Invalid or expired reset token");
        }
        String hashedToken = sha256Hex(token.trim());
        User user = repo.findByResetToken(hashedToken)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired reset token"));

        if (user.getResetTokenExpiry() == null
                || user.getResetTokenExpiry().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("Invalid or expired reset token");
        }

        user.setPassword(passwordEncoder.encode(password));
        user.setResetToken(null);
        user.setResetTokenExpiry(null);
        repo.save(user);
        auditLogService.recordBusinessEventForActor(
                user.getUserId(), user.getName(), user.getRole(),
                "PASSWORD_RESET_COMPLETED", "USER", user.getUserId(),
                "Password reset completed using verified reset token",
                null, null);
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    @Override
    public UserResponse getCurrentUser() {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        User user = repo.findById(principal.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return toUserResponse(user);
    }

    @Override
    @Transactional
    public UserResponse updateCurrentUserProfile(UpdateProfileRequest request) {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        User user = repo.findById(principal.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        user.setName(request.getName().trim());
        String rawPhone = request.getPhone();
        user.setPhone(rawPhone != null && !rawPhone.trim().isEmpty() ? rawPhone.trim() : null);

        return toUserResponse(repo.save(user));
    }

    @Override
    @Transactional
    public void changeCurrentUserPassword(ChangePasswordRequest request) {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        User user = repo.findById(principal.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        // Use IllegalArgumentException (400) rather than 401 so frontend session interceptor does not log out the user.
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Current password is incorrect");
        }
        String newPwd = request.getNewPassword();
        if (!newPwd.equals(request.getConfirmPassword())) {
            throw new IllegalArgumentException("New password and confirmation do not match");
        }
        if (!PASSWORD_STRENGTH.matcher(newPwd).matches()) {
            throw new IllegalArgumentException(
                    "New password must be 8–100 characters and include uppercase, lowercase, and a number");
        }
        if (passwordEncoder.matches(newPwd, user.getPassword())) {
            throw new IllegalArgumentException("New password must be different from your current password");
        }

        user.setPassword(passwordEncoder.encode(newPwd));
        user.setResetToken(null);
        user.setResetTokenExpiry(null);
        repo.save(user);
        auditLogService.recordBusinessEvent(
                "PASSWORD_CHANGED", "USER", user.getUserId(),
                "Changed account password via authenticated profile settings",
                null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public UserSecurityInfoResponse getCurrentUserSecurityInfo() {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        User user = repo.findById(principal.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        LocalDateTime lastLoginAt = auditLogRepository
                .findTopByActorUserIdAndActionTypeOrderByCreatedAtDesc(user.getUserId(), "LOGIN_SUCCESS")
                .map(AuditLog::getCreatedAt)
                .orElse(null);
        return new UserSecurityInfoResponse(
                lastLoginAt,
                user.isActive(),
                true,
                false,
                false,
                false,
                false
        );
    }

    @Override
    @Transactional(readOnly = true)
    public UserPreferencesResponse getCurrentUserPreferences() {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        return preferencesRepository.findById(principal.getUserId())
                .map(this::toPreferencesResponse)
                .orElseGet(() -> new UserPreferencesResponse(
                        "LIGHT", "en", "UTC", "YYYY-MM-DD",
                        true, true, true, true, true, null
                ));
    }

    @Override
    @Transactional
    public UserPreferencesResponse updateCurrentUserPreferences(UserPreferencesRequest request) {
        SupportUserPrincipal principal = SecurityUtils.requireCurrentUser();
        Integer userId = principal.getUserId();

        String theme = request.getTheme().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_THEMES.contains(theme)) {
            throw new IllegalArgumentException("Unsupported theme preference. Allowed: LIGHT, COMPACT");
        }
        String language = request.getLanguage().trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_LANGUAGES.contains(language)) {
            throw new IllegalArgumentException("Unsupported language preference. Allowed: en");
        }
        String timezone = request.getTimezone().trim();
        if (!ZoneId.getAvailableZoneIds().contains(timezone)) {
            throw new IllegalArgumentException("Invalid IANA timezone identifier");
        }
        String dateFormat = request.getDateFormat().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_DATE_FORMATS.contains(dateFormat)) {
            throw new IllegalArgumentException("Unsupported date format. Allowed: YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY");
        }

        UserPreferences prefs = preferencesRepository.findById(userId).orElseGet(() -> {
            UserPreferences created = new UserPreferences();
            created.setUserId(userId);
            return created;
        });

        prefs.setTheme(theme);
        prefs.setLanguage(language);
        prefs.setTimezone(timezone);
        prefs.setDateFormat(dateFormat);
        prefs.setEmailNotifications(request.getEmailNotifications());
        prefs.setInAppNotifications(request.getInAppNotifications());
        prefs.setTicketAssignmentAlerts(request.getTicketAssignmentAlerts());
        prefs.setTicketStatusAlerts(request.getTicketStatusAlerts());
        prefs.setSystemAlerts(request.getSystemAlerts());

        UserPreferences saved = preferencesRepository.save(prefs);
        auditLogService.recordBusinessEvent(
                "PREFERENCES_UPDATED", "USER", userId,
                "Updated personal account and notification preferences",
                null, "theme=" + theme + ", tz=" + timezone);
        return toPreferencesResponse(saved);
    }

    private UserPreferencesResponse toPreferencesResponse(UserPreferences p) {
        return new UserPreferencesResponse(
                p.getTheme(),
                p.getLanguage(),
                p.getTimezone(),
                p.getDateFormat(),
                p.isEmailNotifications(),
                p.isInAppNotifications(),
                p.isTicketAssignmentAlerts(),
                p.isTicketStatusAlerts(),
                p.isSystemAlerts(),
                p.getUpdatedAt()
        );
    }

    @Override
    public List<UserResponse> getAllUsers() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can list users");
        }
        return repo.findAll().stream()
                .map(this::toUserResponse)
                .toList();
    }

    @Override
    public PagedResponse<UserResponse> getUsersPaged(
            String search,
            String role,
            Boolean active,
            int page,
            int size) {
        return getUsersPaged(search, role, active, page, size, "userId", "desc");
    }

    @Override
    @Transactional(readOnly = true)
    public PagedResponse<UserResponse> getUsersPaged(
            String search,
            String role,
            Boolean active,
            int page,
            int size,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can list users");
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Sort sort = buildSafeUserSort(sortBy, sortDir);
        PageRequest pageable = PageRequest.of(safePage, safeSize, sort);

        Page<UserResponse> result = repo.findAll(UserSpecification.withFilters(search, role, active), pageable)
                .map(this::toUserResponse);
        return PagedResponse.from(result);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminUserSummaryResponse getAdminUserSummary() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can view user summary statistics");
        }

        return new AdminUserSummaryResponse(
                repo.count(),
                repo.countByRoleIgnoreCase(Role.CUSTOMER.name()),
                repo.countByRoleIgnoreCaseAndActiveTrue(Role.AGENT.name()),
                repo.countByActiveFalse()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AdminUserDetailResponse getAdminUserDetail(Integer userId) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can inspect user details");
        }

        User user = repo.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        AdminUserDetailResponse.TicketCounts submitted = new AdminUserDetailResponse.TicketCounts(
                ticketRepository.countByCustomer_UserId(userId),
                ticketRepository.countByCustomer_UserIdAndStatusIgnoreCase(userId, "OPEN"),
                ticketRepository.countByCustomer_UserIdAndStatusIgnoreCase(userId, "IN_PROGRESS"),
                ticketRepository.countByCustomer_UserIdAndStatusIgnoreCase(userId, "RESOLVED"),
                ticketRepository.countByCustomer_UserIdAndStatusIgnoreCase(userId, "CLOSED")
        );

        AdminUserDetailResponse.TicketCounts assigned = new AdminUserDetailResponse.TicketCounts(
                ticketRepository.countByAssignedAgent_UserId(userId),
                ticketRepository.countByAssignedAgent_UserIdAndStatusIgnoreCase(userId, "OPEN"),
                ticketRepository.countByAssignedAgent_UserIdAndStatusIgnoreCase(userId, "IN_PROGRESS"),
                ticketRepository.countByAssignedAgent_UserIdAndStatusIgnoreCase(userId, "RESOLVED"),
                ticketRepository.countByAssignedAgent_UserIdAndStatusIgnoreCase(userId, "CLOSED")
        );

        return new AdminUserDetailResponse(
                user.getUserId(),
                user.getName(),
                user.getEmail(),
                user.getPhone(),
                user.getRole(),
                user.isActive(),
                user.getCreatedAt(),
                submitted,
                assigned
        );
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportUsersCsv(
            String search,
            String role,
            Boolean active,
            String sortBy,
            String sortDir) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can export users");
        }

        Sort sort = buildSafeUserSort(sortBy, sortDir);
        List<User> rows = repo.findAll(
                UserSpecification.withFilters(search, role, active),
                PageRequest.of(0, MAX_EXPORT_ROWS, sort)
        ).getContent();

        StringBuilder csv = new StringBuilder();
        csv.append("User ID,Name,Email,Phone,Role,Status,Member Since\r\n");
        for (User u : rows) {
            csv.append(csvCell(u.getUserId()))
                    .append(',').append(csvCell(u.getName()))
                    .append(',').append(csvCell(u.getEmail()))
                    .append(',').append(csvCell(u.getPhone() == null ? "" : u.getPhone()))
                    .append(',').append(csvCell(u.getRole()))
                    .append(',').append(csvCell(u.isActive() ? "ACTIVE" : "INACTIVE"))
                    .append(',').append(csvCell(u.getCreatedAt() == null ? "" : u.getCreatedAt().format(DateTimeFormatter.ISO_LOCAL_DATE)))
                    .append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private Sort buildSafeUserSort(String sortBy, String sortDir) {
        String safeField = sortBy != null && ALLOWED_SORT_FIELDS.contains(sortBy.trim())
                ? sortBy.trim()
                : "userId";
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir)
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        return Sort.by(direction, safeField);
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

    @Override
    public List<UserResponse> getAgents() {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin() && !currentUser.isAgent()) {
            throw new AccessDeniedException("Only support staff can view active agents");
        }
        return repo.findByRoleIgnoreCaseAndActiveTrue(Role.AGENT.name()).stream()
                .map(this::toUserResponse)
                .toList();
    }

    @Override
    @Transactional
    public UserResponse updateUserStatus(Integer userId, boolean active) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can change user status");
        }

        User target = repo.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (!active && Role.fromString(target.getRole()) == Role.ADMIN) {
            throw new AccessDeniedException("Admin accounts cannot be deactivated");
        }
        if (!active && target.getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("Administrators cannot deactivate their own account");
        }

        String oldStatus = target.isActive() ? "ACTIVE" : "INACTIVE";
        String newStatus = active ? "ACTIVE" : "INACTIVE";
        target.setActive(active);
        User saved = repo.save(target);
        if (!oldStatus.equals(newStatus)) {
            auditLogService.recordBusinessEvent(
                    "USER_STATUS_CHANGED", "USER", saved.getUserId(),
                    "Updated account status for " + saved.getName(),
                    oldStatus, newStatus);
        }
        return toUserResponse(saved);
    }

    @Override
    @Transactional
    public UserResponse updateUserRole(Integer userId, String roleValue) {
        SupportUserPrincipal currentUser = SecurityUtils.requireCurrentUser();
        if (!currentUser.isAdmin()) {
            throw new AccessDeniedException("Only administrators can change user roles");
        }

        Role targetRole = Role.fromString(roleValue);
        User target = repo.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (target.getUserId().equals(currentUser.getUserId())) {
            throw new AccessDeniedException("Administrators cannot change their own role");
        }

        Role existingRole = Role.fromString(target.getRole() != null ? target.getRole() : Role.CUSTOMER.name());
        if (targetRole == Role.ADMIN && existingRole != Role.ADMIN) {
            throw new AccessDeniedException("Promoting users to ADMIN through user management is not permitted");
        }
        if (existingRole == Role.ADMIN && targetRole != Role.ADMIN && repo.countByRoleIgnoreCase(Role.ADMIN.name()) <= 1) {
            throw new AccessDeniedException("Cannot demote the last remaining administrator");
        }

        String oldRole = existingRole.name();
        String newRole = targetRole.name();
        target.setRole(newRole);
        User saved = repo.save(target);
        if (!oldRole.equals(newRole)) {
            auditLogService.recordBusinessEvent(
                    "USER_ROLE_CHANGED", "USER", saved.getUserId(),
                    "Updated role for " + saved.getName(),
                    oldRole, newRole);
        }
        return toUserResponse(saved);
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private UserResponse toUserResponse(User user) {
        return new UserResponse(
                user.getUserId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getPhone(),
                user.isActive(),
                user.getCreatedAt(),
                null,
                null
        );
    }

    private UserResponse toAuthResponse(User user, String token) {
        return new UserResponse(
                user.getUserId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getPhone(),
                user.isActive(),
                user.getCreatedAt(),
                token,
                "Bearer"
        );
    }
}
