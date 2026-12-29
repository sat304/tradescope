export const TYPES={house:'住宅・土地建物',condo:'中古マンション',land:'土地'};
export const bands={area:.30,building:.30,year:10};
export const minimumMatches=5;
export function quantile(values,q){
  const sorted=[...values].sort((a,b)=>a-b);
  if(!sorted.length)return null;
  const i=(sorted.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);
}
const near=(a,b,t)=>Number.isFinite(a)&&Math.abs(a-b)<=b*t;
export function analyze(rows,input){
  const {type,district,area,buildingArea,buildingYear,askingYen,years}=input;
  if(!Object.hasOwn(TYPES,type)||!Number.isFinite(askingYen)||askingYen<=0||!Number.isFinite(area)||area<=0||![3,5].includes(years))throw Error('入力条件を確認してください。');
  if(type!=='land'&&(!Number.isInteger(buildingYear)||buildingYear<1900||buildingYear>2100))throw Error('建築年を入力してください。');
  if(type==='house'&&(!Number.isFinite(buildingArea)||buildingArea<=0))throw Error('延床面積を入力してください。');
  const newest=rows.reduce((n,r)=>Math.max(n,r.year*4+r.quarter-1),0);
  const periodStart=newest-years*4+1;
  const comparable=rows.filter(r=>{
    if(r.type!==type||r.year*4+r.quarter-1<periodStart||district!=='all'&&r.district!==district||!near(r.area,area,bands.area))return false;
    if(type!=='land'&&(!Number.isInteger(r.buildingYear)||Math.abs(r.buildingYear-buildingYear)>bands.year))return false;
    if(type==='house'&&!near(r.buildingArea,buildingArea,bands.building))return false;
    return Number.isFinite(r.price)&&r.price>0;
  }).map(r=>{
    // Condominium and bare land: compare area-adjusted unit prices. House: raw total price,
    // after filtering on both land and building area and construction year.
    const adjusted=type==='house'?r.price:r.price/r.area*area;
    const score=Math.abs(r.area-area)/area+(type==='house'?Math.abs(r.buildingArea-buildingArea)/buildingArea:0)+(type!=='land'?Math.abs(r.buildingYear-buildingYear)/20:0)+(newest-(r.year*4+r.quarter-1))*.01;
    return {...r,adjusted,score};
  }).sort((a,b)=>a.score-b.score);
  const values=comparable.map(r=>r.adjusted);
  if(values.length<minimumMatches)return{count:values.length,comparable,newest,periodStart,median:null,q1:null,q3:null,delta:null};
  const median=quantile(values,.5);
  return {count:values.length,comparable,newest,periodStart,median,q1:quantile(values,.25),q3:quantile(values,.75),min:Math.min(...values),max:Math.max(...values),delta:askingYen-median,deltaPercent:(askingYen/median-1)*100};
}
export function histogram(values,asking,bins=9){
  if(!values.length)return null;
  const min=Math.min(...values,asking),max=Math.max(...values,asking),span=Math.max(max-min,100000),step=span/bins;
  const counts=Array(bins).fill(0);
  for(const v of values)counts[Math.min(bins-1,Math.floor((v-min)/step))]++;
  return{min,max:min+span,counts,askingPosition:(asking-min)/span*100};
}

