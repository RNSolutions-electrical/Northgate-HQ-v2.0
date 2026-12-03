const eachUnit=u=>['EA','EACH'].includes(String(u||'').trim().toUpperCase());
const linearUnit=u=>/^(?:FT|LF|LINEAR FEET|LINEAR FOOT)$/.test(String(u||'').trim().toUpperCase());
const savedNumber=value=>value==null||typeof value==='boolean'||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<0?'':Number(value);
const codeOf=row=>String(row.material_code||'').trim().toUpperCase();
const termsOf=row=>[row.name,row.broad_category,row.sub_category,row.sub_category_2].filter(Boolean).join(' ').toLowerCase();
const profiles={
 device:[
  ['device','Device',row=>/^(?:REC-|SW-)/.test(codeOf(row))||/\b(?:receptacles?|(?:dimmer|toggle|decora|occupancy|pole) switches?)\b/.test(termsOf(row))],
  ['box','Device box or ring (optional)',row=>/^BOX-/.test(codeOf(row))||/\b(?:device|outlet|junction) box\b/.test(termsOf(row))],
  ['cover','Plate or cover (optional)',row=>!/^(?:REC-|SW-)/.test(codeOf(row))&&/\b(?:wall ?plate|plate|cover)\b/.test(termsOf(row))]
 ],
 light:[
  ['fixture','Fixture',row=>/^ATLAS-IRH18L/.test(codeOf(row))||!/\b(?:accessories|driver|bracket|trim only)\b/.test(termsOf(row))&&/\b(?:fixtures?|luminaires?|high[- ]bay|lay[- ]in|troffers?|sconces?|pendants?|strip light|exit signs?|emergency light|wall pack)\b/.test(termsOf(row))],
  ['mount','Mounting or connection item (optional)',row=>/^(?:BOX-|FIT-)/.test(codeOf(row))||/\b(?:mounting|bracket|support|wiring harness)\b/.test(termsOf(row))]
 ]
};
export function builderCatalogueOptions(kind,catalogue){
 const rows=[...new Map(catalogue.filter(row=>row?.id&&!row.betaLocal&&eachUnit(row.unit)).map(row=>[row.id,row])).values()];
 return (profiles[kind]||[]).map(([key,label,filter])=>({key,label,required:key==='device'||key==='fixture',
  rows:rows.filter(filter).sort((a,b)=>String(a.name).localeCompare(String(b.name),undefined,{numeric:true,sensitivity:'base'}))}));
}

export function builderCatalogueLine(material,kind,newId,fields={}){
 if(!material?.id||!material.name?.trim())throw Error('Choose a current catalogue item.');
 const unit=material.unit||'EA',price=savedNumber(material.price),hours=savedNumber(material.hours);
 const counted=['device','light'].includes(kind),route=['home','conduit','cable'].includes(kind);
 const basis=counted&&eachUnit(unit)?'Count':route&&linearUnit(unit)?'LF':'Fixed';
 return {id:newId,catalogueId:material.betaLocal?null:material.id,materialCode:material.material_code,name:material.name,notes:'',
  qty:1,basis,unit,price,hours,source:material.priceSource||'Unverified',scope:'',
  ...(material.betaLocal?{}:{priceSource:material.priceSource||'unverified',
   ...(material.priceSourceUpdatedAt?{priceSourceUpdatedAt:material.priceSourceUpdatedAt}:{}),
   ...(material.updated_at?{laborSourceUpdatedAt:material.updated_at}:{}),
   ...(material.labor_value_source?{laborValueSource:material.labor_value_source}:{}),
  }),...fields};
}

export function selectedBuilderCatalogueEntries(options,selection,existing){
 const selected=[],used=new Set(existing.map(line=>line.catalogueId).filter(Boolean)),issues=[];
 for(const group of options){
  if(!selection[group.key]){
   if(group.required)return {selected:[],issues:['Choose a '+group.key+' from the catalog first.']};
   continue;
  }
  const row=group.rows.find(r=>r.id===selection[group.key]);
  if(!row)return {selected:[],issues:[group.label+' is not available. Choose it again from the current catalog.']};
  if(used.has(row.id)){issues.push(row.name+' is already on this draft.');continue;}
  used.add(row.id);selected.push(row);
 }
 return {selected,issues};
}
