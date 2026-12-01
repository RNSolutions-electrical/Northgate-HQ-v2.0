import {attachReviewRevisions,reviewRevisionLabel} from './reviewRevisions.mjs';
import {applyDrawingCount,createDrawingWorkDraft,workItemsForDrawing} from './drawingCoverage.mjs';
import EstimatePackageDialog from './EstimatePackageDialog.jsx';
import {bindTokenToActor} from '../../dwelling-load/sessionSafety.js';
import {loadAssemblyUsage,loadLegacyAssemblyOrigins} from './assemblyUsage.mjs';
import {withDraftIdentity} from './draftIdentity.mjs';
import BlankSlateEditor from './BlankSlateEditor.jsx';
import {blankDocument,requireBlankAccounting,hasResourceAdjustments} from './blankSlate.mjs';
import {newLaborRates} from './laborRates.mjs';
import { getSupabaseAccessToken } from '../../../services/clerkToken.js';
import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useAuth} from '@clerk/clerk-react';
import {useBlocker,useLocation,useNavigate,useOutletContext,useParams} from 'react-router-dom';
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
import catalogueCSS from '../../inventory/materialCatalogue.css?inline';
const css=baseCSS+'\n'+workspaceCSS+'\n'+catalogueCSS;
import {handoffDestinationState} from './handoff.mjs';
import {estimateRecordUrl,estimatesSectionFromLocation,estimatesSectionUrl} from '../estimatesNavigation.js';
import {jobRecordUrl} from '../../jobs/jobsNavigation.js';

