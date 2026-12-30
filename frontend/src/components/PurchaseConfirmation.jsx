import {currencyClass} from './CurrencyText.jsx';
import {GameName} from './GameLanguage.jsx';
import {FaBoxOpen, FaGift, FaShoppingBag, FaWallet, FaInfoCircle} from 'react-icons/fa';
import ChroniclesModal from './ChroniclesModal.jsx';
import {format} from '../utils/shopClient.js';
import '../styles/PurchaseConfirmation.scss';

export default function PurchaseConfirmation({quote,products,busy,valid,onClose,onConfirm}){
    const lines=quote.lines;
    const units=lines.reduce((n,line)=>n+line.units,0);
    const currencies=['PD','PC'].filter(currency=>quote.totals[currency]>0);
    return <ChroniclesModal
        title="Confirmar compra" size="normal" className="chronicles-purchase"
        busy={busy} onClose={onClose} onSubmit={onConfirm}
        footer={<>
            <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-confirm purchase-confirm-button" disabled={busy||!valid}>
                <FaShoppingBag aria-hidden="true"/> {busy?'Confirmando…':'Confirmar compra'}
            </button>
        </>}>
        <div className="purchase-top">
            <div className="purchase-top-icon"><FaShoppingBag aria-hidden="true"/></div>
            <div><h4>Resumen del pedido</h4><small>{units} {units===1?'unidad':'unidades'}</small></div>
        </div>
        <div className="purchase-list" aria-label="Productos del pedido">
            {lines.map(line=>{
                const product=products.find(p=>p.id===line.id);
                const image=line.bonus?'/img/shops/artwork/premier_ball.webp':product?.image;
                return <div className={'purchase-line'+(line.bonus?' purchase-line-gift':'')} key={line.id+':'+line.size}>
                    <div className="purchase-line-image">
                        {image?<img src={image} alt="" onError={e=>{e.currentTarget.hidden=true; e.currentTarget.parentElement.classList.add('purchase-image-unavailable');}}/>:null}
                        <FaBoxOpen className={image?'purchase-image-fallback':'purchase-image-placeholder'} aria-hidden="true"/>
                    </div>
                    <div className="purchase-line-name">
                        <strong><GameName row={{...line,registry_id:product?.registry_id||line.registry_id}}/></strong>
                        <small>{line.bonus?<><FaGift aria-hidden="true"/> {line.units} {line.units===1?'unidad gratuita':'unidades gratuitas'}</>:line.size===1?line.units+' '+(line.units===1?'unidad':'unidades'):line.qty+' '+(line.qty===1?'pack':'packs')+' × '+line.size+' · '+line.units+' uds.'}</small>
                    </div>
                    <strong className={'purchase-price '+(line.bonus?'':currencyClass(line.currency))}>{line.bonus?'Gratis':format(line.subtotal)+' '+line.currency}</strong>
                </div>;
            })}
        </div>
        <div className="purchase-totals" aria-label="Total a descontar del banco">
            <div className="purchase-totals-heading"><FaWallet aria-hidden="true"/> Total a descontar</div>
            {currencies.map(currency=><div className="purchase-total-row" key={currency}>
                <span>{currency==='PD'?'Pokédólares':'Pokécoins'}</span>
                <strong className={currencyClass(currency)}>{format(quote.totals[currency])} {currency}</strong>
            </div>)}
        </div>
        <div className="purchase-note"><FaInfoCircle aria-hidden="true"/><p>El importe se descontará del banco. Los objetos que no puedan entregarse en ese momento quedarán pendientes en tu historial.</p></div>
        {!valid&&!busy&&<p className="chronicles-modal-error" role="alert">La compra ha cambiado o ya no está disponible. Cierra esta ventana y revisa el carrito antes de confirmar.</p>}
    </ChroniclesModal>;
}
