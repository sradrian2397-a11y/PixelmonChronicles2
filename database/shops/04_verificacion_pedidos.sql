SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
 WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN
 ('users','coins','chronicles_verified_links','chronicles_bank_operations',
 'chronicles_shops','chronicles_shop_products','chronicles_shop_orders',
 'chronicles_shop_order_lines','chronicles_shop_delivery_receipts')
 ORDER BY TABLE_NAME;
SELECT COUNT(*) AS vinculos_verificados FROM chronicles_verified_links;
SELECT id,state,delivery,units,delivered FROM chronicles_shop_order_lines ORDER BY id DESC LIMIT 20;
SELECT COUNT(*) AS pedidos FROM chronicles_shop_orders;
