SELECT s.code,s.name,s.currency,COUNT(p.id) AS productos,
 COALESCE(SUM(p.active=1),0) AS publicados,COALESCE(SUM(p.active=0),0) AS borradores
 FROM chronicles_shops s LEFT JOIN chronicles_shop_products p ON p.shop_id=s.id GROUP BY s.id,s.code,s.name,s.currency ORDER BY s.id;
SELECT unlock_week,COUNT(*) AS publicados FROM chronicles_shop_products WHERE active=1 GROUP BY unlock_week ORDER BY unlock_week;
SELECT COUNT(*) AS mt_novena FROM chronicles_shop_products WHERE move_generation=9;
SELECT COUNT(*) AS publicados_sin_precio FROM chronicles_shop_products WHERE active=1 AND (price IS NULL OR price=0);
