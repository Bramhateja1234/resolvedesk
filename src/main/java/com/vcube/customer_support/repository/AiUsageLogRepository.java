package com.vcube.customer_support.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.vcube.customer_support.entity.AiUsageLog;

public interface AiUsageLogRepository extends JpaRepository<AiUsageLog, Long> {

    long countBySuccessTrue();

    long countBySuccessFalse();

    long countByFallbackUsedTrue();

    @Query("SELECT COALESCE(SUM(l.totalTokens), 0) FROM AiUsageLog l")
    long sumTotalTokens();

    @Query("SELECT COALESCE(SUM(l.promptTokens), 0) FROM AiUsageLog l")
    long sumPromptTokens();

    @Query("SELECT COALESCE(SUM(l.completionTokens), 0) FROM AiUsageLog l")
    long sumCompletionTokens();

    @Query("SELECT l FROM AiUsageLog l WHERE l.success = false OR l.fallbackUsed = true ORDER BY l.createdAt DESC")
    List<AiUsageLog> findRecentWarnings(Pageable pageable);
}
