import { MONTHS } from './config.mjs';

// RFC 4180-style quoting, including embedded line breaks and escaped quotes.
export function parseCsv(text) {
  const rows = []; let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { field += '"'; i++; }
      else if (quoted || field === '') quoted = !quoted;
      else throw Error('Unexpected CSV quote');
    } else if (!quoted && c === ',') { row.push(field); field = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(field); if (row.some(v => v.trim())) rows.push(row);
      row = []; field = '';
    } else field += c;
  }
  if (quoted) throw Error('Unclosed CSV quote');
  row.push(field); if (row.some(v => v.trim())) rows.push(row);
  return rows;
}
const clean = v => String(v ?? '').trim().replace(/^'|'$/g, '').trim();
const integer = (v, context) => {
  const s = clean(v);
  if (!/^-?\d+$/.test(s)) throw Error('Invalid number ('+context+'): '+s);
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid nonnegative integer: '+context);
  return n;
};
export function decodeCsv(bytes) {
  try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
  catch { return new TextDecoder('shift_jis', {fatal:true}).decode(bytes); }
}

// The monthly publication contains the entire year-to-date, not only the new month.
// Preserve HS9 and Customs country codes; never sum the Year columns into monthly facts.
export function normalizeTradeCsv(text, {year, month, direction='import', products, sourceId}) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) throw Error('Invalid source period');
  const rows = parseCsv(text), header = rows.shift()?.map(clean) ?? [];
  const required = ['Exp or Imp','Year','HS','Country','Unit1','Unit2','Quantity1-Year','Quantity2-Year','Value-Year',
    ...MONTHS.slice(0,month).flatMap(m=>['Quantity1-'+m,'Quantity2-'+m,'Value-'+m])];
  if (required.some(k=>!header.includes(k)) || new Set(header.filter(Boolean)).size !== header.filter(Boolean).length) throw Error('Unexpected Customs CSV header');
  const indices = new Map(header.map((h,i)=>[h,i]));
  const wanted = new Map(products.flatMap(p=>p.hs.map(h=>[h,p.id])));
  if (wanted.size !== products.reduce((n,p)=>n+p.hs.length,0)) throw Error('Duplicate configured HS code');
  const out = [], seen = new Set(); let matched = 0;
  for (const row of rows) {
    const get = k => clean(row[indices.get(k)]), hs = get('HS');
    if (!wanted.has(hs)) continue;
    matched++;
    if (get('Year') !== String(year) || get('Exp or Imp') !== (direction==='import'?'2':'1')) throw Error('Unexpected year or trade direction');
    const country = get('Country');
    if (!/^[1-9]\d{2}$/.test(country)) throw Error('Unexpected country code: '+country);
    const key = hs+'|'+country;
    if (seen.has(key)) throw Error('Duplicate HS/country: '+key);
    seen.add(key);
    const kg = [1,2].filter(i=>get('Unit'+i).toUpperCase()==='KG');
    if (kg.length!==1) throw Error('Expected exactly one KG unit: '+key);
    const quantityColumn = 'Quantity'+kg[0]+'-';
    let sumValue=0, sumQuantity=0;
    for (let i=0; i<month; i++) {
      const m=MONTHS[i], q=get(quantityColumn+m), v=get('Value-'+m);
      if (!q && !v) continue; // unpublished / no observation, not a zero record
      const quantity = integer(q,key+' '+m+' quantity'), thousandYen=integer(v,key+' '+m+' value');
      sumQuantity+=quantity; sumValue+=thousandYen;
      if (!Number.isSafeInteger(thousandYen*1000)) throw Error('Yen overflow');
      out.push({product:wanted.get(hs), hs, country, direction, period:year+'-'+String(i+1).padStart(2,'0'), quantityKg:quantity, valueYen:thousandYen*1000, sourceId});
    }
    if (sumValue!==integer(get('Value-Year'),key+' total value') || sumQuantity!==integer(get(quantityColumn+'Year'),key+' total quantity')) throw Error('Year-to-date mismatch: '+key);
  }
  if (!matched || !out.length) throw Error('No configured HS observations in official CSV');
  return out;
}

