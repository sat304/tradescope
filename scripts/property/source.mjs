export const SOURCE='https://www.reinfolib.mlit.go.jp/';
export const API='https://www.reinfolib.mlit.go.jp/ex-api/external/XIT001';
const typeMap={'宅地(土地と建物)':'house','宅地(土地)':'land','中古マンション等':'condo','中古マンション':'condo'};
const normalize=s=>String(s??'').trim().normalize('NFKC');
export function exactNumber(v){
  const s=normalize(v).replaceAll(',','');
  if(!/^\d+(\.\d+)?$/.test(s))return null;
  const n=Number(s);return Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER?n:null;
}
export function parseBuildingYear(value){
  const s=normalize(value);
  const m=s.match(/^(\d{4})年?$/);
  if(m)return Number(m[1]);
  const e=s.match(/^(昭和|平成|令和)(元|\d+)年?$/);
  if(!e)return null;
  const n=e[2]==='元'?1:Number(e[2]);
  if(n<1)return null;
  return ({昭和:1925,平成:1988,令和:2018})[e[1]]+n;
}
export function normalizeTransaction(raw,city){
  if(normalize(raw.MunicipalityCode)!==city)throw Error('Unexpected municipality code');
  const type=typeMap[normalize(raw.Type)],price=exactNumber(raw.TradePrice),area=exactNumber(raw.Area);
  const period=normalize(raw.Period).match(/^(\d{4})年第([1-4])四半期$/),district=normalize(raw.DistrictName)||'地区名なし';
  if(!type||!price||!area||!period)return null;
  // Land/building records also include commercial property: restrict to residential uses.
  if(type==='house'&&normalize(raw.Use)!=='住宅')return null;
  if(type==='land'&&normalize(raw.Region)!=='住宅地')return null;
  if(type==='condo'&&normalize(raw.Use)&&normalize(raw.Use)!=='住宅')return null;
  const buildingArea=type==='house'?exactNumber(raw.TotalFloorArea):null,buildingYear=type==='land'?null:parseBuildingYear(raw.BuildingYear);
  if(type==='house'&&!buildingArea||type!=='land'&&(!buildingYear||buildingYear<1900||buildingYear>Number(period[1])))return null;
  return {type,district,area,buildingArea,buildingYear,price,year:Number(period[1]),quarter:Number(period[2])};
}
export async function fetchYear(city,year,key,{fetcher=fetch,classification='01'}={}){
  if(!/^\d{5}$/.test(city)||!Number.isInteger(year)||year<2005||!['01','02'].includes(classification)||!key)throw Error('Invalid source query or missing API key');
  const url=API+'?'+new URLSearchParams({city,year:String(year),priceClassification:classification,language:'ja'});
  const r=await fetcher(url,{headers:{'Ocp-Apim-Subscription-Key':key},signal:AbortSignal.timeout(60_000)});
  if(r.status===404)return {rows:[],raw:[],url,cityName:null,excluded:0};
  if(!r.ok)throw Error('Official API returned HTTP '+r.status+' (city '+city+', year '+year+')');
  const json=await r.json();
  if(!Array.isArray(json.data))throw Error('Unexpected official API response');
  const rows=[];let excluded=0,cityName=null;
  for(const raw of json.data){
    const category=normalize(raw.PriceCategory);
    const expected=classification==='01'?'不動産取引価格情報':'成約価格情報';
    if(category&&category!==expected)throw Error('Unexpected price category: '+category);
    const row=normalizeTransaction(raw,city);
    if(row){if(row.year!==year)throw Error('Unexpected transaction year');rows.push(row);}else excluded++;
    cityName??=normalize(raw.Prefecture)+' '+normalize(raw.Municipality);
  }
  return {rows,raw:json.data,url,cityName,excluded};
}

