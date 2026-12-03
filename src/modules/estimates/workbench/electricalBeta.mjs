export const newRun=(id,kind='home',start='')=>({id,kind,start,end:'',name:'',feet:'',lengthSource:'Manual',notes:'',lines:[]});
export const newWorkspace=()=>({version:1,runs:[],boxes:[],quotes:[],materials:[],groups:[],timer:{started:null,ms:0}});
export const isBetaEnabled=(env,flag)=>env==='staging'&&flag!=='off';
const number=v=>v==null||typeof v==='boolean'||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v);
export function runReview(run){
 const feet=number(run.feet), rows=run.lines.map(line=>{
  const multiplier=number(line.qty);
  const basis=line.basis==='LF'?feet:line.basis==='Count'?number(run.count):1;
  const quantity=multiplier==null||basis==null?null:multiplier*basis;
  const unitPrice=number(line.price),unitHours=number(line.hours);
  return {...line,quantity,material:quantity!=null&&unitPrice!=null?quantity*unitPrice:null,laborHours:quantity!=null&&unitHours!=null?quantity*unitHours:null};
 });
 const isRoute=['home','conduit','cable'].includes(run.kind);
 const open=[...(!run.name.trim()?['Work-item name']:[]),...(isRoute&&!run.start.trim()?['Start point']:[]),...(isRoute&&!run.end.trim()?['End point']:[]),...(isRoute&&!(feet>0)?['Positive run length']:[]),...(!rows.length?['Material lines']:[])];
 return {rows,open,material:rows.reduce((n,r)=>n+(r.material??0),0),laborHours:rows.reduce((n,r)=>n+(r.laborHours??0),0),unpriced:rows.filter(r=>r.material==null).length,unlabored:rows.filter(r=>r.laborHours==null).length};
}
const sizeCodes=['050','075','100'];
export function pilotStandard(material){
 if(material.betaLocal)return true;
 const c=String(material.material_code||'').toUpperCase();
 const core=sizeCodes.some(s=>c.endsWith('-'+s));
 if(core&&/^FIT-EMT-RAINTIGHT-COMPRESSION-(?:CONNECTOR|COUPLING)-/.test(c))return true;
 if(/^(?:COND-EMT-|FIT-EMT-(?:SET-SCREW|COMPRESSION)-(?:CONNECTOR|COUPLING)-|STRP-EMT-(?:MINERALAC|ONE-HOLE|TWO-HOLE|UNISTRUT)-STRAP-|BODY-(?:EMTALUMINUM|PVC|RMCIMC-THREADED)-(?:C|LB|LL|LR)-)/.test(c))return true;
 if(/^(?:COND-(?:PVC-SCHEDULE-40|RMC|FMC|LFMC|LFNMC|LFNC)-|FIT-PVC-(?:TERMINAL-ADAPTER|FEMALE-ADAPTER|COUPLING|EXPANSION-FITTING|END-BELL|30-DEGREE-ELBOW|45-DEGREE-ELBOW|90-DEGREE-ELBOW)-|FIT-RMC-(?:THREADED-CONNECTOR|THREADED-COUPLING|COMPRESSION-CONNECTOR|COMPRESSION-COUPLING|CHASE-NIPPLE|INSULATED-BUSHING|GROUNDING-BUSHING|MYERS-HUB)-|FIT-(?:FMC|LFMC|LFNMC|LFNC)-(?:STRAIGHT-CONNECTOR|90-DEGREE-CONNECTOR|ANTI-SHORT-BUSHING)-)/.test(c))return true;
 if(/^(?:WIRE-(?:COPPER-THHNTHWN-2|BARE-COPPER-GROUND-WIRE|GREEN-INSULATED-GROUND-WIRE)-)/.test(c)){
  const n=c.split('-').at(-1);return /^(?:0(?:14|12|10|08|06|04|03|02|01)|[1-4]0|[1-6][0-9]{2})$/.test(n)&&!(n.length===3&&Number(n)>600);
 }
 if(/^CBL-RESIDENTIAL-CABLE-(?:14|12|10|8|6|4)-[234]-NM-B-CABLE/.test(c))return true;
 if(/^CBL-COMMERCIAL-CABLE-(?:12|10)-[234]-MC-CABLE/.test(c)&&!/HOSPITAL|HEALTHCARE|JACKET|ISOLATED/.test(c))return true;
 if(/^CBL-SERVICE-ENTRANCE-CABLE-(?:2|10|1-0|20|2-0|30|3-0|40|4-0)-/.test(c)&&/-SER-CABLE/.test(c))return true;
 if(/^BOX-(?:4-SQUARE|4-1116)-(?:BOX|BLANK-COVER|RAISED-DEVICE-RING|MUD-RING-(?:12|58|34|1)-)/.test(c))return true;
 const dims=/^BOX-(?:NEMA-(?:1|3R)-JUNCTION-BOX|PULL-BOX)-(\d+)X(\d+)X/.exec(c);
 if(dims&&Number(dims[1])<=36&&Number(dims[2])<=36)return true;
 if(/^GRD-(?:GROUND-ROD-COPPER-CLAD-(?:12|58)-X-(?:8|10)-FT|ACORN-GROUND-CLAMP-(?:050|062|063)|INTERSYSTEM-BONDING-BRIDGE|GROUND-BAR-KIT)/.test(c))return true;
 if(/^SW-(?:(?:SINGLE-POLE|3-WAY|4-WAY)-(?:TOGGLE|DECORA)-SWITCH-(?:15|20)A|MOTOR-RATED-TOGGLE-SWITCH-(?:15|20)A|SINGLE-POLE-DIMMER|3-WAY-DIMMER|LED-RATED-DIMMER|0-10V-DIMMER|OCCUPANCY-SENSOR-WALL-SWITCH)/.test(c))return true;
 if(/^REC-(?:(?:TAMPER(?:WEATHER)?-RESISTANT-|SPEC-GRADE-)?(?:DUPLEX|GFCI)-RECEPTACLE-(?:15|20)A|SPECIALTY-TWIST-LOCK-RECEPTACLE-NEMA-L[0-9]+-30R)/.test(c))return true;
 if(/^FUSE-/.test(c)||/^DISC-.*-(?:30|60|100|200|400)A$/.test(c))return true;
 return [c,material.name,material.description].some(v=>String(v||'').toUpperCase().split(/[^A-Z0-9]+/).includes('IRH18L'));
}
export function searchMaterials(rows,query,standard=true){
 const q=query.toLowerCase().trim();
 const tokens=q.split(/\s+/).filter(Boolean);
 return rows.filter(r=>!standard||pilotStandard(r)).map(r=>{
  const code=String(r.material_code||'').toLowerCase(), title=String(r.name||'').toLowerCase(), text=[code,title,r.keywords,...(r.item_aliases||[]).filter(a=>!a.archived_at).map(a=>a.alias)].join(' ').toLowerCase();
  const score=!q?0:code===q?10:title===q?9:title.split(/[^a-z0-9-]+/).includes(q)?7:text.includes(q)?4:1;
  return {r,score,text};
 }).filter(x=>tokens.every(t=>x.text.includes(t))).sort((a,b)=>b.score-a.score).map(x=>x.r).slice(0,60);
}
export function polylineFeet(points,pair,knownFeet){
 const d=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
 if(points.length<2||pair.length!==2||!(knownFeet>0)||d(...pair)<=0)return null;
 return points.slice(1).reduce((n,p,i)=>n+d(points[i],p),0)/d(...pair)*knownFeet;
}
export function carrySheetCount(work,evidence){
 const countSheets=[...(work.countSheets||[]).filter(s=>!(s.file===evidence.file&&s.page===evidence.page)),evidence];
 return {...work,countSheets,count:countSheets.reduce((n,s)=>n+s.points.length,0)};
}
export const stepTimer=(timer,active,now)=>active?{...timer,started:timer.started??now}
 : {started:null,ms:timer.ms+(timer.started==null?0:Math.max(0,now-timer.started))};
