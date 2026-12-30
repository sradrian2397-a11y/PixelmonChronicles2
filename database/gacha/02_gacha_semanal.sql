-- Migración aditiva. Conserva pedidos, saldos, temporadas y llaves existentes.
CREATE TABLE IF NOT EXISTS chronicles_weekly_tickets (
 discord_id VARCHAR(100) NOT NULL PRIMARY KEY,
 quantity BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chronicles_weekly_pity (
 discord_id VARCHAR(100) NOT NULL,
 season_id INT UNSIGNED NOT NULL,
 counters JSON NOT NULL,
 total BIGINT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY (discord_id,season_id),
 CONSTRAINT fk_weekly_pity_season FOREIGN KEY(season_id) REFERENCES chronicles_seasons(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chronicles_weekly_rolls (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id VARCHAR(100) NOT NULL,
 season_id INT UNSIGNED NOT NULL,
 week_number TINYINT UNSIGNED NOT NULL,
 pulls TINYINT UNSIGNED NOT NULL,
 result JSON NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY ix_weekly_rolls_user(user_id,created_at),
 CONSTRAINT fk_weekly_order FOREIGN KEY(id) REFERENCES chronicles_shop_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chronicles_weekly_grants (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 discord_id VARCHAR(100) NOT NULL,
 admin_id VARCHAR(100) NOT NULL,
 quantity INT UNSIGNED NOT NULL,
 reason VARCHAR(200) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Inicializa el producto SOLO si no existía; no modifica los otros productos ni
-- sobrescribe futuras modificaciones del propio producto.
INSERT INTO chronicles_shop_products
(shop_id,code,name,description,category,subcategory,registry_id,components,image,price,discount5,discount10,unlock_week,active,player_limit,delivery)
SELECT id,'key-weekly','Llave Semanal','Llave de invocación dimensional. Una llave equivale a una tirada del Gachapón Semanal.','Llaves','',NULL,'{}','/img/shops/artwork/chronicles_key_weekly.webp',2000,NULL,NULL,1,1,NULL,'key'
FROM chronicles_shops WHERE code='server' AND currency='PC'
ON DUPLICATE KEY UPDATE code=VALUES(code);

SELECT p.code,p.name,p.price,p.active,p.player_limit FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND p.code='key-weekly';
