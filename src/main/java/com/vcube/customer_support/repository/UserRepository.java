package com.vcube.customer_support.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.vcube.customer_support.entity.User;

public interface UserRepository extends JpaRepository<User, Integer>, JpaSpecificationExecutor<User> {

    boolean existsByEmail(String email);

    Optional<User> findByEmail(String email);

    Optional<User> findByResetToken(String resetToken);

    long countByRoleIgnoreCase(String role);

    long countByRoleIgnoreCaseAndActiveTrue(String role);

    long countByActiveFalse();

    List<User> findByRoleIgnoreCase(String role);

    List<User> findByRoleIgnoreCaseAndActiveTrue(String role);
}
