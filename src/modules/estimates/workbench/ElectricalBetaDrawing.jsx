import React,{useEffect,useImperativeHandle,useRef,useState} from 'react';
import {polylineFeet} from './electricalBeta.mjs';
export default function ElectricalBetaDrawing({onCarry,drawingSources=[],loadDrawing,countMode=false,workspaceRef}){
 const [file,setFile]=useState(null),[pdf,setPdf]=useState(null),[page,setPage]=useState(1),[scale,setScale]=useState([]),[feet,setFeet]=useState(''),[points,setPoints]=useState([]),[mode,setMode]=useState('scale'),[warn,setWarn]=useState(''),[size,setSize]=useState(null),[zoom,setZoom]=useState(.75);
 const [sourceId,setSourceId]=useState(''),[opening,setOpening]=useState(false);
 const canvas=useRef(),request=useRef(0),carried=useRef(null);
 useEffect(()=>()=>{request.current++;},[]);
 async function openSaved(){
  const src=drawingSources.find(d=>d.key===sourceId);if(!src||!loadDrawing)return;
  const n=++request.current;setWarn('');setOpening(true);
  try{const next=await loadDrawing(src);if(n===request.current)setFile(next);}
  catch(e){if(n===request.current)setWarn(e.message||'Unable to open staging drawing.');}
  finally{if(n===request.current)setOpening(false);}
 }
 useEffect(()=>{
  setPdf(null);setPage(1);setWarn('');setSize(null);
  if(!file)return;
  let active=true,task;
  (async()=>{
   const [pdfjs,worker,buffer]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.mjs?url'),file.arrayBuffer()]);
   if(!active)return;
   pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
   task=pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false});
   const doc=await task.promise;if(active)setPdf(doc);
  })().catch(e=>{if(active)setWarn(e.message||'Unable to open drawing.');});
  return()=>{active=false;task?.destroy()?.catch(()=>{});};
 },[file]);
 useEffect(()=>{
  setScale([]);setFeet('');setPoints([]);setMode('scale');setSize(null);
  if(!pdf)return;
  let active=true,render;
  (async()=>{
   const sheet=await pdf.getPage(page);if(!active)return;
   const at1=sheet.getViewport({scale:1}), vp=sheet.getViewport({scale:Math.min(1800/at1.width,1800/at1.height,2)});
   const el=canvas.current;el.width=Math.ceil(vp.width);el.height=Math.ceil(vp.height);
   render=sheet.render({canvas:el,canvasContext:el.getContext('2d'),viewport:vp});
   await render.promise;if(active)setSize([vp.width,vp.height]);
  })().catch(e=>{if(active)setWarn(e.message||'Unable to render drawing.');});
  return()=>{active=false;render?.cancel();};
 },[pdf,page]);
 const measured=polylineFeet(points,scale,Number(feet));
 useImperativeHandle(workspaceRef,()=>({refreshBlocker(){
  if(opening)return 'Wait for the Beta drawing to open.';
  if((points.length||scale.length||feet!=='')&&(carried.current?.points!==points||carried.current?.scale!==scale||carried.current?.feet!==feet))return 'Carry the current Beta drawing measurement or close its viewer first.';
  return '';
 }}));
 function carry(result){onCarry(result);carried.current={points,scale,feet};}
 return <section className="eb-drawing"><h3>Measure from PDF</h3>
  {!!drawingSources.length&&<div className="eb-row"><label>Saved staging drawing<select value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Select drawing issue</option>{drawingSources.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label><button type="button" disabled={!sourceId||opening} onClick={openSaved}>{opening?'Opening…':'Open saved drawing'}</button></div>}
  <label>Drawing PDF<input type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.currentTarget.files?.[0]||null)}/></label>
  <p>Choose the correct drawing issue. The PDF stays in this browser tab; reopen it to measure again.</p>
  {warn&&<p role="alert">{warn}</p>}
  {pdf&&<><div className="eb-row">
   <label>Sheet page <input type="number" min={1} max={pdf.numPages} value={page} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=pdf.numPages)setPage(n);}}/></label>
   {!countMode&&<><label>Known distance (ft)<input type="number" min="0.01" step="any" value={feet} onChange={e=>setFeet(e.target.value)}/></label>
   <button type="button" onClick={()=>{setScale([]);setMode('scale');}}>Calibrate: click 2 points</button>
   <button type="button" disabled={scale.length!==2||!(Number(feet)>0)} onClick={()=>setMode('run')}>Trace run</button></>}
   <button type="button" disabled={zoom<=.3} onClick={()=>setZoom(v=>Math.max(.3,v-.2))}>Zoom out</button>
   <button type="button" disabled={zoom>=2} onClick={()=>setZoom(v=>Math.min(2,v+.2))}>Zoom in</button>
   <button type="button" disabled={!points.length} onClick={()=>setPoints(old=>old.slice(0,-1))}>Undo point</button>
   {countMode?<button type="button" disabled={!points.length} onClick={()=>carry({count:points.length,countEvidence:{file:file.name,page,points}})}>Carry {points.length} count</button>
   :<button type="button" disabled={!(measured>0)} onClick={()=>carry({feet:+measured.toFixed(2),lengthSource:'Drawing',measurement:{file:file.name,page,points,calibration:scale,knownFeet:Number(feet)}})}>Carry {measured==null?'length':measured.toFixed(2)+' ft'}</button>}
  </div>
  <p>{countMode?'Click each device or fixture on this sheet.':mode==='scale'?'Calibration points: '+scale.length+'/2':'Click start, bends, and end to trace one run.'}</p>
  <div className="eb-sheet-scroll"><div className="eb-sheet">
   <canvas ref={canvas} style={size?{width:size[0]*zoom,height:size[1]*zoom}:undefined} aria-label="Drawing page"/>
   {size&&<svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-label="Click to mark drawing" onClick={e=>{
    const bounds=e.currentTarget.getBoundingClientRect();
    const pt={x:(e.clientX-bounds.left)*size[0]/bounds.width,y:(e.clientY-bounds.top)*size[1]/bounds.height};
    if(!countMode&&mode==='scale')setScale(s=>s.length===2?[pt]:[...s,pt]);else setPoints(p=>[...p,pt]);
   }}>{[[scale,'#e66032'],[points,'#0056c6']].map(([xs,color])=><g key={color}>{!countMode&&<polyline points={xs.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke={color} strokeWidth="4"/>}{xs.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="6" fill={color} stroke="white" strokeWidth="2"/>)}</g>)}</svg>}
  </div></div></>}
 </section>;
}
