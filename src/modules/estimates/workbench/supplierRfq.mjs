import {amount} from './blankSlate.mjs';
export {supplierRfqCsv,supplierRfqPdf} from '../../../forms/supplierMaterialPricingV1.mjs';

const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
const key=value=>clean(value).replace(/\s+/g,' ').normalize('NFKC').toLowerCase();
export const SUPPLIER_NOTE_LIMIT=240;
export const supplierRfqRowKey=({description,part,unit})=>JSON.stringify([key(description),key(part),key(unit)]);
export function prepareSupplierRfqRows(rows,details=new Map()){
 return rows.map(row=>{
  const detail=details.get(supplierRfqRowKey(row));
  return {...row,notes:clean(detail?.notes).slice(0,SUPPLIER_NOTE_LIMIT),submittalRequested:detail?.submittalRequested===true};
 });
}
const hoursUnits=new Set(['h','hr','hrs','hour','hours','man hour','man-hour','person hour','person-hour']);
function decimal(value,label){
 amount(value,label);
 const [whole,tail='']=String(value).split('.');
 return [BigInt((whole||'0')+tail),tail.length];
}
function add([a,p],[b,q]){
 const scale=Math.max(p,q);
 return [a*10n**BigInt(scale-p)+b*10n**BigInt(scale-q),scale];
}
function exactText([n,scale]){
 const s=n.toString().padStart(scale+1,'0');
 return scale?(s.slice(0,-scale)+'.'+s.slice(-scale)).replace(/\.?0+$/,''):s;
}
const sameUnit=(material,unit)=>key(material?.unit??material?.unit_of_measure)===key(unit);
const partFor=(line,material)=>[line.partNumber,line.part_number,line.material_code,line.catalogueNumber,sameUnit(material,line.unit)?material?.material_code:''].map(clean).find(Boolean)||'';

/** This boundary only returns supplier-facing columns. It never copies estimate drafts or pricing. */
export function supplierRfqRows(document, catalogue=[]){
 const known=new Map(catalogue.map(material=>[material.id,material]));
 const map=new Map();
 for(const entry of document?.entries??[])for(const item of entry.items??[]){
  if(item.quoteId||(item.blankQuotes??[]).some(q=>q.mode==='replace'))continue;
  for(const line of item.lines??[]){
   if(line.blankResourceKind==='labor'||(!line.blankResourceKind&&!line.catalogueId&&hoursUnits.has(key(line.unit))))continue;
   const [l,p]=decimal(line.qty,'Material quantity'),[f,q]=line.fixed?[1n,0]:decimal(item.qty,'Work quantity');
   const qty=[l*f,p+q];if(qty[0]===0n)continue;
   const description=clean(line.name),unit=clean(line.unit),part=partFor(line,known.get(line.catalogueId));
   if(!description||!unit)throw Error('Add a description and unit to each included material before exporting a supplier request.');
   // Do not combine different known parts or different descriptions for a shared part.
   const group=supplierRfqRowKey({description,part,unit});
   const prior=map.get(group);
   if(prior)prior.qty=add(prior.qty,qty);
   else map.set(group,{description,part,unit,qty});
  }
 }
 if(!map.size)throw Error('Add included materials before exporting a supplier request.');
 return [...map.values()].map(({description,part,unit,qty})=>({description,part,unit,quantity:exactText(qty)}));
}
