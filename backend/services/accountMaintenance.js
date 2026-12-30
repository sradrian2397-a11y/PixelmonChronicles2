export function maintenanceReason(env,flag){
 if(env[flag]!=='1')return 'Activa el modo de mantenimiento de esta operación.';
 if(env.CHRONICLES_SHOP_CHECKOUT==='1')return 'Desactiva las compras durante el mantenimiento.';
 if(env.CHRONICLES_ADMIN_REWARD_TESTS==='1')return 'Desactiva las pruebas administrativas de recompensas.';
 if(/^[a-f0-9]{64}$/.test(env.CHRONICLES_DELIVERY_KEY||''))return 'Desconecta el puente de entrega durante el mantenimiento.';
 return null;
}
