import {sizes,cValue,demo,descendants} from './engine.mjs';
import {blankStudy,addNode,reparent,importStudy,incomingSegment,id,FAULTS,SOURCE_URL} from './model.mjs';
import {scenarios,modeledEnvelope} from './scenario.mjs';
import {help,generatorMethodHelp} from './help.mjs';
const $=id=>document.getElementById(id),KEY='rnsolutions.sak.afc.v1',fmt=x=>Number.isFinite(x)?Math.ceil(x).toLocaleString('en-US')+' A':'—';
const e=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
let d,selected,showPVC=true,ready=false;
try{const old=JSON.parse(localStorage.getItem(KEY));if(old?.document){d=importStudy(old.document).document;selected=old.selected;showPVC=old.showPVC!==false;}}catch{}
d??=blankStudy();selected=d.nodes.some(n=>n.id===selected)?selected:d.nodes[0].id;
$('compare').checked=showPVC;
const active=()=>d.nodes.find(n=>n.id===selected);
const opt=(v,label)=>({v,label});
function save(){try{localStorage.setItem(KEY,JSON.stringify({document:d,selected,showPVC}));$('save').textContent='Saved in this browser';}catch{$('save').textContent='Local saving unavailable; export backup.';}}
let helpReturn;
function openHelp(label,description,button){helpReturn=button;$('helpTitle').textContent=label;$('helpText').textContent=description;$('fieldHelp').showModal();$('closeHelp').focus();}
$('closeHelp').onclick=()=>$('fieldHelp').close();
$('fieldHelp').addEventListener('close',()=>{if(helpReturn?.isConnected)helpReturn.focus();});
function helpButton(label,description=help[label]){if(!description)return null;const b=e('button','?','help-trigger');b.type='button';b.setAttribute('aria-label','Help: '+label);b.setAttribute('aria-haspopup','dialog');b.onclick=()=>openHelp(label,description,b);return b;}
function field(label,value,set,options,type='text',rebuild=false){
 const wrapper=e('div',undefined,'field');const heading=e('div',undefined,'field-heading');const l=e('label',label);const inputId='input-'+id();l.htmlFor=inputId;heading.append(l);const helpBtn=helpButton(label,label==='Source method'&&options?.some(x=>x.v==='reactance')?generatorMethodHelp:help[label]);if(helpBtn)heading.append(helpBtn);let a;
 if(options){a=e('select');for(const x of options){const o=e('option',typeof x==='object'?x.label:x);o.value=typeof x==='object'?x.v:x;a.append(o);}a.value=value??'';}
 else{a=e('input');a.type=type;if(type==='number')a.step='any';a.value=value??'';}
 a.id=inputId;a.setAttribute('aria-label',label);a.addEventListener(options?'change':'input',()=>{set(a.value);if(rebuild)render();else refresh();});wrapper.append(heading,a);return wrapper;
}
const nodeField=(n,label,key,type='text',opts,rebuild=false)=>field(label,n[key],v=>n[key]=key==='phase'?+v:v,opts,type,rebuild);
function metadata(){const c=$('metadata');c.replaceChildren(...[['Study title','title'],['Project / reference','reference'],['Prepared by','preparedBy'],['Calculation date','date']].map(([l,k])=>field(l,d[k],v=>d[k]=v,null,k==='date'?'date':'text')));}
function tree(){const c=$('tree');c.replaceChildren();function walk(n,level){const b=e('button',undefined,'tree-row '+(n.id===selected?'active':''));b.type='button';b.append(e('span','› '.repeat(Math.min(level,8))+(n.name||'Unnamed '+n.kind)),e('small',(n.fault||'Fault name missing')+' · '+n.kind));b.onclick=()=>{selected=n.id;render();};c.append(b);for(const child of d.nodes.filter(x=>x.parent===n.id))walk(child,level+1);}walk(d.nodes.find(n=>n.kind==='source'),0);}
function segEditor(n,s,index){const box=e('div',undefined,'segment');const h=e('div',undefined,'heading');h.append(e('h3','Segment '+(index+1)+' · '+(index===0?'From upstream equipment':'From preceding segment')));const rm=e('button','Remove');rm.disabled=n.segments.length===1;rm.onclick=()=>{n.segments=n.segments.filter(x=>x.id!==s.id);render();};h.append(rm);box.append(h);const g=e('div',undefined,'fields');const f=(l,k,t='text',opts,rebuild=false)=>field(l,s[k],v=>s[k]=v,opts,t,rebuild);
 g.append(f('One-way length (ft)','length','number'),f('Identical parallel sets','sets','number'),f('Conductor data','mode','text',[opt('table','600 V conductor table'),opt('custom','Custom C value')],true));
 if(s.mode==='table')g.append(f('Conductor size (AWG / kcmil)','size','text',sizes),f('Conductor material','material','text',[opt('Cu','Copper'),opt('Al','Aluminum')]),f('Raceway','raceway','text',[opt('pvc','PVC / nonmagnetic'),opt('steel','EMT / steel (magnetic)')]));
 else g.append(f('Custom C (ft/ohm)','c','number'),f('Conductor data reference','reference'));
 const ns=s.neutral??={mode:'none'};
 g.append(field('L–N neutral path',ns.mode,v=>ns.mode=v,[opt('none','Not modeled'),opt('same','Same conductor and sets'),opt('custom','Custom neutral')],'text',true));
 if(ns.mode==='custom')g.append(field('Neutral C',ns.c,v=>ns.c=v,null,'number'),field('Neutral parallel sets',ns.sets,v=>ns.sets=v,null,'number'),field('Neutral reference',ns.reference,v=>ns.reference=v));
 box.append(g,e('p','C value: '+(cValue(s)??'—')+' · A junction can be modeled as the next segment or a separate equipment node.','muted'));
 box.dataset.seg=s.id;return box;
}
function nodeEditor(){const n=active(),c=$('nodeFields');$('nodeTitle').textContent=n.name||'Equipment';c.replaceChildren(nodeField(n,'Equipment name','name'),nodeField(n,'Fault / label name','fault'),nodeField(n,'Entered equipment rating (kA)','rating','number'));
 if(n.kind!=='source')c.append(field('Fed from',n.parent,v=>{d=reparent(d,n.id,v);},d.nodes.filter(x=>!descendants(d.nodes,n.id).has(x.id)).map(x=>opt(x.id,x.name)),'text',true));
 if(n.kind==='source'){
 c.append(nodeField(n,'Source method','method','text',[opt('known','Utility / known AFC'),opt('transformer','Infinite-primary transformer')],true),nodeField(n,'System phase','phase','text',[opt(3,'Three phase'),opt(1,'Single phase L–L')],true));
 if(n.method==='known')c.append(nodeField(n,'Available source current (A)','known','number'));
 }
 if(n.kind==='source'||n.kind==='transformer'){
 c.append(nodeField(n,n.kind==='source'?'Voltage L–L (V)':'Secondary voltage L–L (V)','voltage','number'),nodeField(n,'Utility / nameplate reference','sourceReference'));
 if(n.kind==='transformer'||n.method==='transformer')c.append(nodeField(n,'Transformer kVA','kva','number'),nodeField(n,'Nameplate impedance (%)','z','number'),nodeField(n,'Impedance reduction (%)','tolerance','number'));
 const ln=n.ln??={mode:'none'};
 c.append(field('Optional L–N source',ln.mode,v=>ln.mode=v,[opt('none','Not modeled'),opt('known','Known L–N fault current'),...(n.kind==='source'&&n.phase===1&&n.method==='transformer'?[opt('center','Center tap 1.5× approximation')]:[])],'text',true));
 if(ln.mode==='known')for(const [k,l,t] of [['current','L–N current (A)','number'],['voltage','L–N voltage (V)','number'],['reference','L–N source reference','text']])c.append(field(l,ln[k],v=>ln[k]=v,null,t));
 }
 $('segments').replaceChildren(...(n.segments||[]).map((s,i)=>segEditor(n,s,i)));$('segmentActions').hidden=n.kind==='source';$('addSegment').disabled=n.kind==='source'||(n.segments?.length||0)>=30;$('removeNode').disabled=n.kind==='source';
 const external=e('div',undefined,'layer');external.append(e('h3','External engineering results at this location'));for(const x of n.external||[]){const row=e('div',undefined,'fields');row.append(field('Case name',x.caseName,v=>x.caseName=v),field('RMS current (A)',x.amps,v=>x.amps=v,null,'number'),field('Fault type',x.fault,v=>x.fault=v,FAULTS),field('Study reference',x.reference,v=>x.reference=v));const rm=e('button','Remove');rm.onclick=()=>{n.external=n.external.filter(r=>r.id!==x.id);render();};row.append(rm);external.append(row);}const add=e('button','+ Add external result');add.onclick=()=>{n.external??=[];n.external.push({id:id(),caseName:'',amps:'',fault:'3Ø',reference:''});render();};external.append(add);$('segments').append(external);
}
function optionalLayers(){const host=$('layers');host.replaceChildren();d.layers??={generators:[],motors:[]};const choices=d.nodes.map(n=>opt(n.id,n.name));
 function addGroup(key,title,description,make,renderFields){host.append(e('h3',title),e('p',description,'muted'));for(const row of d.layers[key]){const item=e('div',undefined,'layer'),g=e('div',undefined,'fields');renderFields(row,g);item.append(g);const rm=e('button','Remove');rm.onclick=()=>{d.layers[key]=d.layers[key].filter(x=>x.id!==row.id);render();};item.append(rm);host.append(item);}const add=e('button','+ Add '+title.toLowerCase());add.onclick=()=>{d.layers[key].push(make());render();};host.append(add);}
 const f=(r,l,k,t='text',o,rebuild=false)=>field(l,r[k],v=>r[k]=v,o,t,rebuild);
 addGroup('motors','Motor group','Approximate pooled running induction motor FLA × factor, voltage-referred. No attenuation or decay; excludes VFD/inverter sources.',()=>({id:id(),name:'',bus:'',fla:'',multiplier:4,operation:'both',reference:''}),(r,g)=>g.append(f(r,'Group name','name'),f(r,'Motor bus','bus','text',[opt('','Choose…'),...choices]),f(r,'Running motor FLA','fla','number'),f(r,'Screening multiplier','multiplier','number'),f(r,'Operating case','operation','text',['both','utility','generator']),f(r,'Motor reference','reference')));
 addGroup('generators','Generator case','Open transfer only. No parallel source or backfeed model.',()=>({id:id(),name:'',bus:'',method:'known',known:'',kva:'',xd:'',lnCurrent:'',lnVoltage:'',reference:'',feeder:{length:'',c:'',sets:1,reference:'',neutralC:'',neutralSets:1}}),(r,g)=>{
 g.append(f(r,'Generator name','name'),f(r,'Connection point','bus','text',[opt('','Choose…'),...choices]),f(r,'Source method','method','text',[opt('known','Manufacturer terminal AFC'),opt('reactance','Alternator kVA / subtransient X″d')],true),f(r,'Generator reference','reference'));
 if(r.method==='known')g.append(f(r,'Terminal symmetrical A','known','number'));else g.append(f(r,'Alternator kVA','kva','number'),f(r,'X″d (%)','xd','number'));g.append(f(r,'Optional L–N current (A)','lnCurrent','number'),f(r,'L–N voltage','lnVoltage','number'));
 for(const [k,l,t] of [['length','Independent feeder length (ft; 0 at terminals)','number'],['c','Feeder C','number'],['sets','Parallel sets','number'],['reference','Feeder reference','text'],['neutralC','Neutral C','number'],['neutralSets','Neutral sets','number']])g.append(f(r.feeder,l,k,t));
 });
}
let last;
function rows(result){return d.nodes.map(n=>{const a=result.actual.byNode[n.id],b=result.pvc.byNode[n.id];const max=showPVC?modeledEnvelope(a,b):a?.maximum?.amps;
 const rating=String(n.rating??'').trim(),ratingN=+rating*1000,qual=!result.actual.errors.length&&(!showPVC||!result.pvc.errors.length)&&Number.isFinite(max)&&rating&&Number.isFinite(ratingN)&&ratingN>0;
 const comparison=qual?(max>ratingN?'Exceeds entered rating':'Within entered rating (modeled only)'):'Not evaluated';
 return {n,a,b,max,rating,comparison,exceed:qual&&max>ratingN};});}
