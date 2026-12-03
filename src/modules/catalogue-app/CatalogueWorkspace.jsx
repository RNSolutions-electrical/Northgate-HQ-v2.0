import React,{lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Link,useBlocker,useLocation} from 'react-router-dom';
import {useAuth,UserButton} from '@clerk/clerk-react';
import {usePermissions} from '../../hooks/usePermissions.js';
import {createSupabaseClient} from '../../services/supabaseClient.js';
import {getSupabaseAccessToken} from '../../services/clerkToken.js';
import {bindTokenToActor} from '../dwelling-load/sessionSafety.js';
import {loadCatalogue,catalogueMaterial} from '../estimates/workbench/catalogueService.js';
import {saveCatalogueVisibility} from '../estimates/workbench/catalogueVisibility.mjs';
import {canEditEstimatorMaterial,prepareEstimatorCatalogueEdit,prepareEstimatorCatalogueCreate,editableCatalogueDepartments,canArchiveEstimatorMaterial} from '../estimates/workbench/estimatorCatalogueEdit.mjs';
import EstimatorMaterialCatalogue from '../estimates/workbench/EstimatorMaterialCatalogue.jsx';
import EstimatorRibbon from '../estimates/workbench/EstimatorRibbon.jsx';
import RibbonGlyph from '../estimates/workbench/RibbonGlyph.jsx';
import {catalogueAppName,canOpenCatalogueApp,canOpenCatalogueAssemblyLibrary,catalogueAppView,catalogueAppViewUrl,catalogueManifestFor} from './catalogueApp.mjs';
import {WorkspaceLoading} from '../../components/ui/WorkspaceLoading.jsx';
import './catalogueWorkspace.css';

const WorkbenchRoute=lazy(()=>import('../estimates/workbench/WorkbenchRoute.jsx'));
const environment=import.meta.env.VITE_APP_ENV||'production';
const scope=catalogueManifestFor(environment).scope;
const hqRoot=scope.replace(/catalogue\/$/,'');
const CatalogAction=({action})=><button type="button" className="secondary-button" disabled={action.disabled} aria-pressed={action.pressed} onClick={action.onClick}><RibbonGlyph id={action.id}/>{action.label}</button>;

function CatalogueInstall(){
 const [help,setHelp]=useState(false),[installed,setInstalled]=useState(()=>window.matchMedia('(display-mode: standalone)').matches);
 const [pending,setPending]=useState(false);
 useEffect(()=>{
  function done(){window.__hqCatalogueInstallPrompt=null;setInstalled(true);}
  window.addEventListener('appinstalled',done);return()=>window.removeEventListener('appinstalled',done);
 },[]);
 if(installed)return null;
 return <div className="hq-catalogue-install"><button type="button" className="secondary-button" disabled={pending} onClick={async()=>{
  const prompt=window.__hqCatalogueInstallPrompt;
  if(!prompt){setHelp(v=>!v);return;}
  window.__hqCatalogueInstallPrompt=null;setPending(true);
  try{await prompt.prompt();}catch{setHelp(true);}finally{setPending(false);}
 }}><RibbonGlyph id="install"/>Install {catalogueAppName}</button>
 {help&&<p>In Edge or Chrome, open the browser’s app installation menu while on this libraries page. The app uses your HQ sign-in and requires internet.</p>}</div>;
}

