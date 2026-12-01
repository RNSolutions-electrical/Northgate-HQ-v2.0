import React,{useEffect,useMemo,useRef,useState} from 'react';
import {COVERAGE_COLORS,COUNTER_SHAPES,COUNTER_SIZES,counterStyle,restyleSheetCounters,counterSequence,workItemsForDrawing,editCounter,nearestCounter,changeMarkHistory,countsFor,drawingCountCsv,navigationDelta,normalizedPoint,originalFromArchive,pointerIntent} from './drawingCoverage.mjs';
const MODES=[['pan','Pan'],['rectangle','Coverage box'],['highlight','Highlighter'],['count','Count devices'],['select','Select counter']];
const read = r=>{if(r.error)throw Error(r.error.message);return r.data;};
const startView={x:0,y:0,scale:1};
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

export default function EstimateDrawingCoverage({client,entry,estimate,readOnly,onBack,onApplyCount,onCreateWorkItem,onDirty,onSaved}){
 const work=useMemo(()=>workItemsForDrawing(estimate.document),[estimate.document]);
 const [item,setItem]=useState(work[0]?.id||''),[file,setFile]=useState(0),[page,setPage]=useState(1),[mode,setMode]=useState('pan'),[color,setColor]=useState(COVERAGE_COLORS[0]),[filter,setFilter]=useState(false);
 const [selectedId,setSelectedId]=useState(''),[newOpen,setNewOpen]=useState(false),[newName,setNewName]=useState('');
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
 const selected=mode==='select'?visible.find(m=>m.id===selectedId&&m.kind==='marker'):null;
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
 useEffect(()=>{
  const el=pane.current;if(!el||!dims)return;
  fit();
  const observer=new ResizeObserver(()=>fit());
  observer.observe(el);return()=>observer.disconnect();
 },[dims]);
 useEffect(()=>{
  const el=pane.current;
  function wheel(e){if(!stage.current)return;e.preventDefault();zoom(Math.exp(-Math.max(-90,Math.min(90,e.deltaY))*.0045),e.clientX,e.clientY);}
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[]);
 useEffect(()=>{onDirty(dirty);return()=>onDirty(false);},[dirty,onDirty]);
 function change(next){setHistory(h=>changeMarkHistory(h,'change',next));setStatus('');}
 function historyStep(type){
  setHistory(h=>changeMarkHistory(h,type));setStatus('');pane.current?.focus({preventScroll:true});
 }
 function pickCounter(id){
  const mark=visible.find(m=>m.id===id&&m.kind==='marker');
  setSelectedId(mark?.id||'');
  if(mark){setItem(mark.item);setStyle(counterStyle(mark));setColor(mark.color);}
 }
 async function createWork(e){
  e.preventDefault();if(!mutable||!onCreateWorkItem||!newName.trim())return;
  await op(async()=>{
   const id=await onCreateWorkItem(newName);
   setItem(id);setSelectedId('');setMode('count');setNewOpen(false);setNewName('');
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
   if(!g.far&&travel<=6)pickCounter(nearestCounter(visible,...xy,stage.current.getBoundingClientRect(),sequence));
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
  <div className="coverage-toolbar">
   <button type="button" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Leave without saving drawing marks?'))onBack();}}>Back to packages</button>
   <label>Drawing <select value={file} onChange={e=>{setFile(Number(e.target.value));setPage(1);setSelectedId('');}}>{entry.files.map((f,i)=><option key={i} value={i}>{f.name}</option>)}</select></label>
   <label>Sheet <select value={page} onChange={e=>{setPage(Number(e.target.value));setSelectedId('');}}>{entry.files[file].sheets.map((s,i)=><option key={i} value={i+1}>{[s.number,s.title].filter(Boolean).join(' - ')||'Page '+(i+1)}</option>)}</select></label>
   <button type="button" onClick={fit} disabled={!dims}>Fit drawing</button><button type="button" onClick={()=>zoom(1.25)} disabled={!dims} aria-label="Zoom in">+</button><button type="button" onClick={()=>zoom(.8)} disabled={!dims} aria-label="Zoom out">−</button>
  </div>
  <div className="coverage-toolbar">
   <label>Work item <select value={item} onChange={e=>{setItem(e.target.value);setSelectedId('');}}><option value="">Select work item</option>{work.map(w=><option key={w.id} value={w.id}>{(w.name||'Untitled work item')+(w.drawingDraft?' (draft)':'')}</option>)}</select></label>
   {onCreateWorkItem&&<button type="button" disabled={!mutable} aria-expanded={newOpen} onClick={()=>setNewOpen(v=>!v)}>New work item</button>}
   {MODES.map(([id,name])=><button key={id} type="button" aria-pressed={mode===id} disabled={!['pan','select'].includes(id)&&(!mutable||!item)} onClick={()=>{if(mode==='select'&&id!=='select')setSelectedId('');setMode(id);}}>{name}</button>)}
   <label><input type="checkbox" checked={filter} onChange={e=>setFilter(e.target.checked)}/> Selected item only</label>
  </div>
  {newOpen&&<form className="coverage-toolbar" onSubmit={createWork}><label>Draft description <input autoFocus value={newName} maxLength={160} onChange={e=>setNewName(e.target.value)} placeholder="e.g. Break-room receptacles"/></label><button disabled={!mutable||!newName.trim()}>Create and count</button><button type="button" disabled={busy} onClick={()=>setNewOpen(false)}>Cancel</button></form>}
  {(mode==='count'||mode==='select'||mode==='rectangle'||mode==='highlight')&&<div className="coverage-toolbar" role="group" aria-label="Mark appearance">
   {mode==='select'&&<label>Counter <select value={selected?.id||''} onChange={e=>pickCounter(e.target.value)}><option value="">Choose or click a counter</option>{visible.filter(m=>m.kind==='marker').map(m=><option key={m.id} value={m.id}>#{sequence.get(m.id)} · {work.find(i=>i.id===m.item)?.name||'Unavailable work item'}</option>)}</select></label>}
   {(mode==='count'||modesCanEdit())&&<>
    <label>Color <select value={color} onChange={e=>setColor(e.target.value)}>{COVERAGE_COLORS.map((c,i)=><option key={c} value={c}>{['Red','Blue','Green','Amber','Purple'][i]}</option>)}</select></label>
    {(mode==='count'||mode==='select')&&<>
     <label>Counter shape <select value={style.markerShape} onChange={e=>setStyle({...style,markerShape:e.target.value})}>{COUNTER_SHAPES.map(shape=><option key={shape}>{shape}</option>)}</select></label>
     <label>Counter size <select value={style.markerSize} onChange={e=>setStyle({...style,markerSize:e.target.value})}>{Object.keys(COUNTER_SIZES).map(size=><option key={size}>{size}</option>)}</select></label>
    </>}
   </>}
   {mode==='count'&&<button type="button" disabled={!mutable||!canRestyle} onClick={()=>{change(restyleSheetCounters(marks,item,file,page,style));pane.current?.focus({preventScroll:true});}}>Restyle item on this sheet</button>}
   {mode==='select'&&selected&&<>
    <button type="button" disabled={!mutable||!active} onClick={()=>{change(editCounter(marks,selected.id,style,color));pane.current?.focus({preventScroll:true});}}>Apply to counter #{sequence.get(selected.id)}</button>
    <button type="button" disabled={!mutable} onClick={()=>{change(marks.filter(m=>m.id!==selected.id));setSelectedId('');pane.current?.focus({preventScroll:true});}}>Remove counter #{sequence.get(selected.id)}</button>
   </>}
  </div>}
  <div className="coverage-toolbar">
   <button type="button" disabled={!mutable||!history.past.length} onClick={()=>historyStep('undo')}>Undo</button>
   <button type="button" disabled={!mutable||!history.future.length} onClick={()=>historyStep('redo')}>Redo</button>
   <label>Remove mark <select disabled={!mutable||!localMarks.length} aria-label="Remove mark" value="" onChange={e=>{change(marks.filter(m=>m.id!==e.target.value));pane.current?.focus({preventScroll:true});}}><option value="">Choose mark</option>{localMarks.map((m,i)=><option key={m.id} value={m.id}>{m.kind==='marker'?'Counter #'+sequence.get(m.id):i+1+'. '+m.kind}</option>)}</select></label>
   <button type="button" disabled={!mutable||!dirty} onClick={()=>op(async()=>{await save();setStatus('Drawing marks saved.');})}>Save drawing marks</button>
   <button type="button" disabled={!mutable||!onApplyCount||!active||!counts.total||Number(active.qty)===counts.total} onClick={()=>op(async()=>{if(dirty)await save();await onApplyCount(item,counts.total);})}>Apply {counts.total} to {active?.drawingDraft?'draft':'estimate'} quantity</button>
   <button type="button" disabled={busy||dirty||!marks.some(m=>m.kind==='marker'&&work.some(w=>w.id===m.item))} onClick={exportCounts}>Download count CSV</button>
   <p className="coverage-counts" aria-live="polite">This sheet: {counts.page} · All sheets: {counts.total} · {active?.drawingDraft?'Draft':'Carried'} quantity: {active?.qty??'—'}</p>
  </div>
  {error&&<p className="coverage-hint" role="alert">{error}</p>}{!error&&status&&<p className="coverage-hint" role="status">{status}</p>}
  <p className="coverage-hint">WASD or arrows pan; scroll zooms. Count adds markers; Select edits them. Marks are internal.</p>
  <div ref={pane} className="coverage-viewport" tabIndex={0} role="region" aria-label="Drawing viewer" data-mode={mode}
   onKeyDown={e=>{const d=navigationDelta(e);if(d){e.preventDefault();move(...d);}}} onPointerDown={pdown} onPointerMove={pmove} onPointerUp={e=>pup(e)} onPointerCancel={e=>pup(e,true)} onLostPointerCapture={e=>{if(pointers.current.has(e.pointerId))pup(e,true);}}>
   <div ref={stage} className="coverage-sheet" style={{width:dims?.width??1,height:dims?.height??1,transform:'translate('+view.x+'px,'+view.y+'px) scale('+view.scale+')',visibility:dims?'visible':'hidden'}}>
    <canvas ref={canvas} aria-label={'Drawing page '+page}/>
    <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none">{visible.map(m=>overlay(m,dims,sequence.get(m.id),m.id===selected?.id,view.scale))}{working&&overlay(working,dims)}</svg>
   </div>
  </div>
 </section>;
 function modesCanEdit(){return mode==='rectangle'||mode==='highlight'||!!selected;}
}
