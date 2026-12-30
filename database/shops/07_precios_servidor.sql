-- Pixelmon Chronicles 2: precios iniciales en Pokecoins (moneda del juego).
-- No publica borradores, no cambia semanas, imagenes, saldos ni pedidos.
-- Se limita a los 12 productos originales de la tienda Servidor.
START TRANSACTION;
UPDATE chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server' AND s.currency='PC'
SET p.price=CASE p.code
 WHEN 'key-1' THEN 100
 WHEN 'key-2' THEN 300
 WHEN 'key-3' THEN 750
 WHEN 'key-4' THEN 1500
 WHEN 'service-1' THEN 250
 WHEN 'service-2' THEN 1500
 WHEN 'service-3' THEN 5000
 WHEN 'service-4' THEN 15000
 WHEN 'service-5' THEN 2000
 WHEN 'service-6' THEN 3000
 WHEN 'service-7' THEN 8000
 WHEN 'service-8' THEN 4000
 ELSE p.price END
WHERE (p.delivery='key' AND p.code IN ('key-1','key-2','key-3','key-4'))
   OR (p.delivery='manual' AND p.code IN ('service-1','service-2','service-3','service-4','service-5','service-6','service-7','service-8'));
COMMIT;

SELECT p.code,p.name,p.price AS precio_PC,p.unlock_week AS semana,p.active AS publicado,p.delivery
FROM chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server' AND s.currency='PC'
WHERE p.code IN ('key-1','key-2','key-3','key-4','service-1','service-2','service-3','service-4','service-5','service-6','service-7','service-8')
ORDER BY p.code;
