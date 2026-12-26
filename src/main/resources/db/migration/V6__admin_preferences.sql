-- V6: Persistent per-user account and notification preferences (non-secret settings only)
-- Compatible with MySQL 8 and H2 MySQL-mode without altering existing user records or V1-V5 migrations.

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id INT NOT NULL,
    theme VARCHAR(16) NOT NULL DEFAULT 'LIGHT',
    language VARCHAR(16) NOT NULL DEFAULT 'en',
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    date_format VARCHAR(16) NOT NULL DEFAULT 'YYYY-MM-DD',
    email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    in_app_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    ticket_assignment_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    ticket_status_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    system_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_user_prefs_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);