export function CatalogueBody({permissions,actor,getToken}){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[view,setView]=useState('standard');
 const [editing,setEditing]=useState(false),[saving,setSaving]=useState(false);
 const blocker=useBlocker(({currentLocation,nextLocation})=>{
  if(currentLocation.pathname===nextLocation.pathname&&currentLocation.search===nextLocation.search)return false;
  if(saving)return true;
  return editing&&!window.confirm('Leave the catalogue form without saving?');
 });
 useEffect(()=>{if(blocker.state==='blocked')blocker.reset();},[blocker]);
 useEffect(()=>{if(!editing&&!saving)return;const warn=event=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[editing,saving]);
 const live=useRef(false),generation=useRef(0),saveRequest=useRef(null),working=useRef(false);
 async function authorizedClient(valid){
  if(!valid())throw Error('The catalogue session changed. Open the Catalogue again.');
  const token=await getSupabaseAccessToken(bindTokenToActor(getToken,actor,valid));
  if(!valid())throw Error('The catalogue session changed. Open the Catalogue again.');
  return createSupabaseClient(token);
 }
 async function refresh(){
  const request=++generation.current,valid=()=>live.current&&generation.current===request;
  setLoading(true);setError('');
  try {
   const next=await loadCatalogue(await authorizedClient(valid));
   if(valid())setRows(next);
  }catch(e){if(valid())setError(e?.message||'The catalogue could not be loaded. Try Refresh.');}
  finally{if(valid())setLoading(false);}
 }
 useEffect(()=>{live.current=true;void refresh();return()=>{live.current=false;generation.current++;};},[actor,getToken]);
 const canEdit=material=>canEditEstimatorMaterial(permissions,false,material,permissions.division);
 const departments=editableCatalogueDepartments(permissions);
 const canArchive=material=>canArchiveEstimatorMaterial(permissions,false,material,permissions.division);
 async function save(material,values,newId=null,department=null){
  if((material?!canEdit(material):!departments.includes(department)||!newId)||working.current)throw Error('This catalogue item cannot be edited right now.');
  working.current=true;setSaving(true);
  try{
   const db=await authorizedClient(()=>live.current);
   const input={p_item_id:material?.id||newId,p_division:material?.division||department||permissions.division,p_expected_updated_at:material?.updated_at??null,p_values:material?prepareEstimatorCatalogueEdit(material,values):prepareEstimatorCatalogueCreate(values)};
   const key=JSON.stringify(input);
   if(saveRequest.current?.key!==key)saveRequest.current={key,id:crypto.randomUUID()};
   const saveRpc=material?.updated_at===null?'update_existing_catalogue_material':'save_full_material_catalogue';
   const {data,error}=await db.rpc(saveRpc,{...input,p_request_id:saveRequest.current.id});
   if(error)throw error;
   if(!live.current)throw Error('The catalogue session changed. Open it again to see the current item.');
   const saved=catalogueMaterial(data.item);
   saveRequest.current=null;
   setRows(current=>[...current.filter(row=>row.id!==saved.id),saved]);
   return saved;
  }finally{working.current=false;if(live.current)setSaving(false);}
 }
 async function visibility(material,enabled,reason){
  if(!canArchive(material)||working.current)throw Error('Archive permission is required for this material.');
  working.current=true;setSaving(true);
  try{
   const db=await authorizedClient(()=>live.current);
   const saved=catalogueMaterial(await saveCatalogueVisibility(db,material,enabled,reason));
   if(!live.current)throw Error('The catalogue session changed. Open it again to see the current item.');
   setRows(current=>[...current.filter(row=>row.id!==saved.id),...(enabled?[saved]:[])]);return saved;
  }finally{working.current=false;if(live.current)setSaving(false);}
 }
 const catalogueManagement={departments,defaultDepartment:permissions.division,canArchive,onVisibility:visibility,onCreate:(id,department,values)=>save(null,values,id,department)};
 const actions=[
  {id:'refresh',label:'Refresh catalogue',disabled:loading||saving,onClick:refresh},
  {id:'standard-catalogue',label:'Standard Catalog',pressed:view==='standard',onClick:()=>setView('standard')},
  {id:'full-catalogue',label:'Full Catalog',pressed:view==='full',onClick:()=>setView('full')},
 ];
 return <>
  <EstimatorRibbon actorId={actor} actions={actions} tabs={[
   {id:'files',label:'Files',content:<div className="hq-catalogue-commands"><CatalogueInstall/><CatalogAction action={actions[0]}/><a href={hqRoot} target="_blank" rel="noopener noreferrer">Open full HQ</a></div>},
   {id:'catalog',label:'Catalog',content:<div className="hq-catalogue-commands">{actions.slice(1).map(action=><CatalogAction key={action.id} action={action}/>)}</div>},
  ]}/>
  {loading&&<p role="status">Loading catalogue…</p>}{error&&<p role="alert">{error}</p>}
  {(!loading||rows.length>0)&&(!error||rows.length>0)&&<EstimatorMaterialCatalogue embedded catalogue={rows}
   initialView={view} requestedView={view} onViewChange={setView} onDialogChange={setEditing} canEditMaterial={canEdit} catalogueManagement={catalogueManagement} onEditMaterial={permissions.canEditCatalog?save:undefined}/>}
 </>;
}

export default function CatalogueWorkspace(){
 const permissions=usePermissions(),{userId,getToken}=useAuth(),location=useLocation();
 if(permissions.isLoading)return <WorkspaceLoading centered label="Checking your catalogue access…"/>;
 if(permissions.error||!userId||!canOpenCatalogueApp(permissions))return <main className="hq-catalogue-workspace"><h1>{catalogueAppName}</h1><p role="alert">Your account does not have access to this catalogue.</p><a href={hqRoot}>Return to HQ</a></main>;
 const view=catalogueAppView(location.search),canUseAssemblies=canOpenCatalogueAssemblyLibrary(permissions);
 const materialsHref=catalogueAppViewUrl(location.search,'materials');
 const assembliesHref=catalogueAppViewUrl(location.search,'assemblies');
 const division=new URLSearchParams(location.search).get('division')||permissions.division||'';
 return <main className="hq-catalogue-workspace">
  <header className="hq-catalogue-header"><div><h1>{catalogueAppName}</h1><p>{environment==='staging'?'STAGING · Test catalogue only':'Northgate HQ · Shared estimating library'}</p></div><UserButton/></header>
  {canUseAssemblies&&<nav className="hq-catalogue-views" aria-label="Catalogue views">
   <Link to={materialsHref} aria-current={view==='materials'?'page':undefined}><RibbonGlyph id="catalog"/> Materials</Link>
   <Link to={assembliesHref} aria-current={view==='assemblies'?'page':undefined}><RibbonGlyph id="assemblies"/> Assembly Library</Link>
  </nav>}
  {view==='assemblies'?(canUseAssemblies
   ?<Suspense fallback={<WorkspaceLoading label="Opening Assembly Library…"/>}><WorkbenchRoute key={JSON.stringify([userId,division])} libraryOnly libraryExitPath={materialsHref} libraryExitLabel="Materials" /></Suspense>
   :<p role="alert">This account doesn’t have Assembly Library access. <Link to={materialsHref}>Return to materials</Link></p>)
   :<CatalogueBody key={userId} actor={userId} permissions={permissions} getToken={getToken}/>}
 </main>;
}
