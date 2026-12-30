CREATE TABLE IF NOT EXISTS chronicles_gacha_admin_audit (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 line_id INT UNSIGNED NOT NULL,
 user_id VARCHAR(100) NOT NULL,
 admin_id VARCHAR(100) NOT NULL,
 action ENUM('restore','claim') NOT NULL,
 previous_state VARCHAR(32) NOT NULL,
 previous_decision VARCHAR(32) NULL,
 reason VARCHAR(250) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY ix_gacha_audit_user(user_id,created_at),
 KEY ix_gacha_audit_line(line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
