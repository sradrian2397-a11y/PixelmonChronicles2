import {useState} from 'react';
import {FaGift,FaCoins} from 'react-icons/fa';
import {currencyClass} from './CurrencyText.jsx';
export function RewardPreview({image,children,currency=null}){
 const [failed,setFailed]=useState(false);
 const safe=typeof image==='string'&&image.startsWith('/img/')&&!image.includes('..');
 return <div className={'chronicles-reward-preview'+(currency?' chronicles-currency-preview '+currencyClass(currency):'')}><div className="chronicles-reward-art" aria-hidden="true">
 {safe&&!failed?<img src={image} alt="" onError={()=>setFailed(true)}/>:currency?<FaCoins/>:<FaGift/>}
 </div><div className="chronicles-reward-caption">{children}</div></div>;
}
