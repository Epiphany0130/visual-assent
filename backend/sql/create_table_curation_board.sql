CREATE TABLE IF NOT EXISTS curation_board (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    prompt VARCHAR(500) NOT NULL,
    snapshot JSON NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX idx_curation_board_owner (user_id, created_at)
) DEFAULT CHARSET=utf8mb4;
