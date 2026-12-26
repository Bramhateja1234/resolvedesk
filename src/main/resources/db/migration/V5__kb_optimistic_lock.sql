-- V5: Knowledge Base optimistic locking version and status/category lookup index
-- Compatible with MySQL 8 and H2 MySQL-mode without altering existing article/category records.

ALTER TABLE knowledge_articles ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
CREATE INDEX idx_kb_published_category ON knowledge_articles (published, category_id);
