// Entirely fictional sample data; never merge with or relabel as official data.
const districts=['中央地区','西地区','東地区'];
const rows=[];
for(const [type,baseArea,basePrice] of [['house',175,24500000],['condo',70,22000000],['land',180,10500000]]){
  for(let i=0;i<60;i++){
    const area=baseArea+(i%9-4)*(type==='condo'?3:9);
    const buildingArea=type==='house'?110+(i%7-3)*5:null;
    const buildingYear=type==='land'?null:2005+(i%11-5);
    const price=Math.round((basePrice+(i%13-6)*950000+(i%3-1)*1200000+(area-baseArea)*55000)/100000)*100000;
    rows.push({type,district:districts[i%3],area,buildingArea,buildingYear,price,year:2023+Math.floor(i/20),quarter:1+i%4});
  }
}
export const demoDataset={schemaVersion:1,kind:'demo',city:'デモ市（架空）',code:'demo',classification:'sample',rows};

