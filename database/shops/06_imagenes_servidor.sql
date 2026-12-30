-- Actualiza exclusivamente las imágenes de los 12 productos originales de la tienda Servidor.
-- Conserva los gráficos que el administrador haya seleccionado previamente.
UPDATE chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server' AND s.currency='PC'
SET p.image=CASE p.code
 WHEN 'key-1' THEN '/img/shops/artwork/chronicles_key_poke.webp'
 WHEN 'key-2' THEN '/img/shops/artwork/chronicles_key_super.webp'
 WHEN 'key-3' THEN '/img/shops/artwork/chronicles_key_ultra.webp'
 WHEN 'key-4' THEN '/img/shops/artwork/chronicles_key_master.webp'
 WHEN 'service-1' THEN '/img/shops/artwork/chronicles_service_rename.webp'
 WHEN 'service-2' THEN '/img/shops/artwork/chronicles_service_form.webp'
 WHEN 'service-3' THEN '/img/shops/artwork/chronicles_service_shiny-random.webp'
 WHEN 'service-4' THEN '/img/shops/artwork/chronicles_service_shiny-choice.webp'
 WHEN 'service-5' THEN '/img/shops/artwork/chronicles_service_nature.webp'
 WHEN 'service-6' THEN '/img/shops/artwork/chronicles_service_ability.webp'
 WHEN 'service-7' THEN '/img/shops/artwork/chronicles_service_iv.webp'
 WHEN 'service-8' THEN '/img/shops/artwork/chronicles_service_ev.webp'
 ELSE p.image END
WHERE p.code IN ('key-1','key-2','key-3','key-4','service-1','service-2','service-3','service-4','service-5','service-6','service-7','service-8')
AND (p.image IS NULL OR p.image='');

SELECT p.code,p.name,p.price,p.unlock_week,p.active,p.image
FROM chronicles_shop_products p
JOIN chronicles_shops s ON s.id=p.shop_id AND s.code='server'
ORDER BY p.code;
