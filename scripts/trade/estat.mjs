import { COUNTRY_SOURCE } from './config.mjs';
export const ESTAT = 'https://www.e-stat.go.jp';
export const listingUrl = (year,direction) => ESTAT+'/stat-search/files?'+new URLSearchParams({
  cycle:'1',data:'1',layout:'datalist',metadata:'1',page:'1',tclass1:'000001013180',
  tclass2:direction==='import'?'000001013182':'000001013181',tclass3val:'0',toukei:'00350300',tstat:'000001013141',year:year+'0'
});
export const detailUrl = id => ESTAT+'/stat-search/files?layout=dataset&stat_infid='+id+'&toukei=00350300';
export const csvUrl = id => ESTAT+'/stat-search/file-download?statInfId='+id+'&fileKind=1';
export const plain = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/g,'&').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\s+/g,' ').trim().normalize('NFKC');
export function extractIds(html) {
  // e-Stat links and data attributes expose the file identifier (statInfId/stat_infid).
  return [...new Set([...html.matchAll(/(?:stat[_-]?inf[_-]?id)(?:%3[dD]|[\s"'=:]+)(\d{12,13})/gi)].map(m=>m[1]))];
}
export function parseDetail(html, {year,direction,section,id}) {
  const t=plain(html), dir=direction==='import'?'輸入':'輸出';
  if (!t.includes('品別国別表') || !t.includes('財務省') || !t.includes('貿易統計_全国分')) return null;
  const title=t.match(/統計表名\s+(.*?)\s+データセットの概要/);
  if (!title) return null;
  const s=title[1];
  if (!s.includes('品別国別表') || !s.includes(dir) || !s.includes(section+'類')) return null;
  const date=s.match(new RegExp(year+'年(?:(\\d{1,2})月)?分'));
  if (!date) return null;
  const month=date[1]?Number(date[1]):12;
  if(month<1||month>12) return null;
  const publishedAt=t.match(/公開年月日時分\s+(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (!publishedAt) return null;
  return {id,year,month,direction,section,title:s,publishedAt:publishedAt[1]+(publishedAt[2]?' '+publishedAt[2]:''),url:csvUrl(id),detailUrl:detailUrl(id)};
}
export async function fetchOfficial(url, {fetcher=fetch, attempts=3}={}) {
  const u=new URL(url);
  if (u.protocol!=='https:' || !['www.e-stat.go.jp','www.customs.go.jp'].includes(u.hostname)) throw Error('Unexpected source host');
  for(let i=0;i<attempts;i++){
    try {
      const response=await fetcher(url,{signal:AbortSignal.timeout(60_000)});
      if(response.ok) return response;
      if(response.status<500 && response.status!==429) throw Object.assign(Error('HTTP '+response.status+' '+url),{permanent:true});
      throw Error('HTTP '+response.status+' '+url);
    } catch(e) { if(e.permanent || i===attempts-1) throw Error('Source request failed: '+url+' ('+(e.cause?.code??e.message)+')',{cause:e}); await new Promise(r=>setTimeout(r,1000*2**i)); }
  }
}
export async function discover({year,direction,section,overrideId,fetcher=fetch}) {
  const get=url=>fetchOfficial(url,{fetcher}).then(r=>r.text());
  const ids=overrideId?[overrideId]:extractIds(await get(listingUrl(year,direction)));
  if(!ids.length || ids.length>100) throw Error('Unexpected e-Stat listing: '+year+' '+direction+' ('+ids.length+' IDs)');
  const matches=[];
  for(const id of ids){
    const meta=parseDetail(await get(detailUrl(id)),{year,direction,section,id});
    if(meta) matches.push(meta);
  }
  matches.sort((a,b)=>b.month-a.month||b.publishedAt.localeCompare(a.publishedAt));
  if(!matches.length) throw Error('No matching e-Stat file: '+year+' '+direction+' '+section);
  if(matches.length>1 && matches[0].month===matches[1].month && matches[0].publishedAt===matches[1].publishedAt) throw Error('Ambiguous latest e-Stat file');
  return matches[0];
}
export function parseCountries(html) {
  const countries={};
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>plain(m[1]));
    const i=cells.findIndex(v=>/^\d{3}$/.test(v));
    if(i>=0&&cells[i+1]&&!cells[i+1].includes('削除')) countries[cells[i]]=cells[i+1];
  }
  if(countries['410']!=='ブラジル'||Object.keys(countries).length<100) throw Error('Unexpected Customs country code table');
  return countries;
}
export async function loadCountries(fetcher=fetch) {
  const res=await fetchOfficial(COUNTRY_SOURCE,{fetcher});
  const bytes=await res.arrayBuffer();
  let html; try{html=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{html=new TextDecoder('shift_jis').decode(bytes)}
  return parseCountries(html);
}

