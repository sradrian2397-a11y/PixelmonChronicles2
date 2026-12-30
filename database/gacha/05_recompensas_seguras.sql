-- Primero detener el backend (y cualquier trabajador que entregue premios).
-- Repetible. No modifica contadores, balances, tiradas ni compras.
-- Una cadena vacía es el valor inválido de ENUM en una conexión no estricta.
-- Normalizar solo premios de gachapón con ese valor y sin entregas ni intentos.
UPDATE chronicles_shop_order_lines l
JOIN chronicles_shop_orders o ON o.id=l.order_id
SET l.state='pending',
    l.snapshot=JSON_SET(l.snapshot,'$.claimDecision','undecided')
WHERE l.product_id=0 AND l.state='' AND l.delivered=0
 AND l.attempt IS NULL AND l.attempt_at IS NULL AND l.completed_by IS NULL
 AND JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimRequired'))='true'
 AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimDecision')),'undecided')='undecided'
 AND NOT EXISTS(SELECT 1 FROM chronicles_shop_delivery_receipts r WHERE r.line_id=l.id)
 AND (EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=o.id AND w.user_id=o.user_id)
   OR EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=o.id AND g.user_id=o.user_id));

ALTER TABLE chronicles_shop_order_lines
 MODIFY COLUMN state ENUM('pending','processing','completed','review','unclaimed','rejected') NOT NULL DEFAULT 'pending';

-- Solo las filas explícitamente marcadas como no decididas son recuperables
-- automáticamente. El anterior código no distinguía un pending ya reclamado de
-- uno mal guardado. No se presupone que los pending antiguos fueran rechazados o reclamados.
UPDATE chronicles_shop_order_lines l
JOIN chronicles_shop_orders o ON o.id=l.order_id
SET l.state='unclaimed'
WHERE l.product_id=0 AND l.state='pending' AND l.delivered=0
 AND l.attempt IS NULL AND l.attempt_at IS NULL AND l.completed_by IS NULL
 AND JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimRequired'))='true'
 AND JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimDecision'))='undecided'
 AND NOT EXISTS(SELECT 1 FROM chronicles_shop_delivery_receipts r WHERE r.line_id=l.id)
 AND (EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=o.id AND w.user_id=o.user_id)
   OR EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=o.id AND g.user_id=o.user_id));
SHOW COLUMNS FROM chronicles_shop_order_lines LIKE 'state';
