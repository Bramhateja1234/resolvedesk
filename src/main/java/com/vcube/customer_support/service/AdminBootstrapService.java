package com.vcube.customer_support.service;

import com.vcube.customer_support.dto.AdminBootstrapRequest;
import com.vcube.customer_support.dto.UserResponse;

public interface AdminBootstrapService {

    boolean isBootstrapAvailable();

    UserResponse bootstrapInitialAdmin(AdminBootstrapRequest request, String headerToken);
}