export function quoteReview(quotes){
 const active=quotes.filter(q=>q.mode!=='Reference');
 const owners=new Map(),errors=[],totals=[];
 for(const q of active){
  const scope=String(q.scope||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  if(!scope.length)errors.push('Add a scope tag for '+(q.vendor||'the quote')+'.');
  for(const key of new Set(scope)){
   if(owners.has(key))errors.push('Duplicate price coverage: '+key+'.');
   else owners.set(key,q.id);
  }
  const amount=q.mode==='Unit'?number(q.amount)==null||number(q.qty)==null?null:Number(q.amount)*Number(q.qty):number(q.amount);
  if(amount==null)errors.push('Enter quote pricing for '+(q.vendor||'the quote')+'.');
  else totals.push(amount);
 }
 return {errors,carried:errors.length?null:totals.reduce((a,b)=>a+b,0)};
}
export function groupLabel(id,groups){
 const seen=new Set(),names=[];
 for(let current=id;current&&!seen.has(current);){
  const group=groups.find(g=>g.id===current);if(!group)break;
  seen.add(current);names.unshift(group.name||'Untitled group');current=group.parentId;
 }
 return names.join(' / ');
}
export function canMoveGroup(id,parentId,groups){
 const seen=new Set([id]);
 for(let current=parentId;current;){
  if(seen.has(current))return false;
  seen.add(current);const group=groups.find(g=>g.id===current);
  if(!group)return false;
  current=group.parentId;
 }
 return true;
}
export function basicEmtSuggestion(records,tradeSize,style){
 const fits={'1/2':'050','3/4':'075','1':'100'},size=fits[tradeSize],known=['SET-SCREW','COMPRESSION','RAINTIGHT-COMPRESSION'];
 if(!size||!known.includes(style))return {entries:[],issues:['Choose a trade size and fitting style.']};
 const wants=[['COND-EMT-'+size,'Conduit'],['FIT-EMT-'+style+'-CONNECTOR-'+size,'Connectors']];
 const entries=[],issues=[];
 for(const [code,name] of wants){
  const matches=records.filter(r=>String(r.material_code||'').toUpperCase()===code);
  if(matches.length!==1){issues.push(name+' did not match one staging material record.');continue;}
  const material=matches[0],unit=String(material.unit||'').toUpperCase();
  if(name==='Connectors'){
   if(!['EA','EACH'].includes(unit)){issues.push('Confirm the connector catalog unit.');continue;}
   entries.push({material,qty:2,basis:'Fixed'});
  }else if(['LF','FT','LINEAR FOOT'].includes(unit))entries.push({material,qty:1,basis:'LF'});
  else if(['EA','EACH','STICK'].includes(unit))entries.push({material,qty:.1,basis:'LF',note:'Priced per 10-foot stick; carries measured footage ÷ 10. Adjust if buying whole sticks.'});
  else issues.push('Confirm the conduit catalog unit.');
 }
 return {entries,issues};
}
export function csvRequests(workspace){
 const cells=[['Quote line','Work item','Scope tag','Material','Internal Cat. #','Quantity','Unit','Unit price','Notes','Submittal requested','Lead time (business days)']];
 for(const run of workspace.runs){
  for(const line of runReview(run).rows){
   if(!line.scope?.trim())continue;
   cells.push([line.id,run.name,line.scope,line.name,line.materialCode||'',line.quantity??'',line.unit,'',line.notes||'','','']);
  }
 }
 // Prevent imported workbook formulas from beginning with text supplied by an estimator.
 const field=v=>{const x=String(v??'');const safe=typeof v==='string'&&/^[=+\-@\t\r]/.test(x)?"'"+x:x;return '"'+safe.replaceAll('"','""')+'"';};
 return cells.map(r=>r.map(field).join(',')).join('\r\n')+'\r\n';
}
