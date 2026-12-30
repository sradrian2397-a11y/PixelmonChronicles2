-- Precios PC revisados conforme a la consulta del administrador.
-- No modifica descripciones, semanas, imágenes, disponibilidad de los productos existentes.
-- No modifica service-1, service-5 ni service-6.
START TRANSACTION;

UPDATE chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server' AND s.currency='PC'
SET p.price=CASE p.code
 WHEN 'key-1' THEN 1000
 WHEN 'key-2' THEN 3000
 WHEN 'key-3' THEN 7500
 WHEN 'key-4' THEN 15000
 WHEN 'service-2' THEN 15000
 WHEN 'service-3' THEN 50000
 WHEN 'service-4' THEN 150000
 WHEN 'service-7' THEN 15000
 WHEN 'service-8' THEN 40000
 ELSE p.price END,
 p.name=CASE WHEN p.code='service-7' THEN 'Modificación de 1 IV' ELSE p.name END
WHERE (p.delivery='key' AND p.code IN ('key-1','key-2','key-3','key-4'))
   OR (p.delivery='manual' AND p.code IN ('service-2','service-3','service-4','service-7','service-8'));

-- Nuevo servicio. Hereda la categoría, semana y publicación del servicio de un IV.
-- No sobrescribe un service-9 previamente existente.
INSERT INTO chronicles_shop_products
(shop_id,code,name,description,category,subcategory,registry_id,components,image,
 price,npc_price,discount5,discount10,unlock_week,active,player_limit,delivery)
SELECT s.id,'service-9','Mejora de los 6 IVs',
 'Canjeable para modificar los seis IVs de un solo Pokémon a los valores que prefieras (de 0 a 31).',
 p.category,p.subcategory,NULL,'{}','/img/shops/artwork/chronicles_service_iv_all.webp',
 80000,NULL,NULL,NULL,p.unlock_week,p.active,NULL,'manual'
FROM chronicles_shops s
JOIN chronicles_shop_products p ON p.shop_id=s.id AND p.code='service-7' AND p.delivery='manual'
WHERE s.code='server' AND s.currency='PC'
ON DUPLICATE KEY UPDATE code=VALUES(code);

COMMIT;

SELECT p.code,p.name,p.description,p.price AS precio_PC,p.unlock_week AS semana,
 p.active AS publicado,p.category,p.subcategory,p.image,p.delivery,p.player_limit
FROM chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server' AND s.currency='PC'
ORDER BY p.code;
