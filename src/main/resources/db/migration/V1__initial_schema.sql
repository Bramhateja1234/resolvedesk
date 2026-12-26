-- V1: Initial schema for Customer Support Management System (MySQL 8 & H2 MySQL-mode compatible)

CREATE TABLE IF NOT EXISTS users (
    user_id INT NOT NULL AUTO_INCREMENT,
    name VARCHAR(255),
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(255),
    role VARCHAR(255),
    active BOOLEAN DEFAULT TRUE,
    created_at DATETIME(6),
    reset_token VARCHAR(255),
    reset_token_expiry DATETIME(6),
    PRIMARY KEY (user_id),
    CONSTRAINT uk_users_email UNIQUE (email),
    INDEX idx_users_role (role),
    INDEX idx_users_reset_token (reset_token),
    INDEX idx_users_active (active)
);

CREATE TABLE IF NOT EXISTS categories (
    category_id INT NOT NULL AUTO_INCREMENT,
    category_name VARCHAR(255) NOT NULL,
    description VARCHAR(255),
    PRIMARY KEY (category_id),
    CONSTRAINT uk_categories_name UNIQUE (category_name)
);

CREATE TABLE IF NOT EXISTS tickets (
    ticket_id BIGINT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    category_id INT,
    assigned_agent_id INT,
    subject VARCHAR(255),
    description TEXT,
    priority VARCHAR(255),
    sentiment VARCHAR(255),
    sentiment_analyzed_at DATETIME(6),
    predicted_category_id INT,
    predicted_category_name VARCHAR(255),
    predicted_priority VARCHAR(255),
    ai_issue_summary TEXT,
    suggested_department VARCHAR(255),
    ai_keywords VARCHAR(255),
    status VARCHAR(255),
    suggested_resolution TEXT,
    ai_summary_json TEXT,
    summary_generated_at DATETIME(6),
    summary_comment_count INT,
    feedback_rating INT,
    feedback_comment TEXT,
    resolved_at DATETIME(6),
    closed_at DATETIME(6),
    created_at DATETIME(6),
    updated_at DATETIME(6),
    version BIGINT,
    PRIMARY KEY (ticket_id),
    CONSTRAINT fk_tickets_customer FOREIGN KEY (user_id) REFERENCES users (user_id),
    CONSTRAINT fk_tickets_category FOREIGN KEY (category_id) REFERENCES categories (category_id) ON DELETE SET NULL,
    CONSTRAINT fk_tickets_assigned_agent FOREIGN KEY (assigned_agent_id) REFERENCES users (user_id) ON DELETE SET NULL,
    INDEX idx_tickets_customer (user_id),
    INDEX idx_tickets_agent (assigned_agent_id),
    INDEX idx_tickets_category (category_id),
    INDEX idx_tickets_status (status),
    INDEX idx_tickets_priority (priority),
    INDEX idx_tickets_created_at (created_at)
);

CREATE TABLE IF NOT EXISTS ticket_assignments (
    assignment_id BIGINT NOT NULL AUTO_INCREMENT,
    ticket_id BIGINT,
    agent_id INT,
    assigned_by INT,
    assigned_at DATETIME(6),
    assignment_status VARCHAR(255),
    PRIMARY KEY (assignment_id),
    CONSTRAINT fk_assignments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets (ticket_id) ON DELETE CASCADE,
    CONSTRAINT fk_assignments_agent FOREIGN KEY (agent_id) REFERENCES users (user_id),
    CONSTRAINT fk_assignments_assigned_by FOREIGN KEY (assigned_by) REFERENCES users (user_id),
    INDEX idx_assignments_ticket (ticket_id),
    INDEX idx_assignments_agent (agent_id)
);

CREATE TABLE IF NOT EXISTS ticket_comments (
    comment_id BIGINT NOT NULL AUTO_INCREMENT,
    ticket_id BIGINT,
    user_id INT,
    comment TEXT,
    comment_type VARCHAR(255),
    rating INT,
    created_at DATETIME(6),
    PRIMARY KEY (comment_id),
    CONSTRAINT fk_comments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets (ticket_id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users (user_id),
    INDEX idx_comments_ticket_created (ticket_id, created_at)
);

CREATE TABLE IF NOT EXISTS knowledge_articles (
    article_id BIGINT NOT NULL AUTO_INCREMENT,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category_id INT,
    tags VARCHAR(255),
    published BOOLEAN DEFAULT FALSE,
    author_id INT,
    created_at DATETIME(6),
    updated_at DATETIME(6),
    PRIMARY KEY (article_id),
    CONSTRAINT fk_kb_category FOREIGN KEY (category_id) REFERENCES categories (category_id) ON DELETE SET NULL,
    CONSTRAINT fk_kb_author FOREIGN KEY (author_id) REFERENCES users (user_id) ON DELETE SET NULL,
    INDEX idx_kb_published_updated (published, updated_at),
    INDEX idx_kb_category (category_id)
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    feature VARCHAR(255),
    model VARCHAR(255),
    success BOOLEAN NOT NULL,
    fallback_used BOOLEAN NOT NULL,
    prompt_tokens INT,
    completion_tokens INT,
    total_tokens INT,
    latency_ms BIGINT NOT NULL,
    error_type VARCHAR(255),
    created_at DATETIME(6),
    PRIMARY KEY (id),
    INDEX idx_ai_usage_feature (feature),
    INDEX idx_ai_usage_created (created_at)
);
