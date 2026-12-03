export const defaultAssemblyCategories=['Commercial','Residential','Industrial','Generators','Home Runs','Power Distribution','HVAC','Equipment Connections','Rough-in','Trim-Out','Special Installations','Other'];
export function normalizeCategories(values=[]){
 const seen=new Set();
 return values.map(value=>String(value).trim()).filter(value=>{
  const key=value.toLowerCase();if(!value||seen.has(key))return false;seen.add(key);return true;
 });
}
export function availableCategories(library,selected=[]){
 return normalizeCategories([...pickerCategories,...defaultAssemblyCategories,...library.flatMap(item=>item.categories||[]),...selected]);
}
export function filterAssemblies(library,{query='',category='',sort='name'}={}){
 const tokens=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 const rows=library.filter(item=>{
  const haystack=[item.name,item.notes,...(item.categories||[]),...item.lines.map(line=>line.name)].join(' ').toLowerCase();
  return (!category||(item.categories||[]).some(c=>c.toLowerCase()===category.toLowerCase()))&&tokens.every(t=>haystack.includes(t));
 });
 return rows.sort((a,b)=>sort==='updated'?String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')):sort==='reverse'?b.name.localeCompare(a.name):a.name.localeCompare(b.name));
}

export const pickerCategories=['Power','Lighting','Switching','HVAC/Plumbing Connections','Power Distribution','Grounding & Bonding','Equipment Connections','Specialties','Miscellaneous','Uncategorized'];
const words=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const categoryAliases=new Map([
 ['hvac','HVAC/Plumbing Connections'],['plumbing','HVAC/Plumbing Connections'],['home runs','Power'],
 ['generators','Power Distribution'],['special installations','Specialties'],['other','Miscellaneous'],
]);
const subjectPatterns=[
 ['HVAC/Plumbing Connections',/\b(hvac|plumbing|heat pump|air handler|condenser|mini split|water heater|rtu|ahu)\b/],
 ['Grounding & Bonding',/\b(grounding|ground rod|ground bar|bonding|acorn clamp)\b/],
 ['Power Distribution',/\b(panelboards?|panels?|transformers?|switchgear|meter bases?|meter mains?|feeders?|generators?|distribution|load centers?)\b/],
 ['Switching',/\b(switching|switch|switches|dimmers?|occupancy sensors?|vacancy sensors?)\b/],
 ['Lighting',/\b(lighting|lights?|fixtures?|wall packs?|high bays?|luminaires?|troffers?|sconces?)\b/],
 ['Equipment Connections',/\b(equipment|disconnects?|motors?|machinery)\b/],
 ['Specialties',/\b(specialties|specialty|fire alarm|low voltage|data|access control|security|communications)\b/],
 ['Power',/\b(power|receptacles?|outlets?|branch circuits?|home runs?|conduit runs?|cable runs?|duplex|gfci)\b/],
 ['Miscellaneous',/\b(misc|miscellaneous)\b/],
];

export function assemblyPickerCategory(row){
 const tags=(row.categories||[]).map(words);
 // One group per assembly. An explicit picker tag wins over legacy labels and inference.
 return pickerCategories.find(category=>tags.includes(words(category)))
  ??tags.map(tag=>categoryAliases.get(tag)).find(Boolean)
  ??subjectPatterns.find(([,pattern])=>pattern.test(words(row.name)))?.[0]
  ??'Uncategorized';
}

export function groupAssemblyPickerRows(rows,query=''){
 const groups=new Map(pickerCategories.map(title=>[title,[]]));
 const tokens=words(query).split(' ').filter(Boolean);
 for(const row of rows){
  const title=assemblyPickerCategory(row);
  const search=words([row.name,row.notes,title,...(row.categories||[]),...(row.lines||[]).map(line=>line.name)].join(' '));
  if(tokens.every(token=>search.includes(token)))groups.get(title).push(row);
 }
 return [...groups].filter(([,matches])=>matches.length).map(([title,matches])=>({title,rows:matches.sort((a,b)=>String(a.name).localeCompare(String(b.name)))}));
}
