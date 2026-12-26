-- V4: Category lifecycle management (active flag, creation timestamp, optimistic lock version)
-- Compatible with MySQL 8 and H2 MySQL-mode without altering existing category/ticket/KB rows.

ALTER TABLE categories ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE categories ADD COLUMN created_at DATETIME(6) NULL;
ALTER TABLE categories ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
UPDATE categories SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL;
CREATE INDEX idx_categories_active ON categories (active);
