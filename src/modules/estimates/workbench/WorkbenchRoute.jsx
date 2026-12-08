import GuidedReviewPanel from './GuidedReviewPanel.jsx';
import RibbonGlyph from './RibbonGlyph.jsx';
import EstimatorRibbon,{workspaceFavoriteCommands} from './EstimatorRibbon.jsx';
import DrawingAssemblyActions from './DrawingAssemblyActions.jsx';
import {applyDrawingAssembly} from './drawingAssemblyDraft.mjs';
import {useWorkItemSelection} from '../app/useWorkItemSelection.js';
import {drawingPositionKey,readDrawingPosition,recordDrawingPosition} from '../app/drawingPosition.mjs';
import WorkspaceActions,{useWorkspaceActions} from '../app/WorkspaceActions.jsx';
import {CounterPreview,EstimatorInstall,openEstimatorCompanion,useCounterPublisher,useDrawingCounterPreview} from '../app/EstimatorAppControls.jsx';
import {estimatorPanel,estimatorPanelLabels,estimatorWindowPath,isEstimatorWindow,isLegacyEstimator,supportsModernEstimator} from '../app/estimatorApp.mjs';
import { WorkspaceLoading } from '../../../components/ui/WorkspaceLoading.jsx';
import {applyTakeoffQuantities} from './takeoffPanel.mjs';
import {requireDraftPricingComplete} from './workDraftReadiness.mjs';
import {linearQuantityByWorkItem,runChoices} from './linearTakeoff.mjs';
import {createDrawingWorkDraft,originalFromArchive} from './drawingCoverage.mjs';
import {saveSharedWorkMaterials,saveSharedWorkName,sharedWorkChannel,sharedWorkList} from './sharedWorkItems.mjs';
import EstimatePackageDialog from './EstimatePackageDialog.jsx';
import {isBetaEnabled} from './electricalBeta.mjs';
import {betaStorageKey,claimBetaWriter} from './electricalBetaSync.mjs';
import {listenForCounter,makeCounterRequest,requestCounter} from './electricalCounterHandoff.mjs';
import ElectricalBetaPreview from './ElectricalBetaPreview.jsx';
import {bindTokenToActor} from '../../dwelling-load/sessionSafety.js';
import {loadAssemblyUsage,loadLegacyAssemblyOrigins} from './assemblyUsage.mjs';
import {withDraftIdentity} from './draftIdentity.mjs';
import BlankSlateEditor from './BlankSlateEditor.jsx';
import {blankDocument,requireBlankAccounting,hasResourceAdjustments} from './blankSlate.mjs';
import {newLaborRates} from './laborRates.mjs';
import { getSupabaseAccessToken } from '../../../services/clerkToken.js';
import React,{lazy,Suspense,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useAuth} from '@clerk/clerk-react';
import {Link,useBlocker,useHref,useLocation,useNavigate,useOutletContext,useParams} from 'react-router-dom';
import {Plus,ArrowLeft,RefreshCw} from 'lucide-react';
import {usePermissions} from '../../../hooks/usePermissions.js';
import {createSupabaseClient} from '../../../services/supabaseClient.js';
import WorkbenchEditor from './app.jsx';
import PersonalEstimateSubmission from './PersonalEstimateSubmission.jsx';
import { EstimateDirectory } from './EstimateDirectory.jsx';
import './estimateDirectory.css';
import {catalogue,seed,sections,setCatalogue} from './model.mjs';
import {loadCatalogue,loadAssemblyLibrary,catalogueMaterial,catalogueFields} from './catalogueService.js';
import {WorkspaceHeader} from '../../../components/ui/WorkspaceHeader.jsx';
import baseCSS from './style.css?inline';
import workspaceCSS from './workspace.css?inline';
import {estimateEditorHeight,NARROW_ESTIMATE_EDITOR} from './editorViewport.mjs';
import catalogueCSS from '../../inventory/materialCatalogue.css?inline';
const css=baseCSS+'\n'+workspaceCSS+'\n'+catalogueCSS;
const ElectricalBeta=lazy(()=>import('./ElectricalBeta.jsx'));
import {handoffDestinationState} from './handoff.mjs';
import {estimateRecordUrl,estimatesSectionFromLocation,estimatesSectionUrl} from '../estimatesNavigation.js';
import {jobRecordUrl} from '../../jobs/jobsNavigation.js';

