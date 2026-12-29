import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,histogram,quantile} from '../public/property-model.js';
import {demoDataset} from '../public/property-demo.js';
import {exactNumber,parseBuildingYear,normalizeTransaction,fetchYear} from '../scripts/property/source.mjs';

const property={type:'house',district:'中央地区',area:175,buildingArea:110,buildingYear:2005,askingYen:30000000,years:3};
const raw={Type:'宅地(土地と建物)',MunicipalityCode:'20217',Prefecture:'長野県',Municipality:'佐久市',DistrictName:'岩村田',TradePrice:'25000000',Area:'180',TotalFloorArea:'115',BuildingYear:'2005年',Period:'2025年第2四半期',Use:'住宅',Region:'住宅地',PriceCategory:'不動産取引価格情報'};
test('demo is clearly fictional and contains useful comparable records',()=>{
  assert.equal(demoDataset.kind,'demo');
  const r=analyze(demoDataset.rows,property);
  assert.ok(r.count>=5&&r.median>0);
  assert.ok(r.comparable.every(x=>x.type==='house'&&x.district===property.district));
  assert.equal(r.delta,property.askingYen-r.median);
  assert.ok(r.q1<=r.median&&r.median<=r.q3);
});
test('comparison excludes old, incompatible type, distant size and building year',()=>{
  const valid={...demoDataset.rows[0],...property,price:20000000,year:2025,quarter:4};
  const r=analyze([...Array.from({length:5},(_,i)=>({...valid,price:20000000+i*1000000})),{...valid,type:'land'},{...valid,year:2000},{...valid,buildingYear:1990},{...valid,area:400},{...valid,buildingArea:300}],property);
  assert.equal(r.count,5);assert.equal(r.median,22000000);
});
test('fewer than five matches never produces an estimated price',()=>{
  const r=analyze(demoDataset.rows.slice(0,1),property);
  assert.equal(r.median,null);assert.equal(r.delta,null);
});
test('land and condo normalize unit price to requested area',()=>{
  const input={...property,type:'condo',area:80};
  const rows=Array.from({length:5},(_,i)=>({type:'condo',district:input.district,area:70+i*2,buildingYear:2005,price:(70+i*2)*400000,year:2025,quarter:3}));
  assert.equal(analyze(rows,input).median,32000000);
  const land=rows.map(r=>({...r,type:'land',buildingYear:null}));
  assert.equal(analyze(land,{...input,type:'land'}).median,32000000);
});
test('histogram contains every comparable including max edge and asking value',()=>{
  const h=histogram([1000000,2000000,3000000],4000000);
  assert.equal(h.counts.reduce((a,b)=>a+b),3);assert.equal(h.askingPosition,100);
  assert.equal(quantile([1,2,3,4],.5),2.5);
});
test('official record parser rejects nonresidential and censored values',()=>{
  assert.equal(exactNumber('2,000'),2000);assert.equal(exactNumber('2000㎡以上'),null);
  assert.equal(parseBuildingYear('平成17年'),2005);
  assert.equal(normalizeTransaction(raw,'20217').price,25000000);
  assert.equal(normalizeTransaction({...raw,Use:'事務所'},'20217'),null);
  assert.equal(normalizeTransaction({...raw,Area:'2000㎡以上'},'20217'),null);
  assert.throws(()=>normalizeTransaction(raw,'13112'));
});
test('official fetch uses fixed source and API key header without mixing price classes',async()=>{
  const data=await fetchYear('20217',2025,'test-secret',{fetcher:async(url,opts)=>{
    assert.match(url,/reinfolib\.mlit\.go\.jp\/ex-api\/external\/XIT001/);
    assert.match(url,/priceClassification=01/);
    assert.equal(opts.headers['Ocp-Apim-Subscription-Key'],'test-secret');
    return new Response(JSON.stringify({data:[raw]}));
  }});
  assert.equal(data.rows.length,1);
  assert.equal(data.cityName,'長野県 佐久市');
  await assert.rejects(fetchYear('20217',2025,'test-secret',{fetcher:async()=>new Response(JSON.stringify({data:[{...raw,PriceCategory:'成約価格情報'}]}))}));
  assert.deepEqual((await fetchYear('20217',2025,'test-secret',{fetcher:async()=>new Response('',{status:404})})).rows,[]);
});
