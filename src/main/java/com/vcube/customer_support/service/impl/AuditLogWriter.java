package com.vcube.customer_support.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import com.vcube.customer_support.entity.AuditLog;
import com.vcube.customer_support.repository.AuditLogRepository;

/**
 * Provides a genuine isolated REQUIRES_NEW transaction whose catch block sits
 * OUTSIDE the transaction boundary so rollback-only inner failures never leak
 * UnexpectedRollbackException into callers.
 */
@Component
public class AuditLogWriter {

    private static final Logger log = LoggerFactory.getLogger(AuditLogWriter.class);

    private final AuditLogRepository auditLogRepository;
    private final TransactionTemplate requiresNewTx;

    public AuditLogWriter(
            AuditLogRepository auditLogRepository,
            PlatformTransactionManager transactionManager) {
        this.auditLogRepository = auditLogRepository;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void writeIndependent(AuditLog entry) {
        try {
            requiresNewTx.executeWithoutResult(status -> auditLogRepository.saveAndFlush(entry));
        } catch (RuntimeException ex) {
            log.warn("Independent audit write failed for action={} resource={}: {}",
                    entry.getActionType(), entry.getResourceType(), ex.getMessage());
        }
    }
}
