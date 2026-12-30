import {resetBlock} from './accountReset.js';
import {maintenanceReason} from './accountMaintenance.js';

// These are advisory display guards, not authorization. Mutation endpoints
// independently recheck permissions, locks, identities and current state.
export function adminUserActions(user,{actor,db,season,env=process.env}){
 const self=String(actor)===String(user.id);
 const trainer=['entrenador','usuario'].includes(user.rol);
 const delivery=Boolean(Number(user.delivery_busy));
 const bank=Boolean(Number(user.bank_busy));
 const daily=Boolean(Number(user.daily_busy));
 let reset=resetBlock({env,db,status:season?.status,actor,target:user.id,role:user.rol,demoWeek:season?.demo_week??0})?.message??null;
 if(!reset&&delivery)reset='Hay entregas en curso o en revisión.';
 if(!reset&&bank)reset='Hay operaciones bancarias pendientes.';
 if(!reset&&daily)reset='Hay recompensas diarias en revisión o en curso.';
 const relink=!trainer||self?'Solo se puede cambiar otro entrenador.':!user.discordid?'Asigna Discord antes de cambiar Minecraft.':
  maintenanceReason(env,'CHRONICLES_MINECRAFT_RELINKS')||(delivery?'Hay entregas en curso o en revisión.':bank?'Hay operaciones bancarias pendientes.':null);
 const remove=self?'No puedes eliminar tu propia cuenta.':!trainer?'No se pueden eliminar cuentas administrativas.':
  user.discordid||user.minecraftuuid?'Cuenta vinculada: conserva su identidad y utiliza reinicio de progreso.':
  Number(user.has_history)?'La cuenta tiene historial. Requiere revisión manual.':null;
 const password=!trainer||self?'Usa Mi cuenta para cambiar tu propia contraseña o selecciona otro entrenador.':null;
 return {reset_enabled:!reset,reset_reason:reset,relink_enabled:!relink,relink_reason:relink,
  delete_enabled:!remove,delete_reason:remove,password_enabled:!password,password_reason:password,role_edit_enabled:!self};
}
