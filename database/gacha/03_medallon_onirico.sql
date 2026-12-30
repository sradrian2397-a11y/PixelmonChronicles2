-- Solo cambia presentación. No cambia códigos internos, precios, monedas, saldos ni historial.
UPDATE chronicles_shops SET name='Chronicles' WHERE code='server' AND currency='PC';
UPDATE chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id
SET p.name='Medallón Onírico',p.description='Medallón de los sueños y las pesadillas. Permite realizar una tirada del Gachapón Semanal.',p.category='Medallones',p.image='/img/shops/artwork/chronicles_medallion_weekly.webp'
WHERE s.code='server' AND s.currency='PC' AND p.code='key-weekly';
SELECT p.code,p.name,p.description,p.price,p.image,s.name AS tienda FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.code='key-weekly';