function EditorFrame({document,onSave,onApprove,approvedSnapshot,permissions,onDirty,onExit,onReloadLibrary,libraryOnly,onArchiveAssembly,onArchiveEstimate,onCreateRevision,version,onOpenOriginal,fitViewport=false,leadingContent,...handoffProps}){
 const ref=useRef(),[target,setTarget]=useState(null),[height,setHeight]=useState(0);
 useEffect(()=>{
  if(!fitViewport)return;
  const frame=ref.current,win=frame.ownerDocument.defaultView;
  const shell=frame.closest('.ng-shell'),body=frame.closest('.ng-shell__body');
  const defaultEditor=document.blankSlateVersion===1;
  const narrow=win.matchMedia(NARROW_ESTIMATE_EDITOR);
  const resize=()=>{
   // Measure header/banner height, including wrapped text on small screens.
   if(shell&&body)shell.style.setProperty('--ng-estimate-shell-top',(body.getBoundingClientRect().top+win.scrollY)+'px');
   const content=frame.closest('.ng-shell__content');
   const bottom=content?parseFloat(win.getComputedStyle(content).paddingBottom)||0:0;
   setHeight(estimateEditorHeight({layoutHeight:win.innerHeight,visualHeight:win.visualViewport?.height,
    top:frame.getBoundingClientRect().top+win.scrollY,bottom,narrow:defaultEditor&&narrow.matches}));
  };
  const observer=new ResizeObserver(resize);observer.observe(frame.parentElement);
  win.addEventListener('resize',resize);win.visualViewport?.addEventListener('resize',resize);resize();
  return()=>{observer.disconnect();win.removeEventListener('resize',resize);win.visualViewport?.removeEventListener('resize',resize);shell?.style.removeProperty('--ng-estimate-shell-top');};
 },[fitViewport,document.blankSlateVersion]);
 const srcDoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="editor"></div></body></html>';
 return <iframe title="Estimate editor" className={fitViewport?'estimate-editor-frame--fit':undefined} ref={ref} srcDoc={srcDoc} onLoad={()=>setTarget(ref.current.contentDocument.getElementById('editor'))}
  style={{display:'block',width:'100%',height:fitViewport&&height?height:'calc(100dvh - 130px)',minHeight:fitViewport?0:620,border:0}}
 >{target&&createPortal(<>{leadingContent}{document.blankSlateVersion===1?<BlankSlateEditor canEditCatalog={permissions.canEditCatalog&&!permissions.personalOnly} initialDocument={document} onSave={onSave} onDirty={onDirty} onExit={onExit} approvedSnapshot={approvedSnapshot} {...handoffProps} readOnly={permissions.personalLocked||(!permissions.canEstimate&&!permissions.personalOnly)}/>:<WorkbenchEditor initialDocument={document} onSave={onSave} onApprove={onApprove} approvedSnapshot={approvedSnapshot} canEditCatalog={permissions.canEditCatalog&&!permissions.personalOnly} canApprove={permissions.canApproveEstimates&&!permissions.personalOnly} readOnly={permissions.personalLocked||(!permissions.canEstimate&&!permissions.personalOnly)} frameWindow={ref.current.contentWindow} onDirty={onDirty} onExit={onExit} onReloadLibrary={onReloadLibrary} libraryOnly={libraryOnly} onArchiveAssembly={onArchiveAssembly} onArchiveEstimate={onArchiveEstimate} onCreateRevision={onCreateRevision} version={version} onOpenOriginal={onOpenOriginal} {...handoffProps}/>}</>,target)}</iframe>;
}
function EstimatorPageHeading({panel,jobName}){
 return <h1 className="estimator-page-heading"><strong>{estimatorPanelLabels[panel]}</strong>{' - '}<span>{jobName}</span></h1>;
}
export default function WorkbenchRoute({libraryOnly=false}){
 const location=useLocation(),navigate=useNavigate(),{estimateId}=useParams();
 const inApp=isEstimatorWindow(import.meta.env.VITE_APP_ENV,location.pathname,location.search,window.matchMedia('(display-mode: standalone)').matches);
 const panel=estimatorPanel(location.search),legacy=isLegacyEstimator(location.search);
 const counterDesk=panel==='drawings';
 const detachedBeta=panel==='assemblies';
 const estimatePath=estimatorWindowPath(location,'estimate',{app:inApp});
 const standardPath=estimatorWindowPath(location,'estimate',{app:false});
 const assembliesPath=estimatorWindowPath(location,'assemblies');
 const drawingsPath=estimatorWindowPath(location,'drawings');
 const legacyPath=estimatorWindowPath(location,'legacy');
 const appBetaHref=useHref(assembliesPath),appCounterHref=useHref(drawingsPath);
 const permissions=usePermissions(),{getToken,userId:recipeActorId}=useAuth();
 const recipeActor=useRef(recipeActorId),recipeMounted=useRef(true);recipeActor.current=recipeActorId;
 useEffect(()=>{recipeMounted.current=true;return()=>{recipeMounted.current=false;};},[]);
 const {setEstimatesNavVisible}=useOutletContext();
 const personalOnly=permissions.canSavePersonalWork&&!permissions.canEstimate&&!permissions.canApproveEstimates;
 const view=estimatesSectionFromLocation(location.pathname,location.search,permissions,location.state);
 const personalMode=personalOnly||view==='personal';
 const reviewMode=!personalOnly&&view==='review';
 const [showArchived,setShowArchived]=useState(false),[archiveBusy,setArchiveBusy]=useState(false);
 const archivedMode=showArchived&&!estimateId;
 const archivePending=useRef(false);
 const [reviewRows,setReviewRows]=useState([]),[selectedReview,setSelectedReview]=useState(null);
 const [workflow,setWorkflow]=useState({reason:'',busy:false,error:'',success:''});
 const [rows,setRows]=useState([]),[loadedScope,setLoadedScope]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false);
 const allowedDivisions=permissions.canViewAllDivisions?['Electrical','Construction','Admin']:[permissions.division].filter(Boolean);
 const requestedDivision=new URLSearchParams(location.search).get('division')||location.state?.department||permissions.department||permissions.division;
 const division=allowedDivisions.includes(requestedDivision)?requestedDivision:permissions.division;
 const dirty=useRef(false),active=useRef(null),saving=useRef(false),submitting=useRef(false);
 const standaloneRequest=useRef(null),reviewing=useRef(false);
 const scope=JSON.stringify([permissions.userId,division,personalMode,reviewMode,libraryOnly,archivedMode]);
 const reloadGeneration=useRef(0);
 const previousLocation=useRef(location.key);
 useEffect(()=>{
  if(previousLocation.current!==location.key){previousLocation.current=location.key;dirty.current=false;}
 },[location.key]);
 const selected=!reviewMode&&estimateId&&loadedScope===scope
  ? rows.find(row=>(personalMode?row.personal_id:row.estimate_id)===estimateId)||null
  : null;
 useLayoutEffect(()=>{active.current=selected;},[selected]);
 const blocker=useBlocker(({currentLocation,nextLocation})=>{
  if(currentLocation.pathname===nextLocation.pathname&&currentLocation.search===nextLocation.search&&currentLocation.state===nextLocation.state)return false;
  if(saving.current||submitting.current||reviewing.current)return true;
  const unready=counterActionsRef.current?.refreshBlocker?.()||betaActionsRef.current?.refreshBlocker?.();
  if(unready&&(unready.startsWith('Wait')||!window.confirm(unready+' Leave this view anyway?')))return true;
  return dirty.current&&!window.confirm('Leave without saving your estimate changes?');
 });
 useEffect(()=>{if(blocker.state==='blocked')blocker.reset();},[blocker]);
 const currentReview=useRef(null);currentReview.current=selectedReview;
 useEffect(()=>{standaloneRequest.current=null;setWorkflow({reason:'',busy:false,error:'',success:''});},[selected?.personal_id,selected?.estimate_id]);
 const library=useRef([]),librarySettings=useRef(null);
 const [handoffs,setHandoffs]=useState({});
 const [associatedJob,setAssociatedJob]=useState(null);
 const [packageKey,setPackageKey]=useState(null),[estimateDirty,setEstimateDirty]=useState(false),drawingEditorRef=useRef(null);
 const [betaKey,setBetaKey]=useState(null);
 const modernSupported=!!selected?.estimate_id&&supportsModernEstimator({environment:import.meta.env.VITE_APP_ENV,flag:import.meta.env.VITE_ELECTRICAL_BETA,
  division,canEstimate:permissions.canEstimate,personal:personalMode,actorId:recipeActorId,document:selected.document});
 const allowBeta=modernSupported&&!legacy;
 const counterRouteKey=allowBeta?betaStorageKey(recipeActorId,selected.estimate_id):null;
 const linkedSelection=useWorkItemSelection(counterRouteKey);
 const [counterRequest,setCounterRequest]=useState(null);
 const [activeDeskKey,setActiveDeskKey]=useState(null);
 const syncSharedWork=allowBeta&&selected.document?.blankSlateVersion===1;
 const sharedBus=useRef(null);
 const deskReady=counterDesk&&!!counterRouteKey&&(!navigator.locks||activeDeskKey===counterRouteKey);
 const betaActionsRef=useRef(null),counterActionsRef=useRef(null);
 const counterPositionKey=drawingPositionKey(counterRouteKey,counterDesk);
 const getCounterPosition=useCallback(()=>{try{return readDrawingPosition(window.sessionStorage,counterPositionKey);}catch{return null;}},[counterPositionKey]);
 const counterResume=useMemo(()=>getCounterPosition(),[getCounterPosition]);
 const rememberCounterPosition=useCallback(position=>{try{recordDrawingPosition(window.sessionStorage,counterPositionKey,position);}catch{}},[counterPositionKey]);
 const [reopenInlineCoverage,setReopenInlineCoverage]=useState(false);
 const lastView=useRef({panel,legacy,estimateId});
 useLayoutEffect(()=>{
  const old=lastView.current;lastView.current={panel,legacy,estimateId};
  if(old.panel===panel&&old.legacy===legacy&&old.estimateId===estimateId)return;
  setPackageKey(null);setCounterRequest(null);setReopenInlineCoverage(false);setBetaKey(null);
 },[panel,legacy,estimateId]);
 const initialDrawingRoute=useRef({estimateId,reload:window.performance?.getEntriesByType('navigation')[0]?.type==='reload'});
 useEffect(()=>{
  const initial=initialDrawingRoute.current;
  if(!counterRouteKey||!initial.reload||initial.estimateId!==estimateId)return;
  initial.reload=false;
  if(!counterDesk&&!detachedBeta&&counterResume?.open){
   setReopenInlineCoverage(true);setPackageKey(estimateId);
  }
 },[counterRouteKey,estimateId,counterDesk,detachedBeta,counterResume]);
 const workspaceActions=useWorkspaceActions(allowBeta?counterRouteKey:null,()=>{
  const views={};
  const estimateRef=drawingEditorRef.current,betaRef=betaActionsRef.current,counterRef=counterActionsRef.current;
  const routeBusy=saving.current||submitting.current||reviewing.current;
  if(!detachedBeta&&!counterDesk)views.Estimate={
   save:()=>{if(routeBusy||!estimateRef)throw Error('Wait for the Estimate editor to be ready.');return estimateRef.saveWorkspace();},
   refreshBlocker:()=>routeBusy?'Wait for the current estimate operation.':estimateRef?.refreshBlocker()||(dirty.current?'Save the current estimate edits first.':'')
  };
  if(detachedBeta||betaKey===counterRouteKey)views.Beta={
   save:()=>{if(!betaRef)throw Error('Wait for Assemblies to open.');return betaRef.saveWorkspace();},
   refreshBlocker:()=>betaRef?.refreshBlocker()||''
  };
  if(counterDesk||(!detachedBeta&&packageKey===selected?.estimate_id))views.Counter={
   save:()=>{if(counterDesk&&!deskReady)throw Error('Drawings is waiting for another window to close.');return counterRef?.saveWorkspace()??'No open drawing marks to save.';},
   refreshBlocker:()=>counterRef?.refreshBlocker()||'',
   beforeRefresh:()=>counterRef?.beforeRefresh()
  };
  return views;
 });

 useEffect(()=>{
  if(!counterDesk||!counterRouteKey||!navigator.locks)return;
  const release=claimBetaWriter(navigator.locks,counterRouteKey+':drawing-desk',()=>setActiveDeskKey(counterRouteKey),()=>{});
  return()=>{release();setActiveDeskKey(null);};
 },[counterDesk,counterRouteKey]);
 const sendDrawingPreview=useCounterPublisher(counterRouteKey,deskReady);
 const liveDrawingCount=useDrawingCounterPreview(detachedBeta||betaKey===counterRouteKey?counterRouteKey:null);
 const counterBusKey=counterRouteKey;
 const openCounter=useCallback(request=>{
  if(recipeActor.current!==recipeActorId||active.current?.estimate_id!==selected?.estimate_id){request.reply('fallback','Open the same estimate first.');return;}
  if(saving.current||submitting.current||reviewing.current){request.reply('fallback','Wait for the estimate operation to finish, then try Count again.');return;}
  request.reply('opening','Opening Drawings…');
  setCounterRequest({...request,storageKey:counterRouteKey});
  setPackageKey(selected.estimate_id);
 },[counterRouteKey,recipeActorId,selected?.estimate_id]);
 useEffect(()=>{
  if(!deskReady||!counterBusKey)return;
  return listenForCounter(counterBusKey,openCounter);
 },[counterBusKey,deskReady,openCounter]);
 useEffect(()=>{
  if(deskReady)openCounter({...makeCounterRequest(),workItemId:location.state?.countWorkItemId,reply:()=>{}});
 },[deskReady,openCounter,location.state?.countWorkItemId]);

 const [coverageRefresh,setCoverageRefresh]=useState(0),[coverageSummary,setCoverageSummary]=useState(null);
 const [checklistConfig,setChecklistConfig]=useState(null);
 const markDirty=useCallback(value=>{dirty.current=value;setEstimateDirty(value);},[]);
 const client=useCallback(async()=>createSupabaseClient(await getSupabaseAccessToken(getToken)),[getToken]);
 const sharedClient=useCallback(async()=>{
  const valid=()=>recipeMounted.current&&recipeActor.current===recipeActorId;
  return createSupabaseClient(await getSupabaseAccessToken(bindTokenToActor(getToken,recipeActorId,valid)));
 },[getToken,recipeActorId]);
 const readSharedEstimate=useCallback(async(db,id)=>{
  const {data,error}=await db.from('estimate_workbenches').select('estimate_id,revision,document,updated_at,estimates!estimate_workbenches_estimate_id_fkey!inner(updated_at,division,status,submitted_at,version_number,revision_of,revision_root_id,source_snapshot_id)').eq('estimate_id',id).eq('estimates.division','Electrical').single();
  if(error)throw error;
  return data;
 },[]);
 const acceptSharedEstimate=useCallback(row=>{
  setRows(rows=>rows.map(current=>current.estimate_id===row.estimate_id&&current.revision<row.revision?{...current,...row}:current));
 },[]);
 useEffect(()=>{
  if(!syncSharedWork||!counterRouteKey)return;
  const id=selected.estimate_id;
  let alive=true,busy=false,queued=false;
  const refresh=async()=>{
   if(!alive)return;
   if(busy){queued=true;return;}
   busy=true;
   try{
    const db=await sharedClient(),row=await readSharedEstimate(db,id);
    if(alive&&recipeActor.current===recipeActorId)acceptSharedEstimate(row);
   }catch{/* Keep the last verified data; the next focus or message retries. */}
   finally{busy=false;if(queued){queued=false;refresh();}}
  };
  const ch=globalThis.BroadcastChannel?new BroadcastChannel(sharedWorkChannel(counterRouteKey)):null;
  sharedBus.current=ch;
  if(ch)ch.onmessage=event=>{if(event.data==='saved')refresh();if(event.data==='coverage saved')setCoverageRefresh(n=>n+1);};
  const onFocus=()=>{refresh();setCoverageRefresh(n=>n+1);};
  window.addEventListener('focus',onFocus);
  // Close the subscription gap between the directory query and mounting this view.
  refresh();
  return()=>{alive=false;if(sharedBus.current===ch)sharedBus.current=null;ch?.close();window.removeEventListener('focus',onFocus);};
 },[syncSharedWork,counterRouteKey,selected?.estimate_id,sharedClient,readSharedEstimate,acceptSharedEstimate,recipeActorId]);
 useEffect(()=>{
  const id=selected?.estimate_id;if(!id||personalMode)return;
  let alive=true;
  (async()=>{
   const db=await client(),r=await db.from('estimate_packages').select('id,package_date,save_revision,files').eq('estimate_id',id).order('completed_at',{ascending:false}).limit(30);
   if(r.error)throw r.error;
   if(!r.data.length){if(alive)setCoverageSummary(null);return;}
   const coverage=await db.from('estimate_drawing_coverage').select('package_id,updated_at,marks').in('package_id',r.data.map(p=>p.id)).order('updated_at',{ascending:false}).limit(1).maybeSingle();
   if(coverage.error)throw coverage.error;
   const row=coverage.data;
   if(!row){if(alive)setCoverageSummary(null);return;}
   const counts=Object.create(null);
   for(const m of row.marks||[]){if(m.kind==='marker')counts[m.item]=(counts[m.item]||0)+1;}
   const pkg=r.data.find(p=>p.id===row.package_id);
   if(alive)setCoverageSummary({id,package:pkg,counts,lengths:linearQuantityByWorkItem(row.marks||[]),runs:runChoices(row.marks||[],pkg?.files)});
  })().catch(()=>{if(alive)setCoverageSummary(null);});
  return()=>{alive=false;};
 },[selected?.estimate_id,scope,client,coverageRefresh,personalMode]);
 const loadPricingMaterials=useCallback(async ids=>{
  const current=()=>recipeMounted.current&&recipeActor.current===permissions.userId;
  const token=await getSupabaseAccessToken(bindTokenToActor(getToken,permissions.userId,current)),db=createSupabaseClient(token),rows=[];
  for(let offset=0;offset<ids.length;offset+=100){if(!current())throw Error('Estimate account changed.');const result=await db.from('items').select(catalogueFields).in('id',ids.slice(offset,offset+100)).eq('is_active',true).eq('is_archived',false).eq('estimating_enabled',true);if(!current())throw Error('Estimate account changed.');if(result.error)throw result.error;rows.push(...(result.data||[]).map(catalogueMaterial));}
  return rows;
 },[getToken,permissions.userId]);
 const guidedPilot=(import.meta.env.VITE_APP_ENV==='development'&&import.meta.env.VITE_GUIDED_ESTIMATE==='true')||
  (import.meta.env.VITE_APP_ENV==='staging'&&import.meta.env.VITE_GUIDED_ESTIMATE!=='false'&&
   /^https:\/\/fazfwzbuesvzhgodckiw\.supabase\.co\/?$/.test(import.meta.env.VITE_SUPABASE_URL??''));
 const guidedReviewId=selectedReview?.destination_key==='standalone_estimate'&&selectedReview?.proposed_payload?.guidedEstimate?selectedReview.destination_id:null;
 const guidedHistoryEstimateId=guidedReviewId?selectedReview.estimate_id:selected?.estimate_id;
 const [guidedReady,setGuidedReady]=useState(null);
 const markGuidedReady=useCallback(ready=>setGuidedReady({id:guidedReviewId,ready}),[guidedReviewId]);
 const loadGuidedHistory=useCallback(async()=>{
  if(!guidedHistoryEstimateId)return [];
  const db=await client(),{data,error}=await db.rpc('read_guided_estimate_review_events',{p_estimate_id:guidedHistoryEstimateId});
  if(error)throw error;return data??[];
 },[client,guidedHistoryEstimateId]);
 const [pendingGuided,setPendingGuided]=useState(null);
 const [pendingGuidedError,setPendingGuidedError]=useState('');
 const pendingGuidedEstimateId=guidedPilot&&permissions.canEstimate&&!permissions.canApproveEstimates&&
  !personalMode&&!legacy&&selected?.estimates?.status==='submitted'&&selected.document?.guidedEstimate?selected.estimate_id:null;
 useEffect(()=>{
  let active=true;setPendingGuided(null);setPendingGuidedError('');
  if(pendingGuidedEstimateId) (async()=>{
   const db=await client(),{data,error}=await db.rpc('read_guided_pending_request',{p_estimate_id:pendingGuidedEstimateId});
   if(error)throw error;
   if(active&&data?.[0])setPendingGuided({estimateId:pendingGuidedEstimateId,request:data[0]});
  })().catch(e=>{if(active)setPendingGuidedError(e.message);});
  return()=>{active=false;};
 },[client,pendingGuidedEstimateId,selected?.revision]);
 async function recordGuidedAction(source,update){
  const db=await client(),{data,error}=await db.rpc('record_guided_estimate_review_event',{
   p_request_id:source.destination_id,p_expected_revision:source.destination_version,p_expected_hash:source.payload_hash,
   p_action:update.action,p_target:update.target,p_value:update.value,p_note:update.note});
  if(error)throw error;return data;
 }
 async function recordGuidedReview(update){
  const source=currentReview.current;
  if(!guidedPilot||!source||source.destination_id!==guidedReviewId)throw Error('Open the current guided submission first.');
  return recordGuidedAction(source,update);
 }
 const guidedCanApprove=!guidedReviewId||guidedPilot&&guidedReady?.id===guidedReviewId&&guidedReady.ready;
 const recipeSessionClient=useCallback(async()=>{
  const current=()=>recipeMounted.current&&recipeActor.current===permissions.userId;
  const token=await getSupabaseAccessToken(bindTokenToActor(getToken,permissions.userId,current));
  const db=createSupabaseClient(token);
  return {rpc:async(...args)=>{if(!current())throw Error('Assembly session changed. Reopen the library.');const result=await db.rpc(...args);if(!current())throw Error('Assembly session changed. Check the saved library before retrying.');return result;}};
 },[getToken,permissions.userId]);

 const loadAssemblyOrigins=useCallback(ids=>loadLegacyAssemblyOrigins(recipeSessionClient,division,ids),[recipeSessionClient,division]);
 const readAssemblyUsage=useCallback(async row=>{
  const current=()=>recipeMounted.current&&recipeActor.current===permissions.userId;
  const token=await getSupabaseAccessToken(bindTokenToActor(getToken,permissions.userId,current));
  const matches=await loadAssemblyUsage(createSupabaseClient(token),division,row);
  if(!current())throw Error('Assembly session changed. Reopen the library.');
  return matches;
 },[getToken,permissions.userId,division]);

 useEffect(()=>{
  setEstimatesNavVisible(libraryOnly||(!selected&&!selectedReview));
 },[libraryOnly,selected,selectedReview,setEstimatesNavVisible]);
 useEffect(()=>()=>setEstimatesNavVisible(true),[setEstimatesNavVisible]);
 const reloadChecklist=useCallback(async()=>{
  try{const db=await client(),result=await db.from('estimate_checklist_definitions').select('*').order('sort_order');if(result.error)throw result.error;setChecklistConfig(result.data);}
  catch{setChecklistConfig(null);}
 },[client]);
 useEffect(()=>{if(!libraryOnly&&!permissions.isLoading&&(permissions.canEstimate||permissions.canApproveEstimates))reloadChecklist();},[libraryOnly,permissions.isLoading,permissions.canEstimate,permissions.canApproveEstimates,reloadChecklist]);
 const reload=useCallback(async()=>{
  const generation=++reloadGeneration.current;
  setLoading(true);setError('');
  try{
   const db=await client();
   if(reviewMode){
    const responses=await Promise.all([db.rpc('read_v5_estimate_task_queue',{p_limit:200}),db.rpc('read_standalone_estimate_reviews',{p_limit:200})]);
    if(generation!==reloadGeneration.current)return;
    for(const response of responses)if(response.error)throw response.error;
    setReviewRows(responses.flatMap(response=>response.data||[]).sort((a,b)=>new Date(a.submitted_at)-new Date(b.submitted_at)));setRows([]);setHandoffs({});
    return;
   }
   if(personalMode){
    const [rates,materials,assemblies,response]=await Promise.all([
     loadRateSettings(db),loadCatalogue(db),loadAssemblyLibrary(db,division),
     db.rpc('read_personal_estimate_directory',{p_archived:archivedMode}),
    ]);
    if(generation!==reloadGeneration.current)return;
    if(response.error)throw response.error;
    librarySettings.current=rates;library.current=assemblies;setCatalogue(materials);
    setRows((response.data||[]).filter(row=>row.work_type==='estimate').map(row=>({
     personal_id:row.id,revision:row.version,document:row.payload,updated_at:row.updated_at,archived_at:row.archived_at,promotion:row.promotion,
     estimates:{division:row.scope_context?.division||division,status:row.status,version_number:row.version},
     snapshot:null
    })));
    setHandoffs({});
    return;
   }
   if(archivedMode&&!libraryOnly){
    const [rates,response]=await Promise.all([loadRateSettings(db),db.rpc('read_archived_estimate_directory',{p_division:division})]);
    if(generation!==reloadGeneration.current)return;
    if(response.error)throw response.error;
    librarySettings.current=rates;setRows(response.data||[]);setHandoffs({});return;
   }
   const responsePromise=libraryOnly?{data:[]}:db.from('estimate_workbenches').select('estimate_id,revision,document,updated_at,estimates!estimate_workbenches_estimate_id_fkey!inner(updated_at,division,status,submitted_at,version_number,revision_of,revision_root_id,source_snapshot_id)').eq('estimates.division',division).order('updated_at',{ascending:false});
   // Catalogue, library, and estimate records have no data dependency on each other.
   async function loadEstimateRows(){
    const response=await responsePromise;
    if(response.error)throw response.error;
    const workbenches=response.data||[];
    if(!workbenches.length||generation!==reloadGeneration.current)return {workbenches,nextHandoffs:{},snapshotsByEstimate:new Map()};
    const ids=workbenches.map(row=>row.estimate_id);
    const [links,snapshots]=await Promise.all([
     db.from('estimate_workflow_handoffs').select('id,estimate_id,job_id,change_order_id,destination,source_version,source_revision').in('estimate_id',ids),
     db.from('estimate_snapshots').select('id,estimate_id,approved_at,approved_by,approval_note,title,customer_name,pricing_total,workbench_document'+(guidedPilot?',guided_review_request_id':'')).in('estimate_id',ids).order('approved_at',{ascending:false}),
    ]);
    if(links.error)throw links.error;
    if(snapshots.error)throw snapshots.error;
    const nextHandoffs=Object.fromEntries((links.data||[]).map(h=>[h.estimate_id,h]));
    const snapshotsByEstimate=new Map();
    for(const snapshot of snapshots.data||[])if(!snapshotsByEstimate.has(snapshot.estimate_id))snapshotsByEstimate.set(snapshot.estimate_id,snapshot);
    return {workbenches,nextHandoffs,snapshotsByEstimate};
   }
   const [rates,materials,assemblies,{workbenches,nextHandoffs,snapshotsByEstimate}]=await Promise.all([
    loadRateSettings(db),loadCatalogue(db),loadAssemblyLibrary(db,division),loadEstimateRows(),
   ]);
   if(generation!==reloadGeneration.current)return;
   librarySettings.current=rates;library.current=assemblies;setHandoffs(nextHandoffs);setCatalogue(materials);setRows(workbenches.map(row=>({...row,snapshot:snapshotsByEstimate.get(row.estimate_id)||null})));
  }catch(e){if(generation===reloadGeneration.current){setRows([]);setError(e.message);}}finally{if(generation===reloadGeneration.current){setLoadedScope(scope);setLoading(false);}}
 },[client,division,libraryOnly,personalMode,reviewMode,archivedMode,scope,guidedPilot]);
 useEffect(()=>{if(reviewMode&&location.state?.reviewDestinationId&&reviewRows.length){const row=reviewRows.find(item=>item.destination_id===location.state.reviewDestinationId);if(row)setSelectedReview(row);}},[reviewMode,reviewRows,location.state?.reviewDestinationId]);
 useEffect(()=>{if(!permissions.isLoading&&(permissions.canEstimate||permissions.canApproveEstimates||permissions.canSavePersonalWork))reload();else if(!permissions.isLoading)setLoading(false);return()=>{reloadGeneration.current++;};},[permissions.isLoading,permissions.canEstimate,permissions.canApproveEstimates,permissions.canSavePersonalWork,reload]);
 useEffect(()=>{const warn=e=>{if(dirty.current||counterActionsRef.current?.refreshBlocker?.()||betaActionsRef.current?.refreshBlocker?.()){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
 async function save(document,updates=[],assembly=null,expectedRevision){
  document=withDraftIdentity(document);
  if(hasResourceAdjustments(document))await requireBlankAccounting(document,client);
  if(saving.current)throw new Error('A save is already in progress.');
  saving.current=true;
  try{
   const db=await client();
   if(personalMode){
    const priorProposals=document.reviewProposals||{};
    const savedDocument={...document,reviewProposals:{...priorProposals,
      ...(assembly?{assembly}:{...(('assembly' in priorProposals)?{assembly:priorProposals.assembly}:{})}),
      ...(updates.length?{catalogueUpdates:updates}:{...(('catalogueUpdates' in priorProposals)?{catalogueUpdates:priorProposals.catalogueUpdates}:{})})}};
    const {data,error}=await db.rpc('save_v5_working_copy',{
     p_request_id:crypto.randomUUID(),p_working_copy_id:active.current?.personal_id||null,
     p_expected_version:active.current?.revision||null,p_module_key:'estimating',p_work_type:'estimate',
     p_scope_context:{division},p_payload:savedDocument,p_source_table:null,p_source_record_id:null,p_source_version:null
    });
    if(error)throw error;
    const row={personal_id:data.id,revision:data.version,document:data.payload,updated_at:data.updated_at,
     estimates:{division,status:data.status,version_number:data.version},snapshot:null};
    active.current=row;dirty.current=false;
    setRows(current=>[row,...current.filter(item=>item.personal_id!==row.personal_id)]);
    return {...row,document:savedDocument};
   }
   if(expectedRevision!=null&&active.current?.revision!==expectedRevision)throw Error('Another window changed this estimate. Your open edits have not been saved.');
   const {data,error}=await db.rpc(assembly?'save_workbench_assembly':'save_estimate_workbench',{
    p_estimate_id:active.current?.estimate_id||null,p_division:division,
    p_document:document,p_expected_revision:expectedRevision??active.current?.revision??null,p_catalogue_updates:updates,
    ...(assembly?{p_assembly:assembly}:{})
   });
   if(error)throw error;
   data.estimates=active.current?.estimates||{division,status:'draft',version_number:1};
   active.current=data;dirty.current=false;
   setRows(current=>current.some(r=>r.estimate_id===data.estimate_id&&r.revision>data.revision)?current:[data,...current.filter(r=>r.estimate_id!==data.estimate_id)]);
   if(syncSharedWork)sharedBus.current?.postMessage('saved');
   // A refresh failure must not turn a committed transaction into a reported failed save.
   if(updates.length){try{setCatalogue(await loadCatalogue(db));}catch{setError('Saved successfully. Catalogue refresh failed; reopen before another shared update.');}}
   if(assembly){try{library.current=await loadAssemblyLibrary(db,division);data.document={...data.document,library:structuredClone(library.current)};}catch{setError('Saved successfully. Library refresh failed; refresh the catalogue before editing shared assemblies again.');}}
   return data;
  }finally{saving.current=false;}
 }
 async function saveChecklistDefinition(values){
  const db=await client(),response=await db.rpc('manage_estimate_checklist',{p_key:values.key,p_label:values.label||null,p_description:values.description||'',p_retire:!!values.retire,p_reason:values.reason||null});
  if(response.error)throw response.error;
  await reloadChecklist();
 }
 useEffect(()=>{
  let valid=true;setAssociatedJob(null);
  const jobId=selected&&handoffs[selected.estimate_id]?.job_id;
  if(jobId)client().then(db=>db.from('jobs').select('id,name,job_number,address_line1,address_line2,city,state,postal_code').eq('id',jobId).single()).then(r=>{
   if(valid&&r.data)setAssociatedJob({...r.data,number:r.data.job_number,address:[r.data.address_line1,r.data.address_line2,r.data.city,r.data.state,r.data.postal_code].filter(Boolean).join(', ')});
  }).catch(()=>{});
  return()=>{valid=false;};
 },[selected?.estimate_id,handoffs,client]);
 const catalogueRequest=useRef(null);
 async function catalogueSave(line,material,values){
  const actor=recipeActor.current;
  if(!permissions.canEditCatalog||personalMode)throw Error('Catalogue editing is unavailable.');
  const db=await client();
  if(!recipeMounted.current||recipeActor.current!==actor)throw Error('Estimate account changed.');
  const input={p_item_id:material?.id||line.catalogueCandidateId||null,p_division:division,p_values:values,p_expected_updated_at:material?.updated_at||null};
  const key=JSON.stringify(input);if(catalogueRequest.current?.key!==key)catalogueRequest.current={key,id:crypto.randomUUID()};
  const response=await db.rpc('save_full_material_catalogue',{...input,p_request_id:catalogueRequest.current.id});
  if(response.error)throw response.error;
  if(!recipeMounted.current||recipeActor.current!==actor)throw Error('Estimate account changed.');
  const saved=catalogueMaterial(response.data.item);
  catalogueRequest.current=null;
  if(!material&&line.catalogueCandidateId){
   setCatalogue([...catalogue.filter(item=>item.id!==saved.id),saved]);
   return saved;
  }
  try{const fresh=await loadCatalogue(db);setCatalogue(fresh);return fresh.find(item=>item.id===saved.id)||saved;}catch{setError('Material saved. Refresh catalogue before another shared edit.');}
  return saved;
 }
 async function archiveAssembly(item,reason){
  const db=await client();const {error}=await db.rpc('archive_assembly_library',{p_assembly_id:item.libraryId,p_expected_updated_at:item.updatedAt,p_reason:reason});
  if(error)throw error;library.current=library.current.filter(a=>a.id!==item.id);
 }
 async function archiveDirectoryRow(row){
  if(archivePending.current)return;
  const action=showArchived?'Restore':'Archive';
  const message=personalMode? action+' this personal copy? The linked official estimate and review history stay unchanged.':action+' this official estimate? Personal copies, approved snapshots and linked jobs stay unchanged.';
  if(!window.confirm(message))return;
  archivePending.current=true;setArchiveBusy(true);setError('');
  try{
   const db=await client();
   const response=personalMode?await db.rpc('set_personal_estimate_archived',{p_id:row.personal_id,p_expected_version:row.revision,p_expected_updated_at:row.updated_at,p_archived:!showArchived}):await db.rpc('set_official_estimate_archived',{p_id:row.estimate_id,p_expected_updated_at:row.estimates?.updated_at||row.updated_at,p_archived:!showArchived});
   if(response.error)throw response.error;
   await reload();
  }catch(e){setError(e.message||'Archive action failed. Refresh before trying again.');}
  finally{archivePending.current=false;setArchiveBusy(false);}
 }
 async function archiveEstimate(reason){
  if(!active.current?.estimate_id)throw new Error('Save the estimate before archiving it.');
  const db=await client(),estimateId=active.current.estimate_id;
  const {error}=await db.rpc('archive_estimate',{p_estimate_id:estimateId,p_reason:reason});
  if(error)throw error;
  setRows(current=>current.filter(row=>row.estimate_id!==estimateId));dirty.current=false;exit();
 }
 async function submitHandoff(values){
  requireDraftPricingComplete(active.current?.document);
  await requireBlankAccounting(active.current?.document,client);
  if(saving.current)throw new Error('Wait for the current save to finish.');
  const current=active.current;if(!current?.estimate_id)throw new Error('Save the estimate first.');
  const db=await client(),{data,error}=await db.rpc('handoff_estimate_to_destination',{
   p_estimate_id:current.estimate_id,p_expected_revision:current.revision,p_destination:values.destination,
   p_job_id:values.jobId||null,p_new_job:values.newJob,p_co_number:values.coNumber||null,p_line_targets:values.targets,
   p_financial_targets:values.financialTargets||{}});
  if(error)throw error;setHandoffs(h=>({...h,[current.estimate_id]:data}));return data;
 }
 function openHandoff(handoff){
  if(!handoff?.job_id)return;
  const state=handoffDestinationState(handoff);
  const url=handoff.destination==='service_call'?null:jobRecordUrl(handoff.job_id,state.openTab);
  navigate(url||'/jobs',{state});
 }
 async function approve(document,note){
  requireDraftPricingComplete(document);
  requireDraftPricingComplete(active.current?.document);
  await requireBlankAccounting(document,client);
  if(!active.current?.estimate_id)throw new Error('Save the estimate before approval.');
  const db=await client();
  const {data:snapshotId,error}=await db.rpc('approve_workbench_estimate',{p_estimate_id:active.current.estimate_id,p_approval_note:note||null});
  if(error)throw error;
  const snapshotResponse=await db.from('estimate_snapshots').select('id,estimate_id,approved_at,approved_by,approval_note,title,customer_name,pricing_total,workbench_document'+(guidedPilot?',guided_review_request_id':'')).eq('id',snapshotId).single();
  if(snapshotResponse.error)throw snapshotResponse.error;
  const snapshot=snapshotResponse.data;
  const next={...active.current,estimates:{...active.current.estimates,status:'approved',submitted_at:snapshot.approved_at},snapshot};
  active.current=next;setRows(current=>current.map(row=>row.estimate_id===next.estimate_id?next:row));
  return snapshot;
 }
 async function createRevision(snapshot,reason){
  const db=await client(),response=await db.rpc('create_workbench_revision',{p_estimate_id:active.current.estimate_id,p_source_snapshot_id:snapshot.id,p_reason:reason});
  if(response.error)throw response.error;
  const row=response.data;
  const header=await db.from('estimates').select('division,status,submitted_at,version_number,revision_of,revision_root_id,source_snapshot_id').eq('id',row.estimate_id).single();
  if(header.error)throw header.error;
  const next={...row,estimates:header.data,snapshot:null};
  active.current=next;dirty.current=false;setRows(current=>[next,...current.filter(r=>r.estimate_id!==next.estimate_id)]);openRecord(next);
 }
 async function loadRateSettings(db){
  const response=await db.from('assembly_library_settings').select('division,default_rate,updated_at').eq('division',division).single();
  if(response.error)throw new Error('Assembly Library rates are unavailable. Refresh or contact your administrator.');
  return response.data;
 }
 async function loadLibraryRates(){
  const db=await client();const [settings,assemblies]=await Promise.all([loadRateSettings(db),loadAssemblyLibrary(db,division)]);
  librarySettings.current=settings;library.current=assemblies;return {settings,library:structuredClone(assemblies)};
 }
 async function saveRateSettings(rate,expected){
  const db=await client(),response=await db.rpc('save_assembly_library_settings',{p_division:division,p_rate:rate,p_expected_updated_at:expected.updated_at});
  if(response.error)throw response.error;librarySettings.current=response.data;return response.data;
 }
 async function saveLibrary(document,updates,assembly){
  if(!assembly)throw new Error('Select an assembly to save.');
  const db=await client(),{data,error}=await db.rpc('save_assembly_library',{p_division:division,p_assembly:assembly});
  if(error)throw error;
  const saved={...assembly,id:data.id,libraryId:data.id,updatedAt:null,qty:1,kind:'Assembly',status:'Not started'};
  library.current=[...library.current.filter(a=>a.id!==saved.id),saved];
  try{library.current=await loadAssemblyLibrary(db,division);}catch{setError('Saved. Library refresh failed; refresh before further edits.');}
  return {document:{...document,library:structuredClone(library.current)}};
 }
 async function create(e){
  e.preventDefault();setCreating(true);setError('');
  try{const f=new FormData(e.target);active.current=null;const doc=newLaborRates(f.get('template')==='Default'?blankDocument(f.get('name').trim(),f.get('customer').trim()):seed(f.get('name').trim(),f.get('customer').trim(),f.get('template')),librarySettings.current);doc.library=structuredClone(library.current);const row=await save(doc);openRecord(row);}
  catch(e){setError(e.message);}finally{setCreating(false);}
 }
 function openRecord(row){
  const id=personalMode?row.personal_id:row.estimate_id;
  if(!id)return;
  navigate(estimateRecordUrl(id,personalMode,division),{state:{fromEstimateDirectory:!estimateId}});
 }
 function exit(){
  if(location.state?.fromEstimateDirectory&&estimateId){navigate(-1);return;}
  navigate(estimatesSectionUrl(personalMode?'personal':'official',division),{replace:true});
 }
 function switchView(next){
  navigate(estimatesSectionUrl(next,division));
  setSelectedReview(null);setWorkflow({reason:'',busy:false,error:'',success:''});setShowArchived(false);
 }
 async function submitPersonal(event){
  event.preventDefault();
  if(submitting.current||workflow.busy||!personalMode||active.current?.estimates?.status==='submitted')return;
  if(dirty.current){setWorkflow(current=>({...current,error:'Save the current estimate before submitting it.'}));return;}
  const reason=workflow.reason.trim();if(!reason||!active.current?.personal_id)return;
  const submitted=active.current;submitting.current=true;
  setWorkflow(current=>({...current,busy:true,error:'',success:''}));
  try{
   requireDraftPricingComplete(submitted.document);
   await requireBlankAccounting(submitted.document,client);
   const db=await client(),response=await db.rpc('submit_v5_estimate_for_review',{p_request_id:crypto.randomUUID(),p_working_copy_id:submitted.personal_id,p_expected_version:submitted.revision,p_reason:reason});
   if(response.error)throw response.error;
   const next={...submitted,estimates:{...submitted.estimates,status:'submitted'}};
   setRows(current=>current.map(row=>row.personal_id===next.personal_id?next:row));
   if(active.current?.personal_id!==submitted.personal_id)return;
   active.current=next;
   setWorkflow({reason:'',busy:false,error:'',success:'Submitted for review. The locked payload remains private until a reviewer promotes it.'});
  }catch(error){if(active.current?.personal_id===submitted.personal_id)setWorkflow(current=>({...current,busy:false,error:error.message||'Submission failed.'}));}finally{submitting.current=false;}
 }
 async function reviewPersonal(decision){
  const note=workflow.reason.trim();if(!note||!selectedReview||workflow.busy)return;
  setWorkflow(current=>({...current,busy:true,error:'',success:''}));
  try{
   const db=await client();
   const response=decision==='apply'?(selectedReview.destination_key==='official_estimate'?await db.rpc('apply_v5_estimate_promotion',{p_destination_id:selectedReview.destination_id,p_expected_version:selectedReview.destination_version,p_expected_payload_hash:selectedReview.payload_hash,p_note:note}):await db.rpc('apply_v5_estimate_linked_destination',{p_destination_id:selectedReview.destination_id,p_expected_version:selectedReview.destination_version,p_expected_payload_hash:selectedReview.payload_hash,p_note:note})):await db.rpc('review_v5_change_destination',{p_destination_id:selectedReview.destination_id,p_expected_version:selectedReview.destination_version,p_expected_payload_hash:selectedReview.payload_hash,p_decision:decision,p_note:note});
   if(response.error)throw response.error;
   setReviewRows(current=>current.filter(row=>row.destination_id!==selectedReview.destination_id));setSelectedReview(null);
   setWorkflow({reason:'',busy:false,error:'',success:decision==='apply'?'Promoted to an official draft.':decision==='return'?'Returned to the author.':'Declined and retained in the author history.'});
  }catch(error){setWorkflow(current=>({...current,busy:false,error:error.message||'Review action failed.'}));}
 }
 async function submitOfficial(event){
  event.preventDefault();
  const source=active.current,reason=workflow.reason.trim();
  if(submitting.current||workflow.busy||personalMode||source?.estimates?.status!=='draft'||!source?.estimate_id||!reason)return;
  if(saving.current||dirty.current){setWorkflow(current=>({...current,error:'Save the current estimate before submitting it.'}));return;}
  const key=JSON.stringify([source.estimate_id,source.revision,reason]);
  if(standaloneRequest.current?.key!==key)standaloneRequest.current={key,id:crypto.randomUUID()};
  submitting.current=true;setWorkflow(current=>({...current,busy:true,error:'',success:''}));
  try{
   requireDraftPricingComplete(source.document);
   await requireBlankAccounting(source.document,client);
   const db=await client(),response=await db.rpc('submit_standalone_estimate_review',{p_request_id:standaloneRequest.current.id,p_estimate_id:source.estimate_id,p_expected_revision:source.revision,p_reason:reason});
   if(response.error)throw response.error;
   const next={...source,estimates:{...source.estimates,status:'submitted'}};
   setRows(current=>current.map(row=>row.estimate_id===next.estimate_id?next:row));
   standaloneRequest.current=null;
   if(active.current?.estimate_id!==source.estimate_id)return;
   active.current=next;setWorkflow({reason:'',busy:false,error:'',success:'Submitted for estimate review. No job or service call was created.'});
  }catch(error){if(active.current?.estimate_id===source.estimate_id)setWorkflow(current=>({...current,busy:false,error:error.message||'Submission failed.'}));}
  finally{submitting.current=false;}
 }
 async function reviewOfficial(decision){
  const source=selectedReview,note=workflow.reason.trim();
  if(reviewing.current||workflow.busy||!source||!note)return;
  if(decision==='approve'&&!guidedCanApprove){setWorkflow(current=>({...current,error:'Finish the guided checks before approving.'}));return;}
  reviewing.current=true;setWorkflow(current=>({...current,busy:true,error:'',success:''}));
  try{
   const db=await client(),response=await db.rpc('review_standalone_estimate',{p_request_id:source.destination_id,p_expected_revision:source.destination_version,p_expected_hash:source.payload_hash,p_decision:decision,p_note:note});
   if(response.error)throw response.error;
   setReviewRows(current=>current.filter(row=>row.destination_id!==source.destination_id));
   if(currentReview.current?.destination_id!==source.destination_id)return;
   setSelectedReview(null);
   setWorkflow({reason:'',busy:false,error:'',success:decision==='approve'?'Estimate approved. Its snapshot remains in Estimates; linking is optional.':'Returned to an editable estimate draft.'});
  }catch(error){if(currentReview.current?.destination_id===source.destination_id)setWorkflow(current=>({...current,busy:false,error:error.message||'Review failed.'}));}
  finally{reviewing.current=false;}
 }
 if(permissions.isLoading||loading)return <WorkspaceLoading label="Loading estimates and material catalogue…" />;
 if(!permissions.canEstimate&&!permissions.canApproveEstimates&&!permissions.canSavePersonalWork)return <p>Estimate access is required.</p>;
 if(estimateId&&loadedScope!==scope)return <WorkspaceLoading label="Loading estimate…" />;
 if(estimateId&&!selected)return <section className="workspace-stack"><h2>Estimate unavailable</h2><p>{error?'The estimate could not be loaded.':'This estimate may be archived, unavailable, or outside your access.'}</p><button type="button" className="secondary-button" onClick={exit}>Back to Estimates</button></section>;
 if(!reviewMode&&!librarySettings.current)return <p role="alert">{error||'Assembly Library rate settings are unavailable.'}</p>;
  if(libraryOnly&&personalOnly)return <p>Shared assembly access requires estimating authority. Personal assemblies remain inside My Estimates.</p>;
 if(libraryOnly)return <>{error&&<p role="alert">{error}</p>}<EditorFrame document={{...newLaborRates(seed('Assembly library'),librarySettings.current),librarySettings:librarySettings.current,library:structuredClone(library.current)}} onSaveLibrarySettings={permissions.canEditCatalog?saveRateSettings:undefined} onLoadLibraryRates={loadLibraryRates} onSave={saveLibrary} permissions={permissions} onDirty={markDirty} onExit={()=>navigate('/estimates')} onReloadLibrary={async()=>{library.current=await loadAssemblyLibrary(await client(),division);return structuredClone(library.current);}} libraryOnly sharedRecipeClient={permissions.canEstimate?recipeSessionClient:undefined} libraryDivision={division} onLoadAssemblyUsage={permissions.canEstimate?readAssemblyUsage:undefined} onLoadAssemblyOrigins={permissions.canEstimate?loadAssemblyOrigins:undefined} onCatalogueMaterial={permissions.canEditCatalog?catalogueSave:undefined} onArchiveAssembly={archiveAssembly}/></>;
 if(selectedReview){
  if(!['official_estimate','standalone_estimate'].includes(selectedReview.destination_key))return <section className="workspace-stack">
   <WorkspaceHeader eyebrow={selectedReview.task_type} title={selectedReview.estimate_name||'Shared estimating change'} description={`Submitted by ${selectedReview.submitted_by_name} for ${selectedReview.target_division||'company review'}.`} descriptionIsDiagnostic={false} actions={<button className="secondary-button" type="button" onClick={()=>{setSelectedReview(null);setWorkflow({reason:'',busy:false,error:'',success:''});}}><ArrowLeft size={16}/>Review queue</button>}/>
   <div className="job-financials-form"><h2>Proposed shared change</h2><p><strong>Submission reason:</strong> {selectedReview.shared_reason}</p><pre className="estimate-review-payload">{JSON.stringify(selectedReview.proposed_payload,null,2)}</pre><label>Review note<textarea value={workflow.reason} onChange={event=>setWorkflow(current=>({...current,reason:event.target.value,error:'',success:''}))} required rows={3}/></label>{workflow.error&&<p role="alert">{workflow.error}</p>}<div className="job-financials-form__actions"><button className="primary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()} onClick={()=>reviewPersonal('apply')}>Approve and Apply</button><button className="secondary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()} onClick={()=>reviewPersonal('return')}>Return for Changes</button><button className="secondary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()} onClick={()=>reviewPersonal('decline')}>Decline</button></div></div>
  </section>;
  const reviewDocument={...selectedReview.proposed_payload,library:[]};
  const reviewPanel=<div className="estimate-review-panel">
   <WorkspaceHeader eyebrow="Estimate review" title={reviewDocument.name||'Submitted estimate'} description={'Submitted by '+selectedReview.submitted_by_name+' for '+selectedReview.target_division+'.'} descriptionIsDiagnostic={false} actions={<button className="secondary-button" type="button" onClick={()=>{setSelectedReview(null);setWorkflow({reason:'',busy:false,error:'',success:''});}}><ArrowLeft size={16}/>Review queue</button>}/>
   <div className="job-financials-form">
    <h2>Review decision</h2>
    <p><strong>Submission reason:</strong> {selectedReview.shared_reason}</p>
    <label>Review note<textarea value={workflow.reason} onChange={event=>setWorkflow(current=>({...current,reason:event.target.value,error:'',success:''}))} required rows={3} placeholder="Required for promotion, return, or decline"/></label>
    {workflow.error&&<p role="alert">{workflow.error}</p>}
    {workflow.success&&<p role="status">{workflow.success}</p>}
    <div className="job-financials-form__actions">
     <button className="primary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()||!guidedCanApprove} onClick={()=>selectedReview.destination_key==='standalone_estimate'?reviewOfficial('approve'):reviewPersonal('apply')}>{selectedReview.destination_key==='standalone_estimate'?'Approve estimate':'Promote to Official Draft'}</button>
     <button className="secondary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()} onClick={()=>selectedReview.destination_key==='standalone_estimate'?reviewOfficial('return'):reviewPersonal('return')}>Return for Changes</button>
     {selectedReview.destination_key!=='standalone_estimate'&&<button className="secondary-button" type="button" disabled={workflow.busy||!workflow.reason.trim()} onClick={()=>reviewPersonal('decline')}>Decline</button>}
    </div>
   </div>
   {!!guidedReviewId&&guidedPilot&&<GuidedReviewPanel key={guidedReviewId} document={reviewDocument} request={selectedReview} loadEvents={loadGuidedHistory} record={recordGuidedReview} onReady={markGuidedReady}/>}
  </div>;
  return <section className="workspace-stack">
   <EditorFrame fitViewport leadingContent={reviewPanel} document={reviewDocument} loadGuidedReviewEvents={guidedPilot&&guidedReviewId?loadGuidedHistory:undefined} guidedReviewRequestId={guidedReviewId} permissions={{...permissions,personalOnly:false,personalLocked:true}} onDirty={()=>{}} onExit={()=>setSelectedReview(null)} onReloadLibrary={async()=>[]}/>
  </section>;
 }
 if(selected){
  const approvedSnapshot=selected.snapshot||null;
  const document={...(approvedSnapshot?.workbench_document||selected.document),approvedAt:approvedSnapshot?.approved_at||null,libraryDefaultRateCurrent:librarySettings.current?.default_rate,library:structuredClone(library.current)};
  const personalLocked=personalMode&&!['draft','returned','declined'].includes(selected.estimates?.status);
  const officialPending=!personalMode&&selected.estimates?.status==='submitted',officialApproved=!personalMode&&selected.estimates?.status==='approved';
  const betaAvailable=allowBeta;
  const linkedJobName=associatedJob?.id===handoffs[selected.estimate_id]?.job_id?associatedJob?.name:null;
  const jobName=linkedJobName?.trim()||document.name?.trim()||'Untitled estimate';
  const workspaceNav=(current='estimate')=>betaAvailable&&<nav className="estimator-workspace-nav estimator-view-choices" aria-label="Estimator views">
   {current==='estimate'?<span aria-current="page"><RibbonGlyph id="estimate"/>{estimatorPanelLabels.estimate}</span>:<Link to={estimatePath} state={location.state}><RibbonGlyph id="estimate"/>{estimatorPanelLabels.estimate}</Link>}
   {current==='assemblies'?<span aria-current="page"><RibbonGlyph id="assemblies"/>{estimatorPanelLabels.assemblies}</span>:globalThis.navigator?.locks?<Link to={assembliesPath} state={location.state}><RibbonGlyph id="assemblies"/>{estimatorPanelLabels.assemblies}</Link>:<button type="button" onClick={()=>setBetaKey(counterRouteKey)}><RibbonGlyph id="assemblies"/>{estimatorPanelLabels.assemblies}</button>}
   {current==='drawings'?<span aria-current="page"><RibbonGlyph id="drawings"/>{estimatorPanelLabels.drawings}</span>:<Link to={drawingsPath} state={location.state}><RibbonGlyph id="drawings"/>{estimatorPanelLabels.drawings}</Link>}
   <Link className="estimator-legacy-link" to={legacyPath} state={location.state}><RibbonGlyph id="legacy"/>Legacy</Link>
  </nav>;

  const selectedBetaKey=counterRouteKey;
  const requireBeta=()=>{
   if(!betaAvailable||!recipeMounted.current||recipeActor.current!==recipeActorId||active.current?.estimate_id!==selected.estimate_id)
    throw Error('Open the same Electrical estimate in staging before continuing.');
  };
  const betaDrawingList=async()=>{
   requireBeta();const db=await client();requireBeta();
   const res=await db.from('estimate_packages').select('id,package_date,save_revision,files').eq('estimate_id',selected.estimate_id).order('completed_at',{ascending:false}).limit(20);
   requireBeta();if(res.error)throw res.error;
   return res.data.flatMap(pkg=>(pkg.files||[]).flatMap((file,index)=>file.name?[{key:pkg.id+':'+index,packageId:pkg.id,index,name:file.name,label:file.name+' · '+pkg.package_date+' · save '+pkg.save_revision}]:[]));
  };
  const loadBetaDrawing=async(src)=>{
   requireBeta();const db=await client();requireBeta();
   const keyPath=selected.estimate_id+'/'+src.packageId+'/internal.zip';
   const {data,error}=await db.storage.from('estimate-packages-private').download(keyPath);
   requireBeta();if(error)throw error;
   const bytes=originalFromArchive(await data.arrayBuffer(),src.index,src.name);
   return new File([bytes],src.name,{type:'application/pdf'});
  };
  const createBetaDraft=async(workspace)=>{
   requireBeta();
   if(dirty.current||saving.current)throw Error('Save or close unsaved editor changes before opening a separate rehearsal estimate.');
   const actor=recipeActorId,isCurrent=()=>recipeMounted.current&&recipeActor.current===actor;
   const {buildRehearsalDraft}=await import('./electricalRehearsal.mjs');
   requireBeta();
   const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date());
   const name=((document.name||'Electrical').slice(0,104)+' | Beta rehearsal '+date).slice(0,160);
   const draft=buildRehearsalDraft(newLaborRates(blankDocument(name,document.customer||''),librarySettings.current),workspace,()=>crypto.randomUUID());
   const token=await getSupabaseAccessToken(bindTokenToActor(getToken,actor,isCurrent));requireBeta();
   const db=createSupabaseClient(token);
   // Always create a separate draft. Do not pass the original estimate ID or any catalog updates.
   const {data,error}=await db.rpc('save_estimate_workbench',{
    p_estimate_id:null,p_division:'Electrical',p_document:withDraftIdentity(draft),p_expected_revision:null,p_catalogue_updates:[]
   });
   if(error)throw error;
   if(isCurrent()&&data?.estimate_id){
    const newRow={...data,estimates:data.estimates||{division:'Electrical',status:'draft',version_number:1}};
    setRows(current=>[newRow,...current.filter(r=>r.estimate_id!==newRow.estimate_id)]);
    return {open:()=>openRecord(newRow),name};
   }
   return {name};
  };
  const saveDrawingEstimateChange=async(transform,allowDirtySave)=>{
   if(saving.current)throw Error('Wait for the current estimate save to finish, then try again.');
   if(active.current?.estimate_id!==selected.estimate_id||active.current?.revision!==selected.revision)throw Error('The saved estimate changed. Keep any unsaved work, then reopen the current estimate before trying again.');
   if(!drawingEditorRef.current)throw Error('The estimate editor is still loading. Try again when it is ready.');
   try{await drawingEditorRef.current.saveChange(transform,allowDirtySave,selected.revision);}
   catch(error){throw Error(error?.message||'Could not save the estimate changes. Your input is retained.');}
  };
  const assertPackageCurrent=()=>{
   if(dirty.current||saving.current||active.current?.estimate_id!==selected.estimate_id||active.current?.revision!==selected.revision)throw Error('Save or reopen the estimate before using the saved drawing basis. Unsaved changes are not included.');
  };
  const canSyncShared=syncSharedWork&&!approvedSnapshot&&selected.estimates?.status==='draft';
  const sharedItems=syncSharedWork?sharedWorkList(document):[];
  const publishSharedWork=async(change)=>{
   requireBeta();
   if(!canSyncShared||saving.current||submitting.current)throw Error('Wait for the active estimate save, or open an editable Electrical draft.');
   const target=selected.estimate_id,channel=sharedBus.current,db=await sharedClient();
   for(let attempt=0;attempt<3;attempt++){
    requireBeta();
    const latest=await readSharedEstimate(db,target);requireBeta();
    if(latest.estimates?.status!=='draft'||latest.document?.blankSlateVersion!==1)throw Error('This estimate is no longer editable.');
    const next=change.assembly?applyDrawingAssembly(latest.document,change):change.betaRun?saveSharedWorkMaterials(latest.document,change):saveSharedWorkName(latest.document,change);
    if(next===latest.document){acceptSharedEstimate(latest);return change.id;}
    const {data,error}=await db.rpc('save_estimate_workbench',{p_estimate_id:target,p_division:'Electrical',p_document:next,p_expected_revision:latest.revision,p_catalogue_updates:[]});
    if(error?.code==='40001')continue;
    if(error)throw error;
    requireBeta();
    acceptSharedEstimate({...latest,...data});
    channel?.postMessage('saved');
    return change.id;
   }
   throw Error('The estimate is changing in another window. Try again in a moment.');
  };
  const canUseDrawingAssemblies=betaAvailable&&permissions.canEstimate&&!personalMode&&!officialPending&&!officialApproved&&!!canSyncShared;
  const loadDrawingAssemblies=async()=>{
   requireBeta();const db=await sharedClient();requireBeta();
   const rows=await loadAssemblyLibrary(db,division);requireBeta();return rows;
  };
  const useDrawingAssembly=async(assembly,targetId)=>{
   if(!canUseDrawingAssemblies)throw Error('Open an editable Electrical estimate before using an assembly.');
   const id=targetId||crypto.randomUUID();
   return publishSharedWork({id,assembly,targetId,newId:id});
  };
  const assemblyTools=canUseDrawingAssemblies?{document,loadAssemblies:loadDrawingAssemblies,recipeClient:recipeSessionClient,recipeDivision:division,onUse:useDrawingAssembly}:undefined;
  const estimateTools=betaAvailable&&<WorkspaceActions role="Estimate" actions={workspaceActions}/>;
  const counterTools=betaAvailable&&<WorkspaceActions role="Counter" actions={workspaceActions}/>;
  const betaTools=betaAvailable&&<WorkspaceActions role="Beta" actions={workspaceActions}/>;
  const selectedAssemblyItem=sharedItems.find(i=>i.id===linkedSelection.current?.id);
  const assemblyItem=selectedAssemblyItem&&(document.blankWorkDrafts||[]).find(d=>d.isNew&&d.item?.id===selectedAssemblyItem.id)?.item
    ||document.entries?.flatMap(entry=>entry.items).find(item=>item.id===selectedAssemblyItem?.id);
  const useEstimateAssembly=async(assembly,targetId)=>{
   if(dirty.current||saving.current)throw Error('Save your open estimate edits before applying an assembly.');
   const id=await useDrawingAssembly(assembly,targetId);linkedSelection.select('Estimate',id);
  };
  const openLibrary=()=>navigate('/estimates/assemblies');
  const openPackages=()=>betaAvailable?navigate(drawingsPath,{state:location.state}):setPackageKey(selected.estimate_id);
  const packageAction={id:'packages',label:'Open estimate packages',onClick:openPackages};
  const createItemAction={id:'new-work',label:'Add work item',disabled:!permissions.canEstimate||officialPending||officialApproved,onClick:()=>drawingEditorRef.current?.openNewWork()};
  const estimateRibbon=betaAvailable&&<div className="estimator-workspace-ribbon"><EstimatorRibbon workspaceNavigation={workspaceNav()} actorId={permissions.userId} catalogue={catalogue}
    actions={[...workspaceFavoriteCommands(workspaceActions,'Estimate'),packageAction,createItemAction]}
    tabs={[
     {id:'files',label:'Files',content:<>{estimateTools}<div className="est-app-launch">
      <button type="button" onClick={packageAction.onClick}><RibbonGlyph id={packageAction.id}/>{packageAction.label}</button>
      {globalThis.navigator?.locks&&<><a className="secondary-button" href={appCounterHref} target="_blank" rel="noopener noreferrer" onClick={openEstimatorCompanion}><RibbonGlyph id="open-drawings"/>Open Drawings in new window</a>
      <a className="secondary-button" href={appBetaHref} target="_blank" rel="noopener noreferrer" onClick={event=>{setBetaKey(null);openEstimatorCompanion(event);}}><RibbonGlyph id="open-assemblies"/>Open Assemblies in new window</a></>}
      <EstimatorInstall/>
     </div></>},
     {id:'tools',label:'Tools',content:<button type="button" disabled={createItemAction.disabled} onClick={createItemAction.onClick}><RibbonGlyph id={createItemAction.id}/>{createItemAction.label}</button>},
     {id:'assemblies',label:'Assemblies',content:assemblyTools?<DrawingAssemblyActions key={assemblyItem?.id||'none'} item={assemblyItem} document={document}
      loadAssemblies={loadDrawingAssemblies} recipeClient={recipeSessionClient} recipeDivision={division}
      onUse={assembly=>useEstimateAssembly(assembly,selectedAssemblyItem?.draft?assemblyItem?.id:null)}
      onUseAsNew={selectedAssemblyItem?.draft?assembly=>useEstimateAssembly(assembly,null):undefined}
      useLabel={selectedAssemblyItem?.draft?'Add to selected work draft':'Use as a new work draft'}/>:<button type="button" onClick={openLibrary}>Open assembly library</button>}
    ]}/></div>;
  const counterPreview=betaAvailable&&selectedBetaKey&&<CounterPreview key={'counter-preview:'+selectedBetaKey} data={liveDrawingCount}/>;
  const applyDrawingsToEstimate=async updates=>{
   requireBeta();
   if(!canSyncShared||!deskReady||saving.current||submitting.current)throw Error('Open an editable estimate before applying quantities.');
   saving.current=true;
   try{
    const target=selected.estimate_id,channel=sharedBus.current,db=await sharedClient();
    const latest=await readSharedEstimate(db,target);requireBeta();
    if(latest.estimates?.status!=='draft'||latest.document?.blankSlateVersion!==1)throw Error('This estimate is no longer editable.');
    const next=applyTakeoffQuantities(latest.document,updates);
    const {data,error}=await db.rpc('save_estimate_workbench',{p_estimate_id:target,p_division:'Electrical',p_document:next,p_expected_revision:latest.revision,p_catalogue_updates:[]});
    if(error?.code==='40001')throw Error('The estimate changed. Review the carried quantities, then try again.');
    if(error)throw error;
    requireBeta();acceptSharedEstimate({...latest,...data});channel?.postMessage('saved');
   }finally{saving.current=false;}
  };
  const editor=betaAvailable&&<Suspense fallback={<p>Loading Assemblies…</p>}><ElectricalBeta key={selectedBetaKey} storageKey={selectedBetaKey} project={document.name||'Untitled estimate'} catalogue={catalogue} drawingCounts={coverageSummary?.id===selected.estimate_id?coverageSummary:undefined} liveDrawingCount={liveDrawingCount} loadAssemblies={assemblyTools?.loadAssemblies} recipeClient={assemblyTools?.recipeClient} recipeDivision={division} assemblyDocument={document} workspaceRef={betaActionsRef} workspaceTools={betaTools}
   onUseAssemblyAsNew={assemblyTools?(assembly)=>useDrawingAssembly(assembly,null):undefined}
   renderWorkspaceTools={({assemblies,tools,onUseMaterial,itemLabel})=><EstimatorRibbon workspaceNavigation={workspaceNav('assemblies')} actorId={permissions.userId} catalogue={catalogue} onUseMaterial={onUseMaterial} itemLabel={itemLabel} actions={workspaceFavoriteCommands(workspaceActions,'Beta')}
    tabs={[{id:'files',label:'Files',content:betaTools},{id:'tools',label:'Tools',content:tools},...(assemblies?[{id:'assemblies',label:'Assemblies',content:assemblies}]:[]),{id:'view',label:'View',content:counterPreview}]}/>}
   selectedSharedItemId={linkedSelection.forRole('Beta')?.id} selectedSharedItemToken={linkedSelection.forRole('Beta')?.token} onSelectSharedItem={id=>linkedSelection.select('Beta',id)} sharedItems={sharedItems} publishSharedWork={canSyncShared?publishSharedWork:undefined} listDrawings={betaDrawingList} loadDrawing={loadBetaDrawing} createDraft={createBetaDraft} detached={detachedBeta} onCountDrawing={detachedBeta?(options)=>requestCounter(counterBusKey,options):(options)=>{navigate(drawingsPath,{state:{...location.state,countWorkItemId:options?.workItemId}});return Promise.resolve({level:'opening',message:'Opening Drawings…'});}} onClose={()=>detachedBeta?navigate(estimatePath,{replace:true,state:location.state}):setBetaKey(null)}/></Suspense>;
  if(detachedBeta&&isBetaEnabled(import.meta.env.VITE_APP_ENV,import.meta.env.VITE_ELECTRICAL_BETA))return <section className="workspace-stack estimator-assemblies-page" aria-label="Assemblies view">
   <EstimatorPageHeading panel="assemblies" jobName={jobName}/>
   {error&&<p role="alert">{error}</p>}
   {editor||<p>Assemblies is unavailable for this estimate or account. <Link to={standardPath}>Return to Estimate</Link></p>}
  </section>;
  if(counterDesk)return <section className="workspace-stack estimator-drawings-page" aria-label="Drawings view">
   <EstimatorPageHeading panel="drawings" jobName={jobName}/>
   {error&&<p role="alert">{error}</p>}
   {!betaAvailable?<p>Drawings is unavailable for this estimate or account. <Link to={standardPath}>Return to Estimate</Link></p>
    :!deskReady?<><EstimatorRibbon workspaceNavigation={workspaceNav('drawings')} actorId={permissions.userId}/><p>Drawings is already open for this estimate. Close the other Drawings view to continue here.</p></>
    :packageKey===selected.estimate_id&&<EstimatePackageDialog key={scope+':'+selected.estimate_id} workspaceNavigation={workspaceNav('drawings')} catalogue={betaAvailable?catalogue:undefined} workspaceActions={workspaceActions} assemblyTools={assemblyTools} pageView workspaceRef={counterActionsRef} workspaceTools={counterTools} selectedSharedItemId={linkedSelection.forRole('Counter')?.id} selectedSharedItemToken={linkedSelection.forRole('Counter')?.token} onSelectSharedItem={betaAvailable?id=>linkedSelection.select('Counter',id):undefined} resume={counterResume} readPosition={getCounterPosition} onRememberPosition={rememberCounterPosition} client={client} estimate={selected} defaultJob={associatedJob?.id} approved={approvedSnapshot} canCreate={permissions.canEstimate&&!officialPending&&(!officialApproved||!!approvedSnapshot)} counterRequest={counterRequest} assertCurrent={assertPackageCurrent} estimateDirty={false} onCreateWorkItem={canSyncShared?(name)=>publishSharedWork({name,id:crypto.randomUUID()}):undefined} onCoverageSaved={()=>{setCoverageRefresh(n=>n+1);sharedBus.current?.postMessage('coverage saved');}} onApplyQuantities={canSyncShared?applyDrawingsToEstimate:undefined} onCountPreview={sendDrawingPreview}/>}
  </section>;
  return <section className="workspace-stack">
   {error&&<p role="alert">{error}</p>}
   {betaAvailable&&<EstimatorPageHeading panel="estimate" jobName={jobName}/>}
   {estimateRibbon}
   {modernSupported&&legacy&&<nav className="estimator-workspace-nav" aria-label="Estimator views"><span aria-current="page">Legacy</span><Link to={standardPath} state={location.state}>Return to Estimate workspace</Link></nav>}
   {betaAvailable&&<ElectricalBetaPreview key={'beta-drafts:'+selectedBetaKey} storageKey={selectedBetaKey}/>}
   {betaKey===selectedBetaKey&&editor}
   {personalMode&&<PersonalEstimateSubmission key={'submission:'+selected.personal_id} routeKey={location.key} locked={personalLocked} promoted={selected.estimates?.status==='promoted'} workflow={workflow} onReason={reason=>setWorkflow(current=>({...current,reason,error:'',success:''}))} onSubmit={submitPersonal}/>}
   {!personalMode&&permissions.canEstimate&&<PersonalEstimateSubmission key={'submission:'+selected.estimate_id} routeKey={location.key} locked={officialPending||officialApproved} lockedLabel={officialApproved?'Approved estimate':'Submitted for review'} lockedMessage={officialApproved?'Approved snapshot retained in Estimates. Linking to a destination is optional.':'This saved estimate is locked while awaiting a review decision.'} workflow={workflow} onReason={reason=>setWorkflow(current=>({...current,reason,error:'',success:''}))} onSubmit={submitOfficial}/>}
   {!personalMode&&document.blankSlateVersion!==1&&import.meta.env.VITE_APP_ENV==='staging'&&<p>Legacy estimate template. It opens unchanged in the original estimator.</p>}
   {!personalMode&&document.blankSlateVersion!==1&&<div><button type="button" aria-haspopup="dialog" className="secondary-button" onClick={()=>setPackageKey(selected.estimate_id)}>Estimate Packages</button></div>}
   {!personalMode&&packageKey===selected.estimate_id&&<EstimatePackageDialog modern={betaAvailable} workspaceNavigation={workspaceNav('drawings')} catalogue={betaAvailable?catalogue:undefined} workspaceActions={workspaceActions} assemblyTools={assemblyTools} key={scope+':'+selected.estimate_id} workspaceRef={counterActionsRef} workspaceTools={counterTools} selectedSharedItemId={linkedSelection.forRole('Counter')?.id} selectedSharedItemToken={linkedSelection.forRole('Counter')?.token} onSelectSharedItem={betaAvailable?id=>linkedSelection.select('Counter',id):undefined} resume={counterResume} readPosition={getCounterPosition} reopenCoverage={reopenInlineCoverage} onRememberPosition={rememberCounterPosition} client={client} estimate={selected} approved={approvedSnapshot} defaultJob={associatedJob?.id} canCreate={permissions.canEstimate&&!officialPending&&(!officialApproved||!!approvedSnapshot)} onClose={()=>{setReopenInlineCoverage(false);setPackageKey(null);setCounterRequest(null);}} counterRequest={counterRequest?.storageKey===selectedBetaKey?counterRequest:null} assertCurrent={assertPackageCurrent} estimateDirty={estimateDirty} onCoverageSaved={()=>setCoverageRefresh(n=>n+1)} onCreateWorkItem={permissions.canEstimate&&selected.estimates?.status==='draft'&&selected.document.blankSlateVersion===1?async(name,allowDirtySave)=>{
    const id=crypto.randomUUID();
    if(canSyncShared&&!allowDirtySave)return publishSharedWork({name,id});
    await saveDrawingEstimateChange(document=>createDrawingWorkDraft(document,name,id),allowDirtySave);
    return id;
   }:undefined} onApplyQuantities={permissions.canEstimate&&selected.estimates?.status==='draft'&&selected.document.blankSlateVersion===1?async(changes,allowDirtySave)=>{
    await saveDrawingEstimateChange(document=>applyTakeoffQuantities(document,changes),allowDirtySave);
   }:undefined}/>}
   {pendingGuidedEstimateId&&pendingGuidedError&&<p role="alert">{pendingGuidedError}</p>}
   {pendingGuidedEstimateId&&pendingGuided?.estimateId===pendingGuidedEstimateId&&<GuidedReviewPanel key={pendingGuided.request.destination_id} document={document} request={pendingGuided.request} loadEvents={loadGuidedHistory} record={update=>recordGuidedAction(pendingGuided.request,update)} flagsOnly/>}
   {officialPending&&permissions.canApproveEstimates&&<button type="button" className="secondary-button" onClick={()=>switchView('review')}>Review submission</button>}
   <EditorFrame fitViewport guidedEnabled={guidedPilot&&division==='Electrical'&&!personalMode&&!legacy} loadGuidedReviewEvents={guidedPilot?loadGuidedHistory:undefined} onOpenPackages={!personalMode&&document.blankSlateVersion===1?openPackages:undefined} drawingCounts={coverageSummary?.id===selected.estimate_id?coverageSummary:undefined} key={selected.estimate_id||selected.personal_id} drawingEditorRef={drawingEditorRef} workspaceTools={estimateTools} estimateLabel={betaAvailable?'HQ / Estimate':modernSupported&&legacy?'HQ / Legacy':undefined} selectedSharedItemId={linkedSelection.forRole('Estimate')?.id} selectedSharedItemToken={linkedSelection.forRole('Estimate')?.token} onSelectSharedItem={betaAvailable?id=>linkedSelection.select('Estimate',id):undefined} syncSharedWork={syncSharedWork} estimateRevision={selected.revision} recipeClient={!personalMode&&permissions.canEstimate&&!officialPending&&!officialApproved?recipeSessionClient:undefined} recipeDivision={division} onLoadPricingMaterials={!personalLocked&&!officialPending&&!officialApproved?loadPricingMaterials:undefined} document={document} onLoadLibraryRates={loadLibraryRates} onSave={save} onApprove={personalMode?undefined:approve} approvedSnapshot={approvedSnapshot} onCatalogueMaterial={!personalMode&&permissions.canEditCatalog?catalogueSave:undefined} onArchiveAssembly={personalMode?undefined:archiveAssembly} onArchiveEstimate={!personalMode&&!officialPending&&permissions.canArchiveRecords?archiveEstimate:undefined} onCreateRevision={personalMode?undefined:createRevision} version={selected.estimates?.version_number||1} onOpenOriginal={!personalMode&&selected.estimates?.revision_of?()=>{const original=rows.find(r=>r.estimate_id===selected.estimates.revision_of);if(!original){setError('The previous version is unavailable. Return to All estimates and refresh.');return;}openRecord(original);}:undefined} permissions={{...permissions,personalOnly:personalMode,personalLocked:personalLocked||officialPending,canApproveEstimates:permissions.canApproveEstimates&&!officialPending}} onDirty={markDirty} onExit={exit} onReloadLibrary={async()=>{library.current=await loadAssemblyLibrary(await client(),division);return structuredClone(library.current);}} accountingClient={client} handoffClient={personalMode?undefined:client} onHandoff={personalMode?undefined:submitHandoff} onOpenHandoff={personalMode?undefined:openHandoff} existingHandoff={personalMode?null:handoffs[selected.estimate_id]} checklistConfig={checklistConfig} onReloadChecklist={reloadChecklist} canManageChecklist={!personalMode&&permissions.canEditCatalog} isDeveloper={permissions.canAccessDeveloper} onChecklistDefinition={personalMode?undefined:saveChecklistDefinition} associatedJob={personalMode?null:associatedJob} onOpenJob={personalMode?undefined:()=>openHandoff(handoffs[selected.estimate_id])}/>

  </section>;
 }
 return <section className="workspace-stack">
  <WorkspaceHeader eyebrow="Workspace" title={reviewMode?'Estimate review queue':personalMode?'My Estimates':division+' Estimates'} description={reviewMode?'Review exact submitted payloads before promoting, returning, or declining them.':personalMode?'Private working estimates remain unpublished until submitted for review.':'Build pricing, prepare a client proposal, and retain approved versions.'} descriptionIsDiagnostic={false} actions={<><span className="estimate-workbench-directory-links">{!personalOnly&&view!=='official'&&<button className="secondary-button" type="button" onClick={()=>switchView('official')}>Official estimates</button>}{!personalOnly&&view!=='personal'&&<button className="secondary-button" type="button" onClick={()=>switchView('personal')}>My Estimates</button>}{permissions.canApproveEstimates&&view!=='review'&&<button className="secondary-button" type="button" onClick={()=>switchView('review')}>Review submissions</button>}{!personalMode&&!reviewMode&&<button className="secondary-button" type="button" onClick={()=>navigate('/estimates/assemblies')}>Assembly library</button>}</span><button className="secondary-button" type="button" onClick={reload}><RefreshCw size={16}/>Refresh</button></>}/>
  {import.meta.env.VITE_APP_ENV==='staging'&&permissions.canEstimate&&permissions.canAccessDeveloper&&<EstimatorInstall/>}
  {error&&<p role="alert">{error}</p>}
  {workflow.error&&<p role="alert">{workflow.error}</p>}
  {workflow.success&&<p role="status">{workflow.success}</p>}
  {!reviewMode&&!showArchived&&(permissions.canEstimate||personalMode)&&<form className="job-financials-form estimate-create-form" onSubmit={create}>
   <h2>Create estimate</h2><div className="estimate-create-grid">
    <label>Project name (optional for drafts)<input type="text" name="name" placeholder="A timestamp will name this draft"/></label><label>Customer (optional for drafts)<input type="text" name="customer"/></label>
    <label>Template<select name="template" defaultValue={(import.meta.env.VITE_APP_ENV==='staging'||import.meta.env.DEV)?'Default':Object.keys(sections)[0]}>{(import.meta.env.VITE_APP_ENV==='staging'||import.meta.env.DEV)&&<option value="Default">Estimate</option>}{Object.keys(sections).map(s=><option key={s} value={s}>{import.meta.env.VITE_APP_ENV==='staging'?s+' (Legacy)':s}</option>)}</select></label>
   <button className="primary-button" disabled={creating||!!error}><Plus size={16}/>{creating?'Creating...':'Create estimate'}</button></div>
  </form>}
  {!reviewMode&&<div><button type="button" className="secondary-button" disabled={archiveBusy} onClick={()=>{setRows([]);setShowArchived(value=>!value);}}>{showArchived?'Show active estimates':'Show archived estimates'}</button><p>{showArchived?'Archived estimates are retained for recovery. Restore an estimate before opening it.':personalMode?'Archiving a personal copy only hides it from this list. Official estimates stay unchanged.':'Archiving retains approved versions and linked job history.'}</p></div>}
  <EstimateDirectory archived={showArchived} busy={archiveBusy} onArchive={!reviewMode&&(personalMode||(permissions.canEstimate&&permissions.canArchiveRecords))?archiveDirectoryRow:undefined} rows={reviewMode ? reviewRows : rows} reviewMode={reviewMode} personalMode={personalMode}
    onOpen={row => {
      if(showArchived)return;
      if (reviewMode) { setWorkflow({reason:'',busy:false,error:'',success:''}); setSelectedReview(row); }
      else { openRecord(row); }
    }}/>

 </section>;
}
