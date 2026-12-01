import React,{useEffect,useMemo,useRef,useState} from 'react';
import {COVERAGE_COLORS,COUNTER_SHAPES,COUNTER_SIZES,counterStyle,restyleSheetCounters,counterSequence,workItemsForDrawing,toggleCounterSelection,updateSelectedCounters,nearestCounter,changeMarkHistory,countsFor,drawingCountCsv,navigationDelta,normalizedPoint,originalFromArchive,pointerIntent} from './drawingCoverage.mjs';
const MODES=[['pan','Pan'],['rectangle','Coverage box'],['highlight','Highlighter'],['count','Count devices'],['select','Select counter']];
const read = r=>{if(r.error)throw Error(r.error.message);return r.data;};
const startView={x:0,y:0,scale:1};
const unchanged={markerShape:'',markerSize:'',color:'',item:''};
const colorNames=['Red','Blue','Green','Amber','Purple'];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const boundScale=n=>Math.max(.15,Math.min(8,n));
function overlay(mark,dims,number,selected,screenScale=1){
 const [first,last]=[mark.points[0],mark.points.at(-1)],c=mark.color,[ax,ay]=first.map(v=>v*1000),[bx,by]=last.map(v=>v*1000);
 if(mark.kind==='marker'){
  const {markerShape,markerSize}=counterStyle(mark),r=COUNTER_SIZES[markerSize];
  const narrow=dims?Math.min(dims.width,dims.height):1;
  const sx=dims?narrow/dims.width:1,sy=dims?narrow/dims.height:1;
  const font=Math.max(11/Math.max(.01,narrow*screenScale/1000),r*1.18);
  const fill={fill:c,fillOpacity:.78,stroke:'#fff',strokeWidth:Math.max(1,r/4),strokeLinejoin:'round'};
  return <g key={mark.id} data-counter-shape={markerShape} data-counter-size={markerSize} transform={'translate('+ax+' '+ay+') scale('+sx+' '+sy+')'}>
   {selected&&<circle r={r+4} fill="none" stroke="#1479f5" strokeWidth="2.5"/>}
   {markerShape==='Circle'&&<circle r={r} {...fill}/>}
   {markerShape==='Square'&&<rect x={-r} y={-r} width={2*r} height={2*r} {...fill}/>}
   {markerShape==='Diamond'&&<polygon points={`0,${-r} ${r},0 0,${r} ${-r},0`} {...fill}/>}
   {markerShape==='Triangle'&&<polygon points={`0,${-r} ${r},${r} ${-r},${r}`} {...fill}/>}
   {markerShape==='X'?<g fill="none" strokeLinecap="round"><path d={`M${-r} ${-r} L${r} ${r} M${-r} ${r} L${r} ${-r}`} stroke="#fff" strokeWidth={r*.65}/><path d={`M${-r} ${-r} L${r} ${r} M${-r} ${r} L${r} ${-r}`} stroke={c} strokeWidth={r*.38}/></g>:<circle r={r/4} fill="#fff"/>}
   {number&&<text className="coverage-count-label" x={r+3/Math.max(.01,narrow*screenScale/1000)} y={-r*.65} fontSize={font} strokeWidth={font*.3}>{number}</text>}
  </g>;
 }
 if(mark.kind==='rectangle')return <rect key={mark.id} x={Math.min(ax,bx)} y={Math.min(ay,by)} width={Math.abs(ax-bx)} height={Math.abs(ay-by)} stroke={c} strokeWidth="2" fill={c} fillOpacity=".10" vectorEffect="non-scaling-stroke"/>;
 return <polyline key={mark.id} points={mark.points.map(p=>p.map(v=>v*1000).join(',')).join(' ')} fill="none" stroke={c} strokeOpacity=".38" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/>;
}

