export const LENGTH_UNITS={ft:0.3048,m:1};
export const LINE_PATTERNS=['solid','dashed','dotted'];
export const LINE_WEIGHTS={thin:1.8,medium:3.2,thick:5,heavy:7};
export function runStyle(mark={}){
 const pattern=LINE_PATTERNS.includes(mark.linePattern)?mark.linePattern:'solid';
 const weight=Object.hasOwn(LINE_WEIGHTS,mark.lineWeight)?mark.lineWeight:'medium';
 const width=LINE_WEIGHTS[weight];
 return {pattern,weight,width,dash:pattern==='dashed'?`${4*width} ${2.2*width}`:pattern==='dotted'?`0.1 ${2.7*width}`:undefined};
}
const MAX_LENGTH=1e7;
const positive=(v,label)=>{
 const n=typeof v==='string'&&/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim())?Number(v):typeof v==='number'?v:NaN;
 if(!Number.isFinite(n)||n<=0||n>MAX_LENGTH)throw Error(label+' must be a positive number.');
 return n;
};
export function routeDistance(points,dims){
 if(!Number.isFinite(dims?.width)||dims.width<=0||!Number.isFinite(dims?.height)||dims.height<=0)throw Error('The drawing must finish loading.');
 if(points.length<2||points.length>240||points.some(p=>p.length!==2||p.some(x=>!Number.isFinite(x)||x<0||x>1)))throw Error('Draw a route with 2 to 240 points on the sheet.');
 return points.slice(1).reduce((n,[x,y],i)=>n+Math.hypot((x-points[i][0])*dims.width,(y-points[i][1])*dims.height),0);
}
export function calibrateDistance(points,dims,known,unit){
 const d=routeDistance(points,dims);
 if(d<1)throw Error('Pick two distinct points farther apart to set the scale.');
 if(!Object.hasOwn(LENGTH_UNITS,unit))throw Error('Choose feet or meters.');
 return {unit,perPoint:positive(known,'Known length')/d};
}
export function routeMeasurement({points,dims,scale,manual,unit}){
 const d=routeDistance(points,dims);
 if(!d)throw Error('Draw a route with at least two distinct points.');
 if(String(manual??'').trim()!==''){
  if(!Object.hasOwn(LENGTH_UNITS,unit))throw Error('Choose feet or meters.');
  return {distance:positive(manual,'Manual length'),unit,method:'manual'};
 }
 if(!scale)throw Error('Set a sheet scale or enter a manual length.');
 if(!Object.hasOwn(LENGTH_UNITS,scale.unit))throw Error('Choose feet or meters.');
 return {distance:positive(Number((d*scale.perPoint).toFixed(6)),'Measured length'),unit:scale.unit,method:'calibrated',perPoint:scale.perPoint};
}
export function routeTotal(marks,unit){
 return marks.reduce((n,m)=>m.kind==='linear'&&m.measurement&&Object.hasOwn(LENGTH_UNITS,m.measurement.unit)?n+m.measurement.distance*LENGTH_UNITS[m.measurement.unit]/LENGTH_UNITS[unit]:n,0);
}

// Feet are the estimate unit even if a drawing is calibrated in meters. Round once after summing.
export function linearQuantityByWorkItem(marks){
 const totals=Object.create(null);
 for(const mark of marks){
  if(mark.kind!=='linear'||!Object.hasOwn(LENGTH_UNITS,mark.measurement?.unit))continue;
  const {distance,unit}=mark.measurement;
  if(!Number.isFinite(distance)||distance<=0)continue;
  totals[mark.item]=(totals[mark.item]||0)+distance*(LENGTH_UNITS[unit]/LENGTH_UNITS.ft);
 }
 for(const id of Object.keys(totals))totals[id]=Number(totals[id].toFixed(3));
 return totals;
}

export function takeoffTotals(marks,work,file,page,unit='ft'){
 const rows=new Map(),titles=new Map(work.map(item=>[item.id,item.name]));
 for(const mark of marks){
  if(mark.kind!=='marker'&&mark.kind!=='linear')continue;
  if(mark.kind==='linear'&&!Object.hasOwn(LENGTH_UNITS,mark.measurement?.unit))continue;
  const row=rows.get(mark.item)||{id:mark.item,title:titles.get(mark.item)||'Unavailable work item',sheetCount:0,count:0,sheetLength:0,length:0,runs:0};
  const onSheet=mark.file===file&&mark.page===page;
  if(mark.kind==='marker'){row.count++;if(onSheet)row.sheetCount++;}
  else{
   const length=mark.measurement.distance*LENGTH_UNITS[mark.measurement.unit]/LENGTH_UNITS[unit];
   row.length+=length;row.runs++;if(onSheet)row.sheetLength+=length;
  }
  rows.set(mark.item,row);
 }
 return [...rows.values()].sort((a,b)=>a.title.localeCompare(b.title));
}
