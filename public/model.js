export const metrics={price:{label:'平均輸入単価',unit:'円/kg',get:r=>r.quantity?r.value/r.quantity:null},quantity:{label:'輸入数量',unit:'t',get:r=>r.quantity/1000},value:{label:'輸入金額',unit:'億円',get:r=>r.value/1e8}};
export const sum=rows=>rows.reduce((a,r)=>({quantity:a.quantity+r.quantity,value:a.value+r.value}),{quantity:0,value:0});
export const pct=(v,p)=>p!==null&&p>0&&v!==null?(v/p-1)*100:null;
export const aggregate=(rows,year,country='all')=>sum(rows.filter(r=>r.year===year&&(country==='all'||r.country===country)));
export const rank=(rows,year)=>rows.filter(r=>r.year===year).map(r=>({...r,price:metrics.price.get(r),change:pct(metrics.price.get(r),metrics.price.get(aggregate(rows,year-1,r.country)))})).sort((a,b)=>b.quantity-a.quantity);
export function validate(d){if(!d||!Array.isArray(d.rows)||!d.rows.length)throw Error('データが空です');const keys=new Set();for(const r of d.rows){if(!r.product||!r.country||!Number.isInteger(r.year)||r.year<1900||!Number.isFinite(r.quantity)||r.quantity<0||!Number.isFinite(r.value)||r.value<0)throw Error('無効な行');const k=[r.product,r.year,r.country].join('|');if(keys.has(k))throw Error('重複行: '+k);keys.add(k)}return d}
