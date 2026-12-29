import {analyze,histogram,TYPES} from './property-model.js';
import {demoDataset} from './property-demo.js';
const $=id=>document.getElementById(id);
const fmt=n=>new Intl.NumberFormat('ja-JP',{maximumFractionDigits:0}).format(Math.round(n/10000));
const money=n=>fmt(n)+'万円';
const area=n=>n==null?'—':new Intl.NumberFormat('ja-JP',{maximumFractionDigits:1}).format(n)+' m²';
const signed=n=>(n>0?'+':n<0?'−':'')+money(Math.abs(n));
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const options=(id,rows)=>$(id).replaceChildren(...rows.map(([value,text])=>{const o=make('option',text);o.value=value;return o;}));
let type='house',dataset=null,result=null,catalog=[],loadSequence=0;
const sourceName=()=>dataset.kind==='demo'?'架空データ':dataset.classification==='02'?'国土交通省 成約価格情報':'国土交通省 不動産取引価格情報';
function setType(next,resetFields=true){
  type=next;
  document.querySelectorAll('[data-type]').forEach(b=>{b.classList.toggle('active',b.dataset.type===type);b.setAttribute('aria-pressed',String(b.dataset.type===type));});
  $('area-label').textContent=type==='condo'?'専有面積':'土地面積';
  $('building-field').hidden=type!=='house';$('building').required=type==='house';
  $('age-field').hidden=type==='land';$('built').required=type!=='land';
  if(resetFields){
    $('asking').value=type==='house'?'3000':type==='condo'?'2500':'1300';
    $('area').value=type==='condo'?'70':'175';$('building').value='110';$('built').value='2005';
  }
  if(dataset)refreshDistricts();
}
function refreshDistricts(){
  const districts=[...new Set(dataset.rows.filter(r=>r.type===type).map(r=>r.district))].sort((a,b)=>a.localeCompare(b,'ja'));
  const selected=$('district').value;
  options('district',[['all','市区町村全体'],...districts.map(d=>[d,d])]);
  if(districts.includes(selected))$('district').value=selected;
}
function showError(message){
  result=null;$('empty').hidden=false;$('empty').textContent=message;$('report-content').hidden=true;$('transactions').replaceChildren();$('match-caption').textContent='';$('download').disabled=true;
}
function putDataset(next){
  dataset=next;$('dataset-status').textContent=sourceName();
  $('data-notice').classList.toggle('official',dataset.kind==='official');
  $('data-notice').textContent=dataset.kind==='demo'?'デモモード｜表示される地域・価格はすべて架空のサンプルです。実際の不動産取引ではありません。':'公式データ｜'+sourceName()+'・'+dataset.city+'（収録 '+dataset.rows.length.toLocaleString()+' 件）　取得 '+new Date(dataset.updatedAt).toLocaleDateString('ja-JP')+'。TradeScopeが加工。';
  $('source-text').textContent=dataset.kind==='demo'?'現在は架空のデモデータを表示中。公式データの取得後は、収録市区町村を選択できます。':'出典：国土交通省「不動産情報ライブラリ」'+sourceName()+'を基にTradeScopeが加工。回答・公開情報の欠測、面積上限などで除外した件数：'+(dataset.excluded??0).toLocaleString()+'件。';
  refreshDistricts();report();
}
async function loadCity(){
  const seq=++loadSequence,code=$('city').value;
  $('analyze').disabled=true;
  if(code==='demo'){putDataset(demoDataset);$('analyze').disabled=false;return;}
  try{
    const entry=catalog.find(c=>c.code===code);
    if(!entry||!/^\d{5}-[\da-f-]+\.json$/.test(entry.file))throw Error('Invalid catalog entry');
    const res=await fetch('./property-data/'+entry.file);
    if(!res.ok)throw Error('Data fetch failed');
    const next=await res.json();
    if(next.schemaVersion!==1||next.code!==code||next.kind!=='official'||!Array.isArray(next.rows)||!next.rows.length)throw Error('Invalid data');
    if(seq!==loadSequence)return;
    putDataset(next);
  }catch{
    if(seq!==loadSequence)return;
    dataset=null;$('dataset-status').textContent='読込失敗';$('data-notice').classList.remove('official');$('data-notice').textContent='公式データの読み込みに失敗しました。市区町村を選び直してください。';showError('公式データを読み込めませんでした。');
  }finally{if(seq===loadSequence)$('analyze').disabled=false;}
}
function report(){
  if(!dataset)return;
  if(!$('property-form').checkValidity()){showError('物件条件を確認してください。');return;}
  const input={type,district:$('district').value,area:Number($('area').value),buildingArea:Number($('building').value),buildingYear:Number($('built').value),askingYen:Number($('asking').value)*10000,years:Number($('years').value)};
  $('report-location').textContent=dataset.city+' ／ '+(input.district==='all'?'全地区':input.district)+' ／ '+TYPES[type];
  $('report-badge').textContent=dataset.kind==='demo'?'架空データ':'公式取引データ';
  try{result=analyze(dataset.rows,input);}catch(e){showError(e.message);return;}
  $('transactions').replaceChildren(...result.comparable.slice(0,12).map(r=>{
    const tr=make('tr'),place=make('td');place.append(make('strong',r.district),make('small',r.year+'年 Q'+r.quarter));
    const sizes=type==='house'?area(r.area)+' / '+area(r.buildingArea):area(r.area);
    tr.append(place,make('td',sizes),make('td',r.buildingYear?r.buildingYear+'年':'—'),make('td',money(r.price)));return tr;
  }));
  $('match-caption').textContent=result.count+'件中 '+Math.min(result.count,12)+'件を条件の近い順に表示'+(type==='house'?'（土地 / 延床）':'');
  $('download').disabled=!result.count;
  if(result.median===null){
    $('report-content').hidden=true;$('empty').hidden=false;$('empty').textContent='類似取引は '+result.count+' 件でした。5件以上必要です。地区を「市区町村全体」に変更するか、比較期間を延ばしてください。';return;
  }
  $('empty').hidden=true;$('report-content').hidden=false;
  $('asking-price').textContent=money(input.askingYen);$('median-price').textContent=money(result.median);
  $('ref-label').textContent=type==='house'?'類似取引価格の中央値':'面積補正後の中央値';
  $('gap').textContent=signed(result.delta);$('gap-percent').textContent=(result.deltaPercent>0?'+':'')+result.deltaPercent.toFixed(1)+'%';
  $('difference').className='difference '+(result.delta<0?'below':result.delta===0?'neutral':'');
  $('price-range').textContent=money(result.q1)+' ～ '+money(result.q3);
  const first=Math.floor(result.periodStart/4)+' Q'+(result.periodStart%4+1),last=Math.floor(result.newest/4)+' Q'+(result.newest%4+1);
  $('match-summary').textContent=result.count+' 件・'+first+'〜'+last;
  $('chart-title').textContent=type==='house'?'類似取引価格の分布':'面積補正後の価格分布';
  const h=histogram(result.comparable.map(r=>r.adjusted),input.askingYen),max=Math.max(...h.counts,1),marker=make('div',undefined,'marker');
  marker.style.left=h.askingPosition+'%';$('histogram').replaceChildren(...h.counts.map((n,i)=>{const bar=make('div',undefined,'bar');bar.style.height=(n/max*100)+'%';bar.title=n+'件';return bar;}),marker);
  $('histogram').setAttribute('aria-label','類似取引 '+result.count+' 件、中央値 '+money(result.median)+'、売出価格 '+money(input.askingYen));
  $('chart-axis').replaceChildren(make('span',money(h.min)),make('span',money((h.min+h.max)/2)),make('span',money(h.max)));
  $('chart-note').textContent=(type==='house'?'戸建ては土地と建物の取引総額を比較しています。':'土地・マンションは各取引の面積単価×入力面積で補正しています。')+' 中央50%の範囲は将来の売却価格や査定額を保証するものではありません。';
}
$('property-form').onsubmit=e=>{e.preventDefault();report();};
$('city').onchange=loadCity;
document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{setType(b.dataset.type);report();});
for(const id of ['district','years','asking','area','building','built'])$(id).addEventListener('change',report);
$('reset').onclick=()=>{setType('house');$('district').value='all';$('years').value='3';report();};
$('download').onclick=()=>{
  if(!result?.count||!dataset)return;
  const q=v=>{let s=String(v??'');if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const csv=['data_kind,city,district,type,year,quarter,area_m2,building_m2,building_year,transaction_yen,comparison_yen,price_category',...result.comparable.map(r=>[dataset.kind,dataset.city,r.district,r.type,r.year,r.quarter,r.area,r.buildingArea,r.buildingYear,r.price,Math.round(r.adjusted),dataset.classification].map(q).join(','))].join('\r\n');
  const a=make('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.download='tradescope-'+dataset.kind+'-comparables.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('built').max=String(new Date().getFullYear());
try{
  const res=await fetch('./property-data/catalog.json',{cache:'no-cache'});
  if(res.ok){const c=await res.json();if(c.schemaVersion===1&&Array.isArray(c.cities))catalog=c.cities;}
}catch{}
options('city',[...catalog.map(c=>[c.code,c.city]),['demo','デモ市（架空）']]);
setType('house');await loadCity();
