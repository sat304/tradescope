import {totals,measure,previousYear,groupCountries,periodsBetween} from './monthly-model.js';
const $=id=>document.getElementById(id),fmt=(v,d=1)=>v===null?'—':new Intl.NumberFormat('ja-JP',{maximumFractionDigits:d}).format(v);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const options=(id,items)=>$(id).replaceChildren(...items.map(([value,label])=>{const o=el('option',label);o.value=value;return o;}));
const metrics=[['price','平均輸入単価','円/kg'],['quantity','輸入数量','t'],['value','輸入金額','億円']];
let data,chartPoints=[],productRows=[];
const countryName=c=>(data.countries[c]??c)+' ('+c+')';
function selectProduct(){
  productRows=data.facts.filter(r=>r.product===$('product').value&&r.direction==='import');
  options('period',[...new Set(productRows.map(r=>r.period))].sort().reverse().map(p=>[p,p]));
  options('country',[['all','すべての収録国'],...[...new Set(productRows.map(r=>r.country))].map(c=>[c,countryName(c)])]);render();
}
function selection(){return productRows.filter(r=>$('country').value==='all'||r.country===$('country').value);}
function render(){
  const rows=selection(),p=$('period').value,a=totals(rows.filter(r=>r.period===p)),b=totals(rows.filter(r=>r.period===previousYear(p)));
  $('kpis').replaceChildren(...metrics.map(([key,label,unit])=>{
    const v=measure(a,key),prev=measure(b,key),delta=v!==null&&prev!==null&&prev>0?(v/prev-1)*100:null,k=el('article',undefined,'kpi');
    k.append(el('div',label,'label'),el('div',fmt(v)+' '+unit,'num'),el('div','前年同月比 '+(delta===null?'—':(delta>=0?'+':'')+fmt(delta)+'%'),'change'));return k;
  }));
  const ranked=groupCountries(productRows.filter(r=>r.period===p)),total=totals(ranked);
  $('ranking-rows').replaceChildren(...ranked.map(r=>{const tr=el('tr');[countryName(r.country),fmt(measure(r,'quantity')),fmt(measure(r,'value'),3),fmt(measure(r,'price')),total?.quantityKg?fmt(r.quantityKg/total.quantityKg*100)+'%':'—'].forEach(v=>tr.append(el('td',v)));return tr;}));
  const source=data.sources.find(s=>s.year===Number(p.slice(0,4))&&s.direction==='import'&&s.section===data.products.find(x=>x.id===$('product').value).section);
  $('coverage').textContent=p+' · '+(source?.title??'')+'　取得: '+new Date(data.updatedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});buildChart();
}
function buildChart(){
  const periods=[...new Set(productRows.map(r=>r.period))].sort(),rows=selection(),m=$('metric').value;
  chartPoints=periodsBetween(periods[0],periods.at(-1)).map(p=>({period:p,value:measure(totals(rows.filter(r=>r.period===p)),m)}));draw();
}
function draw(){
  if(!chartPoints.length)return;const c=$('trend'),r=c.getBoundingClientRect(),w=r.width,h=r.height;if(!w||!h)return;
  const d=devicePixelRatio||1;c.width=w*d;c.height=h*d;const ctx=c.getContext('2d');ctx.scale(d,d);
  const left=64,right=w-16,top=14,bottom=h-28,max=Math.max(1,...chartPoints.map(p=>p.value??0)),step=Math.pow(10,Math.floor(Math.log10(max))),limit=Math.ceil(max/step)*step,x=i=>left+(right-left)*i/Math.max(1,chartPoints.length-1),y=v=>bottom-(bottom-top)*v/limit;
  ctx.font='11px Segoe UI';ctx.fillStyle='#697d88';ctx.textAlign='right';
  for(let i=0;i<=4;i++){const v=limit*i/4;ctx.strokeStyle='#e4ebef';ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.fillText(fmt(v),left-8,y(v)+4);}
  ctx.textAlign='center';const skip=Math.max(1,Math.ceil(chartPoints.length/6));
  chartPoints.forEach((p,i)=>{if(i%skip===0||i===chartPoints.length-1)ctx.fillText(p.period,x(i),h-8);});
  ctx.strokeStyle='#237c71';ctx.fillStyle='#237c71';ctx.lineWidth=2;ctx.beginPath();let started=false;
  chartPoints.forEach((p,i)=>{if(p.value===null){started=false;return;}if(started)ctx.lineTo(x(i),y(p.value));else ctx.moveTo(x(i),y(p.value));started=true;});ctx.stroke();
  chartPoints.forEach((p,i)=>{if(p.value!==null){ctx.beginPath();ctx.arc(x(i),y(p.value),2.5,0,2*Math.PI);ctx.fill();}});
}
$('export').onclick=()=>{const q=v=>'"'+String(v??'').replaceAll('"','""')+'"',csv=['period,hs9,country_code,country,quantity_kg,value_yen,source_id',...selection().map(r=>[r.period,r.hs,r.country,data.countries[r.country],r.quantityKg,r.valueYen,r.sourceId].map(q).join(','))].join('\r\n'),a=el('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv'}));a.download='tradescope-monthly.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
$('product').onchange=selectProduct;$('period').onchange=render;$('country').onchange=render;$('metric').onchange=buildChart;new ResizeObserver(draw).observe($('trend'));
try{
  const r=await fetch('./trade-data.json',{cache:'no-cache'});
  if(r.status===404)throw Error('not-ready');if(!r.ok)throw Error('load-failed');data=await r.json();
  if(data.schemaVersion!==1||!data.facts?.length||!data.products?.length||!data.sources?.length)throw Error('invalid-data');
  options('product',data.products.filter(p=>data.facts.some(r=>r.product===p.id&&r.direction==='import')).map(p=>[p.id,p.name]));$('waiting').hidden=true;$('dashboard').hidden=false;selectProduct();
  $('source-links').replaceChildren(...data.sources.map(s=>{const p=el('p'),a=el('a',s.title+' / 公開 '+s.publishedAt);a.href=s.detailUrl;a.target='_blank';a.rel='noopener';p.append(a);return p;}));
}catch(e){$('waiting').hidden=false;$('dashboard').hidden=true;$('waiting-title').textContent=e.message==='not-ready'?'月次データはまだ未取得です':'月次データを読み込めませんでした';$('waiting-copy').textContent=e.message==='not-ready'?'公式CSVの初回取得と検証が完了すると、ここに実績が表示されます。現時点では年次プレビューを利用できます。':'取得済みファイルの内容または通信状況を確認してください。';}
