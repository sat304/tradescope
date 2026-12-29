import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeTradeCsv,parseCsv } from '../scripts/trade/normalize.mjs';
import { discover,extractIds,parseDetail,parseCountries } from '../scripts/trade/estat.mjs';
import { buildDatabase,collect,defaultYears } from '../scripts/trade/sync.mjs';
import { PRODUCTS } from '../scripts/trade/config.mjs';
import { totals,measure,previousYear,groupCountries,periodsBetween } from '../public/monthly-model.js';
const id='000040552074';
const csv="Exp or Imp,Year,HS,Country,Unit1,Unit2,Quantity1-Year,Quantity2-Year,Value-Year,Quantity1-Jan,Quantity2-Jan,Value-Jan,Quantity1-Feb,Quantity2-Feb,Value-Feb\r\n2,2026,'090111000','410',,KG,0,30,60,0,10,20,0,20,40\r\n2,2026,'090112000','410',KG,,5,0,10,5,0,10,,,,\r\n2,2026,'090111000','110',,KG,0,10,30,0,10,30,,,";
const opts={year:2026,month:2,products:PRODUCTS,sourceId:id};
const detail='<table><tr><td>政府統計名</td><td>普通貿易統計</td></tr><tr><td>提供統計名</td><td>貿易統計_全国分</td></tr><tr><td>統計表名</td><td>2026年2月分 品別国別表 (輸入 1-2月：確報) ２部 06-14類</td></tr><tr><td>データセットの概要</td></tr><tr><td>担当機関</td><td>財務省</td></tr><tr><td>公開年月日時分</td><td>2026-03-25 09:30</td></tr></table>';
const list='<a href="/stat-search/files?stat_infid='+id+'&amp;data=1">CSV</a>';
const countryHtml='<table>'+Array.from({length:101},(_,i)=>'<tr><td>'+(100+i)+'</td><td>テスト'+i+'</td></tr>').join('')+'<tr><td>410</td><td>ブラジル</td></tr></table>';
test('CSV parser handles quoted fields and embedded newline',()=>assert.deepEqual(parseCsv('a,b\r\n"x,y","a""b\nz"'),[['a','b'],['x,y','a"b\nz']]));
test('normalize monthly values, KG unit position, source and leading zero',()=>{
  const rows=normalizeTradeCsv(csv,opts);
  assert.equal(rows.length,4);assert.equal(rows[0].hs,'090111000');assert.equal(rows[0].valueYen,20000);assert.equal(rows[1].period,'2026-02');assert.equal(rows[2].quantityKg,5);assert.equal(rows[3].country,'110');assert.equal(rows[0].sourceId,id);
});
test('reject bad schema, wrong direction, duplicate, bad totals and missing values',()=>{
  for(const broken of [csv.replace('Value-Year','total'),csv.replace('2,2026','1,2026'),csv+'\n'+csv.split('\r\n')[1],csv.replace('0,30,60','0,30,61'),csv.replace('0,10,20','0,,20'),csv.replace(',KG,',',NO,')])assert.throws(()=>normalizeTradeCsv(broken,opts));
});
test('extract and verify e-Stat metadata, date and section',async()=>{
  assert.deepEqual(extractIds(list),[id]);
  assert.equal(parseDetail(detail,{...opts,direction:'import',section:'06-14',id}).month,2);
  assert.equal(parseDetail(detail,{...opts,direction:'export',section:'06-14',id}),null);
  assert.equal(parseDetail(detail.replace('2026年2月分','2026年分'),{...opts,direction:'import',section:'06-14',id}).month,12);
  const m=await discover({year:2026,direction:'import',section:'06-14',fetcher:async u=>new Response(u.includes('stat_infid=')?detail:list)});
  assert.equal(m.id,id);assert.match(m.url,/fileKind=1/);
});
test('mock full official collection then create SQLite and export facts',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'trade-test-'));
  try{
    assert.equal(parseCountries(countryHtml)['410'],'ブラジル');
    const {countries,snapshots}=await collect({years:[2026],fetcher:async u=>new Response(u.includes('customs.go.jp')?countryHtml:u.includes('file-download')?csv:u.includes('stat_infid=')?detail:list)});
    assert.match(snapshots[0].meta.sha256,/^[a-f0-9]{64}$/);
    const exported=buildDatabase(join(dir,'trade.sqlite'),snapshots,countries);assert.equal(exported.facts.length,4);assert.equal(exported.countries['410'],'ブラジル');
    assert.throws(()=>buildDatabase(join(dir,'duplicate.sqlite'),[...snapshots,...snapshots],countries));
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('monthly calculation is weighted; unknown months remain missing',()=>{
  const rows=normalizeTradeCsv(csv,opts),jan=rows.filter(r=>r.period==='2026-01');
  assert.equal(measure(totals(jan),'price'),60000/25);assert.equal(totals([]),null);assert.equal(measure(null,'quantity'),null);
  assert.equal(groupCountries(jan)[0].country,'410');assert.equal(previousYear('2026-02'),'2025-02');assert.deepEqual(periodsBetween('2025-12','2026-02'),['2025-12','2026-01','2026-02']);
  assert.deepEqual(defaultYears(new Date('2026-12-29T00:00:00Z')),[2022,2023,2024,2025,2026]);
});
