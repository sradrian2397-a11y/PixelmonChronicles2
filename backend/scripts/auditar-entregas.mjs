import {pool} from '../config/db.js';
import {previewGive} from '../services/itemDelivery.js';
let exit=0;
try{
    const [rows]=await pool.query("SELECT p.id,p.name,p.registry_id,p.components,p.active,s.code AS shop FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE p.delivery='item' ORDER BY p.id");
    let checked=0,activeInvalid=0,draftInvalid=0;
    for(const row of rows){
        try{previewGive(row.registry_id,row.components);checked++;}
        catch(e){
            if(row.active){activeInvalid++;console.error('PUBLICADO SIN VALIDAR:',row.id,row.name,row.registry_id||'(sin identificador)',e.message);}
            else{draftInvalid++;console.log('Borrador por verificar:',row.id,row.name);}
        }
    }
    console.log('Productos físicos:',rows.length,'| Verificados:',checked,'| Borradores por verificar:',draftInvalid,'| Publicados sin validar:',activeInvalid);
    if(activeInvalid)exit=1;
}catch(e){console.error('No se pudo auditar la base de datos:',e.code||e.message);exit=1;}
finally{await pool.end();process.exitCode=exit;}
