import {canonicalRole} from './adminAccounts.js';
const fields=['pokedolares','pokecoins','Key1','Key2','Key3','Key4'];
const tokenTables={Key5:'chronicles_shiny_tickets',Key6:'chronicles_weekly_tickets'};
const max=18446744073709551615n;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function balance(value){
    if((typeof value!=='string'&&!(typeof value==='number'&&Number.isSafeInteger(value)))||!/^\d{1,20}$/.test(String(value))||BigInt(value)>max)throw fail('Saldo no válido. Introduce un número entero no negativo.');
    return BigInt(value).toString();
}
const role=canonicalRole;
function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
export function parseAdminEdit(body){
    if(!/^\d+$/.test(String(body.id)))throw fail('Usuario no válido.');
    const values=Object.fromEntries(fields.map(k=>[k,balance(body[k])]));
    values.rol=role(body.rol);
    // Previous clients sent ticket balances as read-only data. Only explicit changes count.
    if(body.expected==null&&body.tokenChanges!==undefined)throw fail('Actualiza la página antes de editar medallones.');
    const expected=body.expected===undefined?null:body.expected;
    if(expected!==null&&!object(expected))throw fail('Datos originales no válidos.');
    const changes={};
    for(const k of [...fields,'rol']){
        const original=expected===null?null:(k==='rol'?role(expected[k]):balance(expected[k]));
        if(original!==values[k])changes[k]={expected:original,value:values[k]};
    }
    const tokens={};
    if(body.tokenChanges!==undefined){
        if(!object(body.tokenChanges))throw fail('Cambios de medallones no válidos.');
        for(const [k,v] of Object.entries(body.tokenChanges)){
            if(!Object.hasOwn(tokenTables,k)||!object(v))throw fail('Tipo de ticket no válido.');
            const original=balance(v.expected),value=balance(v.value);
            if(original!==value)tokens[k]={expected:original,value};
        }
    }
    return {changes,tokens};
}
function verify(actual,change){
    if(change.expected!==null&&actual!==change.expected)throw fail('El saldo o rol ha cambiado mientras editabas. Cierra el formulario, actualiza y vuelve a intentarlo.',409);
}
export async function applyAdminEdit(conn,id,edit){
    const [users]=await conn.execute('SELECT CAST(discordid AS CHAR) AS discordid, rol FROM users WHERE id=? FOR UPDATE',[id]);
    if(users.length!==1)throw fail('Usuario no encontrado.',404);
    const discord=users[0].discordid;
    if(!discord){
        if(fields.some(k=>Object.hasOwn(edit.changes,k))||Object.keys(edit.tokens).length)throw fail('El usuario no tiene un monedero vinculado.',409);
        if(edit.changes.rol){verify(role(users[0].rol),edit.changes.rol);await conn.execute('UPDATE users SET rol=? WHERE id=?',[edit.changes.rol.value,id]);}
        return [];
    }
    // Same user -> wallet -> token row lock order used by purchases and rolls.
    const [wallet]=await conn.execute('SELECT '+fields.map(k=>'CAST('+k+' AS CHAR) AS '+k).join(',')+' FROM coins WHERE BINARY id=BINARY ? FOR UPDATE',[discord]);
    if(wallet.length!==1)throw fail('El usuario no tiene un monedero vinculado.',409);
    const {changes,tokens}=edit;
    if(changes.rol)verify(role(users[0].rol),changes.rol);
    const keys=fields.filter(k=>Object.hasOwn(changes,k));
    for(const k of keys)verify(balance(wallet[0][k]),changes[k]);
    const audited=[];
    for(const k of ['Key5','Key6']){
        if(!tokens[k])continue;
        const table=tokenTables[k];
        const [rows]=await conn.execute('SELECT CAST(quantity AS CHAR) AS quantity FROM '+table+' WHERE discord_id=? FOR UPDATE',[discord]);
        const before=balance(rows[0]?.quantity??'0');
        verify(before,tokens[k]);
        await conn.execute('INSERT INTO '+table+' (discord_id,quantity) VALUES (?,?) ON DUPLICATE KEY UPDATE quantity=VALUES(quantity)',[discord,tokens[k].value]);
        audited.push({token:k,before,after:tokens[k].value});
    }
    if(changes.rol)await conn.execute('UPDATE users SET rol=? WHERE id=?',[changes.rol.value,id]);
    if(keys.length)await conn.execute('UPDATE coins SET '+keys.map(k=>k+'=?').join(',')+' WHERE BINARY id=BINARY ?',[...keys.map(k=>changes[k].value),discord]);
    return audited;
}
