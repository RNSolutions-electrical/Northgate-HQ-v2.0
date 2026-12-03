import {pilotStandard,searchMaterials} from './electricalBeta.mjs';

const OTHER_FAMILY='Other materials';
const familyOf=row=>String(row.broad_category||'').trim()||OTHER_FAMILY;
export function catalogueFamilies(rows,view){
 const names=new Set(rows.filter(row=>view!=='standard'||pilotStandard(row)).map(familyOf));
 return [...names].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
}
export const CATALOGUE_PAGE_SIZE=60;
export function cataloguePage(rows,{view='standard',query='',family='',page=0}={}){
 const seen=new Set();
 let pool=rows.filter(row=>{
  if(!row?.id||seen.has(row.id)||family&&familyOf(row)!==family)return false;
  seen.add(row.id);return true;
 });
 let matches=[];
 for(let index=0;index<=page;index++){
  matches=searchMaterials(pool,query,view==='standard');
  if(matches.length<CATALOGUE_PAGE_SIZE)return {matches:index===page?matches:[],hasMore:false};
  const ids=new Set(matches.map(row=>row.id));
  pool=pool.filter(row=>!ids.has(row.id));
 }
 return {matches,hasMore:matches.length===CATALOGUE_PAGE_SIZE&&searchMaterials(pool,query,view==='standard').length>0};
}
function nonnegative(value){
 if(value==null||typeof value==='boolean'||String(value).trim()==='')return null;
 const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;
}
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6});
const decimal=new Intl.NumberFormat('en-US',{maximumFractionDigits:6});
export function materialCatalogueValues(material){
 const price=nonnegative(material.price),hours=nonnegative(material.hours);
 return {price:price==null?'Unresolved':money.format(price),hours:hours==null?'Unresolved':decimal.format(hours)};
}
