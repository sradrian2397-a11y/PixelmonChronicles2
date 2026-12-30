CREATE TABLE IF NOT EXISTS chronicles_gacha_settings (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 interactive_animation TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;
INSERT IGNORE INTO chronicles_gacha_settings(id,interactive_animation) VALUES (1,1);

CREATE TABLE IF NOT EXISTS chronicles_image_aliases (
 source_path VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
 target_path VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY ix_image_target(target_path)
) ENGINE=InnoDB;
