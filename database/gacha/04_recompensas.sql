-- Ejecutar ANTES de iniciar el backend actualizado. Repetible; no altera premios existentes.
ALTER TABLE chronicles_shop_order_lines
 MODIFY COLUMN state ENUM('pending','processing','completed','review','unclaimed','rejected') NOT NULL DEFAULT 'pending';
