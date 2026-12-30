-- Migración aditiva: conserva tablas, premios, llaves, catálogo y cola anterior.
CREATE TABLE IF NOT EXISTS chronicles_shiny_tickets (
 discord_id VARCHAR(100) NOT NULL PRIMARY KEY,
 quantity BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chronicles_gacha_rolls (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 user_id VARCHAR(100) NOT NULL,
 key_type TINYINT UNSIGNED NOT NULL,
 item JSON NOT NULL,
 roulette JSON NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY ix_gacha_user (user_id,created_at),
 CONSTRAINT fk_chronicles_gacha_order FOREIGN KEY (id) REFERENCES chronicles_shop_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
 'users','coins','chronicles_verified_links','chronicles_seasons','chronicles_season_weeks',
 'chronicles_shops','chronicles_shop_products','gacha_keys_config','gacha_items',
 'chronicles_shiny_tickets','chronicles_gacha_rolls','chronicles_shop_orders','chronicles_shop_order_lines')
ORDER BY TABLE_NAME;
SELECT key_type,rareza,probabilidad FROM gacha_keys_config ORDER BY key_type,rareza;
SELECT id,name,rareza,peso,comando_mc FROM gacha_items ORDER BY rareza,id;
SELECT COUNT(*) AS usuarios_con_premios_legados FROM users WHERE pending_gacha IS NOT NULL AND pending_gacha<>'';
