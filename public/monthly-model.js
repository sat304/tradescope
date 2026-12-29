export function totals(rows){ return rows.length?rows.reduce((a,r)=>({quantityKg:a.quantityKg+r.quantityKg,valueYen:a.valueYen+r.valueYen}),{quantityKg:0,valueYen:0}):null; }
export const measure=(r,key)=>!r?null:key==='price'?(r.quantityKg?r.valueYen/r.quantityKg:null):key==='quantity'?r.quantityKg/1000:r.valueYen/1e8;
export const previousYear=p=>(Number(p.slice(0,4))-1)+p.slice(4);
export function groupCountries(rows){
  const groups=new Map();
  for(const r of rows){if(!groups.has(r.country))groups.set(r.country,[]);groups.get(r.country).push(r);}
  return [...groups].map(([country,group])=>({country,...totals(group)})).sort((a,b)=>b.quantityKg-a.quantityKg);
}
export function periodsBetween(first,last){
  const periods=[];let y=Number(first.slice(0,4)),m=Number(first.slice(5));
  for(let i=0;i<132;i++){const p=y+'-'+String(m).padStart(2,'0');if(p>last)break;periods.push(p);if(++m===13){m=1;y++;}}
  return periods;
}
