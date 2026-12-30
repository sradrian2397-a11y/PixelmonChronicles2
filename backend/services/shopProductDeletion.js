const fail=(status,message)=>Object.assign(new Error(message),{status});
// Checkout locks the same catalog row before committing a purchase.
// Never remove history, outstanding deliveries, or shared image files.
export async function deleteShopProduct(pool,id){
 if(!Number.isSafeInteger(id)||id<1||id>2147483647)throw fail(400,'Identificador inválido.');
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute('SELECT id,delivery,code FROM chronicles_shop_products WHERE id=? FOR UPDATE',[id]);
  if(!rows.length)throw fail(404,'Producto no encontrado.');
  if(rows[0].delivery==='key'||rows[0].code==='service-3')throw fail(409,'Las llaves están vinculadas al gacha. Desactiva el producto en lugar de eliminarlo.');
  const [orders]=await c.execute('SELECT id FROM chronicles_shop_order_lines WHERE product_id=? LIMIT 1 FOR UPDATE',[id]);
  if(orders.length)throw fail(409,'Este producto tiene compras registradas. Despublícalo para conservar su historial y sus entregas.');
  const [r]=await c.execute('DELETE FROM chronicles_shop_products WHERE id=?',[id]);
  if(r.affectedRows!==1)throw fail(409,'El producto ha cambiado. Recarga el catálogo.');
  await c.commit();
  return {message:'Producto eliminado. Las imágenes y pedidos se conservan.'};
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}