export default function EstimateDrawingCoverage({client,entry,estimate,readOnly,onBack,onClose,onApplyCount,onCreateWorkItem,estimateDirty,onDirty,onSaved}){
 const work=useMemo(()=>workItemsForDrawing(estimate.document),[estimate.document]);
 const [item,setItem]=useState(work[0]?.id||''),[file,setFile]=useState(0),[page,setPage]=useState(1),[mode,setMode]=useState('pan'),[color,setColor]=useState(COVERAGE_COLORS[0]),[filter,setFilter]=useState(false);
 const [selectedIds,setSelectedIds]=useState([]),[multi,setMulti]=useState(false),[batch,setBatch]=useState(unchanged),[newOpen,setNewOpen]=useState(false),[newName,setNewName]=useState('');
 const [style,setStyle]=useState(()=>counterStyle());
 const [doc,setDoc]=useState(null),[dims,setDims]=useState(null),[history,setHistory]=useState({past:[],marks:[],future:[]}),[savedMarks,setSavedMarks]=useState(null),[working,setWorking]=useState(null);
 const [error,setError]=useState(''),[status,setStatus]=useState(''),[revision,setRevision]=useState(null),[busy,setBusy]=useState(false);
 const [view,setView]=useState(startView),viewRef=useRef(startView), archive=useRef(null),pane=useRef(null),stage=useRef(null),canvas=useRef(null);
 const pointers=useRef(new Map()),gesture=useRef(null), initial=useRef(null);
 const marks=history.marks,dirty=savedMarks!==null&&marks!==savedMarks;
 const sequence=useMemo(()=>counterSequence(marks),[marks]);
 const active=work.find(w=>w.id===item),mutable=!readOnly&&!busy&&revision!==null;
 const counts=countsFor(marks,item,file,page);
 const visible=marks.filter(m=>m.file===file&&m.page===page&&(!filter||m.item===item));
 const localMarks=visible.filter(m=>m.item===item);
 const selectedSet=new Set(selectedIds);
 const selected=mode==='select'?visible.filter(m=>m.kind==='marker'&&selectedSet.has(m.id)):[];
 const hasUnavailableSource=selected.some(m=>!work.some(w=>w.id===m.item));
 const destination=batch.item?work.find(w=>w.id===batch.item):null;
 const modified=selected.length>0&&(batch.item?!!destination:!hasUnavailableSource)&&Object.values(batch).some(Boolean);
 const canRestyle=localMarks.some(m=>{const prior=counterStyle(m);return m.kind==='marker'&&(prior.markerShape!==style.markerShape||prior.markerSize!==style.markerSize);});
 const position=(next)=>{viewRef.current=next;setView(next);};
 function fit(){
  if(!dims||!pane.current)return;
  const scale=boundScale(Math.min((pane.current.clientWidth-24)/dims.width,(pane.current.clientHeight-24)/dims.height));
  position({x:(pane.current.clientWidth-dims.width*scale)/2,y:(pane.current.clientHeight-dims.height*scale)/2,scale});
 }
 function move(dx,dy){const v=viewRef.current;position({...v,x:v.x+dx,y:v.y+dy});}
 function zoom(mult,clientX,clientY){
  const r=pane.current.getBoundingClientRect(),v=viewRef.current,n=boundScale(v.scale*mult),factor=n/v.scale;
  const x=clientX===undefined?r.width/2:clientX-r.left,y=clientY===undefined?r.height/2:clientY-r.top;
  position({scale:n,x:x-(x-v.x)*factor,y:y-(y-v.y)*factor});
 }
 useEffect(()=>{
  let live=true;
  client().then(db=>db.from('estimate_drawing_coverage').select('revision,marks').eq('package_id',entry.id).maybeSingle())
   .then(result=>{if(live){const r=read(result);const loaded=r?.marks||[];setRevision(r?.revision??0);setHistory({past:[],marks:loaded,future:[]});setSavedMarks(loaded);}})
   .catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[client,entry.id]);
 useEffect(()=>{
  let live=true,task;setDoc(null);setDims(null);setStatus('Opening the frozen source drawing…');
  (async()=>{
   const [pdfjs,worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.mjs?url')]);
   if(!archive.current){const db=await client(),blob=read(await db.storage.from('estimate-packages-private').download(estimate.estimate_id+'/'+entry.id+'/internal.zip'));archive.current=await blob.arrayBuffer();}
   if(!live)return;
   pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
   const bytes=originalFromArchive(archive.current,file,entry.files[file].name);
   task=pdfjs.getDocument({data:bytes,isEvalSupported:false});
   const original=await task.promise;
   if(live){setDoc(original);setStatus('');}
  })().catch(e=>{if(live){setStatus('');setError(e.message);}});
  return()=>{live=false;if(task)task.destroy().catch(()=>{});};
 },[file,client,entry.id]);
 useEffect(()=>{
  if(!doc)return;
  let live=true,rendering;setDims(null);setWorking(null);pointers.current.clear();gesture.current=null;
  (async()=>{
   const sheet=await doc.getPage(page);if(!live)return;
   const view=sheet.getViewport({scale:1});
   const resolution=Math.min(1.6,Math.sqrt(9500000/(view.width*view.height)));
   const raster=sheet.getViewport({scale:resolution}),el=canvas.current;
   el.width=Math.ceil(raster.width);el.height=Math.ceil(raster.height);
   rendering=sheet.render({canvasContext:el.getContext('2d'),viewport:raster});
   await rendering.promise;if(live)setDims({width:view.width,height:view.height});
  })().catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;rendering?.cancel();};
 },[doc,page]);
 // Fit only when a new PDF page finishes rendering or Fit is clicked. Changes
 // to toolbar height (e.g., selecting a counter) must not reset pan or zoom.
 useEffect(()=>{if(dims)fit();},[dims]);
 useEffect(()=>{
  const el=pane.current,dialog=el.closest('dialog'),owner=el.ownerDocument;
  function wheel(e){if(!stage.current)return;e.preventDefault();zoom(Math.exp(-Math.max(-90,Math.min(90,e.deltaY))*.0045),e.clientX,e.clientY);}
  function keyboard(e){
   if(!dialog?.open||!dialog.matches(':modal')||e.defaultPrevented||!el.isConnected)return;
   const active=owner.activeElement;
   if((active?.closest('dialog')&&active.closest('dialog')!==dialog)||(e.target?.closest?.('dialog')&&e.target.closest('dialog')!==dialog))return;
   const d=navigationDelta(e);if(d){e.preventDefault();move(...d);}
  }
  function releaseField(e){
   if(!dialog?.open||!dialog.matches(':modal')||el.contains(e.target))return;
   if(e.target?.closest?.('button,input,textarea,select,label,a,[contenteditable],[role="textbox"],[tabindex]')&&e.target!==dialog)return;
   if(e.target?.closest?.('dialog')&&e.target.closest('dialog')!==dialog)return;
   el.focus({preventScroll:true});
  }
  el.addEventListener('wheel',wheel,{passive:false});
  owner.addEventListener('keydown',keyboard);
  owner.addEventListener('pointerdown',releaseField);
  return()=>{el.removeEventListener('wheel',wheel);owner.removeEventListener('keydown',keyboard);owner.removeEventListener('pointerdown',releaseField);};
 },[]);
 useEffect(()=>{onDirty(dirty);return()=>onDirty(false);},[dirty,onDirty]);
 function change(next){setHistory(h=>changeMarkHistory(h,'change',next));setStatus('');}
 function historyStep(type){
  setHistory(h=>changeMarkHistory(h,type));setStatus('');pane.current?.focus({preventScroll:true});
 }
 function clearSelection(){setSelectedIds([]);setBatch(unchanged);}
 function pickCounter(id,additive=false){
  setSelectedIds(ids=>toggleCounterSelection(ids,id,additive));setBatch(unchanged);
 }
 function editSelection(){
  if(!mutable||!modified)return;
  const next=updateSelectedCounters(marks,selected.map(m=>m.id),batch);
  const changed=next.filter((mark,i)=>mark!==marks[i]).length;
  const moved=destination?next.filter((mark,i)=>mark.item!==marks[i].item).length:0;
  if(changed)change(next);
  if(destination)setItem(destination.id);
  setBatch(unchanged);
  if(moved)setStatus('Moved '+moved+' '+(moved===1?'counter':'counters')+' to '+(destination.name||'the selected work item')+'. Save drawing marks to keep the move.');
  else if(changed)setStatus('Updated '+changed+' '+(changed===1?'counter':'counters')+'. Save drawing marks to keep the edits.');
  else setStatus('The selected counters already match those settings.');
  pane.current?.focus({preventScroll:true});
 }
 function removeSelection(){
  if(!mutable||!selected.length)return;
  const removing=new Set(selected.map(m=>m.id));
  change(marks.filter(m=>!removing.has(m.id)));clearSelection();
  pane.current?.focus({preventScroll:true});
 }
 async function createWork(e){
  e.preventDefault();if(!mutable||!onCreateWorkItem||!newName.trim())return;
  await op(async()=>{
   const id=await onCreateWorkItem(newName,estimateDirty===true);
   setItem(id);clearSelection();setMode('count');setNewOpen(false);setNewName('');
   setStatus('Work item draft created. Add pricing in the estimate when ready.');
   pane.current?.focus({preventScroll:true});
  });
 }
 function pdown(e){
  if(!dims||e.button>1)return;
  e.currentTarget.focus({preventScroll:true});
  e.currentTarget.setPointerCapture(e.pointerId);
  const xy=[e.clientX,e.clientY];
  pointers.current.set(e.pointerId,xy);
  const hit=stage.current.getBoundingClientRect(),inside=hit.width>0&&xy[0]>=hit.left&&xy[0]<=hit.right&&xy[1]>=hit.top&&xy[1]<=hit.bottom;
  if(pointers.current.size===1){
   initial.current=[...xy];
   gesture.current={kind:inside&&e.button===0&&(mode==='select'||(mutable&&item))?mode:'pan',button:e.button,point:normalizedPoint(...xy,hit),last:xy,far:false,pinched:false,trace:[]};
  }else{if(gesture.current)gesture.current.pinched=true;setWorking(null);}
 }
 function pmove(e){
  const old=pointers.current.get(e.pointerId),g=gesture.current;
  if(!old||!g)return;
  const xy=[e.clientX,e.clientY];pointers.current.set(e.pointerId,xy);
  if(pointers.current.size>1){
   const other=[...pointers.current].find(([key])=>key!==e.pointerId)[1];
   const before=distance(old,other),after=distance(xy,other);
   move((xy[0]-old[0])/2,(xy[1]-old[1])/2);
   if(before>0&&after>0)zoom(after/before,(xy[0]+other[0])/2,(xy[1]+other[1])/2);
   return;
  }
  const hit=stage.current.getBoundingClientRect(),pt=normalizedPoint(...xy,hit),travel=distance(xy,initial.current);
  if(g.kind==='pan'||(g.kind==='select'&&(g.far||travel>6))||g.pinched||(g.kind==='count'&&(g.far||travel>6))){
   if((g.kind==='count'||g.kind==='select')&&!g.far&&!g.pinched)move(xy[0]-initial.current[0],xy[1]-initial.current[1]);else move(xy[0]-old[0],xy[1]-old[1]);
   g.far=true;
  }else if(g.kind==='rectangle'||g.kind==='highlight'){
   if(g.kind==='highlight'&&g.trace.length<238&&distance(xy,g.last)>=3){g.trace.push(pt);g.last=xy;}
   setWorking({id:'pending',kind:g.kind,points:g.kind==='highlight'?[g.point,...g.trace,pt]:[g.point,pt],color});
  }
 }
 function pup(e,canceled=false){
  const g=gesture.current;
  pointers.current.delete(e.pointerId);
  if(!g||pointers.current.size)return;
  gesture.current=null;setWorking(null);
  if(canceled||g.pinched||!dims)return;
  const xy=[e.clientX,e.clientY],travel=distance(xy,initial.current);
  if(g.kind==='select'){
   if(!g.far&&travel<=6)pickCounter(nearestCounter(visible,...xy,stage.current.getBoundingClientRect(),sequence),multi||e.shiftKey);
   return;
  }
  if(!mutable||!item)return;
  const kind=pointerIntent(g.kind,g.far?7:travel,1,g.button);
  if(kind==='pan'||(kind!=='marker'&&travel<6))return;
  const endpoint=normalizedPoint(...xy,stage.current.getBoundingClientRect());
  const points=kind==='marker'?[g.point]:kind==='highlight'?[g.point,...g.trace,endpoint]:[g.point,endpoint];
  if(marks.length>=1500){setError('This package has reached 1,500 marks.');return;}
  change([...marks,{id:crypto.randomUUID(),item,file,page,kind,points,color,...(kind==='marker'?style:{})}]);
 }
 function exportCounts(){
  const data=drawingCountCsv({marks,work,files:entry.files,packageDate:entry.package_date,estimateVersion:entry.estimate_version,basisSave:entry.save_revision});
  const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download='Internal-takeoff-counts-'+entry.package_date+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function save(){
  const db=await client();
  const v=read(await db.rpc('save_estimate_drawing_coverage',{p_id:entry.id,p_expected_revision:revision,p_marks:marks}));
  setRevision(v);setSavedMarks(marks);onSaved?.();
 }
 async function op(fn){
  setError('');setBusy(true);
  try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="coverage-controls">
  <div className="coverage-toolbar coverage-actions" role="group" aria-label="Package actions">
   <h2 id="estimate-package-title">Drawing coverage</h2>
   <button type="button" disabled={!mutable||!dirty} onClick={()=>op(async()=>{await save();setStatus('Drawing marks saved.');})}>Save drawing marks</button>
   <button type="button" disabled={!mutable||!onApplyCount||!active||!counts.total||Number(active.qty)===counts.total} onClick={()=>op(async()=>{if(dirty)await save();await onApplyCount(item,counts.total,estimateDirty===true);if(active.drawingDraft){setStatus('Draft quantity updated to '+counts.total+'.');pane.current?.focus({preventScroll:true});}})}>{estimateDirty?'Save estimate & apply':'Apply'} {counts.total} to {active?.drawingDraft?'draft':'estimate'} quantity</button>
   <button type="button" disabled={busy||dirty||!marks.some(m=>m.kind==='marker'&&work.some(w=>w.id===m.item))} onClick={exportCounts}>Download count CSV</button>
   <button type="button" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Leave without saving drawing marks?'))onBack();}}>Back to packages</button>
   <button type="button" disabled={busy} onClick={onClose}>Close</button>
  </div>
  <div className="coverage-toolbar coverage-group" role="group"