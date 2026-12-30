import {available,packPrice} from './shopRules.js';
import {isMedallion,WEEKLY_PURCHASE_LIMIT} from './weeklyPurchaseLimit.js';
import {prepareItem,resolveItem} from './itemDelivery.js';
const invalid=message=>Object.assign(new Error(message),{status:400});
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function validateCart(raw){
    if(!Array.isArray(raw)||raw.length<1||raw.length>200)throw invalid('Carrito no válido.');
    const seen=new Set();
    return raw.map(l=>{
        if(!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).length!==3||
            !Object.hasOwn(l,'id')||!Object.hasOwn(l,'size')||!Object.hasOwn(l,'qty')||
            !int(l.id,1,2147483647)||![1,5,10].includes(l.size)||!int(l.qty,1,Math.floor(2000/l.size)))throw invalid('Línea del carrito no válida.');
        const key=l.id+':'+l.size;
        if(seen.has(key))throw invalid('Hay líneas duplicadas en el carrito.');
        seen.add(key);
        return {id:l.id,size:l.size,qty:l.qty};
    });
}
// The promotional line is not a purchasable catalog product. ID 0 is reserved
// for server-generated gifts and is rejected by validateCart.
export const HONOR_BALL_GIFT_ID=0;
const NORMAL_BALL='pixelmon:poke_ball[pixelmon:poke_ball=poke_ball]';
export function earnsHonorBall(product){
    if(product?.delivery!=='item'||product.registry_id!=='pixelmon:poke_ball')return false;
    try{return resolveItem(product.registry_id,product.components).argument===NORMAL_BALL;}catch{return false;}
}
// The caller must pass rows read from MariaDB, not data taken from the client.
// Quote is read-only. Checkout must later call again under its transaction and enforce historical limits.
export function createCartQuote(raw,products,season){
    const lines=validateCart(raw);
    const byId=new Map(products.map(p=>[p.id,p]));
    const totals={PD:0,PC:0}, perProduct=new Map();
    const snapshots=lines.map(l=>{
        const p=byId.get(l.id);
        if(!p||!available(p,season))throw invalid('Hay productos del carrito que ya no están disponibles.');
        if(!['PD','PC'].includes(p.currency))throw invalid('Moneda del producto no válida.');
        const units=l.size*l.qty, price=packPrice(p,l.size), subtotal=price*l.qty;
        const sum=(perProduct.get(l.id)||0)+units;perProduct.set(l.id,sum);
        if(isMedallion(p)&&sum>WEEKLY_PURCHASE_LIMIT)throw invalid('Máximo 10 medallones por semana.');
        if(!isMedallion(p)&&p.player_limit!=null&&sum>p.player_limit)throw invalid('Has superado el límite de '+p.name+'.');
        if(!Number.isSafeInteger(subtotal)||subtotal<1)throw invalid('Importe de compra no válido.');
        let delivery;
        if(p.delivery==='item')delivery={type:'item',...prepareItem(p.registry_id,p.components,units)};
        else if(p.delivery==='key'&&p.currency==='PC'&&l.size===1&&/^key-[1-4]$/.test(p.code))delivery={type:'key',keyType:Number(p.code.slice(-1)),units};
        else if(p.delivery==='key'&&p.shop_code==='server'&&p.currency==='PC'&&p.code==='key-weekly'&&l.size===1)delivery={type:'key',keyType:6,units};
        else if(p.delivery==='manual'&&p.shop_code==='server'&&p.currency==='PC'&&p.code==='service-3'&&l.size===1)delivery={type:'key',keyType:5,units};
        else if(p.delivery==='manual'&&l.size===1)delivery={type:'manual',units};
        else throw invalid('El producto no tiene una entrega válida.');
        totals[p.currency]+=subtotal;
        if(!Number.isSafeInteger(totals[p.currency]))throw invalid('Importe de compra demasiado grande.');
        return {id:p.id,name:p.name,size:l.size,qty:l.qty,units,pack_price:price,subtotal,currency:p.currency,delivery};
    });
    // Count actual paid units across all normal Poké Ball formats in THIS order.
    // The snapshots were validated above; no client-supplied gift or amount is accepted.
    const normalUnits=snapshots.reduce((n,l)=>n+(l.delivery.type==='item'&&l.delivery.argument===NORMAL_BALL?l.units:0),0);
    const gifts=Math.floor(normalUnits/5);
    // Guard the existing checkout maximum including the gift; also bounds the snapshot.
    if(snapshots.reduce((n,l)=>n+l.units,0)+gifts>2000)throw invalid('Máximo 2.000 unidades por pedido, incluidos los regalos.');
    if(gifts){
        snapshots.push({id:HONOR_BALL_GIFT_ID,name:'Honor Ball (regalo)',size:1,qty:gifts,units:gifts,
            pack_price:0,subtotal:0,currency:'PD',bonus:true,
            delivery:{type:'item',...prepareItem('pixelmon:poke_ball',{'pixelmon:poke_ball':'premier_ball'},gifts)}});
    }
    return {lines:snapshots,totals};
}
