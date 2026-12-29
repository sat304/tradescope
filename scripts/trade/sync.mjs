import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PRODUCTS, SOURCE, COUNTRY_SOURCE, TERMS } from './config.mjs';
import { decodeCsv, normalizeTradeCsv } from './normalize.mjs';
import { discover, fetchOfficial, loadCountries } from './estat.mjs';

export function buildDatabase(path, snapshots, countries) {
  const db=new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE source (id TEXT PRIMARY KEY, year INTEGER NOT NULL, month INTEGER NOT NULL, direction TEXT NOT NULL, section TEXT NOT NULL, title TEXT NOT NULL, published_at TEXT NOT NULL, url TEXT NOT NULL, detail_url TEXT NOT NULL, sha256 TEXT NOT NULL);
      CREATE TABLE country (code TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE trade_monthly (product TEXT NOT NULL, hs TEXT NOT NULL, country TEXT NOT NULL REFERENCES country(code), direction TEXT NOT NULL CHECK(direction IN ('import','export')), period TEXT NOT NULL, quantity_kg INTEGER NOT NULL CHECK(quantity_kg>=0), value_yen INTEGER NOT NULL CHECK(value_yen>=0), source_id TEXT NOT NULL REFERENCES source(id), PRIMARY KEY(direction,period,hs,country));
      CREATE INDEX trade_product_period ON trade_monthly(product,period);
      BEGIN;
    `);
    const cs=db.prepare('INSERT INTO country VALUES(?,?)'), ss=db.prepare('INSERT INTO source VALUES(?,?,?,?,?,?,?,?,?,?)'), rs=db.prepare('INSERT INTO trade_monthly VALUES(?,?,?,?,?,?,?,?)');
    const names={...countries};
    for(const {rows} of snapshots)for(const r of rows)names[r.country]??='国・地域コード '+r.country;
    for(const [code,name] of Object.entries(names))cs.run(code,name);
    for(const {meta,rows} of snapshots){
      ss.run(meta.id,meta.year,meta.month,meta.direction,meta.section,meta.title,meta.publishedAt,meta.url,meta.detailUrl,meta.sha256);
      for(const r of rows)rs.run(r.product,r.hs,r.country,r.direction,r.period,r.quantityKg,r.valueYen,r.sourceId);
    }
    db.exec('COMMIT');
    const facts=db.prepare('SELECT product,hs,country,direction,period,quantity_kg AS quantityKg,value_yen AS valueYen,source_id AS sourceId FROM trade_monthly ORDER BY product,period,hs,country').all();
    const usedCountries=db.prepare('SELECT code,name FROM country WHERE code IN (SELECT DISTINCT country FROM trade_monthly) ORDER BY code').all();
    return {facts,countries:Object.fromEntries(usedCountries.map(r=>[r.code,r.name]))};
  } finally {db.close();}
}

export async function collect({years,products=PRODUCTS,direction='import',overrideIds={},fetcher=fetch,rawDir}) {
  const countries=await loadCountries(fetcher), snapshots=[];
  for(const year of years)for(const section of [...new Set(products.map(p=>p.section))]){
    const meta=await discover({year,direction,section,overrideId:overrideIds[year+'-'+section],fetcher});
    const response=await fetchOfficial(meta.url,{fetcher});
    const bytes=Buffer.from(await response.arrayBuffer());
    if(bytes.length>64*1024*1024) throw Error('CSV exceeds 64MiB safety limit');
    const rows=normalizeTradeCsv(decodeCsv(bytes),{year,month:meta.month,direction,products:products.filter(p=>p.section===section),sourceId:meta.id});
    const sha256=createHash('sha256').update(bytes).digest('hex');
    snapshots.push({meta:{...meta,sha256},rows});
    if(rawDir){await mkdir(rawDir,{recursive:true});await writeFile(join(rawDir,meta.id+'.csv'),bytes);}
    console.log('Fetched',year,meta.month,section,rows.length,'monthly facts',meta.id);
  }
  return {countries,snapshots};
}
export function defaultYears(now=new Date()){
  // In January/February the previous year's December is the newest likely release.
  const adjusted=new Date(now.getTime()-60*86400000), year=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Tokyo',year:'numeric'}).format(adjusted));
  return Array.from({length:Math.max(1,year-2022+1)},(_,i)=>2022+i);
}
export async function main(){
  const arg=process.argv.slice(2);
  const yearArg=arg.find(s=>s.startsWith('--years='));
  const years=yearArg?yearArg.slice(8).split(',').map(Number):defaultYears();
  if(!years.length||years.length>30||new Set(years).size!==years.length||years.some(y=>!Number.isInteger(y)||y<2000||y>2100))throw Error('Use --years=2022,2023,2024,2025,2026');
  const overrideIds={};
  for(const a of arg.filter(s=>s.startsWith('--id='))){
    const m=a.match(/^--id=(\d{4})-(\d{2}-\d{2}):(\d{12,13})$/);
    if(!m)throw Error('Use --id=2026-06-14:000040552074');
    overrideIds[m[1]+'-'+m[2]]=m[3];
  }
  if(arg.some(a=>!a.startsWith('--years=')&&!a.startsWith('--id=')))throw Error('Unknown argument');
  const root=resolve('data'), runDir=join(root,'runs',randomUUID()), out=resolve('public/trade-data.json');
  await mkdir(runDir,{recursive:true});
  const {countries,snapshots}=await collect({years,overrideIds,rawDir:join(runDir,'raw')});
  const {facts,countries:usedCountries}=buildDatabase(join(runDir,'trade.sqlite'),snapshots,countries);
  const data={schemaVersion:1,updatedAt:new Date().toISOString(),source:SOURCE,countrySource:COUNTRY_SOURCE,terms:TERMS,products:PRODUCTS,countries:usedCountries,sources:snapshots.map(s=>s.meta),facts};
  await writeFile(join(runDir,'manifest.json'),JSON.stringify({...data,facts:undefined,rowCount:facts.length},null,2));
  await mkdir(dirname(out),{recursive:true});
  const tmp=out+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,JSON.stringify(data));
  await rename(tmp,out);
  // Only a successfully validated collection becomes the published read model.
  console.log('Published',facts.length,'facts to',out,'; archive at',runDir);
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error('Trade sync failed:',e.message);process.exitCode=1;});


