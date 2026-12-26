-- V3: Immutable audit logs and security activity tracking (MySQL 8 & H2 MySQL-mode compatible)

CREATE TABLE IF NOT EXISTS audit_logs (
    audit_id BIGINT NOT NULL AUTO_INCREMENT,
    actor_user_id INT NULL,
    actor_name_snapshot VARCHAR(160) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action_type VARCHAR(64) NOT NULL,
    resource_type VARCHAR(48) NOT NULL,
    resource_id VARCHAR(64) NULL,
    description VARCHAR(500) NOT NULL,
    old_value VARCHAR(500) NULL,
    new_value VARCHAR(500) NULL,
    outcome VARCHAR(16) NOT NULL,
    ip_address VARCHAR(64) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (audit_id),
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_action (action_type),
    INDEX idx_audit_resource (resource_type, resource_id),
    INDEX idx_audit_actor (actor_user_id, actor_role),
    INDEX idx_audit_outcome (outcome)
);
