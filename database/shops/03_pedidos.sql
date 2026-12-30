-- Ejecutar únicamente en la base de pruebas que comparte el banco.
-- Requiere 01_bank.sql y 03_vinculacion.sql del banco, y catálogo instalado.
ALTER TABLE chronicles_bank_operations MODIFY kind ENUM('casino','blackjack','conversion','admin','deposit','shop') NOT NULL;
CREATE TABLE IF NOT EXISTS chronicles_shop_orders (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id VARCHAR(100) NOT NULL,
 discord_id VARCHAR(100) NOT NULL,
 minecraft_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 minecraft_name VARCHAR(16) NOT NULL,
 season_id INT UNSIGNED NOT NULL,
 request_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 pd BIGINT UNSIGNED NOT NULL, pc BIGINT UNSIGNED NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY ix_shop_order_user (user_id,created_at),
 KEY ix_shop_order_uuid (minecraft_uuid,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chronicles_shop_order_lines (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 product_id INT UNSIGNED NOT NULL,
 name VARCHAR(200) NOT NULL,
 currency ENUM('PD','PC') NOT NULL,
 subtotal BIGINT UNSIGNED NOT NULL,
 units INT UNSIGNED NOT NULL,
 delivered INT UNSIGNED NOT NULL DEFAULT 0,
 delivery ENUM('item','manual','key') NOT NULL,
 snapshot JSON NOT NULL,
 state ENUM('pending','processing','completed','review') NOT NULL DEFAULT 'pending',
 attempt CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 attempt_units INT UNSIGNED NULL,
 attempt_at DATETIME NULL,
 completed_by VARCHAR(100) NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 KEY ix_shop_pending(state,delivery,id),
 UNIQUE KEY uq_shop_attempt(attempt),
 KEY ix_shop_limits(product_id,order_id),
 FOREIGN KEY (order_id) REFERENCES chronicles_shop_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chronicles_shop_delivery_receipts (
 attempt CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 line_id INT UNSIGNED NOT NULL,
 result ENUM('delivered','deferred','review') NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(line_id) REFERENCES chronicles_shop_order_lines(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
