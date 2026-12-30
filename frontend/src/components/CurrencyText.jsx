import {Fragment} from 'react';

export function currencyClass(currency){
 return currency==='PD'?'chronicles-money-pd':currency==='PC'?'chronicles-money-pc':'';
}
export function currencyFromAmount(text){
 const match=typeof text==='string'&&/^[\d.,\u00a0\u202f ]+\s(PD|PC)$/.exec(text.trim());
 return match?match[1]:null;
}
// Preserve the exact text; color only actual amounts, not e.g. item names or quantities.
export function CurrencyText({text}){
 const parts=String(text??'').split(/(\d(?:[\d.,\u00a0\u202f ]*\d)?\s+(?:PD|PC)\b)/g);
 return <>{parts.map((part,index)=>{
  const currency=currencyFromAmount(part);
  return currency?<span className={currencyClass(currency)} key={index}>{part}</span>:<Fragment key={index}>{part}</Fragment>;
 })}</>;
}
