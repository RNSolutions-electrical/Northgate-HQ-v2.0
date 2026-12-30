import DrawingAssemblyActions from './DrawingAssemblyActions.jsx';
import {useDrawingCoveragePreferences} from './DrawingCoverageRibbon.jsx';
import EstimatorRibbon,{workspaceFavoriteCommands} from './EstimatorRibbon.jsx';
import RibbonGlyph from './RibbonGlyph.jsx';
import {finishTracePoints,traceAnnotations,traceMeasurement,workItemCounterIds} from './drawingTraceTools.mjs';
import {drawingStartPage} from '../app/drawingPosition.mjs';
import {drawingCountPreview} from '../app/estimatorApp.mjs';
import {changeTakeoffGroup,filterSheetMarks,takeoffUpdate} from './takeoffPanel.mjs';
import {isLinearWorkItem} from './drawingCoverage.mjs';
import {calibrateDistance,routeMeasurement,routeTotal,runStyle,LINE_PATTERNS,LINE_WEIGHTS,takeoffTotals,linearQuantityByWorkItem,numberRuns,runChoices,runMidpoint,nearestRun,translateRun} from './linearTakeoff.mjs';
import React,{useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react';
import {COVERAGE_COLORS,COUNTER_SHAPES,COUNTER_SIZES,counterStyle,restyleSheetCounters,counterSequence,workItemsForDrawing,toggleCounterSelection,updateSelectedCounters,nearestCounter,changeMarkHistory,countsFor,drawingCountCsv,navigationDelta,normalizedPoint,originalFromArchive,pointerIntent,canDrawMark} from './drawingCoverage.mjs';
import {drawingKeyboardDelta,drawingWheelLayout} from './drawingControls.mjs';
import {shouldPanDrawGesture,markAtDrawingPoint} from './drawingMarkInteraction.mjs';
import {counterPending} from './electricalCounterHandoff.mjs';
const MODES=[['pan','Pan'],['rectangle','Coverage box'],['highlight','Highlighter'],['count','Count devices'],['select','Select counter'],['linear','Linear Takeoff'],['select-run','Select run']];
const markLabel=m=>({marker:'Counter',linear:'Run',highlight:'Highlight',rectangle:'Coverage box'})[m.kind]||'Mark';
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
 if(mark.kind==='linear'){
  const appearance=runStyle(mark),route=mark.points.map(p=>p.map(v=>v*1000).join(',')).join(' ');
  const mid=dims&&runMidpoint(mark.points,dims.width,dims.height);
  const sx=1000/Math.max(1,(dims?.width||1)*screenScale),sy=1000/Math.max(1,(dims?.height||1)*screenScale);
  return <g key={mark.id} data-run-number={mark.runNumber}>
  {selected&&<polyline points={route} fill="none" stroke="#1479f5" strokeWidth={appearance.width+8} strokeOpacity=".7" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>}
  <polyline points={route} fill="none" stroke="#fff" strokeWidth={appearance.width+2.2} strokeDasharray={appearance.dash} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  <polyline points={route} fill="none" stroke={c} strokeWidth={appearance.width} strokeDasharray={appearance.dash} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  {dims&&mark.points.map(([x,y],i)=>i===0||i===mark.points.length-1?<ellipse key={i} cx={x*1000} cy={y*1000} rx={3300/Math.max(1,dims.width*screenScale)} ry={3300/Math.max(1,dims.height*screenScale)} fill={c} stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke"/>:null)}
  {dims&&traceAnnotations(mark.annotations,mark.points.length).map(a=>{
   const [x,y]=mark.points[a.index],label=a.kind==='box'?'BOX':(a.kind==='rise'?'UP ':'DN ')+a.feet+' ft';
   return <g key={a.index} transform={`translate(${x*1000} ${y*1000}) scale(${sx} ${sy})`}>
    <rect x="-4" y="-4" width="8" height="8" rx="1.5" fill={c} stroke="#fff"/>
    <text className="coverage-count-label" x="7" y="11" fontSize="11" strokeWidth="3">{label}</text>
   </g>;
  })}
  {mid&&mark.runNumber&&<g transform={`translate(${mid[0]*1000} ${mid[1]*1000}) scale(${sx} ${sy})`}>
   <text className="coverage-count-label" x="5" y="-4" fontSize="12" strokeWidth="3">R{mark.runNumber}</text>
  </g>}
 </g>;}
 if(mark.kind==='rectangle')return <rect key={mark.id} x={Math.min(ax,bx)} y={Math.min(ay,by)} width={Math.abs(ax-bx)} height={Math.abs(ay-by)} stroke={selected?'#1479f5':c} strokeWidth={selected?4:2} fill={c} fillOpacity=".10" vectorEffect="non-scaling-stroke"/>;
 return <polyline key={mark.id} points={mark.points.map(p=>p.map(v=>v*1000).join(',')).join(' ')} fill="none" stroke={selected?'#1479f5':c} strokeOpacity={selected ? .8 : .38} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/>;
}

export default function EstimateDrawingCoverage({assemblyTools,catalogue,catalogueEditing,workspaceActions,actorId,client,entry,estimate,getGeneratedBy,readOnly,onBack,onClose,onApplyQuantities,onCreateWorkItem,estimateDirty,onDirty,onSaved,preferCount=false,counterRequest,onCountPreview,workspaceRef,workspaceTools,resume,onRememberPosition,selectedSharedItemId,selectedSharedItemToken,onSelectSharedItem,workspaceNavigation,pageView=false,modern=true}){
 const [preferences,setPreferences]=useDrawingCoveragePreferences(actorId);
 const work=useMemo(()=>workItemsForDrawing(estimate.document),[estimate.document]);
 const initialCountItem=()=>{const eligible=work.filter(w=>!isLinearWorkItem(w));return eligible.find(w=>w.id===counterRequest?.workItemId)?.id||(eligible.length===1?eligible[0].id:'');};
 const {file:resumeFile,page:resumePage}=drawingStartPage(entry.files,resume);
 const [item,setItem]=useState(()=>work.some(w=>w.id===resume?.item)?resume.item:preferCount?initialCountItem():work[0]?.id||''),[file,setFile]=useState(resumeFile),[page,setPage]=useState(resumePage),[mode,setMode]=useState((resume?.mode==='count'||preferCount)&&!readOnly?'count':'pan'),[color,setColor]=useState(preferences.defaultColor||COVERAGE_COLORS[0]),[filter,setFilter]=useState(false);
 const [noteId,setNoteId]=useState('');
 const [movingCounter,setMovingCounter]=useState('');
 const [selectedIds,setSelectedIds]=useState([]),[multi,setMulti]=useState(false),[batch,setBatch]=useState(unchanged),[newOpen,setNewOpen]=useState(false),[newName,setNewName]=useState('');
 const [style,setStyle]=useState(()=>counterStyle({markerShape:preferences.defaultCounterShape,markerSize:preferences.defaultCounterSize}));
 useEffect(()=>{setColor(preferences.defaultColor||COVERAGE_COLORS[0]);},[actorId,preferences.defaultColor]);
 useEffect(()=>{setStyle(counterStyle({markerShape:preferences.defaultCounterShape,markerSize:preferences.defaultCounterSize}));},[actorId,preferences.defaultCounterShape,preferences.defaultCounterSize]);
 const [doc,setDoc]=useState(null),[dims,setDims]=useState(null),[history,setHistory]=useState({past:[],marks:[],future:[]}),[savedMarks,setSavedMarks]=useState(null),[working,setWorking]=useState(null);
 const [error,setError]=useState(''),[status,setStatus]=useState(''),[revision,setRevision]=useState(null),[busy,setBusy]=useState(false);
 const [view,setView]=useState(startView),viewRef=useRef(startView), archive=useRef(null),pane=useRef(null),stage=useRef(null),canvas=useRef(null);
 const pointers=useRef(new Map()),gesture=useRef(null), initial=useRef(null);
 const marks=useMemo(()=>numberRuns(history.marks),[history.marks]),dirty=savedMarks!==null&&history.marks!==savedMarks;
 const [runId,setRunId]=useState(''),[lengthSource,setLengthSource]=useState(''),[movingRun,setMovingRun]=useState(false),[runEdit,setRunEdit]=useState(null);
 const runs=useMemo(()=>runChoices(marks,entry.files),[marks,entry.files]);
 const pickedRun=marks.find(m=>m.kind==='linear'&&m.id===runId);
 const runChoice=lengthSource?runs.find(row=>row.id===lengthSource):null;
 const [lineMode,setLineMode]=useState('points'),[path,setPath]=useState([]),[known,setKnown]=useState(''),[manual,setManual]=useState(''),[lengthUnit,setLengthUnit]=useState('ft'),[linePattern,setLinePattern]=useState('solid'),[lineWeight,setLineWeight]=useState('medium');
 const [assemblyOpen,setAssemblyOpen]=useState(false);
 const [traceNotes,setTraceNotes]=useState([]),[annotation,setAnnotation]=useState(null),[armed,setArmed]=useState(''),[wheel,setWheel]=useState(null);
 const [calibrating,setCalibrating]=useState(false),[scales,setScales]=useState({}),[showTotals,setShowTotals]=useState(false);
 const summary=useMemo(()=>takeoffTotals(marks,work,file,page,lengthUnit),[marks,work,file,page,lengthUnit]);
 const measuredLengths=useMemo(()=>linearQuantityByWorkItem(marks),[marks]);
 const measuredLength=measuredLengths[item]||0;
 const [checkedRows,setCheckedRows]=useState([]),[groupEdit,setGroupEdit]=useState(''),[linkRow,setLinkRow]=useState(''),[linkTarget,setLinkTarget]=useState('');
 const selectedRows=summary.filter(row=>checkedRows.includes(row.id));
 const allChecked=summary.length>0&&selectedRows.length===summary.length;
 const hasSavedDraft=id=>(estimate.document.blankWorkDrafts||[]).some(d=>!d.isNew&&d.item?.id===id);
 const updateFor=(row,feet=measuredLengths[row.id])=>takeoffUpdate(row,work.find(w=>w.id===row.id),feet,hasSavedDraft(row.id));
 const selectedUpdates=selectedRows.map(row=>updateFor(row)).filter(Boolean);
 const selectAllRef=useRef(null);
 useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate=selectedRows.length>0&&!allChecked;},[showTotals,selectedRows.length,allChecked]);
 const sheetKey=file+':'+page;
 const sheetCalibration=scales[sheetKey]||null;
 const sheetScale=sheetCalibration?.cleared?null:sheetCalibration||[...marks].reverse().find(m=>m.kind==='linear'&&m.file===file&&m.page===page&&m.measurement?.method==='calibrated')?.measurement;
 const itemRoutes=marks.filter(m=>m.kind==='linear'&&m.item===item);
 let previewLength;try{if(!calibrating&&path.length>=2)previewLength=traceMeasurement(routeMeasurement({points:path,dims,scale:sheetScale,manual,unit:lengthUnit}),traceNotes,path.length);}catch{/* No valid length yet. */}
 const sheetRoutes=itemRoutes.filter(m=>m.file===file&&m.page===page);
 const shownUnit=sheetScale?.unit||lengthUnit;
 const showLength=(n,u)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:3}).format(n)+' '+u;
 function resetTrace(){setPath([]);setTraceNotes([]);setAnnotation(null);setArmed('');setCalibrating(false);setManual('');}
 useEffect(()=>{resetTrace();setWheel(null);},[file,page,item,mode,lineMode]);
 useEffect(()=>{if(!preferences.rightClickWheel)setWheel(null);},[preferences.rightClickWheel]);
 function addLinearPoint(point){
  if(calibrating&&path.length===1){
   try{const scale=calibrateDistance([path[0],point],dims,known,lengthUnit);setScales(v=>({...v,[sheetKey]:scale}));setStatus('Sheet scale set. Start tracing your route.');setPath([]);setCalibrating(false);}
   catch(e){setError(e.message);}
   return;
  }
  if(path.length>=240){setError('Finish this route before adding more points (240 maximum).');return;}
  setError('');setPath(previous=>[...previous,point]);
 }
 function finishRoute(endpoint){
  setError('');
  try{
   if(!mutable||!item||calibrating||annotation)return;
   if(marks.length>=1500)throw Error('This package has reached 1,500 marks.');
   const points=finishTracePoints(path,endpoint);
   const annotations=traceAnnotations(traceNotes,points.length);
   const measurement=traceMeasurement(routeMeasurement({points,dims,scale:sheetScale,manual,unit:lengthUnit}),annotations,points.length);
   const runNumber=marks.reduce((n,m)=>Math.max(n,m.runNumber||0),0)+1;
   change([...marks,{id:crypto.randomUUID(),item,file,page,kind:'linear',runNumber,points,color,linePattern,lineWeight,measurement,...(annotations.length?{annotations}:{})}]);
   resetTrace();setStatus('Added '+showLength(measurement.distance,measurement.unit)+'. Save drawing marks to keep the route.');
  }catch(e){setError(e.message);}
 }
 const sequence=useMemo(()=>counterSequence(marks),[marks]);
 const active=work.find(w=>w.id===item),mutable=!readOnly&&!busy&&revision!==null;
 const handledCounter=useRef(null),followedSelection=useRef(null);
 const selectSharedWork=id=>{setItem(id);if(id)onSelectSharedItem?.(id);};
 useEffect(()=>{
  if(!selectedSharedItemId||!selectedSharedItemToken||followedSelection.current===selectedSharedItemToken)return;
  const target=work.find(w=>w.id===selectedSharedItemId);
  if(!target||busy||gesture.current||path.length||assemblyOpen||annotation||armed||calibrating||working||movingRun||movingCounter||runEdit||groupEdit||selectedIds.length||newOpen)return;
  followedSelection.current=selectedSharedItemToken;
  if(item!==target.id){
   setItem(target.id);
   if(mode==='count'&&isLinearWorkItem(target))setMode('pan');
   setStatus('Selected '+target.name+' from another estimator window.');
  }
 },[selectedSharedItemId,selectedSharedItemToken,work,busy,path,assemblyOpen,annotation,armed,calibrating,working,movingRun,movingCounter,runEdit,groupEdit,selectedIds,newOpen,item,mode]);
 useEffect(()=>{
  if(!counterPending(counterRequest)||handledCounter.current===counterRequest.id)return;
  const reply=(level,message)=>{handledCounter.current=counterRequest.id;counterRequest.reply(level,message);};
  if(readOnly){reply('fallback','This drawing is read-only.');return;}
  if(error&&(!dims||revision===null)){reply('fallback','The drawing counter couldn’t load. Check the error in Drawings.');return;}
  if(busy||gesture.current||path.length||assemblyOpen||annotation||armed||calibrating||working||newOpen||movingRun||movingCounter||runEdit||selectedIds.length||groupEdit){
   reply('fallback','Finish your active drawing action in Drawings, then try Count again. Your sheet and marks were left alone.');return;
  }
  if(!dims||revision===null)return;
  // An explicit handoff can select the named item; never change the PDF/sheet.
  if(counterRequest.workItemId){
   const target=work.find(w=>w.id===counterRequest.workItemId);
   if(!target)return; // The saved item may arrive just after the Count request.
   if(isLinearWorkItem(target)){reply('selection','This work item is measured in linear feet. Use the drawing’s measurement tool.');return;}
   setItem(target.id);setMode('count');
   setStatus('Counting '+target.name+'. Drawing marks aren’t saved or applied automatically.');
   reply('ready','Count devices is ready for '+target.name+'. Switch to Drawings to place counters.');
   return;
  }
  // With no specified item, keep the existing active work item.
  // A new viewer selects an item only if exactly one countable item exists.
  if(active&&isLinearWorkItem(active)){
   setStatus('Choose a device or fixture work item, then click Count devices.');
   reply('selection','The current drawing work item is measured in linear feet. Choose a countable work item in Drawings; the current selection was kept.');
   return;
  }
  const nextItem=active?.id;
  if(item&&!nextItem)setItem('');
  setMode('count');
  if(nextItem){
   setStatus('Count devices is ready. Drawing marks aren’t saved or applied automatically.');
   reply('ready','Count devices is ready on Drawings. Switch to that monitor to place counters.');
  }else{
   setStatus('Choose a work item to count'+(onCreateWorkItem?', or explicitly create a draft work item.':'.'));
   reply('selection','Select a countable work item in Drawings before placing counters.');
  }
 },[counterRequest,readOnly,error,dims,revision,busy,path,assemblyOpen,annotation,armed,calibrating,working,newOpen,movingRun,movingCounter,runEdit,selectedIds,groupEdit,active,item,onCreateWorkItem,work]);

 const counts=countsFor(marks,item,file,page);
 const visible=filterSheetMarks(marks,file,page,filter?item:undefined);
 const localMarks=visible.filter(m=>m.item===item);
 const pickedNote=mode==='select'&&visible.find(m=>m.id===noteId&&(m.kind==='rectangle'||m.kind==='highlight'));
 const selectedSet=new Set(selectedIds);
 const selected=mode==='select'?(groupEdit?marks:visible).filter(m=>m.kind==='marker'&&selectedSet.has(m.id)):[];
 const hasUnavailableSource=selected.some(m=>!work.some(w=>w.id===m.item));
 const destination=batch.item?work.find(w=>w.id===batch.item):null;
 const modified=selected.length>0&&(batch.item?!!destination:!hasUnavailableSource)&&Object.values(batch).some(Boolean);
 const canRestyle=localMarks.some(m=>{const prior=counterStyle(m);return m.kind==='marker'&&(prior.markerShape!==style.markerShape||prior.markerSize!==style.markerSize);});
 function focusRun(id,keepFilter=false){
  const next=marks.find(m=>m.kind==='linear'&&m.id===id);
  setMovingRun(false);setRunId(next?.id||'');setRunEdit(null);
  if(!next)return;
  setLengthSource(next.id);if(!keepFilter)setFilter(false);setFile(next.file);setPage(next.page);setMode('select-run');
  setRunEdit({color:next.color,linePattern:runStyle(next).pattern,lineWeight:runStyle(next).weight,item:next.item,unit:next.measurement.unit,basis:'keep',distance:String(next.measurement.distance)});
 }
 function editRun(){
  if(!mutable||!pickedRun||!runEdit)return;
  setError('');
  try{
   const {color,linePattern,lineWeight,item,unit,basis,distance}=runEdit;
   if(!work.some(w=>w.id===item))throw Error('Choose an available work item for this run.');
   if(basis==='manual'&&!distance.trim())throw Error('Enter the run length.');
   const measurement=basis==='keep'?pickedRun.measurement:traceMeasurement(routeMeasurement({points:pickedRun.points,dims,scale:sheetScale,manual:basis==='manual'?distance:'',unit}),pickedRun.annotations,pickedRun.points.length);
   change(marks.map(m=>m.id===pickedRun.id?{...m,color,linePattern,lineWeight,item,measurement}:m));
   if(groupEdit&&item!==groupEdit){setGroupEdit('');setItem(item);}
   setRunEdit({...runEdit,basis:'keep',unit:measurement.unit,distance:String(measurement.distance)});
   setStatus('Run R'+pickedRun.runNumber+' updated. Save drawing marks to keep the edits.');
   pane.current?.focus({preventScroll:true});
  }catch(e){setError(e.message);}
 }
 function moveRun(point){
  if(!mutable||!pickedRun||!work.some(w=>w.id===pickedRun.item))return;
  change(marks.map(m=>m.id===pickedRun.id?{...m,points:translateRun(m.points,point)}:m));
  setMovingRun(false);setStatus('Run R'+pickedRun.runNumber+' repositioned. Save drawing marks to keep the move.');
 }
 function leaveRun(){setMovingRun(false);setRunId('');setRunEdit(null);}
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
  const el=pane.current,owner=el.ownerDocument;
  function wheel(e){if(!stage.current||e.target.closest?.('[data-drawing-wheel]'))return;e.preventDefault();zoom(Math.exp(-Math.max(-90,Math.min(90,e.deltaY))*.0045),e.clientX,e.clientY);}
  function keyboard(e){
   if(!stage.current||!canvas.current)return;
   const d=drawingKeyboardDelta(e,el,navigationDelta);if(d){e.preventDefault();move(...d);}
  }
  function releaseField(e){
   const root=el.closest('.coverage-controls');
   if(el.contains(e.target)||!root?.contains(e.target))return;
   if(e.target?.closest?.('button,input,textarea,select,label,a,[contenteditable],[role="textbox"],[tabindex],.coverage-ribbon-popover'))return;
   const modal=owner.querySelector('dialog:modal');
   if(!modal||modal===el.closest('dialog'))el.focus({preventScroll:true});
  }
  el.addEventListener('wheel',wheel,{passive:false});
  owner.addEventListener('keydown',keyboard);
  owner.addEventListener('pointerdown',releaseField);
  return()=>{el.removeEventListener('wheel',wheel);owner.removeEventListener('keydown',keyboard);owner.removeEventListener('pointerdown',releaseField);};
 },[]);
 useEffect(()=>{onDirty(dirty);return()=>onDirty(false);},[dirty,onDirty]);
 useEffect(()=>{onRememberPosition?.({packageId:entry.id,file,page,item,mode});},[onRememberPosition,entry.id,file,page,item,mode]);
 useEffect(()=>{
  if(!onCountPreview||revision===null)return;
  onCountPreview({...drawingCountPreview(active,marks,entry.files?.[file]?.sheets?.[page-1]?.label||'Sheet '+page,dirty),itemId:active?.id||null,packageId:entry.id});
 },[onCountPreview,active,marks,entry,file,page,dirty,revision]);
 useEffect(()=>()=>onCountPreview?.(null),[onCountPreview]);
 function change(next){
  const currentItems=new Set(work.map(w=>w.id));
  setHistory(h=>{
   // Keep unavailable work-item marks byte-for-byte equivalent to the saved JSON.
   // HQ permits retaining them unchanged, or explicitly moving them to existing work.
   const prior=new Map(h.marks.map(m=>[m.id,m]));
   return changeMarkHistory(h,'change',next.map(m=>!currentItems.has(m.item)&&prior.has(m.id)?prior.get(m.id):m));
  });
  setStatus('');
 }
 function historyStep(type){
  setHistory(h=>changeMarkHistory(h,type));clearSelection();leaveRun();setStatus('');pane.current?.focus({preventScroll:true});
 }
 function clearSelection(){setNoteId('');setSelectedIds([]);setBatch(unchanged);setMovingCounter('');}
 function selectItemCounters(id){
  const ids=workItemCounterIds(marks,id);
  if(!ids.length||busy||unfinished())return;
  isolate(id);setGroupEdit(id);setMode('select');setMulti(true);setSelectedIds(ids);
  setStatus('Selected '+ids.length+' '+(ids.length===1?'counter':'counters')+' for this work item across the drawing set.');
 }
 function pickCounter(id,additive=false){
  setNoteId('');setMovingCounter('');setSelectedIds(ids=>toggleCounterSelection(ids,id,additive));setBatch(unchanged);
 }
 function editSelection(){
  if(!mutable||!modified)return;
  const next=updateSelectedCounters(marks,selected.map(m=>m.id),batch);
  const changed=next.filter((mark,i)=>mark!==marks[i]).length;
  const moved=destination?next.filter((mark,i)=>mark.item!==marks[i].item).length:0;
  if(changed)change(next);
  if(destination){setItem(destination.id);setGroupEdit('');}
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
   selectSharedWork(id);clearSelection();setGroupEdit('');setMode('count');setNewOpen(false);setNewName('');
   setStatus('Work item draft created. Add pricing in the estimate when ready.');
   pane.current?.focus({preventScroll:true});
  });
 }
 function pdown(e){
  if(!dims||e.button>1)return;
  if(e.target.closest('[data-drawing-wheel]'))return;
  if(wheel)setWheel(null);
  e.currentTarget.focus({preventScroll:true});
  e.currentTarget.setPointerCapture(e.pointerId);
  const xy=[e.clientX,e.clientY];
  pointers.current.set(e.pointerId,xy);
  const hit=stage.current.getBoundingClientRect(),inside=hit.width>0&&xy[0]>=hit.left&&xy[0]<=hit.right&&xy[1]>=hit.top&&xy[1]<=hit.bottom;
  if(pointers.current.size===1){
   initial.current=[...xy];
   gesture.current={kind:inside&&e.button===0&&(['select','select-run'].includes(mode)||canDrawMark(mode,{mutable,item,linearItem:isLinearWorkItem(active)}))?mode:'pan',button:e.button,point:normalizedPoint(...xy,hit),last:xy,far:false,pinched:false,trace:[]};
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
  if(g.kind==='pan'||((['select','select-run'].includes(g.kind)||g.kind==='linear'&&(lineMode==='points'||calibrating))&&(g.far||travel>6))||g.pinched||(g.kind==='count'&&(g.far||shouldPanDrawGesture(g.kind,travel)))){
   if((g.kind==='count'||['select','select-run'].includes(g.kind)||g.kind==='linear')&&!g.far&&!g.pinched)move(xy[0]-initial.current[0],xy[1]-initial.current[1]);else move(xy[0]-old[0],xy[1]-old[1]);
   g.far=true;
  }else if(g.kind==='linear'&&lineMode==='freehand'&&!calibrating){
   if(g.trace.length<238&&distance(xy,g.last)>=3){g.trace.push(pt);g.last=xy;}
   setWorking({id:'pending',kind:'linear',points:[g.point,...g.trace,pt],color,linePattern,lineWeight});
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
   if(!g.far&&travel<=6){
    if(movingCounter){
     const mark=visible.find(m=>m.id===movingCounter&&m.kind==='marker');
     if(mutable&&mark&&work.some(w=>w.id===mark.item)){
      change(marks.map(m=>m.id===mark.id?{...m,points:[g.point]}:m));
      setStatus('Counter repositioned. Save drawing marks to keep the move.');
     }
     setMovingCounter('');
    }else if(modern)selectDrawingMark(xy,multi||e.shiftKey);
    else pickCounter(nearestCounter(visible,...xy,stage.current.getBoundingClientRect(),sequence),multi||e.shiftKey);
   }
   return;
  }
  if(g.kind==='select-run'){
   if(!g.far&&travel<=6){
    if(movingRun)moveRun(g.point);
    else if(modern&&!groupEdit)selectDrawingMark(xy,e.shiftKey);
    else focusRun(nearestRun(visible,...xy,stage.current.getBoundingClientRect()),!!groupEdit);
   }
   return;
  }
  if(!canDrawMark(g.kind,{mutable,item,linearItem:isLinearWorkItem(active)}))return;
  if(g.kind==='linear'){
   if(annotation)return;
   if(armed&&!g.far&&travel<=6){addTraceEvent(armed,g.point);return;}
   if(calibrating||lineMode==='points'){if(!g.far&&travel<=6)addLinearPoint(g.point);}
   else if(travel>6||g.trace.length){setTraceNotes([]);setPath([g.point,...g.trace,normalizedPoint(...xy,stage.current.getBoundingClientRect())]);}
   return;
  }
  const kind=g.kind==='count'?(g.far||shouldPanDrawGesture(g.kind,travel)?'pan':'marker'):pointerIntent(g.kind,g.far?7:travel,1,g.button);
  if(kind==='marker'&&isLinearWorkItem(active)){setError('Choose a countable work item before placing a counter.');return;}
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
 async function exportTakeoff(){
  const name=entry.files[file].name,bytes=originalFromArchive(archive.current,file,name);
  const [{buildTakeoffPdf},{findTitleBlockArea}]=await Promise.all([import('./takeoffPdf.mjs'),import('./drawingStamp.mjs')]);
  const sheets=entry.files[file].sheets,stampAreas=[];
  for(let i=0;i<sheets.length;i++){
   try{
    const source=await doc.getPage(i+1);
    stampAreas.push(await findTitleBlockArea(source,(await source.getTextContent()).items));
   }catch{stampAreas.push(null);}
  }
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const generatedBy=await getGeneratedBy();
  const pdf=await buildTakeoffPdf({drawing:{bytes,name,sheets,stampAreas},marks,work,file,date,generatedBy});
  const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=document.createElement('a');
  a.href=url;a.download='Internal Takeoff - '+name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  setStatus('Takeoff PDF downloaded with per-sheet counts.');
 }
 async function save(){
  const db=await client();
  const v=read(await db.rpc('save_estimate_drawing_coverage',{p_id:entry.id,p_expected_revision:revision,p_marks:history.marks}));
  setRevision(v);setSavedMarks(history.marks);onSaved?.();
 }
 const unfinished=()=>gesture.current||path.length>0||assemblyOpen||armed||annotation||calibrating||working||movingRun||movingCounter||runEdit||newName.trim()||(manual!==''&&mode==='linear');
 useImperativeHandle(workspaceRef,()=>({
  refreshBlocker(){
   if(busy)return 'Wait for the drawing operation to finish.';
   if(dirty||unfinished())return 'Save your marks and finish the active drawing action first.';
   return '';
  },
  beforeRefresh(){onRememberPosition?.({packageId:entry.id,file,page,item,mode});},
  async saveWorkspace(){
   if(busy||unfinished())throw Error('Finish the active drawing action before saving.');
   if(readOnly)return 'Read-only. Nothing to save.';
   if(revision===null)throw Error('The drawing is still loading.');
   if(!dirty)return 'Drawing marks are already saved.';
   setError('');setBusy(true);
   try{await save();setStatus('Drawing marks saved.');return 'Drawing marks saved.';}
   catch(error){setError(error.message);throw error;}
   finally{setBusy(false);}
  }
 }));
 async function op(fn){
  setError('');setBusy(true);
  try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function isolate(id){
  selectSharedWork(id);setFilter(true);setLengthSource('');setGroupEdit('');setLinkRow('');leaveRun();clearSelection();
 }
 function editTakeoffRow(row,asRun=!row.count){
  if(!asRun){selectItemCounters(row.id);return;}
  isolate(row.id);setGroupEdit(row.id);setMode('select-run');focusRun(runs.find(run=>run.item===row.id)?.id,true);
 }
 function deleteRows(rows){
  const count=rows.reduce((n,r)=>n+r.count+r.runs,0);
  if(!mutable||!count||!window.confirm('Delete '+count+' takeoff '+(count===1?'mark':'marks')+' from the whole drawing set? Estimate quantities will not change.'))return;
  const ids=rows.map(row=>row.id);
  change(changeTakeoffGroup(marks,ids));setCheckedRows(previous=>previous.filter(id=>!ids.includes(id)));
  if(ids.includes(item)){clearSelection();leaveRun();setGroupEdit('');setLinkRow('');setFilter(false);}
  setStatus('Deleted '+count+' '+(count===1?'mark.':'marks.')+' Undo to restore, or save drawing marks to keep the deletion.');
 }
 function linkTakeoff(id){
  if(!mutable||!linkTarget||!work.some(w=>w.id===linkTarget)||id===linkTarget)return;
  change(changeTakeoffGroup(marks,[id],linkTarget));
  setCheckedRows(previous=>previous.filter(selected=>selected!==id));isolate(linkTarget);
  setStatus('Takeoff linked. Save drawing marks to keep the link. Carried quantities are unchanged.');
 }
 function applyTotals(updates,bulk=false){
  if(!mutable||!onApplyQuantities||!updates.length)return;
  if((bulk||estimateDirty)&&!window.confirm('Replace the carried quantities for '+updates.length+' work '+(updates.length===1?'item':'items')+'?'+(estimateDirty?' This also saves pending estimate edits.':'')))return;
  return op(async()=>{
   if(dirty)await save();
   await onApplyQuantities(updates,estimateDirty===true);
   setStatus('Updated '+updates.length+' '+(updates.length===1?'carried quantity.':'carried quantities.'));
  });
 }
 function closeTotals(){setShowTotals(false);if(groupEdit){setGroupEdit('');clearSelection();leaveRun();}}
 const counterEditor=(   <div className="coverage-toolbar" role="group" aria-label="Edit selected counters">
    <label>Move to <select data-mark-field="counter-move" disabled={!mutable||!selected.length} value={batch.item} onChange={e=>setBatch({...batch,item:e.target.value})}><option value="">Keep work item</option>{work.map(w=><option key={w.id} value={w.id}>{w.name||'Untitled work item'}{w.drawingDraft?' (draft)':''}</option>)}</select></label>
    <label>Color <select data-mark-field="counter-edit" disabled={!mutable||!selected.length} value={batch.color} onChange={e=>setBatch({...batch,color:e.target.value})}><option value="">Keep color</option>{COVERAGE_COLORS.map((c,i)=><option key={c} value={c}>{colorNames[i]}</option>)}</select></label>
    <label>Counter shape <select disabled={!mutable||!selected.length} value={batch.markerShape} onChange={e=>setBatch({...batch,markerShape:e.target.value})}><option value="">Keep shape</option>{COUNTER_SHAPES.map(shape=><option key={shape}>{shape}</option>)}</select></label>
    <label>Counter size <select disabled={!mutable||!selected.length} value={batch.markerSize} onChange={e=>setBatch({...batch,markerSize:e.target.value})}><option value="">Keep size</option>{Object.keys(COUNTER_SIZES).map(size=><option key={size}>{size}</option>)}</select></label>
    <button type="button" disabled={!mutable||!modified} onClick={editSelection}>Apply edits</button>
    <button type="button" disabled={!mutable||!selected.length} onClick={()=>{if(selected.length===1||window.confirm('Remove '+selected.length+' selected counters?'))removeSelection();}}>Remove selected</button>
   </div>);
 const runEditor=(  <div className="coverage-toolbar coverage-group" role="group" aria-label="Edit linear run">
   <label>Run <select value={pickedRun?.id||''} onChange={e=>focusRun(e.target.value,!!groupEdit)}><option value="">Choose or click a run</option>{runs.filter(run=>!groupEdit||run.item===groupEdit).map(run=><option key={run.id} value={run.id}>R{run.number} · {run.feet} LF · {work.find(w=>w.id===run.item)?.name||'Unavailable work item'} · {run.location}</option>)}</select></label>
   {pickedRun&&runEdit&&<>
    <label>Move to work item <select disabled={!mutable} value={runEdit.item} onChange={e=>setRunEdit({...runEdit,item:e.target.value})}>{!work.some(w=>w.id===runEdit.item)&&<option value={runEdit.item}>Unavailable work item</option>}{work.map(w=><option key={w.id} value={w.id}>{w.name||'Untitled work item'}</option>)}</select></label>
    <label>Color <select data-mark-field="run-edit" disabled={!mutable} value={runEdit.color} onChange={e=>setRunEdit({...runEdit,color:e.target.value})}>{COVERAGE_COLORS.map((c,i)=><option key={c} value={c}>{colorNames[i]}</option>)}</select></label>
    <label>Line type <select disabled={!mutable} value={runEdit.linePattern} onChange={e=>setRunEdit({...runEdit,linePattern:e.target.value})}>{LINE_PATTERNS.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Thickness <select disabled={!mutable} value={runEdit.lineWeight} onChange={e=>setRunEdit({...runEdit,lineWeight:e.target.value})}>{Object.keys(LINE_WEIGHTS).map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Length <select disabled={!mutable} value={runEdit.basis} onChange={e=>setRunEdit({...runEdit,basis:e.target.value})}><option value="keep">Keep {showLength(pickedRun.measurement.distance,pickedRun.measurement.unit)}</option><option value="manual">Enter manually</option><option value="calibrated" disabled={!sheetScale}>Recalculate from sheet scale</option></select></label>
    {runEdit.basis==='manual'&&<><label>Run length <input inputMode="decimal" size="6" value={runEdit.distance} onChange={e=>setRunEdit({...runEdit,distance:e.target.value})}/></label><label>Units <select value={runEdit.unit} onChange={e=>setRunEdit({...runEdit,unit:e.target.value})}><option value="ft">Feet</option><option value="m">Meters</option></select></label></>}
    <button type="button" disabled={!mutable||!dims} onClick={editRun}>Apply run edits</button>
    <button type="button" aria-pressed={movingRun} disabled={!mutable||!dims||!work.some(w=>w.id===pickedRun.item)} onClick={()=>setMovingRun(v=>!v)}>{movingRun?'Cancel move':'Reposition on sheet'}</button>
    <button type="button" disabled={!mutable} onClick={()=>{change(marks.filter(m=>m.id!==pickedRun.id));leaveRun();setStatus('Run removed. Undo to bring it back, or save drawing marks.');}}>Delete R{pickedRun.runNumber}</button>
    {movingRun&&<span>Click the new start point. The entire run moves without changing its length.</span>}
   </>}
  </div>);
 const setTool=id=>{
  if(id===mode)return;
  if((path.length||calibrating||annotation||armed)&&!window.confirm('Switch tools and discard the unfinished trace?'))return;
  clearSelection();leaveRun();setGroupEdit('');setWheel(null);setMode(id);
 };
 const disabledMode=id=>id==='linear'?!item||busy:!['pan','select','select-run'].includes(id)&&!canDrawMark(id,{mutable,item,linearItem:isLinearWorkItem(active)});
 const modeActions=MODES.filter(([id])=>!modern||id!=='select-run').map(([id,label])=>({id,label:modern&&id==='select'?'Select':label,onClick:()=>setTool(id),disabled:disabledMode(id),pressed:mode===id||(modern&&id==='select'&&mode==='select-run')}));
 const selectItemAction={id:'item-counters',label:'Select all item counters',disabled:!active||!counts.total||busy||!!unfinished(),onClick:()=>selectItemCounters(item)};
 const totalAction={id:'totals',label:showTotals?'Hide takeoff totals':'Show takeoff totals',onClick:()=>showTotals?closeTotals():setShowTotals(true),pressed:showTotals};
 const fitAction={id:'fit',label:'Fit drawing',onClick:fit,disabled:!dims};
 const saveAction={id:'save-drawing-marks',label:'Save drawing marks',disabled:!mutable||!dirty||!!unfinished(),onClick:()=>op(async()=>{await save();setStatus('Drawing marks saved.');})};
 const undoAction={id:'undo',label:'Undo',disabled:!mutable||(!history.past.length&&!path.length)||!!annotation,onClick:()=>path.length?undoTracePoint():historyStep('undo')};
 const redoAction={id:'redo',label:'Redo',disabled:!mutable||!history.future.length||!!path.length,onClick:()=>historyStep('redo')};
 const actionButton=a=><button key={a.id} type="button" aria-pressed={a.pressed} disabled={a.disabled} onClick={a.onClick}><RibbonGlyph id={a.id}/>{a.label}</button>;
 const toolControls=<div className="coverage-toolbar coverage-group" role="group" aria-label="Drawing tools">
  {modeActions.map(actionButton)}
 </div>;
 const editControls=<div className="coverage-toolbar coverage-group" role="group" aria-label="Drawing editing actions">
  {[undoAction,redoAction,selectItemAction].map(actionButton)}
  {(selected.length>0||pickedRun||pickedNote)&&<button type="button" onClick={()=>{clearSelection();leaveRun();}}><RibbonGlyph id="select"/>Clear selection</button>}
  {pickedNote&&<button type="button" disabled={!mutable} onClick={()=>selectWheelMark(pickedNote,'delete')}><RibbonGlyph id="delete"/>Delete selected mark</button>}
  {!modern&&<label>Remove mark <select disabled={!mutable||!localMarks.length||!!path.length} value="" onChange={e=>{if(!e.target.value)return;change(marks.filter(m=>m.id!==e.target.value));pane.current?.focus({preventScroll:true});}}><option value="">Choose mark</option>{localMarks.map((m,i)=><option key={m.id} value={m.id}>{m.kind==='marker'?'Counter #'+sequence.get(m.id):m.kind==='linear'?'Run R'+m.runNumber:i+1+'. '+markLabel(m)}</option>)}</select></label>}
 </div>;
 const viewControls=<div className="coverage-toolbar coverage-group" role="group" aria-label="Drawing view">
   {actionButton(fitAction)}
   <button type="button" onClick={()=>zoom(1.25)} disabled={!dims} aria-label="Zoom in">+</button>
   <button type="button" onClick={()=>zoom(.8)} disabled={!dims} aria-label="Zoom out">−</button>
   <label><input type="checkbox" checked={filter} onChange={e=>{setFilter(e.target.checked);clearSelection();leaveRun();setGroupEdit('');}}/> Selected item only</label>
   {actionButton(totalAction)}
 </div>;
 const fileControls=<>
  {workspaceTools}
  <div className="coverage-toolbar coverage-group" role="group" aria-label="Drawing file actions">
   {actionButton(saveAction)}
   <button type="button" disabled={busy||dirty||!marks.some(m=>m.kind==='marker'&&work.some(w=>w.id===m.item))} onClick={exportCounts}>Download count CSV</button>
   <button type="button" title="Internal PDF for the selected drawing. Save drawing marks before downloading." disabled={busy||dirty||!doc||revision===null} onClick={()=>op(exportTakeoff)}>Download takeoff PDF</button>
   <button type="button" disabled={busy} onClick={()=>{if(!(dirty||unfinished())||window.confirm('Leave without saving drawing marks or finishing the current trace?'))onBack();}}>Back to packages</button>
  </div>
 </>;
 function changeDrawing(nextFile,nextPage){
  if((path.length||assemblyOpen||annotation||armed||calibrating)&&!window.confirm('Switch sheets and discard the unfinished trace?'))return;
  setFile(nextFile);setPage(nextPage);if(!groupEdit)clearSelection();leaveRun();
 }
 const navigation=  <div className="coverage-toolbar coverage-group" role="group" aria-label="Drawing navigation">
   <strong>Drawing</strong>
   <label>File <select aria-label="Drawing file" value={file} onChange={e=>changeDrawing(Number(e.target.value),1)}>{entry.files.map((f,i)=><option key={i} value={i}>{f.name}</option>)}</select></label>
   <label>Sheet <select value={page} onChange={e=>changeDrawing(file,Number(e.target.value))}>{entry.files[file].sheets.map((s,i)=><option key={i} value={i+1}>{[s.number,s.title].filter(Boolean).join(' - ')||'Page '+(i+1)}</option>)}</select></label>
  </div>;
 const keepTools=!modern||preferences.keepToolsAbove||(!preferences.showRibbon&&!preferences.rightClickWheel);
 const tabs=[
  {id:'files',label:'Files',content:fileControls},
  {id:'edit',label:'Edit',content:editControls},
  {id:'tools',label:'Tools',fallback:!keepTools,content:keepTools?<small>Drawing tools are pinned above the sheet.</small>:toolControls},
  {id:'view',label:'View',content:viewControls},
  ...(assemblyTools?[{id:'assemblies',label:'Assemblies',content:<DrawingAssemblyActions key={item} item={active}
   document={assemblyTools.document} recipeClient={assemblyTools.recipeClient} recipeDivision={assemblyTools.recipeDivision} loadAssemblies={assemblyTools.loadAssemblies}
   onDialogChange={setAssemblyOpen} disabled={!mutable||(!assemblyOpen&&!!unfinished())} useLabel={active?.drawingDraft?'Add to selected work draft':'Use as a new work draft'}
   onUse={assembly=>copyAssembly(assembly,active?.drawingDraft?active.id:null)}
   onUseAsNew={active?.drawingDraft?assembly=>copyAssembly(assembly,null):undefined}/>}]:[])
 ];
 async function copyAssembly(assembly,target){
  if(!mutable||gesture.current||path.length||annotation||armed||calibrating||working||movingRun||movingCounter||runEdit||newName.trim())throw Error('Finish the current drawing action first.');
  const id=await assemblyTools.onUse(assembly,target);
  selectSharedWork(id);setStatus('Assembly copied to a work draft. Drawing marks and estimate totals are unchanged.');
 }
 function addTraceEvent(kind,point,details={}){
  if(!mutable||mode!=='linear'||calibrating||lineMode!=='points'||!point)return;
  if(kind==='vertical'){setAnnotation({point,kind:'rise',feet:''});setArmed('');return;}
  try{
   const next=finishTracePoints(path,point),index=next.length-1;
   if(traceNotes.some(a=>a.index===index))throw Error('This point already has a route annotation. Undo it or choose another point.');
   setPath(next);setTraceNotes(notes=>[...notes,{index,kind,...details}]);setArmed('');setAnnotation(null);setError('');
   pane.current?.focus({preventScroll:true});
  }catch(e){setError(e.message);}
 }
 function undoTracePoint(){
  if(annotation){setAnnotation(null);return;}
  const last=path.length-1;
  if(traceNotes.some(a=>a.index===last)){setTraceNotes(notes=>notes.filter(a=>a.index!==last));return;}
  setPath(path.slice(0,-1));
 }
 function openToolWheel(e){
  if(!modern||!preferences.rightClickWheel||!dims||gesture.current||annotation||working||busy)return;
  const rect=stage.current.getBoundingClientRect(),bounds=pane.current.getBoundingClientRect();
  const fromKeyboard=!Number.isFinite(e.clientX)||(e.clientX===0&&e.clientY===0);
  const x=fromKeyboard?(Math.max(bounds.left,rect.left)+Math.min(bounds.right,rect.right))/2:e.clientX;
  const y=fromKeyboard?(Math.max(bounds.top,rect.top)+Math.min(bounds.bottom,rect.bottom))/2:e.clientY;
  if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return;
  e.preventDefault();
  // During a trace or move, right click keeps the existing trace tools instead of switching marks.
  const target=fromKeyboard||path.length||armed||calibrating||movingRun||movingCounter||assemblyOpen||newOpen?null:markAtDrawingPoint(visible,x,y,rect,sequence);
  setWheel({target,x:x-bounds.left,y:y-bounds.top,point:normalizedPoint(x,y,rect)});
 }
 useEffect(()=>{
  if(!wheel)return;
  const owner=pane.current?.ownerDocument;
  const dismiss=e=>{if(!e.target?.closest?.('[data-drawing-wheel]'))setWheel(null);};
  const el=pane.current,w=el?.clientWidth,h=el?.clientHeight;
  const resize=new ResizeObserver(()=>{if(el?.clientWidth!==w||el?.clientHeight!==h)setWheel(null);});
  if(el)resize.observe(el);
  owner?.addEventListener('pointerdown',dismiss);
  return()=>{resize.disconnect();owner?.removeEventListener('pointerdown',dismiss);};
 },[wheel]);
 function runWheelAction(action){setWheel(null);action();pane.current?.focus({preventScroll:true});}
 const tracing=mode==='linear'&&mutable&&!calibrating&&item&&lineMode==='points';
 function selectDrawingMark(xy,additive){
  const id=markAtDrawingPoint(visible,...xy,stage.current.getBoundingClientRect(),sequence);
  const mark=visible.find(m=>m.id===id);
  if(mark?.kind==='marker'){
   leaveRun();setMode('select');pickCounter(id,additive);return;
  }
  if(mark){selectWheelMark(mark,'select');return;}
  if(!additive){clearSelection();leaveRun();setMode('select');}
 }
 function selectWheelMark(mark,operation){
  if(!visible.some(m=>m.id===mark.id)||busy)return;
  const isRun=mark.kind==='linear';
  if(operation==='delete'){
   if(!mutable)return;
   change(marks.filter(m=>m.id!==mark.id));clearSelection();leaveRun();
   setStatus(markLabel(mark)+' removed. Undo to bring it back, or save drawing marks.');
   pane.current?.focus({preventScroll:true});
   return;
  }
  clearSelection();leaveRun();setGroupEdit('');
  if(isRun){focusRun(mark.id,true);if(operation==='move')setMovingRun(true);}
  else if(mark.kind==='marker'){
   setMode('select');setMulti(false);setSelectedIds([mark.id]);
   if(operation==='move')setMovingCounter(mark.id);
  }else{setMode('select');setNoteId(mark.id);}
  if(operation==='edit'||operation==='assign'){
   const container=pane.current?.closest('.coverage-controls'),field=isRun?'run-edit':operation==='assign'?'counter-move':'counter-edit';
   pane.current?.ownerDocument.defaultView?.requestAnimationFrame(()=>container?.querySelector('[data-mark-field="'+field+'"]')?.focus());
  }
 }
 const targetMark=wheel?.target&&visible.find(m=>m.id===wheel.target);
 const markKind=targetMark?markLabel(targetMark).toLowerCase():'mark';
 const hasMarkEditor=targetMark?.kind==='linear'||targetMark?.kind==='marker';
 const canReposition=!!targetMark&&work.some(w=>w.id===targetMark.item);
 const targetActions=targetMark&&[
  {id:'select',label:'Select '+markKind,onClick:()=>selectWheelMark(targetMark,'select')},
  ...(hasMarkEditor?[{id:'edit',label:'Edit '+markKind,disabled:!mutable,onClick:()=>selectWheelMark(targetMark,'edit')},
  {id:'move',label:'Move '+markKind,disabled:!mutable||!canReposition,onClick:()=>selectWheelMark(targetMark,'move')}]:[]),
  ...(markKind==='counter'?[{id:'move',label:'Move to item',disabled:!mutable||!work.length,onClick:()=>selectWheelMark(targetMark,'assign')}]:[]),
  {id:'delete',label:'Delete '+markKind,disabled:!mutable,onClick:()=>selectWheelMark(targetMark,'delete')}
 ];
 const wheelActions=targetActions||(tracing?[
  {label:'Add box',onClick:()=>addTraceEvent('box',wheel.point)},
  {label:'Rise/drop',onClick:()=>addTraceEvent('vertical',wheel.point)},
  {label:'Undo point',disabled:!path.length,onClick:undoTracePoint},
  {label:'Finish here',disabled:!path.length,onClick:()=>finishRoute(wheel.point)}
 ]:(mode==='linear'&&path.length&&!calibrating?[
  {label:'Finish run',disabled:path.length<2,onClick:()=>finishRoute()},
  {label:'Undo point',onClick:undoTracePoint}
 ]:modeActions.slice(0,7)));
 const wheelLayout=wheel&&drawingWheelLayout({...wheel,width:pane.current.clientWidth,height:pane.current.clientHeight,count:wheelActions.length});
 const workspaceCommands=workspaceFavoriteCommands(workspaceActions,'Counter');
 const ribbonSaveCommands=workspaceCommands.length?workspaceCommands:[{...saveAction,id:'save',label:'Save'}];
 return <section className="coverage-controls">
  {!pageView&&<div className="coverage-toolbar coverage-actions" role="group" aria-label="Drawings header">
   <h2 id="estimate-package-title">Drawings</h2>
   <button type="button" disabled={busy} onClick={onClose}>Close</button>
  </div>}
  {modern?<EstimatorRibbon drawingSettings workspaceNavigation={workspaceNavigation} preferences={preferences} setPreferences={setPreferences} tabs={tabs} catalogue={catalogue} {...catalogueEditing}
   actions={[...modeActions,fitAction,undoAction,redoAction,selectItemAction,totalAction,...ribbonSaveCommands]}/>
   :<>{workspaceNavigation&&<div className="estimator-workspace-navigation">{workspaceNavigation}</div>}{fileControls}{editControls}{viewControls}
    {assemblyTools&&<details className="coverage-assembly-fallback"><summary>Assemblies</summary>{tabs.at(-1).content}</details>}</>}
  {navigation}
  <div className="coverage-toolbar coverage-group" role="group" aria-label="Estimate controls">
   <strong>Estimate</strong>
   <label>Work item <select value={item} onChange={e=>{if((path.length||assemblyOpen||annotation||armed||calibrating)&&!window.confirm('Change work items and discard the unfinished trace?'))return;selectSharedWork(e.target.value);clearSelection();setGroupEdit('');}}><option value="">Select work item</option>{work.map(w=><option key={w.id} value={w.id}>{(w.name||'Untitled work item')+(w.drawingDraft?' (draft)':'')}</option>)}</select></label>
   {onCreateWorkItem&&<button type="button" disabled={!mutable||!!unfinished()&&!newOpen} aria-expanded={newOpen} onClick={()=>setNewOpen(v=>!v)}>New work item</button>}
   {active&&counts.total>0&&<button type="button" disabled={busy||!!unfinished()} onClick={()=>selectItemCounters(item)}>Select all {counts.total} item counters</button>}
   {isLinearWorkItem(active)?<p className="coverage-counts" aria-live="polite">Item total (whole set): {measuredLength||'—'} LF · Carried: {active.qty} LF</p>:<p className="coverage-counts" aria-live="polite">This sheet: {counts.page} · All sheets: {counts.total} · {active?.drawingDraft?'Draft':'Carried'} quantity: {active?.qty??'—'}</p>}

  </div>
  {newOpen&&<form className="coverage-toolbar" onSubmit={createWork}><label>Draft description <input autoFocus value={newName} maxLength={160} onChange={e=>setNewName(e.target.value)} placeholder="e.g. Break-room receptacles"/></label><button disabled={!mutable||!newName.trim()}>{estimateDirty?'Save estimate & create and count':'Create and count'}</button><button type="button" disabled={busy} onClick={()=>setNewOpen(false)}>Cancel</button></form>}
  {keepTools&&toolControls}
  {['count','rectangle','highlight','linear'].includes(mode)&&<div className="coverage-toolbar" role="group" aria-label="New mark appearance">
   <label>Color <select value={color} onChange={e=>setColor(e.target.value)}>{COVERAGE_COLORS.map((c,i)=><option key={c} value={c}>{colorNames[i]}</option>)}</select></label>
   {mode==='linear'&&<>
    <label>Line type <select value={linePattern} onChange={e=>setLinePattern(e.target.value)}>{LINE_PATTERNS.map(pattern=><option key={pattern} value={pattern}>{pattern[0].toUpperCase()+pattern.slice(1)}</option>)}</select></label>
    <label>Thickness <select value={lineWeight} onChange={e=>setLineWeight(e.target.value)}>{Object.keys(LINE_WEIGHTS).map(weight=><option key={weight} value={weight}>{weight[0].toUpperCase()+weight.slice(1)}</option>)}</select></label>
   </>}
   {mode==='count'&&<>
    <label>Counter shape <select value={style.markerShape} onChange={e=>setStyle({...style,markerShape:e.target.value})}>{COUNTER_SHAPES.map(shape=><option key={shape}>{shape}</option>)}</select></label>
    <label>Counter size <select value={style.markerSize} onChange={e=>setStyle({...style,markerSize:e.target.value})}>{Object.keys(COUNTER_SIZES).map(size=><option key={size}>{size}</option>)}</select></label>
    <button type="button" disabled={!mutable||!canRestyle} onClick={()=>{change(restyleSheetCounters(marks,item,file,page,style));pane.current?.focus({preventScroll:true});}}>Restyle item on this sheet</button>
   </>}
  </div>}
  {mode==='select'&&<>{pickedNote?<div className="coverage-toolbar" role="group" aria-label="Selected annotation">
    <strong>{markLabel(pickedNote)} selected</strong>
    <button type="button" disabled={!mutable} onClick={()=>selectWheelMark(pickedNote,'delete')}><RibbonGlyph id="delete"/>Delete {markLabel(pickedNote).toLowerCase()}</button>
    <button type="button" onClick={clearSelection}>Clear selection</button>
   </div>:<>
   <div className="coverage-toolbar" role="group" aria-label="Counter selection">
    <label><input type="checkbox" checked={multi} onChange={e=>setMulti(e.target.checked)}/> Multi-select</label>
    <label>Counter <select value="" onChange={e=>pickCounter(e.target.value,multi)}><option value="">Choose or click</option>{visible.filter(m=>m.kind==='marker').map(m=><option key={m.id} value={m.id}>{selectedSet.has(m.id)?'✓ ':''}#{sequence.get(m.id)} · {work.find(w=>w.id===m.item)?.name||'Unavailable work item'}</option>)}</select></label>
    <button type="button" disabled={!visible.some(m=>m.kind==='marker')} onClick={()=>{setSelectedIds(visible.filter(m=>m.kind==='marker').map(m=>m.id));setMulti(true);setBatch(unchanged);}}>Select all shown</button>
    <button type="button" disabled={!selected.length} onClick={clearSelection}>Clear selection</button>
    <span aria-live="polite">{selected.length} selected</span>
    {hasUnavailableSource&&<span>Some counters have no current work item. Choose Move to to reassign them.</span>}
   </div>
   {movingCounter&&<p role="status">Click the new counter position. <button type="button" onClick={()=>setMovingCounter('')}>Cancel move</button></p>}
   {(!groupEdit||!showTotals)&&counterEditor}
   </>}
  </>}
  {mode==='select-run'&&!groupEdit&&runEditor}
  {mode==='linear'&&<><div className="coverage-toolbar coverage-group" role="group" aria-label="Linear takeoff controls">
   <strong>Linear Takeoff</strong>
   <label>Trace <select value={lineMode} onChange={e=>setLineMode(e.target.value)}><option value="points">Point to point</option><option value="freehand">Freehand</option></select></label>
   <label>Units <select value={lengthUnit} onChange={e=>setLengthUnit(e.target.value)} disabled={calibrating}><option value="ft">Feet</option><option value="m">Meters</option></select></label>
   <label>Known length <input inputMode="decimal" size="5" value={known} onChange={e=>setKnown(e.target.value)} /></label>
   <button type="button" disabled={!mutable||!dims||!(Number(known)>0)||calibrating} onClick={()=>{setError('');resetTrace();setCalibrating(true);}}>Set sheet scale</button>
   {sheetScale&&<button type="button" disabled={!mutable||calibrating} onClick={()=>setScales(v=>({...v,[sheetKey]:{cleared:true}}))}>Clear scale for now</button>}
   <label>Manual run length (total) <input inputMode="decimal" size="5" value={manual} onChange={e=>setManual(e.target.value)} disabled={calibrating}/></label>
   <button type="button" disabled={!mutable||path.length<2||calibrating} onClick={()=>finishRoute()}>Finish run</button>
   {tracing&&keepTools&&<><button type="button" aria-pressed={armed==='box'} onClick={()=>setArmed(armed==='box'?'':'box')}>Place box</button><button type="button" aria-pressed={armed==='vertical'} onClick={()=>setArmed(armed==='vertical'?'':'vertical')}>Place rise/drop</button></>}
   {armed&&<small>Click the point to annotate.</small>}
   {traceNotes.length>0&&<small>{traceNotes.length} route {traceNotes.length===1?'annotation':'annotations'}. Boxes are notes; enter manual length including any rise/drop.</small>}
   {previewLength&&<strong>Trace: {showLength(previewLength.distance,previewLength.unit)}</strong>}
   <button type="button" disabled={!path.length&&!calibrating&&!armed&&!annotation} onClick={resetTrace}>Cancel trace</button>
   <span>{calibrating?path.length?'Click the second known point.':'Click the first known point.':sheetScale?'Sheet scale set.':'No scale. Calibrate or enter the run length.'}</span>
  </div><div className="coverage-toolbar coverage-group" role="group" aria-label="Linear takeoff totals">
   <strong>This sheet: {showLength(routeTotal(sheetRoutes,shownUnit),shownUnit)} · Work item total: {showLength(routeTotal(itemRoutes,shownUnit),shownUnit)}</strong>
   {sheetRoutes.length>0&&<details><summary>{sheetRoutes.length} {sheetRoutes.length===1?'run':'runs'} on this sheet</summary>{sheetRoutes.map(m=><div key={m.id}><button type="button" onClick={()=>focusRun(m.id)}>R{m.runNumber} · {showLength(m.measurement.distance,m.measurement.unit)}</button> ({m.measurement.method})</div>)}</details>}
  </div></>}
  {annotation&&<form className="coverage-toolbar coverage-group" aria-label="Rise or drop" onSubmit={e=>{
   e.preventDefault();const feet=Number(annotation.feet);
   if(!Number.isFinite(feet)||feet<=0||feet>10000){setError('Enter a vertical distance greater than 0 and at most 10,000 ft.');return;}
   addTraceEvent(annotation.kind,annotation.point,{feet});
  }}>
   <label>Direction <select value={annotation.kind} onChange={e=>setAnnotation({...annotation,kind:e.target.value})}><option value="rise">Rise</option><option value="drop">Drop</option></select></label>
   <label>Vertical feet <input autoFocus type="number" min=".001" max="10000" step="any" value={annotation.feet} onChange={e=>setAnnotation({...annotation,feet:e.target.value})}/></label>
   <button type="submit" disabled={!mutable}>Add to run</button><button type="button" onClick={()=>{setAnnotation(null);setError('');pane.current?.focus({preventScroll:true});}}>Cancel</button>
  </form>}
  {error&&<p className="coverage-hint" role="alert">{error}</p>}{!error&&status&&<p className="coverage-hint" role="status">{status}</p>}
  <p className="coverage-hint">WASD or arrows pan; scroll zooms. {modern?'Choose Select to click a counter, run, highlight, or coverage box. Shift-click to select multiple counters.':'Choose Select counter or Select run to edit marks.'}</p>
  <div className="drawing-view-with-totals"><div ref={pane} className="coverage-viewport" tabIndex={0} role="region" aria-label="Drawing viewer" data-mode={mode}
   onContextMenu={openToolWheel} onKeyDown={e=>{
    if(e.key==='Escape'&&wheel){e.preventDefault();e.stopPropagation();setWheel(null);pane.current?.focus({preventScroll:true});}
    else if(e.key==='Escape'&&(movingCounter||movingRun)){e.preventDefault();e.stopPropagation();setMovingCounter('');setMovingRun(false);}
    if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')openToolWheel(e);
   }} onPointerDown={pdown} onPointerMove={pmove} onPointerUp={e=>pup(e)} onPointerCancel={e=>pup(e,true)} onLostPointerCapture={e=>{if(pointers.current.has(e.pointerId))pup(e,true);}}>
   <div ref={stage} className="coverage-sheet" style={{width:dims?.width??1,height:dims?.height??1,transform:'translate('+view.x+'px,'+view.y+'px) scale('+view.scale+')',visibility:dims?'visible':'hidden'}}>
    <canvas ref={canvas} aria-label={'Drawing page '+page}/>
    <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none">{visible.map(m=>overlay(m,dims,sequence.get(m.id),(mode==='select'&&selectedSet.has(m.id))||(mode==='select-run'&&runId===m.id)||pickedNote?.id===m.id,view.scale))}{mode==='linear'&&path.length>0&&overlay({id:'linear-path',kind:'linear',points:path,color:calibrating?'#ad6b00':color,linePattern:calibrating?'solid':linePattern,lineWeight,annotations:traceNotes},dims,null,false,view.scale)}{working&&overlay(working,dims,null,false,view.scale)}</svg>
   </div>
   {wheel&&<div data-drawing-wheel className="coverage-tool-wheel" role="group" aria-label={targetMark?'Actions for this '+markKind:'Drawing tool wheel'} data-compact={wheelLayout.compact} style={{left:wheelLayout.left,top:wheelLayout.top,width:wheelLayout.width,height:wheelLayout.height}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}}>
    <div className="coverage-tool-wheel-center"><button type="button" autoFocus aria-label="Close tool wheel" onClick={()=>runWheelAction(()=>{})}>×</button></div>
    {wheelActions.map((a,i)=><button key={a.label} type="button" disabled={a.disabled} aria-pressed={a.pressed} style={wheelLayout.compact?undefined:wheelLayout.positions[i]} onClick={()=>runWheelAction(a.onClick)}><RibbonGlyph id={a.id}/>{a.label}</button>)}
   </div>}
  </div>{showTotals&&<aside id="drawing-takeoff-totals" className="drawing-totals-sidebar" aria-label="Takeoff totals by work item">
   <header><strong>Takeoff totals</strong><button type="button" aria-label="Close takeoff totals" onClick={closeTotals}>Close</button></header>
   <div className="takeoff-bulk">
    <label><input ref={selectAllRef} type="checkbox" checked={allChecked} disabled={!mutable||!summary.length} onChange={e=>setCheckedRows(e.target.checked?summary.map(row=>row.id):[])}/> Select all work items</label>
    <small>Selection covers the whole drawing set. Applying replaces carried quantities.</small>
    <div className="takeoff-row-actions">
     <button type="button" disabled={!mutable||!onApplyQuantities||!selectedUpdates.length} onClick={()=>applyTotals(selectedUpdates,true)}>Apply selected to estimate</button>
     <button type="button" disabled={!mutable||!selectedRows.length} onClick={()=>deleteRows(selectedRows)}>Delete selected marks</button>
    </div>
    {selectedRows.length>0&&<small>{selectedUpdates.length} of {selectedRows.length} selected can update. Unchanged, incompatible, or unavailable items are skipped.</small>}
   </div>
   {filter&&<button type="button" onClick={()=>{setFilter(false);setGroupEdit('');clearSelection();leaveRun();}}>Show all marks</button>}
   {summary.length===0?<p>No devices or runs marked yet.</p>:<ul>{summary.map(row=>{
    const target=work.find(w=>w.id===row.id),only=filter&&item===row.id,update=updateFor(row);
    return <li key={row.id} data-isolated={only}>
     <div className="takeoff-row-title">
      <input type="checkbox" aria-label={'Select '+row.title} checked={checkedRows.includes(row.id)} disabled={!mutable} onChange={e=>setCheckedRows(previous=>e.target.checked?[...previous,row.id]:previous.filter(id=>id!==row.id))}/>
      <button type="button" className="takeoff-isolate" aria-pressed={only} onClick={()=>isolate(row.id)}>{row.title}</button>
     </div>
     {row.count>0&&<div>Devices: <b>{row.sheetCount}</b> on this sheet · <b>{row.count}</b> in set</div>}
     {row.runs>0&&<div>Length: <b>{showLength(row.sheetLength,lengthUnit)}</b> on this sheet · <b>{showLength(row.length,lengthUnit)}</b> in set</div>}
     {target&&<small>{target.drawingDraft?'Draft':'Carried'}: {target.qty} {isLinearWorkItem(target)?'LF':'EA'}</small>}
     {hasSavedDraft(row.id)&&<small>Resume saved edits in the estimate before applying totals here.</small>}
     {target&&!isLinearWorkItem(target)&&!row.count&&<small>For material-only footage, link the run from its LF material line in the estimate.</small>}
     <div className="takeoff-row-actions">
      {row.count>0&&<button type="button" disabled={busy||!!unfinished()} aria-label={'Select all counters for '+row.title} onClick={()=>selectItemCounters(row.id)}>Select all {row.count}</button>}
      <button type="button" disabled={!mutable} aria-label={'Edit takeoff for '+row.title} onClick={()=>editTakeoffRow(row)}>Edit</button>
      <button type="button" disabled={!mutable||!work.some(w=>w.id!==row.id)} aria-label={'Link takeoff marks for '+row.title} aria-expanded={linkRow===row.id} onClick={()=>{setLinkTarget('');setLinkRow(linkRow===row.id?'':row.id);}}>Link</button>
      <button type="button" disabled={!mutable||!onApplyQuantities||!update} onClick={()=>applyTotals([update])}>{update?'Apply '+showLength(update.quantity,update.unit):'Apply total'}</button>
      <button type="button" disabled={!mutable} aria-label={'Delete takeoff marks for '+row.title} onClick={()=>deleteRows([row])}>Delete</button>
     </div>
     {linkRow===row.id&&<div className="takeoff-inline-editor"><label>Link marks to <select value={linkTarget} onChange={e=>setLinkTarget(e.target.value)}><option value="">Choose a work item</option>{work.filter(w=>w.id!==row.id).map(w=><option key={w.id} value={w.id}>{w.name||'Untitled work item'}</option>)}</select></label><button type="button" disabled={!mutable||!linkTarget} onClick={()=>linkTakeoff(row.id)}>Link marks</button><small>Moves the device marks and runs to that work item without changing estimate quantities.</small></div>}
     {groupEdit===row.id&&<div className="takeoff-inline-editor">
      <div className="takeoff-row-actions">
       {row.count>0&&<button type="button" aria-pressed={mode==='select'} onClick={()=>editTakeoffRow(row,false)}>Edit all {row.count} counters</button>}
       {row.runs>0&&<button type="button" aria-pressed={mode==='select-run'} onClick={()=>editTakeoffRow(row,true)}>Edit runs</button>}
       <button type="button" onClick={()=>{setGroupEdit('');clearSelection();leaveRun();}}>Done</button>
      </div>
      {mode==='select'&&counterEditor}{mode==='select-run'&&runEditor}
     </div>}
    </li>;
   })}</ul>}
   {active&&isLinearWorkItem(active)&&runs.length>0&&<div className="takeoff-inline-editor">
    <label>Apply an individual run to {active.name||'the selected work item'} <select value={runChoice?.id||''} onChange={e=>setLengthSource(e.target.value)}><option value="">Choose a run</option>{runs.map(run=><option key={run.id} value={run.id}>R{run.number} · {run.feet} LF · {run.location}</option>)}</select></label>
    {(()=>{const update=runChoice&&updateFor({id:item},runChoice.feet);return <button type="button" disabled={!mutable||!onApplyQuantities||!update} onClick={()=>applyTotals([update])}>Apply {runChoice?'R'+runChoice.number:'selected run'}</button>;})()}
   </div>}
   {dirty&&<small>Includes unsaved marks.</small>}
  </aside>}</div>
 </section>;
}
