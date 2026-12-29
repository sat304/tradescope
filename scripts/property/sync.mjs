import { mkdir,writeFile,rename } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fetchYear,SOURCE } from './source.mjs';

const args=process.argv.slice(2),flag=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1];
const cityCodes=(flag('cities')??process.env.PROPERTY_CITIES??'20217,13112').split(',');
const classification=flag('classification')??'01';
const current=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Tokyo',year:'numeric'}).format(new Date()));
const years=(flag('years')??Array.from({length:5},(_,i)=>current-4+i).join(',')).split(',').map(Number);
const key=process.env.REINFOLIB_API_KEY;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
  if(!key)throw Error('REINFOLIB_API_KEY is required. Apply to the official API first.');
  if(cityCodes.length>20||new Set(cityCodes).size!==cityCodes.length||cityCodes.some(c=>!/^\d{5}$/.test(c))||years.length>10||new Set(years).size!==years.length||years.some(y=>!Number.isInteger(y)||y<2021||y>current)||!['01','02'].includes(classification))throw Error('Invalid city/year/classification selection');
  const run=randomUUID(),archive=resolve('data/property-runs',run),out=resolve('public/property-data');
  await mkdir(archive,{recursive:true});await mkdir(out,{recursive:true});
  const catalog=[],snapshots=[];
  for(const code of cityCodes){
    const rows=[],sources=[];let city=null,excluded=0;
    for(const year of years){
      const part=await fetchYear(code,year,key);
      city??=part.cityName;rows.push(...part.rows);excluded+=part.excluded;
      sources.push({year,url:part.url,count:part.raw.length,usable:part.rows.length});
      await writeFile(join(archive,code+'-'+year+'.json'),JSON.stringify(part.raw));
      console.log(code,year,part.rows.length,'usable records');
      await delay(1000);
    }
    if(!city||!rows.length)throw Error('No usable records for '+code+'; preserving previous public catalog');
    const file=code+'-'+run+'.json',dataset={schemaVersion:1,kind:'official',code,city,classification,updatedAt:new Date().toISOString(),source:SOURCE,sources,excluded,rows};
    snapshots.push({file,dataset});catalog.push({code,city,file,count:rows.length,classification});
  }
  if(!catalog.length)throw Error('No usable transaction records; keeping previous public catalog');
  for(const {file,dataset} of snapshots)await writeFile(join(out,file),JSON.stringify(dataset));
  const tmp=join(out,'catalog-'+run+'.tmp');
  await writeFile(tmp,JSON.stringify({schemaVersion:1,updatedAt:new Date().toISOString(),cities:catalog}));
  await rename(tmp,join(out,'catalog.json'));
  console.log('Published',catalog.length,'cities and',catalog.reduce((n,c)=>n+c.count,0),'records');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

