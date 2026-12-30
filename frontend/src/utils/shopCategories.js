export function matchesCategory(p,category){
 if(!category)return true;
 if(category==='Equipables')return p.category===category||p.subcategory==='Equipables de EV';
 if(category==='Competitivo'||category==='Crianza')return p.category===category||p.subcategory===category;
 return p.category===category;
}
export function categoryOptions(rows){
 const set=new Set(rows.map(p=>p.category));
 for(const p of rows){
  if(['Crianza','Competitivo'].includes(p.subcategory))set.add(p.subcategory);
  if(p.subcategory==='Equipables de EV')set.add('Equipables');
 }
 return [...set].filter(Boolean).sort((a,b)=>a.localeCompare(b,'es'));
}
