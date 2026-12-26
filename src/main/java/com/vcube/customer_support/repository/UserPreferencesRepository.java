package com.vcube.customer_support.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.vcube.customer_support.entity.UserPreferences;

public interface UserPreferencesRepository extends JpaRepository<UserPreferences, Integer> {
}
