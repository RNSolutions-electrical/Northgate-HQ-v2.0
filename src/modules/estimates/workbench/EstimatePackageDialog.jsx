import EstimatorRibbon,{workspaceFavoriteCommands} from './EstimatorRibbon.jsx';
import {useImperativeHandle} from 'react';
import {useUser} from '@clerk/clerk-react';
import EstimateDrawingCoverage from './EstimateDrawingCoverage.jsx';
import './drawingCoverage.css';
import {chooseCounterPackage,counterPending} from './electricalCounterHandoff.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {buildEstimatePackage,includeEstimateReports,inspectDrawing,MAX_BASIS_BYTES,MAX_BASIS_FILES} from './estimatePackage.mjs';
import {exportDraftProposalPdf,exportApprovedProposalPdf,exportInternalEstimateAuditPdf} from './proposalPdf.mjs';

const BUCKET='estimate-packages-private';
const dateStamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const errorText=error=>error?.message||'The package operation failed.';
function take(result){if(result.error)throw Error(errorText(result.error));return result.data;}
async function drawingParser(){
 const [pdfjs,worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.mjs?url')]);
 pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
 return pdfjs.getDocument;
}
function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export default function EstimatePackageDialog({assemblyTools,catalogue,catalogueEditing,workspaceActions,client,estimate,approved,defaultJob,canCreate,onClose,assertCurrent,onApplyQuantities,onCreateWorkItem,onCoverageSaved,estimateDirty,counterRequest,pageView=false,onCountPreview,workspaceRef,workspaceTools,resume,readPosition,reopenCoverage=false,onRememberPosition,selectedSharedItemId,selectedSharedItemToken,onSelectSharedItem,workspaceNavigation,modern=true}){
 const dialog=useRef(null),coverageActions=useRef(null),{user}=useUser();
 async function getGeneratedBy(db){
  if(!user?.id)throw Error('Sign in before generating a drawing PDF.');
  const name=value=>typeof value==='string'&&value.trim()&&!value.includes('@')&&value.trim()!==user.id?value.trim():null;
  const clerkName=name(user.fullName)||name([user.firstName,user.lastName].filter(Boolean).join(' '));
  if(clerkName)return clerkName;
  const connection=db||await client();
  const {data}=await connection.from('user_permissions').select('display_name').eq('clerk_user_id',user.id).maybeSingle();
  return name(data?.display_name)||name(user.username)||'HQ user ('+user.id.slice(-8)+')';
 }
 const [coverage,setCoverage]=useState(null),[coverageDirty,setCoverageDirty]=useState(false),[activePosition,setActivePosition]=useState(null);
 const triedRestore=useRef(false);
 const [drawings,setDrawings]=useState([]),[jobs,setJobs]=useState(null),[job,setJob]=useState(defaultJob||''),[docs,setDocs]=useState([]),[doc,setDoc]=useState('');
 const [status,setStatus]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[history,setHistory]=useState(null);
 const [counterPrompt,setCounterPrompt]=useState(false),[preferCount,setPreferCount]=useState(false),[historyError,setHistoryError]=useState('');
 const handledCounter=useRef(null);
 const estimateId=estimate.estimate_id,saveRevision=estimate.revision,version=estimate.estimates?.version_number||1;
 function openCoverage(entry,count,position=readPosition?.()||resume){
  setActivePosition(position?.packageId===entry.id?position:null);
  setPreferCount(count);setCoverage(entry);
 }
 useEffect(()=>{
  if(!reopenCoverage||!history||coverage||triedRestore.current||counterPending(counterRequest))return;
  triedRestore.current=true;
  const entry=history.find(candidate=>candidate.id===resume?.packageId&&candidate.files?.some(file=>file.sheets?.length));
  if(entry)openCoverage(entry,false,resume);
 },[reopenCoverage,history,coverage,counterRequest,resume]);
 useEffect(()=>{
  if(!counterPending(counterRequest)||coverage||handledCounter.current===counterRequest.id)return;
  if(!canCreate||approved){
   handledCounter.current=counterRequest.id;counterRequest.reply('fallback','This estimate’s drawings are read-only.');return;
  }
  if(busy){
   handledCounter.current=counterRequest.id;counterRequest.reply('fallback','Wait for the open package operation on Drawings, then try Count again.');return;
  }
  if(historyError&&history===null){
   handledCounter.current=counterRequest.id;counterRequest.reply('fallback','Could not load the saved packages. Check the Drawings page.');return;
  }
  if(history===null)return;
  handledCounter.current=counterRequest.id;
  const available=history.filter(entry=>entry.files?.some(file=>file.sheets?.length));
  const savedPosition=readPosition?.()||resume;
  const entry=available.find(candidate=>candidate.id===savedPosition?.packageId)||chooseCounterPackage(history);
  if(entry){
   openCoverage(entry,true,savedPosition);return;
  }
  const message=available.length?'Choose Open drawings on the package you want.':'No saved drawing package. Add and save a PDF in Estimate Packages first.';
  setCounterPrompt(available.length>0);setStatus(message);counterRequest.reply('selection',message);
 },[counterRequest,history,historyError,coverage,busy,canCreate,approved,resume]);

 const drawingsOnly=!includeEstimateReports(estimate.document,!!approved);
 const confirm=(row,i,field,value)=>setDrawings(ds=>ds.map((d,n)=>n!==row?d:{...d,sheets:d.sheets.map((s,j)=>j===i?{...s,[field]:value}:s)}));
 async function refresh(db){setHistory(take(await db.from('estimate_packages').select('id,estimate_version,save_revision,package_date,completed_at,files').eq('estimate_id',estimateId).order('completed_at',{ascending:false}).limit(30)));}
 useEffect(()=>{
  const node=dialog.current;if(node)node.showModal();
  client().then(refresh).catch(e=>{setHistoryError(errorText(e));setError(errorText(e));});
  return()=>{if(node?.open)node.close();};
 },[]);
 useEffect(()=>{
  setDocs([]);setDoc('');
  if(!job||!jobs)return;
  let valid=true;
  client().then(db=>db.from('documents').select('id,storage_path,file_name,file_size_bytes,mime_type').eq('owner_type','job').eq('owner_id',job).is('archived_at',null).or('mime_type.eq.application/pdf,file_name.ilike.%.pdf').order('created_at',{ascending:false}).limit(250)).then(r=>{if(valid)setDocs(take(r));}).catch(e=>{if(valid)setError(errorText(e));});
  return()=>{valid=false;};
 },[job,jobs]);
 async function operation(label,fn){
  setBusy(true);setStatus(label);setError('');
  try{await fn();}catch(e){setStatus('');setError(errorText(e));}finally{setBusy(false);}
 }
 async function chooseJobs(){await operation('Loading available jobs…',async()=>{
  const db=await client(),all=[];
  for(let offset=0;offset<2500;offset+=250){
   const batch=take(await db.from('jobs').select('id,name,job_number').is('archived_at',null).order('name').order('id').range(offset,offset+249));
   all.push(...batch);if(batch.length<250)break;
  }
  setJobs(all);setStatus('');
 });}
 async function addFiles(list,sourceDocumentId){
  if(!list.length)return;
  if(drawings.length+list.length>MAX_BASIS_FILES||drawings.reduce((a,v)=>a+v.bytes.length,0)+list.reduce((n,v)=>n+v.size,0)>MAX_BASIS_BYTES)throw Error('Use at most eight PDFs and 15 MiB total.');
  const parse=await drawingParser().catch(()=>undefined),added=[];
  for(const file of list)added.push({...await inspectDrawing(file,parse),sourceDocumentId});
  if([...drawings,...added].reduce((n,d)=>n+d.sheets.length,0)>200)throw Error('Use at most 200 drawing pages per package.');
  setDrawings(rows=>[...rows,...added]);
  setStatus('Drawings ready. Review sheet labels before creating the package.');
 }
 async function addExisting(){
  await operation('Copying existing drawing…',async()=>{
   const db=await client(),selected=docs.find(d=>d.id===doc);
   if(!selected)throw Error('Choose a drawing.');
   const source=take(await db.from('documents').select('id,storage_path,file_name,file_size_bytes').eq('id',selected.id).eq('owner_type','job').eq('owner_id',job).is('archived_at',null).single());
   if(source.file_size_bytes>MAX_BASIS_BYTES)throw Error('The selected file exceeds 15 MiB.');
   const bytes=take(await db.storage.from('northgate-files').download(source.storage_path));
   await addFiles([new File([bytes],source.file_name,{type:'application/pdf'})],source.id);
  });
 }
 async function create(){
  await operation(drawingsOnly?'Preparing drawings for takeoff…':'Building stamped drawings and PDFs…',async()=>{
   assertCurrent();
   const source=approved||estimate.document;
   const [proposal,breakdown]=drawingsOnly?[]:await Promise.all([approved?exportApprovedProposalPdf(approved):exportDraftProposalPdf(source),exportInternalEstimateAuditPdf(source,{approved:!!approved,costs:true,notes:true})]);
   const db=await client(),generatedBy=await getGeneratedBy(db),date=dateStamp(),id=crypto.randomUUID();
   const result=await buildEstimatePackage({drawings,date,generatedBy,estimateId,version,saveRevision,proposal,breakdown});
   if(result.internal.size>41943040||result.customer.size>41943040)throw Error('The generated package exceeds the 40 MiB storage limit.');
   assertCurrent();
   const bucket=db.storage.from(BUCKET),path=estimateId+'/'+id+'/';
   take(await db.from('estimate_packages').insert({id,estimate_id:estimateId,estimate_version:version,save_revision:saveRevision,package_date:date,estimate_status:approved?'approved':'draft',files:result.manifest}));
   setStatus('Saving the two private ZIP archives…');
   for(const kind of ['internal','customer'])take(await bucket.upload(path+kind+'.zip',result[kind],{contentType:'application/zip',upsert:false}));
   assertCurrent();
   take(await db.rpc('finalize_estimate_package',{p_id:id}));
   setDrawings([]);setStatus(drawingsOnly?'Drawings saved. Open drawings below to start counting.':'Package saved. Choose which ZIP to download below.');
   try{await refresh(db);}catch{setStatus('Package saved. Reopen the packages view to refresh package history.');}
  });
 }
 async function download(entry,kind){
  await operation('Preparing ZIP download…',async()=>{
   const db=await client(),file=take(await db.storage.from(BUCKET).download(estimateId+'/'+entry.id+'/'+kind+'.zip'));
   downloadBlob(file,'Estimate-v'+entry.estimate_version+'-save-'+entry.save_revision+'-'+entry.package_date+'-'+(entry.files[0]?.drawingsOnly&&kind==='customer'?'stamped-drawings':kind)+'.zip');
   setStatus('');
  });
 }
 useImperativeHandle(workspaceRef,()=>({
  refreshBlocker(){
   if(busy)return 'Wait for the package operation to finish.';
   if(drawings.length)return 'Save the uploaded drawings for takeoff or remove them first.';
   return coverageActions.current?.refreshBlocker?.()||'';
  },
  beforeRefresh(){coverageActions.current?.beforeRefresh?.();},
  async saveWorkspace(){
   if(busy)throw Error('Wait for the package operation to finish.');
   if(drawings.length)throw Error('Use Save drawings for takeoff to save the uploaded PDFs.');
   return coverageActions.current?coverageActions.current.saveWorkspace():'No open drawing marks to save.';
  }
 }));
 function close(){
  if(busy||pageView)return;
  const blocker=coverageActions.current?.refreshBlocker();
  if(blocker?.startsWith('Wait'))return;
  if(!(coverageDirty||blocker)||window.confirm('Close without saving drawing marks or finishing the current action?')){onRememberPosition?.(null);onClose();}
 }
 const Container=pageView?'div':'dialog',LibraryContent=pageView?'div':React.Fragment;
 const dialogProps=pageView?{}:{ref:dialog,'aria-labelledby':'estimate-package-title',onCancel:e=>{e.preventDefault();close();},style:{maxWidth:coverage?1350:760,width:'calc(100% - 32px)',maxHeight:'90vh'}};
 return <Container {...dialogProps} className={pageView?(coverage?'drawings-sheet-page':'drawings-library-page'):(coverage?'estimate-coverage-dialog':'')}>
  {coverage?<EstimateDrawingCoverage pageView={pageView} modern={modern} workspaceNavigation={workspaceNavigation} catalogue={catalogue} catalogueEditing={catalogueEditing} workspaceActions={workspaceActions} assemblyTools={assemblyTools} actorId={user?.id} key={coverage.id} getGeneratedBy={getGeneratedBy} client={client} entry={coverage} estimate={approved?.workbench_document?{...estimate,document:approved.workbench_document}:estimate} readOnly={!canCreate||!!approved} onBack={()=>{if(counterRequest)handledCounter.current=counterRequest.id;onRememberPosition?.(null);setCoverage(null);setPreferCount(false);}} onClose={close} onDirty={setCoverageDirty} onApplyQuantities={onApplyQuantities} onCreateWorkItem={onCreateWorkItem} estimateDirty={estimateDirty} onSaved={onCoverageSaved} preferCount={preferCount} onCountPreview={onCountPreview} workspaceRef={coverageActions} workspaceTools={workspaceTools} selectedSharedItemId={selectedSharedItemId} selectedSharedItemToken={selectedSharedItemToken} onSelectSharedItem={onSelectSharedItem} resume={activePosition} onRememberPosition={onRememberPosition} counterRequest={handledCounter.current===counterRequest?.id&&!preferCount&&!counterRequest?.workItemId?null:counterRequest}/>:<>
  {!pageView&&<h2 id="estimate-package-title">{modern?'Drawings':'Estimate packages'}</h2>}
  {modern?<EstimatorRibbon workspaceNavigation={workspaceNavigation} actorId={user?.id} catalogue={catalogue} {...catalogueEditing}
   tabs={[{id:'files',label:'Files',content:workspaceTools}]} actions={workspaceFavoriteCommands(workspaceActions,'Counter')}/>
   :<>{workspaceNavigation&&<div className="estimator-workspace-navigation">{workspaceNavigation}</div>}{workspaceTools}</>}
  <LibraryContent {...(pageView?{className:'drawings-library-content'}:{})}>
  <p>Version {version} · Saved draft state {saveRevision}. The drawing basis and PDFs are frozen when a package is created.</p>
  {canCreate&&<fieldset disabled={busy}>
   <legend>Add drawings</legend>
   <label>Upload PDF drawings <input type="file" accept="application/pdf,.pdf" multiple onChange={e=>{const files=[...e.target.files];e.target.value='';if(files.length)void operation('Reading PDF drawings…',()=>addFiles(files));}}/></label>
   {!jobs?<button type="button" onClick={chooseJobs}>Choose from job documents</button>:<>
    <label>Job <select value={job} onChange={e=>setJob(e.target.value)}><option value="">Select an accessible job</option>{jobs.map(j=><option key={j.id} value={j.id}>{[j.job_number,j.name].filter(Boolean).join(' · ')}</option>)}</select></label>
    <label>Job PDF <select value={doc} onChange={e=>setDoc(e.target.value)}><option value="">Select an accessible PDF</option>{docs.map(d=><option key={d.id} value={d.id}>{d.file_name}</option>)}</select></label>
    <button type="button" onClick={addExisting} disabled={!doc}>Copy drawing into package</button>
   </>}
   {drawings.length>0&&<p>Review or edit detected labels. Leave unknown fields blank. Stamps show who generated the package and when. They go in clear title-block space where available, or below the title block. Original PDFs stay unchanged.</p>}
   {drawings.map((d,k)=><details key={k}>
    <summary>{d.name} · {d.sheets.length} {d.sheets.length===1?'page':'pages'}</summary>
    <button type="button" onClick={()=>setDrawings(r=>r.filter((_,i)=>i!==k))}>Remove drawing</button>
    {d.sheets.map((s,i)=><div key={i}>
     <strong>Page {i+1} of {d.sheets.length} </strong>
     <label>Sheet number <input maxLength={32} value={s.number} onChange={e=>confirm(k,i,'number',e.target.value)}/></label>
     <label>Sheet title <input maxLength={120} value={s.title} onChange={e=>confirm(k,i,'title',e.target.value)}/></label>
    </div>)}
   </details>)}
   {drawingsOnly&&<p>Save drawings to start takeoff. Proposal and audit PDFs are added only once work is included and incomplete pricing drafts are resolved.</p>}
   <button type="button" className="primary-button" onClick={create} disabled={!drawings.length}>{drawingsOnly?'Save drawings for takeoff':'Create and save package'}</button>
  </fieldset>}
  {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
  <h3>Saved packages</h3>
  <p>Customer estimate packages contain only the proposal and stamped drawings. Drawings-only packages have no proposal or audit. Check drawings for internal markups before sharing.</p>
  {history?.length?history.map(entry=><div key={entry.id}>
   <p>{entry.files[0]?.drawingsOnly?'Drawings only · ':''}{new Date(entry.completed_at).toLocaleString()} · Version {entry.estimate_version} · Saved state {entry.save_revision} · {entry.files.length} drawing {entry.files.length===1?'file':'files'}</p>
   <button type="button" disabled={busy} onClick={()=>download(entry,'customer')}>{entry.files[0]?.drawingsOnly?'Download stamped drawings ZIP':'Download customer ZIP'}</button>
   <button type="button" disabled={busy} onClick={()=>download(entry,'internal')}>Download internal ZIP</button>
   <button type="button" disabled={busy} onClick={()=>{openCoverage(entry,counterPrompt);setCounterPrompt(false);setStatus('');}}>Open drawings</button>
  </div>):!history&&pageView?<p role="status">{historyError?'Saved packages unavailable.':'Loading saved packages…'}</p>:<p>No saved packages for this estimate version.</p>}
  </LibraryContent>
  </>}
  {!pageView&&!coverage&&<p><button type="button" className="secondary-button" onClick={close} disabled={busy}>Close</button></p>}
 </Container>;
}
