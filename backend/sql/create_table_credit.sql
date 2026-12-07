CREATE TABLE IF NOT EXISTS credit_account (
    user_id BIGINT PRIMARY KEY,
    gift_month CHAR(7) NOT NULL,
    gift_balance INT NOT NULL,
    purchased_balance INT NOT NULL DEFAULT 0,
    pricing_version INT NOT NULL DEFAULT 2
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_entry (
    id VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL,
    action VARCHAR(24) NOT NULL,
    state VARCHAR(12) NOT NULL,
    gift_month CHAR(7) NOT NULL,
    gift_points INT NOT NULL DEFAULT 0,
    purchased_points INT NOT NULL DEFAULT 0,
    reference VARCHAR(100) UNIQUE,
    operator_id BIGINT,
    task_id BIGINT UNIQUE,
    expires_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX credit_entry_user_created (user_id, created_at),
    INDEX credit_entry_user_pending (user_id, state, expires_at)
) ENGINE=InnoDB;