function refresh(){save();tree();$('nodeTitle').textContent=active().name||'Equipment';
 try{last=scenarios(d);}catch(err){last=null;ready=false;$('print').disabled=true;$('labels').disabled=true;$('results').replaceChildren();$('checks').textContent=err.message;return;}
 const selectedRow=last.actual.byNode[selected];$('nodeValue').textContent=fmt(selectedRow?.maximum?.amps);
 const body=$('results');body.replaceChildren();$('pvcHead').hidden=!showPVC;
 for(const r of rows(last)){const tr=e('tr');let name=e('td');name.append(e('strong',r.n.name||'Unnamed'),e('div',r.n.fault||'—','muted'));tr.append(name);
 let a=e('td');a.append(e('strong',fmt(r.a?.maximum?.amps)),e('div',r.a?.maximum?.caseName||r.a?.error||'Incomplete','muted'));tr.append(a);let b=e('td');b.hidden=!showPVC;b.append(e('strong',fmt(r.b?.maximum?.amps)),e('div',r.b?.maximum?.caseName||r.b?.error||'Incomplete','muted'));tr.append(b,e('td',r.rating?r.rating+' kA':'—'),e('td',r.comparison,r.exceed?'warn':''));body.append(tr);
 const steps=last.actual.base[r.n.id]?.steps||[];if(steps.length){const detail=e('tr'),td=e('td');td.colSpan=showPVC?5:4;const det=e('details'),sum=e('summary','Segment endpoints and case details');det.append(sum);steps.forEach((s,i)=>det.append(e('div','Segment '+(i+1)+': '+s.length+' ft · C '+s.c+' · '+s.sets+' sets · '+fmt(s.input)+' → '+fmt(s.output))));for(const c of r.a?.rows||[])det.append(e('div',c.caseName+' / '+c.fault+': '+fmt(c.amps)+' · '+c.basis));td.append(det);detail.append(td);body.append(detail);}
 }
 for(const n of d.nodes)for(const s of n.segments||[]){const box=[...document.querySelectorAll('[data-seg]')].find(x=>x.dataset.seg===s.id);if(box)box.querySelector('.muted').textContent='C value: '+(cValue(s)??'—')+' · A junction can be modeled as the next segment or a separate equipment node.';}
 const errs=[...new Set([...last.actual.errors,...(showPVC?last.pvc.errors:[])])];ready=!errs.length&&d.nodes.every(n=>Number.isFinite(last.actual.byNode[n.id]?.maximum?.amps));const c=$('checks');c.replaceChildren(e('p',ready?'Inputs complete for draft outputs; qualified review still required.':'Complete the required inputs before printing drafts.',ready?'muted':'error'));
 for(const err of errs)c.append(e('div',err,'error'));if(showPVC)c.append(e('p',last.changes.length+' steel table segment(s) converted for comparison. Custom C and independent generator feeders are unchanged.','muted'));
 for(const note of last.actual.notes)c.append(e('p',note,'muted'));$('print').disabled=!ready;$('labels').disabled=!ready;
}
function render(){metadata();tree();nodeEditor();optionalLayers();refresh();}
function newStudy(next){if(!confirm('Replace this browser draft? Export a backup first if needed.'))return;d=next;selected=d.nodes[0].id;render();}
$('newStudy').onclick=()=>newStudy(blankStudy());
$('demo').onclick=()=>{const x=importStudy(demo()).document;x.title='EXAMPLE — mixed raceway';x.preparedBy='Example only';const seg=x.nodes[1].segments[0];x.nodes[1].segments=[{...seg,length:37.5,id:id()},{...seg,length:37.5,id:id(),raceway:'steel'}];newStudy(x);};
$('add').onchange=()=>{const k=$('add').value;if(!k||d.nodes.length>=250)return;d=addNode(d,selected,k);selected=d.nodes.at(-1).id;$('add').value='';render();};
$('addSegment').onclick=()=>{const n=active();if(n.kind==='source'||n.segments.length>=30)return;n.segments.push(incomingSegment());render();};
$('removeNode').onclick=()=>{if(active().kind==='source'||!confirm('Remove this equipment and its downstream branch?'))return;const gone=descendants(d.nodes,selected);d.nodes=d.nodes.filter(n=>!gone.has(n.id));d.layers.generators=d.layers.generators.filter(x=>!gone.has(x.bus));d.layers.motors=d.layers.motors.filter(x=>!gone.has(x.bus));selected=d.nodes[0].id;render();};
$('compare').onchange=()=>{showPVC=$('compare').checked;refresh();};
$('export').onclick=()=>{const b=new Blob([JSON.stringify({document:d},null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=e('a');a.href=url;a.download='AFC-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];$('file').value='';if(!f)return;try{if(f.size>1500000)throw Error('File exceeds 1.5 MB.');const q=importStudy(JSON.parse(await f.text())).document;newStudy(q);}catch(err){alert(err.message);}};
const disclaimer='DRAFT — verify source data, applicable faults, equipment SCCR/interrupting rating and assumptions before field use. Not an arc-flash analysis or complete maximum-fault study.';
function stage(labels=false){if(!ready)return false;const host=$('printArea');host.replaceChildren();if(labels){for(const r of rows(last)){const a=e('article',undefined,'draftlabel');a.append(e('h2','DRAFT • AVAILABLE FAULT CURRENT'),e('p',r.n.name+' / '+r.n.fault),e('strong',fmt(r.max)),e('p','RMS symmetrical · highest displayed modeled case'),e('p','Installed: '+fmt(r.a?.maximum?.amps)+(showPVC?' / all-PVC: '+fmt(r.b?.maximum?.amps):'')),e('p','Calculated: '+d.date+' · '+d.reference),e('p',disclaimer));host.append(a);}return true;}
 host.append(e('h1','Available Fault Current — DRAFT'),e('p',d.title+' | '+d.reference+' | '+d.date+' | '+d.preparedBy),e('p',disclaimer));
 host.append(e('p','Basis: point-to-point scalar, Eaton 2014 Table 4, 600 V single conductors. '+(showPVC?'Compared table-based steel segments with nonmagnetic values; custom C and independent generator feeders unchanged.':'Installed model only.')));
 for(const r of rows(last)){const a=e('article');a.append(e('h2',r.n.name+' / '+r.n.fault),e('p','Installed: '+fmt(r.a?.maximum?.amps)+(showPVC?' | all-PVC: '+fmt(r.b?.maximum?.amps):'')+' | Entered rating: '+(r.rating?r.rating+' kA':'not entered')+' | '+r.comparison));if(r.n.kind==='source'||r.n.kind==='transformer')a.append(e('p','Source/reference: '+r.n.sourceReference+' | '+r.n.voltage+' V | '+r.n.method+' | '+(r.n.method==='known'?r.n.known+' A':r.n.kva+' kVA; Z '+r.n.z+'%; reduction '+r.n.tolerance+'%')));else a.append(e('p','Fed from '+(d.nodes.find(n=>n.id===r.n.parent)?.name||'unknown')));(r.n.segments||[]).forEach((s,i)=>a.append(e('p','Segment '+(i+1)+': '+s.length+' ft, '+s.size+' '+s.material+', '+(s.mode==='custom'?'custom C / '+s.reference:s.raceway==='steel'?'steel':'PVC/nonmagnetic')+', C '+cValue(s)+', '+s.sets+' sets. Endpoint '+fmt(last.actual.base[r.n.id]?.steps?.[i]?.output))));for(const c of r.a?.rows||[])a.append(e('p',c.caseName+' '+c.fault+': '+fmt(c.amps)+' | '+c.basis));host.append(a);}
 for(const n of last.actual.notes)host.append(e('p',n));host.append(e('p',SOURCE_URL));return true;
}
let prepared=false;function print(labels){if(stage(labels)){prepared=true;window.print();}}
$('print').onclick=()=>print(false);$('labels').onclick=()=>print(true);
for(const [host,label] of [['addHelp','Add equipment below selected'],['compareHelp','Show all-PVC comparison']])$(host).append(helpButton(label));
$('quickHelp').onclick=()=>openHelp('How to start a study','Know the available fault current at your service? Use Utility / known AFC and enter it in amperes. Enter the equipment short-circuit rating separately in kA only if verified. Then add each downstream location with its actual conductor run. Use the ? beside an input for examples and explanations. Your browser draft is saved locally; export a JSON backup before starting a different job.',$('quickHelp'));
window.addEventListener('beforeprint',()=>{if(!prepared){if(!stage(false))$('printArea').replaceChildren(e('p','Incomplete study — no calculated labels.'));}});window.addEventListener('afterprint',()=>{prepared=false;$('printArea').replaceChildren();});
render();
