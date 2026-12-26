package com.vcube.customer_support.service;

import java.util.List;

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

public interface UserService {

    UserResponse register(UserRequest request);

    UserResponse login(String email, String password);

    UserResponse login(String email, String password, String expectedRole);

    void forgotPassword(String email);

    void resetPassword(String token, String password);

    UserResponse getCurrentUser();

    UserResponse updateCurrentUserProfile(UpdateProfileRequest request);

    void changeCurrentUserPassword(ChangePasswordRequest request);

    UserSecurityInfoResponse getCurrentUserSecurityInfo();

    UserPreferencesResponse getCurrentUserPreferences();

    UserPreferencesResponse updateCurrentUserPreferences(UserPreferencesRequest request);

    List<UserResponse> getAllUsers();

    PagedResponse<UserResponse> getUsersPaged(String search, String role, Boolean active, int page, int size);

    PagedResponse<UserResponse> getUsersPaged(
            String search,
            String role,
            Boolean active,
            int page,
            int size,
            String sortBy,
            String sortDir);

    AdminUserSummaryResponse getAdminUserSummary();

    AdminUserDetailResponse getAdminUserDetail(Integer userId);

    byte[] exportUsersCsv(String search, String role, Boolean active, String sortBy, String sortDir);

    List<UserResponse> getAgents();

    UserResponse updateUserStatus(Integer userId, boolean active);

    UserResponse updateUserRole(Integer userId, String role);
}