function EditorFrame({document,onSave,onApprove,approvedSnapshot,permissions,onDirty,onExit,onReloadLibrary,libraryOnly,onArchiveAssembly,onArchiveEstimate,onCreateRevision,version,onOpenOriginal,fitViewport=false,...handoffProps}){
 const ref=useRef(),[target,setTarget]=useState(null),[height,setHeight]=useState(0);
 useEffect(()=>{
  if(!fitViewport)return;
  const frame=ref.current,win=frame.ownerDocument.defaultView;
  const shell=frame.closest('.ng-shell'),body=frame.closest('.ng-shell__body');
  const resize=()=>{
   // Measure header/banner height, including wrapped text on small screens.
   if(shell&&body)shell.style.setProperty('--ng-estimate-shell-top',(body.getBoundingClientRect().top+win.scrollY)+'px');
   const content=frame.closest('.ng-shell__content');
   const bottom=content?parseFloat(win.getComputedStyle(content).paddingBottom)||0:0;
   setHeight(Math.max(1,(win.visualViewport?.height||win.innerHeight)-(frame.getBoundingClientRect().top+win.scrollY)-bottom-16));
  };
  const observer=new ResizeObserver(resize);observer.observe(frame.parentElement);
  win.addEventListener('resize',resize);win.visualViewport?.addEventListener('resize',resize);resize();
  return()=>{observer.disconnect();win.removeEventListener('resize',resize);win.visualViewport?.removeEventListener('resize',resize);shell?.style.removeProperty('--ng-estimate-shell-top');};
 },[fitViewport]);
 const srcDoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="editor"></div></body></html>';
 return <iframe title="Estimate editor" className={fitViewport?'estimate-editor-frame--fit':undefined} ref={ref} srcDoc={srcDoc} onLoad={()=>setTarget(ref.current.contentDocument.getElementById('editor'))}
  style={{display:'block',width:'100%',height:fitViewport&&height?height:'calc(100dvh - 130px)',minHeight:fitViewport?0:620,border:0}}
 >{target&&createPortal(<>{document.blankSlateVersion===1?<BlankSlateEditor canEditCatalog={permissions.canEditCatalog&&!permissions.personalOnly} initialDocument={document} onSave={onSave} onDirty={onDirty} onExit={onExit} approvedSnapshot={approvedSnapshot} {...handoffProps} readOnly={permissions.personalLocked||(!permissions.canEstimate&&!permissions.personalOnly)}/>:<WorkbenchEditor initialDocument={document} onSave={onSave} onApprove={onApprove} approvedSnapshot={approvedSnapshot} canEditCatalog={permissions.canEditCatalog&&!permissions.personalOnly} canApprove={permissions.canApproveEstimates&&!permissions.personalOnly} readOnly={permissions.personalLocked||(!permissions.canEstimate&&!permissions.personalOnly)} frameWindow={ref.current.contentWindow} onDirty={onDirty} onExit={onExit} onReloadLibrary={onReloadLibrary} libraryOnly={libraryOnly} onArchiveAssembly={onArchiveAssembly} onArchiveEstimate={onArchiveEstimate} onCreateRevision={onCreateRevision} version={version} onOpenOriginal={onOpenOriginal} {...handoffProps}/>}</>,target)}</iframe>;
}
export default function WorkbenchRoute({libraryOnly=false}){
 const location=useLocation(),navigate=useNavigate(),{estimateId}=useParams();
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
  return dirty.current&&!window.confirm('Leave without saving your estimate changes?');
 });
 useEffect(()=>{if(blocker.state==='blocked')blocker.reset();},[blocker]);
 const currentReview=useRef(null);currentReview.current=selectedReview;
 useEffect(()=>{standaloneRequest.current=null;setWorkflow({reason:'',busy:false,error:'',success:''});},[selected?.personal_id,selected?.estimate_id]);
 const library=useRef([]),librarySettings=useRef(null);
 const [handoffs,setHandoffs]=useState({});
 const [associatedJob,setAssociatedJob]=useState(null);
 const [packageKey,setPackageKey]=useState(null),[estimateDirty,setEstimateDirty]=useState(false),drawingEditorRef=useRef(null);
 const [coverageRefresh,setCoverageRefresh]=useState(0),[coverageSummary,setCoverageSummary]=useState(null);
 const [checklistConfig,setChecklistConfig]=useState(null);
 const markDirty=useCallback(value=>{dirty.current=value;setEstimateDirty(value);},[]);
 const client=useCallback(async()=>createSupabaseClient(await getSupabaseAccessToken(getToken)),[getToken]);
 useEffect(()=>{
  const id=selected?.estimate_id;if(!id||personalMode)return;
  let alive=true;
  (async()=>{
   const db=await client(),r=await db.from('estimate_packages').select('id,package_date,save_revision').eq('estimate_id',id).order('completed_at',{ascending:false}).limit(30);
   if(r.error)throw r.error;
   if(!r.data.length){if(alive)setCoverageSummary(null);return;}
   const coverage=await db.from('estimate_drawing_coverage').select('package_id,updated_at,marks').in('package_id',r.data.map(p=>p.id)).order('updated_at',{ascending:false}).limit(1).maybeSingle();
   if(coverage.error)throw coverage.error;
   const row=coverage.data;
   if(!row){if(alive)setCoverageSummary(null);return;}
   const counts=Object.create(null);
   for(const m of row.marks||[]){if(m.kind==='marker')counts[m.item]=(counts[m.item]||0)+1;}
   if(alive)setCoverageSummary({id,package:r.data.find(p=>p.id===row.package_id),counts});
  })().catch(()=>{if(alive)setCoverageSummary(null);});
  return()=>{alive=false;};
 },[selected?.estimate_id,scope,client,coverageRefresh,personalMode]);
 const loadPricingMaterials=useCallback(async ids=>{
  const current=()=>recipeMounted.current&&recipeActor.current===permissions.userId;
  const token=await getSupabaseAccessToken(bindTokenToActor(getToken,permissions.userId,current)),db=createSupabaseClient(token),rows=[];
  for(let offset=0;offset<ids.length;offset+=100){if(!current())throw Error('Estimate account changed.');const result=await db.from('items').select(catalogueFields).in('id',ids.slice(offset,offset+100)).eq('is_active',true).eq('is_archived',false).eq('estimating_enabled',true);if(!current())throw Error('Estimate account changed.');if(result.error)throw result.error;rows.push(...(result.data||[]).map(catalogueMaterial));}
  return rows;
 },[getToken,permissions.userId]);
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
    const [officialReviews,personalReviews]=await Promise.all([
     attachReviewRevisions(db,'official-review',responses[1].data||[],'destination_id'),
     attachReviewRevisions(db,'personal-review',(responses[0].data||[]).filter(row=>row.destination_key==='official_estimate'),'destination_id'),
    ]);
    if(generation!==reloadGeneration.current)return;
    setReviewRows([...officialReviews,...personalReviews,...(responses[0].data||[]).filter(row=>row.destination_key!=='official_estimate')].sort((a,b)=>new Date(a.submitted_at)-new Date(b.submitted_at)));setRows([]);setHandoffs({});
    return;
   }
   const rates=await loadRateSettings(db);
   if(generation!==reloadGeneration.current)return;
   librarySettings.current=rates;
   if(personalMode){
    const [materials,assemblies]=await Promise.all([loadCatalogue(db),loadAssemblyLibrary(db,division)]);
    const response=await db.rpc('read_personal_estimate_directory',{p_archived:archivedMode});
    if(generation!==reloadGeneration.current)return;
    if(response.error)throw response.error;
    const nextRows=await attachReviewRevisions(db,'personal',(response.data||[]).filter(row=>row.work_type==='estimate').map(row=>({
     personal_id:row.id,revision:row.version,document:row.payload,updated_at:row.updated_at,archived_at:row.archived_at,promotion:row.promotion,
     estimates:{division:row.scope_context?.division||division,status:row.status},
     snapshot:null
    })),'personal_id');
    if(generation!==reloadGeneration.current)return;
    library.current=assemblies;setCatalogue(materials);setRows(nextRows);setHandoffs({});
    return;
   }
   if(archivedMode&&!libraryOnly){
    const response=await db.rpc('read_archived_estimate_directory',{p_division:division});
    if(generation!==reloadGeneration.current)return;
    if(response.error)throw response.error;
    const nextRows=await attachReviewRevisions(db,'official',response.data||[],'estimate_id');
    if(generation!==reloadGeneration.current)return;
    setRows(nextRows);setHandoffs({});return;
   }
   const materials=await loadCatalogue(db);
   const assemblies=await loadAssemblyLibrary(db,division);
   const response=libraryOnly?{data:[]}:await db.from('estimate_workbenches').select('estimate_id,revision,document,updated_at,estimates!estimate_workbenches_estimate_id_fkey!inner(updated_at,division,status,submitted_at,version_number,revision_of,revision_root_id,source_snapshot_id)').eq('estimates.division',division).order('updated_at',{ascending:false});
   if(response.error)throw response.error;
   const workbenches=response.data||[];
   let nextHandoffs={};
   if(workbenches.length){const links=await db.from('estimate_workflow_handoffs').select('id,estimate_id,job_id,change_order_id,destination,source_version,source_revision').in('estimate_id',workbenches.map(r=>r.estimate_id));if(links.error)throw links.error;nextHandoffs=Object.fromEntries((links.data||[]).map(h=>[h.estimate_id,h]));}
   let snapshotsByEstimate=new Map();
   if(workbenches.length){
    const snapshots=await db.from('estimate_snapshots').select('id,estimate_id,approved_at,approved_by,approval_note,title,customer_name,pricing_total,workbench_document').in('estimate_id',workbenches.map(row=>row.estimate_id)).order('approved_at',{ascending:false});
    if(snapshots.error)th