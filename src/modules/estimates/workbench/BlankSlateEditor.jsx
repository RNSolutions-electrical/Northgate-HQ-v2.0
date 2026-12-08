import GuidedEstimate from './GuidedEstimate.jsx';
import {startGuidedEstimate,changeGuidedEstimate} from './guidedEstimate.mjs';
import {mergeSharedDrafts,rebaseOpenDraftMaterials} from './sharedWorkItems.mjs';
import WorkItemDisplay from './WorkItemDisplay.jsx';
import {editWorkItemDisplay} from './workItemDisplay.mjs';
import ResourceRunPicker from './ResourceRunPicker.jsx';
import {attachResourceRun} from './resourceRunQuantity.mjs';
import {explainLaborCalculation} from './laborCalculation.mjs';
import {isLinearWorkItem} from './drawingCoverage.mjs';
import {missingWorkValues,resourceReadiness,setResourceNotApplicable,requireDraftPricingComplete,unfinishedPricingDrafts} from './workDraftReadiness.mjs';
import CataloguePriceReview from './CataloguePriceReview.jsx';
import {cataloguePriceUpdates,reviewCataloguePrices,linkedPricingIds} from './cataloguePriceReview.mjs';
import {BufferedWorkInput} from './BufferedWorkInput.jsx';
import {createWorkEditBuffer} from './workEditBuffer.mjs';
import {DefaultRecipeReview,DefaultRecipePicker} from './DefaultRecipeLibrary.jsx';
import {saveWorkToEstimate} from './blankWorkSave.mjs';
import {PriceAdjustment} from './PriceAdjustment.jsx';
import CatalogueLineEditor from './CatalogueLineEditor.jsx';
import CatalogueLineCreate from './CatalogueLineCreate.jsx';
import {linkCataloguePreservingEstimate} from './catalogueLineCreate.mjs';
import {beginWorkEdit,includeWorkEdit,removeWorkItem,replaceNewWorkDraft} from './blankWorkEditing.mjs';
import {withDraftIdentity} from './draftIdentity.mjs';
import React,{useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react';
import {catalogue,id,money} from './model.mjs';
import {blankWorkItem,selectCatalogueResource,blankItemPricing,blankSumPricing,blankEstimateSummary,readBlankInventory,importPrototype,requireBlankAccounting,hasResourceAdjustments,BLANK_SLATE_BLOCKER} from './blankSlate.mjs';
import {MaterialPicker} from './MaterialPicker.jsx';
import {ProposalBuilder} from './ProposalBuilder.jsx';
import {proposalFields,suggestedScope} from './proposal.mjs';
import {FinalizationChecklist} from './FinalizationChecklist.jsx';
import {checklistDefinitions,checklistIssues} from './finalizationChecklist.mjs';
import {EstimateHandoff} from './EstimateHandoff.jsx';
import {exportDraftProposalPdf,exportApprovedProposalPdf,exportInternalEstimateReviewPdf,exportInternalEstimateAuditPdf} from './proposalPdf.mjs';
import EstimateExportDialog from './EstimateExportDialog.jsx';
import {downloadFile} from './exports.mjs';
import {supplierRfqRows,supplierRfqCsv,supplierRfqPdf,prepareSupplierRfqRows} from './supplierRfq.mjs';
import PdfPreviewOverlay from '../../../components/ui/PdfPreviewOverlay.jsx';
import logoUrl from './northgate-group-logo.jpg';
import EstimateSummary from './EstimateSummary.jsx';
const flaggedWork=item=>item.internalReview===true||(item.lines||[]).some(line=>line.internalReview===true);
function PricingBadges({issues}){return issues.length?<span className="work-price-badges">{[...new Map(issues.map(issue=>[issue.label,issue])).values()].map(issue=><strong key={issue.label} data-tone={issue.kind} data-field={issue.key}>{issue.label}</strong>)}</span>:null;}
function Discount({label,value,onChange}){return <div className="blank-discount"><label>{label}<select aria-label={label+' type'} value={value?.type||'percent'} onChange={e=>onChange({type:e.target.value,value:value?.value??0})}><option value="percent">Percent</option><option value="amount">Amount</option></select></label><label>Discount value<input aria-label={label+' value'} type="number" min="0" step="any" max={value?.type==='amount'?undefined:100} value={value?.value??0} onChange={e=>onChange({type:value?.type||'percent',value:e.target.value})}/></label></div>;}
function LaborCalculationInfo({line,item}){
 const details=explainLaborCalculation(line,item);
 return <details style={{margin:'.3rem 0'}}>
  <summary aria-label={'Labor calculation: '+(line.name||'Unnamed resource')} title={details.join(' ')} style={{cursor:'pointer',listStyle:'none',fontSize:'1rem',width:'fit-content',padding:'0 .35rem'}}>ⓘ</summary>
  <div style={{fontSize:'.8rem',lineHeight:1.45,overflowWrap:'anywhere'}}>
   {details.map(detail=><div key={detail}>{detail}</div>)}
  </div>
 </details>;
}

function LinearQuantityPicker({drawingCounts,item,items,locked,onApply}){
 const [source,setSource]=useState('');
 const total=drawingCounts?.lengths?.[item.id]||0,runs=drawingCounts?.runs||[];
 const run=runs.find(r=>r.id===source);
 const feet=source==='total'?total:run?.feet||0;
 const itemNames=new Map(items.map(row=>[row.id,row.name]));
 return <div>
  <p>Item total: {total||'—'} LF</p>
  {runs.length>0?<><label>Length to apply <select value={source==='total'&&total?'total':run?.id||''} disabled={locked} onChange={event=>setSource(event.target.value)}>
   <option value="">Choose a run</option>
   {total>0&&<option value="total">All runs for this work item · {total} LF</option>}
   {runs.map(r=><option key={r.id} value={r.id}>R{r.number} · {r.feet} LF · {itemNames.get(r.item)||'Other work item'} · {r.location}</option>)}
  </select></label>
  <small>From the latest marked package ({drawingCounts.package.package_date}). Applying a length fills the carried quantity; it does not move the drawing mark.</small>
  <button type="button" disabled={locked||!feet} onClick={()=>onApply(feet)}>{run?'Apply R'+run.number:source==='total'?'Apply item total':'Apply selected length'}</button></>:<small>Save a measured run in Drawing Coverage to apply it here.</small>}
 </div>;
}

export default function BlankSlateEditor({initialDocument,onSave,onDirty=()=>{},onExit,accountingClient,handoffClient,onHandoff,onOpenHandoff,existingHandoff,approvedSnapshot,checklistConfig,onReloadChecklist,guidedEnabled=false,loadGuidedReviewEvents,guidedReviewRequestId,readOnly=false,canEditCatalog=false,onCatalogueMaterial,recipeClient,recipeDivision,onLoadPricingMaterials,drawingCounts,drawingEditorRef,estimateRevision,onOpenPackages,syncSharedWork=false,workspaceTools,estimateLabel,selectedSharedItemId,selectedSharedItemToken,onSelectSharedItem}){
 const [data,setData]=useState(()=>structuredClone(initialDocument)),[tab,setTab]=useState('Estimate'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState(null),[stock,setStock]=useState(null),[stockError,setStockError]=useState(''),[accounting,setAccounting]=useState(false),[handoff,setHandoff]=useState(false),[editing,setEditingState]=useState(null),[workTab,setWorkTab]=useState('Materials');
 const [reviewOnly,setReviewOnly]=useState(false),[workSaved,setWorkSaved]=useState(''),[sharedConflict,setSharedConflict]=useState(false);
 const [linkedWorkId,setLinkedWorkId]=useState('');
 const lastLinkedSelection=useRef(null);
 const [pricingReview,setPricingReview]=useState(false),[pricingMaterials,setPricingMaterials]=useState([]);
 useEffect(()=>{let alive=true;const ids=linkedPricingIds(initialDocument);if(ids.length&&onLoadPricingMaterials)onLoadPricingMaterials(ids).then(rows=>{if(alive)setPricingMaterials(rows);}).catch(()=>{});return()=>{alive=false;};},[]);
 const [recipeDialog,setRecipeDialog]=useState(null),[replaceSource,setReplaceSource]=useState(''),[recipeDraft,setRecipeDraft]=useState(null),[replacedDraft,setReplacedDraft]=useState(''),[exportDialog,setExportDialog]=useState(false);
 const [catalogueEdit,setCatalogueEdit]=useState(null);
 const [catalogueCreate,setCatalogueCreate]=useState(null);
 const catalogueSaved=useRef(new Map());
 const workBuffer=useRef(null);if(!workBuffer.current)workBuffer.current=createWorkEditBuffer();
 function setEditing(next){workBuffer.current.reset(next);setEditingState(next);}
 function openWork(next){if(drawingItemNames.has(next.item.id))selectLinkedWork(next.item.id);setWorkSaved('');setReplaceSource('');setReplacedDraft('');setEditing(next);setWorkTab('Materials');setError('');}
 function stageWork(key,apply){if(!locked)workBuffer.current.stage(key,apply);}
 function flushWork(){if(locked)return;const next=workBuffer.current.resolve();if(next)setEditing(next);}
 function stageLine(lid,key,value){stageWork(`line:${lid}:${key}`,i=>{const l=i.lines.find(l=>l.id===lid);if(!l)return;l[key]=value;delete l[key+'NotApplicable'];if(key==='price'){l.priceOverride=true;l.overrideSource='estimate_only';}if(key==='hours')l.laborOverride=true;});}

 const editorRevision=useRef(estimateRevision);
 const baseline=useRef(null),saving=useRef(false),fileInput=useRef(),workDialog=useRef();
 useEffect(()=>{if(editing&&workDialog.current&&!workDialog.current.open)workDialog.current.showModal();},[!!editing]);
 if(baseline.current===null)baseline.current=JSON.stringify(initialDocument);
 const serialized=useMemo(()=>JSON.stringify(data),[data]);
 const locked=busy||readOnly||!!data.approvedAt,items=useMemo(()=>data.entries.flatMap(e=>e.items),[data.entries]),definitions=useMemo(()=>checklistDefinitions(data,checklistConfig,{locked:!!data.approvedAt}),[data,checklistConfig]);
 const drawingItemNames=useMemo(()=>new Map([...items,...(data.blankWorkDrafts||[]).filter(d=>d.isNew).map(d=>d.item)].map(i=>[i.id,i.name])),[items,data.blankWorkDrafts]);
 function selectLinkedWork(id){if(!onSelectSharedItem)return;setLinkedWorkId(id);onSelectSharedItem(id);}
 useEffect(()=>{
  if(!selectedSharedItemId||!selectedSharedItemToken||lastLinkedSelection.current===selectedSharedItemToken)return;
  if(editing||busy||recipeDialog||catalogueEdit||catalogueCreate||!drawingItemNames.has(selectedSharedItemId))return;
  lastLinkedSelection.current=selectedSharedItemToken;setLinkedWorkId(selectedSharedItemId);
 },[selectedSharedItemId,selectedSharedItemToken,editing,busy,recipeDialog,catalogueEdit,catalogueCreate,drawingItemNames]);
 const selectWorkButton=(id,name)=>onSelectSharedItem&&name?.trim()&&<button type="button" aria-pressed={linkedWorkId===id} aria-label={'Select '+name+' across estimator windows'} onClick={()=>selectLinkedWork(id)}>{linkedWorkId===id?'Selected':'Select'}</button>;

 const priceUpdates=useMemo(()=>cataloguePriceUpdates(data,pricingMaterials),[data,pricingMaterials]);
 function choosePrices(choices){if(locked||editing)throw Error('Finish editing the work item before reviewing prices.');setData(reviewCataloguePrices(data,pricingMaterials,choices));}
 useEffect(()=>{onDirty(!!editing||serialized!==baseline.current);},[data,editing,onDirty]);
 useEffect(()=>{
  if(!syncSharedWork||saving.current||estimateRevision<=editorRevision.current)return;
  const clean=!editing&&serialized===baseline.current;
  const prior=JSON.parse(baseline.current);
  let merged=clean?initialDocument:mergeSharedDrafts(prior,data,initialDocument,editing?.item?.id),openEdit;
  if(!merged&&editing&&!recipeDialog&&!catalogueEdit&&!catalogueCreate){
   openEdit=rebaseOpenDraftMaterials(prior,initialDocument,workBuffer.current.resolve());
   if(openEdit)merged=mergeSharedDrafts(prior,data,initialDocument);
  }
  if(!merged){setSharedConflict(true);return;}
  editorRevision.current=estimateRevision;
  baseline.current=JSON.stringify(initialDocument);
  if(openEdit)setEditing(openEdit);
  setData(merged);setSharedConflict(false);
 },[syncSharedWork,estimateRevision,initialDocument,editing,serialized,busy]);

 useEffect(()=>{let active=true;requireBlankAccounting(data,handoffClient).then(()=>{if(active)setAccounting(true);}).catch(()=>{if(active)setAccounting(false);});return()=>{active=false;};},[handoffClient]);
 function update(fn){if(locked)return;setData(old=>{const d=structuredClone(old);fn(d);return d;});setError('');}
 function changeItem(eid,iid,fn){if(locked)return;if(editing){const next=workBuffer.current.resolve();fn(next.item);setEditing(next);setError('');}else update(d=>fn(d.entries.find(e=>e.id===eid).items.find(i=>i.id===iid)));}
 function changeLine(eid,iid,lid,fn){changeItem(eid,iid,i=>fn(i.lines.find(l=>l.id===lid)));}
 const {total,pricingError}=useMemo(()=>{try{return {total:blankEstimateSummary(items,data),pricingError:''};}catch(e){return {pricingError:e.message};}},[items,data]);
 const itemPrices=useMemo(()=>new Map(items.map(item=>{try{return [item.id,money(blankItemPricing(item,data).price)];}catch{return [item.id,'Check pricing'];}})),[items,data]);
 async function saveThroughEditor(...args){
  const result=await (syncSharedWork?onSave(args[0],args[1],args[2],editorRevision.current):onSave(...args));
  if(result?.revision!=null)editorRevision.current=result.revision;
  return result;
 }
 async function persistDraft(transform){
  if(locked||saving.current)throw Error('The estimate is locked or another save is in progress.');
  saving.current=true;setBusy(true);setError('');
  try{
   const draft=withDraftIdentity(transform?transform(data):data),draftItems=draft.entries.flatMap(e=>e.items);
   blankSumPricing(draftItems,draft);
   if(hasResourceAdjustments(draft)||draftItems.some(i=>(i.blankQuotes||[]).some(q=>q.mode!=='reference')))await requireBlankAccounting(draft,accountingClient||handoffClient);
   const result=await saveThroughEditor(draft,[]),next=result?.document||draft;
   baseline.current=JSON.stringify(next);setData(next);onDirty(false);
  }finally{saving.current=false;setBusy(false);}
 }
 async function save(){
  if(locked||saving.current)return false;
  try{await persistDraft();return true;}catch(e){setError(e.message||'Save failed. Your input is retained.');return false;}
 }
 useImperativeHandle(drawingEditorRef,()=>({
  refreshBlocker(){
   if(busy||saving.current)return 'Wait for the current estimate operation.';
   if(editing||serialized!==baseline.current||recipeDialog||catalogueEdit||catalogueCreate||handoff||exportDialog||pricingReview)return 'Save your estimate or close the active editor first.';
   return '';
  },
  async saveWorkspace(){
   if(busy||saving.current||recipeDialog||catalogueEdit||catalogueCreate||handoff)throw Error('Finish the active estimate operation first.');
   if(readOnly||data.approvedAt)return 'Read-only. Nothing to save.';
   if(editing){
    if(!await persistWork(true))throw Error('Work draft was not saved. Check the work editor.');
    return 'Work item saved as a draft; not included in pricing.';
   }
   if(serialized===baseline.current)return 'Already saved.';
   await persistDraft();return 'Draft saved.';
  },
  openNewWork(){if(!locked&&!editing)addWork();},
  async saveChange(transform,allowDirtySave,expectedRevision){
   if(editorRevision.current!==expectedRevision)throw Error('The saved estimate changed since this editor opened. Keep any unsaved work, then reopen the estimate before trying again.');
   if(editing)throw Error('Finish or keep the open work item in the estimate before making this drawing change. Your edits are still there.');
   if(serialized!==baseline.current&&!allowDirtySave)throw Error('The estimate has unsaved changes. Use the Save estimate action to keep them and continue.');
   await persistDraft(transform);
  }
 }));
 const [supplierDetails,setSupplierDetails]=useState(()=>new Map());
 function getSupplierRows(){
  if(data.approvedAt&&!approvedSnapshot?.workbench_document)throw Error('The approved Workbench snapshot is unavailable. Reopen the estimate and try again.');
  return supplierRfqRows(approvedSnapshot?.workbench_document||data,catalogue);
 }
 function setSupplierDetail(key,patch){setSupplierDetails(previous=>new Map(previous).set(key,{...previous.get(key),...patch}));}
 function openExport(options){if(options?.totalOnly)return exportProposal({totalOnly:true});setExportDialog(true);}
 async function exportProposal({totalOnly=false,internal=false,audit=false,rfqFormat,depth,sections,entryKeys,costs,notes}={}){
  setExportDialog(false);setBusy(true);setError('');
  try{
   if(rfqFormat){
    const rows=prepareSupplierRfqRows(getSupplierRows(),supplierDetails);
    if(rfqFormat==='csv')downloadFile(supplierRfqCsv(rows),'text/csv;charset=utf-8','northgate-supplier-material-request.csv');
    else setPreview({bytes:await supplierRfqPdf(rows),filename:'northgate-supplier-material-request.pdf',title:'Supplier material pricing request'});
   }else if(audit||internal){
    if(data.approvedAt&&!approvedSnapshot)throw new Error('The approved Workbench snapshot is unavailable. Reopen the estimate and try again.');
    const source=approvedSnapshot||data,approved=!!approvedSnapshot;
    const guidedEvents=data.guidedEstimate&&loadGuidedReviewEvents?await loadGuidedReviewEvents():[];
    const guidedRequestId=approvedSnapshot?.guided_review_request_id||guidedReviewRequestId;
    const bytes=audit?await exportInternalEstimateAuditPdf(source,{approved,costs,notes,guidedEvents,guidedRequestId}):await exportInternalEstimateReviewPdf(source,{approved,depth,sections,entryKeys,guidedEvents,guidedRequestId});
    setPreview({bytes,filename:audit?'northgate-full-estimate-audit.pdf':'northgate-internal-estimate-review.pdf',title:audit?'Northgate full estimate audit':'Northgate internal estimate review'});
   }else{
    blankSumPricing(items,data);if(!items.length)throw new Error('Add work before exporting.');
    const bytes=approvedSnapshot?await exportApprovedProposalPdf(approvedSnapshot,{totalOnly}):await exportDraftProposalPdf(data);
    setPreview({bytes,filename:`northgate-blank-slate-${approvedSnapshot?'approved':'draft'}-proposal.pdf`,title:'Northgate proposal preview'});
   }
  }catch(e){setError(e.message||'Could not export the PDF.');}finally{setBusy(false);}
 }
 async function prepareHandoff(){if(existingHandoff){onOpenHandoff(existingHandoff);return;}try{requireDraftPricingComplete(data);await requireBlankAccounting(data,handoffClient);if(!items.length||items.some(i=>!i.name.trim()||(!i.lines.length&&!(i.blankQuotes||[]).some(q=>q.mode!=='reference'))))throw new Error('Add named work items and priced resources before creating a destination.');if(!data.approvedAt&&checklistIssues(data,definitions).length){setTab('Finalization checklist');throw new Error('Complete the finalization checklist before creating a destination.');}if(!data.approvedAt&&serialized!==baseline.current&&!await save())return;setHandoff(true);}catch(e){setError(e.message);}}
 async function loadStock(){setStockError('');try{if(!handoffClient)throw new Error('Inventory is unavailable for this estimate context.');setStock(await readBlankInventory(await handoffClient()));}catch(e){setStockError(e.message);}}
 async function importBackup(event){const file=event.target.files[0];event.target.value='';if(!file||locked)return;try{if(file.size>5e6)throw new Error('Backup exceeds 5 MB.');const next=importPrototype(JSON.parse(await file.text()));if(data.entries.length)throw new Error('Import into a new empty estimate to preserve this estimate.');update(d=>Object.assign(d,next));}catch(e){setError(e.message);}}
 function addWork(){openWork(beginWorkEdit(null,null,data,id()));}
 function editWork(entry,item){const draft=(data.blankWorkDrafts||[]).find(d=>d.item.id===item.id);openWork(draft?structuredClone(draft):beginWorkEdit(entry,item,data));}
 const replaceableDrafts=(data.blankWorkDrafts||[]).filter(d=>d.isNew===true);
 function linkReplacement(draft,replacement,openDraft){
  if(locked||!draft)throw Error('Choose an available draft to replace.');
  const next=replaceNewWorkDraft(data,draft.item.id,replacement,openDraft);
  const source=openDraft?.item||draft.item;
  const hasResources=source.lines.length||(source.blankQuotes||[]).length;
  if(hasResources&&!window.confirm('Replace the draft’s current materials, labor and quotes? Its drawing marks and work-item notes will stay. Nothing is replaced until you save.'))return false;
  const unitChanged=isLinearWorkItem(source)!==isLinearWorkItem(next.item);
  openWork(next);
  setReplacedDraft(unitChanged?'Draft linked. Units differ, so the replacement’s carried quantity was kept. Drawing marks stayed linked. Review the quantity before saving.':'Draft linked. Drawing marks and the draft’s carried quantity were kept. Review the replacement before saving.');
  return true;
 }
 function linkFromWork(){
  try{linkReplacement(replaceableDrafts.find(d=>d.item.id===replaceSource),workBuffer.current.resolve());}
  catch(e){setError(e.message);}
 }
 function cancelWork(){if(locked||saving.current)return;if(window.confirm('Discard changes to this work item? The included estimate stays unchanged.')){setEditing(null);setError('');}}
 function includeWork(){try{setData(includeWorkEdit(data,workBuffer.current.resolve()));setEditing(null);setError('');}catch(e){setError(e.message);}}
 async function persistWork(keepDraft=false){if(locked||saving.current||!editing)return;saving.current=true;setBusy(true);setError('');try{const edit=workBuffer.current.resolve();const next=await saveWorkToEstimate(data,edit,saveThroughEditor,accountingClient||handoffClient,{keepDraft});setWorkSaved(keepDraft||missingWorkValues(edit.item).length?'Work draft saved in HQ. It does not change included pricing.':'Work item saved to the estimate.');baseline.current=JSON.stringify(next);setData(next);setEditing(null);onDirty(false);if(edit.item.name?.trim()&&linkedWorkId!==edit.item.id)selectLinkedWork(edit.item.id);return true;}catch(e){setError(e.message||'Save failed. Your work item is still open and the included estimate is unchanged.');return false;}finally{saving.current=false;setBusy(false);}}
 function exitEditor(){if(saving.current)return;if(editing&&!window.confirm('Leave without including this work item? Its changes will be discarded.'))return;onExit();}
 function addQuote(entry,item){changeItem(entry.id,item.id,i=>{i.blankQuotes=[...(i.blankQuotes||[]),{id:id(),name:'',cost:'',markup:i.materialMarkupOverride??data.materialMarkup??0,mode:'reference'}];});}
 function addResource(entry,item,kind){changeItem(entry.id,item.id,i=>i.lines.push({id:id(),name:kind==='labor'?'Additional labor':'',qty:1,unit:kind==='labor'?'HR':'EA',price:kind==='labor'?0:'',...(kind==='labor'?{priceNotApplicable:true}:{}),hours:'',stage:'Rough-in',fixed:false,notes:'',priceSource:'manual',blankResourceKind:kind}));}
 if(handoff)return <main><EstimateHandoff document={data} client={handoffClient} onSubmit={onHandoff} onOpen={onOpenHandoff} onBack={()=>setHandoff(false)}/></main>;
 return <>{pricingReview&&!locked&&!editing&&<CataloguePriceReview {...priceUpdates} onClose={()=>setPricingReview(false)} onChoose={choosePrices} preview={choices=>{const next=reviewCataloguePrices(data,pricingMaterials,choices);return {before:blankSumPricing(items,data).price,after:blankSumPricing(next.entries.flatMap(e=>e.items),next).price};}}/>}{recipeDialog==='use'&&recipeClient&&!locked&&<DefaultRecipePicker client={recipeClient} division={recipeDivision} onClose={()=>{setRecipeDialog(null);setRecipeDraft(null);}} replacingName={recipeDraft?(recipeDraft.item.name||'Untitled work draft'):''} onUse={item=>{if(locked||(editing&&editing.item.id!==recipeDraft?.item.id))throw Error('Close the current work item first.');const next={entryId:id(),isNew:true,item};if(recipeDraft)return linkReplacement(recipeDraft,next,editing?workBuffer.current.resolve():null);openWork(next);return true;}}/>}<header className="brand"><img src={logoUrl} alt="Northgate Group"/><strong>{estimateLabel||'HQ / Default estimator'}</strong><button onClick={exitEditor}>All estimates</button></header><main className="blank-slate"><div className="blank-workspace-main">
 <div className="actions"><button disabled={locked||!!pricingError||!!editing} onClick={save}>{busy?'Working…':'Save draft'}</button><button disabled={busy} onClick={()=>openExport()}>Export Proposal</button><button disabled={locked} onClick={()=>fileInput.current.click()}>Import prototype backup</button><input hidden ref={fileInput} type="file" accept="application/json,.json" onChange={importBackup}/><button onClick={()=>downloadFile(JSON.stringify(data,null,2),'application/json','northgate-blank-slate-hq-backup.json')}>Download HQ backup</button></div>
 {linkedWorkId&&drawingItemNames.has(linkedWorkId)&&<small role="status">Selected work item: {drawingItemNames.get(linkedWorkId)}</small>}
 {sharedConflict&&<p role="status">Another window changed this estimate. Current edits are still open; conflicting saves are blocked.</p>}
 <p role="status">{editing?'Editing a work item. Save it as a draft or include it when ready.':serialized===baseline.current?'Saved draft':'Unsaved changes'}</p>{workSaved&&<p role="status">{workSaved}</p>}{unfinishedPricingDrafts(data).length>0&&<p className="work-pricing-warning" role="status">Some work drafts need pricing or labor. They are not included in totals or ready for finalization.</p>}{(error||pricingError)&&<p role="alert">{error||pricingError}</p>}
 {!locked&&priceUpdates.updates.length>0&&<section role="status"><strong>Updated pricing available</strong><p>{priceUpdates.updates.length} catalogue values differ from saved snapshots. Nothing has changed.</p><button disabled={!!editing} onClick={()=>setPricingReview(true)}>Review pricing updates</button>{editing&&<small>Finish or keep the current work draft before reviewing prices.</small>}</section>}
 <nav className="actions" aria-label="Estimate sections">{['Estimate',...(guidedEnabled?['Help Me Build It']:[]),'Proposal','Finalization checklist','Destination'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}{onOpenPackages&&<button type="button" aria-haspopup="dialog" onClick={onOpenPackages}>Estimate Packages</button>}</nav>
 {tab==='Destination'?<section className="editor"><h2>Optional job / service call</h2><p>{accounting?'Create or link through the audited destination workflow. Tax and card-fee handoffs remain unavailable.':BLANK_SLATE_BLOCKER}</p><label>Service-call number (optional)<input disabled={locked} value={data.proposal?.serviceCall||''} onChange={e=>update(d=>{d.proposal={...d.proposal,serviceCall:e.target.value};})}/></label><button disabled={!accounting||!onHandoff||readOnly||busy||!!pricingError} onClick={prepareHandoff}>{existingHandoff?'Open linked destination':'Link / create job or service call'}</button><p>{existingHandoff?'A destination is already linked. Open it to review existing edits.':'The number is retained in your draft and proposal. Creating a destination is optional.'}</p></section>:
 tab==='Help Me Build It'&&guidedEnabled?<GuidedEstimate document={data} locked={locked||!!editing} onStart={()=>update(d=>Object.assign(d,startGuidedEstimate(d)))} onChange={event=>update(d=>Object.assign(d,changeGuidedEstimate(d,event)))} onGo={target=>target==='Packages'&&onOpenPackages?onOpenPackages():setTab(target==='Packages'?'Estimate':target)} onSave={save} onPatch={patch=>update(d=>{d.guidedEstimate={...d.guidedEstimate,...patch};})} loadReviewEvents={loadGuidedReviewEvents}/>:
 tab==='Finalization checklist'?<FinalizationChecklist document={data} definitions={definitions} locked={locked} historical={!!data.approvedAt} busy={busy} onChange={next=>update(d=>Object.assign(d,next))} onSave={save} onReload={onReloadChecklist}/>:
 tab==='Proposal'?(pricingError?<p role="alert">Correct estimate pricing before editing the proposal: {pricingError}</p>:<ProposalBuilder data={data} locked={locked} approved={!!approvedSnapshot} approvedPricingTotal={approvedSnapshot?.pricing_total} busy={busy} onChange={proposal=>update(d=>{d.proposal=proposal;})} onPreview={openExport} onSave={save} onRefreshScope={()=>update(d=>{d.proposal={...proposalFields(d),scope:suggestedScope(d)};})}/>):<>
 <fieldset disabled={locked} className="editor-fields"><section className="blank-metadata"><h2>Estimate details</h2><div className="blank-grid"><label>Estimate title<input value={data.name} onChange={e=>update(d=>{d.name=e.target.value;})}/></label><label>Customer<input value={data.customer||''} onChange={e=>update(d=>{d.customer=e.target.value;})}/></label>{[['rate','Sales labor rate / hour'],['blankSlateHardRate','Hard labor rate / hour'],['materialMarkup','Material markup %']].map(([key,label])=><label key={key}>{label}<input type="number" min="0" step="any" value={data[key]??''} onChange={e=>update(d=>{d[key]=e.target.value;if(key==='rate')d.estimateLaborRateOverride=e.target.value;})}/></label>)}</div>
 <label>Customer scope<textarea rows={4} value={data.proposal?.scope||''} onChange={e=>update(d=>{d.proposal={...d.proposal,scope:e.target.value};})}/></label></section><div className="blank-items-heading"><h2>Work items</h2><button onClick={addWork}>Add work item</button>{recipeClient&&<button disabled={locked||!!editing} onClick={()=>{setRecipeDraft(null);setRecipeDialog('use');}}>Use Assembly Library copy</button>}</div>{!items.length&&<p className="blank-empty">Start with a work item. Add materials and labor when you are ready.</p>}
 {(data.blankWorkDrafts||[]).length>0&&<section aria-label="Work drafts"><h3>Work drafts</h3><p>These changes are not included in totals. Any previously included pricing stays in place until you apply the draft.</p><div className="blank-line-list">{data.blankWorkDrafts.filter(draft=>!reviewOnly||flaggedWork(draft.item)||missingWorkValues(draft.item).length>0).map(draft=><article className="editor blank-line-row work-draft-row" data-linked-work={linkedWorkId===draft.item.id?'selected':undefined} key={draft.item.id}><div><strong>{draft.item.name||'Untitled work draft'}</strong><p>Quantity {draft.item.qty}{isLinearWorkItem(draft.item)?' LF':' EA'} · {draft.item.lines.length} resources</p><PricingBadges issues={missingWorkValues(draft.item)}/></div><strong className="work-draft-state">Draft · not included</strong>{selectWorkButton(draft.item.id,draft.item.name)}<button onClick={()=>openWork(structuredClone(draft))}>Resume draft</button>{recipeClient&&draft.isNew&&<button type="button" disabled={!!editing} onClick={()=>{setRecipeDraft(draft);setRecipeDialog('use');}}>Apply assembly</button>}<button onClick={()=>{if(window.confirm('Discard this saved work draft? Included work will remain unchanged.'))update(d=>{d.blankWorkDrafts=d.blankWorkDrafts.filter(x=>x.item.id!==draft.item.id);});}}>Discard draft</button></article>)}</div></section>}<div className="actions"><label className="check"><input type="checkbox" checked={reviewOnly} onChange={event=>setReviewOnly(event.target.checked)}/>Show flagged work only ({items.filter(flaggedWork).length})</label></div>{reviewOnly&&!items.some(flaggedWork)&&<p>No work items are flagged for internal review.</p>}<WorkItemDisplay document={data} locked={locked||!!editing} reviewOnly={reviewOnly} include={item=>!reviewOnly||flaggedWork(item)} onChange={action=>update(d=>Object.assign(d,editWorkItemDisplay(d,action)))} renderItem={(entry,item,displayControls)=><article className="editor blank-line-row" data-linked-work={linkedWorkId===item.id?'selected':undefined} key={item.id}><div><strong>{item.name||'Untitled work item'}</strong><p>{isLinearWorkItem(item)?<><strong>Measured: {drawingCounts?.lengths?.[item.id]??'—'} LF</strong> · <strong>Carried: {item.qty} LF</strong> · {item.lines.length} resources</>:drawingCounts?<><strong>Drawing count {drawingCounts.counts[item.id]||0}</strong> · <strong>Carried quantity {item.qty} EA</strong> · {item.lines.length} resources</>:<>Quantity {item.qty} EA · {item.lines.length} resources</>}</p>{drawingCounts&&<small>Drawing basis: latest marked package ({drawingCounts.package?.package_date}, saved state {drawingCounts.package?.save_revision})</small>}{flaggedWork(item)&&<strong className="estimate-review-badge">{item.internalReview===true?'Needs internal review':'Resource lines flagged'}</strong>}</div><label className="check"><input type="checkbox" title="Flag for internal review" aria-label={'Flag for internal review: '+(item.name||'Untitled work item')} checked={item.internalReview===true} disabled={locked} onChange={event=>{const flagged=event.target.checked;update(d=>{const target=d.entries.find(e=>e.id===entry.id)?.items.find(i=>i.id===item.id);if(target)target.internalReview=flagged;});}}/> Flag for internal review</label><strong>{itemPrices.get(item.id)}</strong>{selectWorkButton(item.id,item.name)}<button onClick={()=>editWork(entry,item)}>Edit work item</button><button onClick={()=>{if(window.confirm('Remove this work item from the draft estimate?'))setData(removeWorkItem(data,entry.id,item.id));}}>Remove</button>{displayControls}</article>}/>
 {editing&&<dialog ref={workDialog} className="blank-work-dialog editor" aria-label="Work item editor" onCancel={event=>{event.preventDefault();cancelWork();}}><div className="blank-work-top"><div className="blank-work-intro">{workspaceTools}<header className="actions"><h2>{editing.isNew?'New work item':'Edit work item'}</h2><div className="actions" role="group" aria-label="Work item actions"><button disabled={locked} onClick={cancelWork}>Cancel</button><button disabled={locked} onClick={()=>persistWork(true)}>Save work draft</button><button disabled={locked} onClick={includeWork}>Include in estimate</button><button disabled={locked} onClick={()=>persistWork()}>Save to estimate</button><button type="button" disabled={locked} onClick={()=>{addResource({id:editing.entryId},editing.item,'material');setWorkTab('Materials');}}>Add material</button>{recipeClient&&editing.isNew&&replaceableDrafts.some(d=>d.item.id===editing.item.id)&&<button type="button" disabled={locked} onClick={()=>{flushWork();setRecipeDraft(replaceableDrafts.find(d=>d.item.id===editing.item.id));setRecipeDialog('use');}}>Apply saved assembly</button>}{recipeClient&&<button disabled={locked} onClick={()=>{flushWork();setRecipeDialog('save');}}>Save as assembly</button>}</div></header><p className="blank-work-draft-note"><strong>Work-item draft</strong><span>Save work draft keeps your progress without changing totals. Save to estimate includes and saves the item when pricing is ready, or keeps it as a draft if values are missing.</span><small>Totals update when you leave a field.</small></p>{replacedDraft&&<p role="status">{replacedDraft}</p>}{editing.isNew&&replaceableDrafts.length>0&&!replaceableDrafts.some(d=>d.item.id===editing.item.id)&&<div className="actions"><label>Replace a counted draft <select value={replaceSource} disabled={locked} onChange={e=>setReplaceSource(e.target.value)}><option value="">Choose a draft</option>{replaceableDrafts.map(d=>{const i=d.item,n=drawingCounts?.counts?.[i.id],ft=drawingCounts?.lengths?.[i.id];return <option key={i.id} value={i.id}>{i.name||'Untitled work draft'} · {i.qty} {isLinearWorkItem(i)?'LF':'EA'} carried{n?' · '+n+' counted':''}{ft?' · '+ft+' LF measured':''}</option>;})}</select></label><button type="button" disabled={locked||!replaceSource} onClick={linkFromWork}>Link and replace</button></div>}</div><aside className="blank-work-metrics" aria-label="Work item summary" role="status">{(()=>{try{const p=blankItemPricing(editing.item,data);return <dl><div className="blank-work-selling"><dt>Selling value</dt><dd>{money(p.price)}</dd></div><div><dt>Labor hours</dt><dd>{p.hours.toFixed(2)}</dd></div><div><dt>Hard cost</dt><dd>{money(p.cost)}</dd></div></dl>;}catch(e){return <p className="blank-work-metric-error">{missingWorkValues(editing.item).length?'Pricing incomplete. You can still save this work draft.':e.message}</p>;}})()}</aside></div>{error&&<p role="alert">{error}</p>}{[{id:editing.entryId,items:[editing.item]}].map(entry=>entry.items.map(item=><div key={item.id}><div className="blank-item-body"><div className="blank-grid"><label>Work description<BufferedWorkInput value={item.name} onDraft={value=>stageWork('item:name',i=>{i.name=value;})} onCommit={flushWork}/></label><label>Quantity unit<select value={isLinearWorkItem(item)?'LF':'EA'} disabled={locked} onChange={e=>{const unit=e.target.value;changeItem(entry.id,item.id,i=>{if(unit==='LF')i.workQuantityUnit=unit;else delete i.workQuantityUnit;});}}><option value="EA">Each (EA)</option><option value="LF">Linear feet (LF)</option></select></label><label>{isLinearWorkItem(item)?'Carried quantity (LF)':'Work quantity'}<BufferedWorkInput inputMode="decimal" value={item.qty} onDraft={value=>stageWork('item:qty',i=>{i.qty=value;})} onCommit={flushWork}/></label>{!isLinearWorkItem(item)&&drawingCounts?.counts?.[item.id]>0&&<div><p>Drawing count: {drawingCounts.counts[item.id]} EA</p><button type="button" disabled={locked} onClick={()=>changeItem(entry.id,item.id,i=>{i.qty=drawingCounts.counts[item.id];})}>Use drawing count</button></div>}{isLinearWorkItem(item)&&<LinearQuantityPicker key={drawingCounts?.package?.id||'no-package'} drawingCounts={drawingCounts} item={item} items={[...items,...(data.blankWorkDrafts||[]).filter(d=>d.isNew).map(d=>d.item)]} locked={locked} onApply={feet=>changeItem(entry.id,item.id,i=>{i.qty=feet;})}/>}{isLinearWorkItem(item)&&<small>Whole-item LF scales every unlocked resource. For fittings on an LF work item, lock their total quantity. Use an EA work item with individual drawing links for a mixed assembly.</small>}{[['laborRateOverride','Sales labor rate override / hour'],['blankSlateHardRate','Hard labor rate override / hour'],['materialMarkupOverride','Material markup override %']].map(([key,label])=><label key={key}>{label}<BufferedWorkInput inputMode="decimal" value={item[key]??''} placeholder="Inherit estimate default" onDraft={value=>stageWork('item:'+key,i=>{i[key]=value===''?null:value;})} onCommit={flushWork}/></label>)}</div>
 <nav className="actions" aria-label="Work item sections">{['Materials','Labor','Quotes','Notes'].map(t=><button key={t} aria-pressed={workTab===t} onClick={()=>{flushWork();setWorkTab(t);}}>{t}</button>)}</nav><div className="actions">{workTab==='Materials'&&<button onClick={()=>addResource(entry,item,'material')}>Add material</button>}{workTab==='Labor'&&<button onClick={()=>addResource(entry,item,'labor')}>Add extra labor</button>}{workTab==='Quotes'&&<button onClick={()=>addQuote(entry,item)}>Add quote / allowance</button>}</div>{workTab==='Labor'&&<p>Material-linked labor is included once. Add only additional labor here.</p>}
 {item.lines.filter(line=>workTab==='Materials'?line.blankResourceKind!=='labor':workTab==='Labor'&&line.blankResourceKind==='labor').map(line=><article className="blank-resource" data-pricing-missing={resourceReadiness(line).some(issue=>issue.kind==='missing')} key={line.id}><PricingBadges issues={resourceReadiness(line)}/><label className="check"><input type="checkbox" title="Flag for internal review" aria-label={'Flag resource for internal review: '+(line.name||'Unnamed resource')} checked={line.internalReview===true} disabled={locked} onChange={event=>{const flagged=event.target.checked;changeLine(entry.id,item.id,line.id,l=>{l.internalReview=flagged;});}}/> Flag for internal review</label>{line.drawingRunQuantity?<label>Material description<input value={line.name||''} readOnly title="Remove the drawing link before changing the material."/></label>:<MaterialPicker line={line} onDraft={name=>stageWork('line:'+line.id+':name',i=>{const l=i.lines.find(l=>l.id===line.id);if(l.name!==name){l.catalogueId='';delete l.catalogueUpdatedAt;}l.name=name;})} onType={name=>changeLine(entry.id,item.id,line.id,l=>{if(l.name!==name){l.catalogueId='';delete l.catalogueUpdatedAt;}l.name=name;})} onSelect={material=>changeItem(entry.id,item.id,i=>{i.lines=i.lines.map(l=>l.id===line.id?selectCatalogueResource(l,material):l);})}/>}<div className="blank-grid">{[['qty','Quantity'],['price','Source unit cost'],['hours','Labor hours per unit']].map(([key,label])=><div key={key}><label>{label}<BufferedWorkInput inputMode="decimal" value={line[key+'NotApplicable']===true?'':line[key]??''} disabled={locked||line[key+'NotApplicable']===true||(key==='qty'&&!!line.drawingRunQuantity)} placeholder={line[key+'NotApplicable']===true?'Not applicable':'Not entered'} onDraft={value=>stageLine(line.id,key,value)} onCommit={flushWork}/></label>{key==='hours'&&<LaborCalculationInfo line={line} item={item}/>} {key!=='qty' &&<label className="work-pricing-na"><input type="checkbox" aria-label={label+' not applicable'} checked={line[key+'NotApplicable']===true} disabled={locked||(line[key+'NotApplicable']!==true&&String(line[key]??'').trim()!==''&&Number(line[key])!==0)} title="Clear any entered value before marking it not applicable." onChange={e=>{const checked=e.target.checked;try{changeLine(entry.id,item.id,line.id,l=>setResourceNotApplicable(l,key,checked));}catch(err){setError(err.message);}}}/> Not applicable</label>}</div>)}<label>Unit<BufferedWorkInput disabled={locked||!!line.drawingRunQuantity} value={line.unit} onDraft={value=>stageLine(line.id,'unit',value)} onCommit={flushWork}/></label></div>
 {canEditCatalog&&onCatalogueMaterial&&!line.catalogueId&&line.blankResourceKind!=='labor'&&<button type="button" disabled={locked} onClick={()=>{const current=workBuffer.current.resolve().item.lines.find(l=>l.id===line.id);if(!current?.name?.trim()||!current.unit?.trim()){setError('Enter the material description and unit before saving to the catalog.');return;}if(current.catalogueId)return;flushWork();setCatalogueCreate({...current,catalogueCandidateId:crypto.randomUUID()});}}>Save to Catalog</button>}
 {canEditCatalog&&onCatalogueMaterial&&line.catalogueId&&line.blankResourceKind!=='labor'&&<button type="button" disabled={locked} onClick={()=>{const current=workBuffer.current.resolve().item.lines.find(l=>l.id===line.id);flushWork();setCatalogueEdit({line:current,material:catalogueSaved.current.get(current.catalogueId)||catalogue.find(m=>m.id===current.catalogueId)});}}>Edit catalogue item</button>}
 {line.internalReview===true&&<strong className="estimate-review-badge">Needs internal review</strong>}<label className="check"><input type="checkbox" aria-label={'Flag resource for internal review: '+(line.name||'Unnamed resource')} checked={line.internalReview===true} disabled={locked} onChange={event=>{const flagged=event.target.checked;changeLine(entry.id,item.id,line.id,l=>{l.internalReview=flagged;});}}/>Review resource</label>
 {!line.drawingRunQuantity&&<><label className="blank-quantity-lock"><input type="checkbox" checked={Boolean(line.fixed)} disabled={locked} onChange={e=>changeLine(entry.id,item.id,line.id,l=>{l.fixed=e.target.checked;})}/>Lock item quantity</label><small>{line.fixed?`${line.qty||0} total, unchanged by the work quantity.`:isLinearWorkItem(item)?`${line.qty||0} per LF × ${item.qty||0} LF carried.`:`${line.qty||0} per assembly × ${item.qty||0} assemblies.`}</small></>}
 {line.blankResourceKind!=='labor'&&(onOpenPackages||line.drawingRunQuantity)&&<ResourceRunPicker line={line} drawingCounts={drawingCounts} itemNames={drawingItemNames} locked={locked}
  onSetFeet={!line.catalogueId?()=>changeLine(entry.id,item.id,line.id,l=>{l.unit='LF';}):undefined}
  onAttach={(run,pkg,multiplier)=>{try{changeLine(entry.id,item.id,line.id,l=>Object.assign(l,attachResourceRun(l,run,pkg,multiplier)));}catch(e){setError(e.message);}}}
  onDetach={()=>changeLine(entry.id,item.id,line.id,l=>{delete l.drawingRunQuantity;})}/>}

 <label>Internal line notes<BufferedWorkInput multiline rows={2} maxLength={10000} value={line.notes??''} placeholder="e.g. Phase A, Phase B, conductor color or routing" onDraft={value=>stageLine(line.id,'notes',value)} onCommit={flushWork}/></label>
 <small>Price source: {line.priceSource||'manual'}{line.priceSourceUpdatedAt?' · '+line.priceSourceUpdatedAt:''}. Catalogue and stock stay unchanged.</small>
 <PriceAdjustment line={line} onValueDraft={(key,value)=>stageWork('line:'+line.id+':'+key,i=>{const l=i.lines.find(l=>l.id===line.id),legacy=key.replace('Adjustment','Discount');l[key]={direction:'discount',...(l[key]??l[legacy]??{type:'percent'}),value};delete l[legacy];})} onValueCommit={flushWork} onChange={(key,value)=>changeLine(entry.id,item.id,line.id,l=>{delete l[key.replace('Adjustment','Discount')];if(value===null)delete l[key];else l[key]=value;})}/>
 {stock&&<p>{line.catalogueId?stock.filter(s=>s.item_id===line.catalogueId).map(s=>`${s.bin_code}: ${s.quantity_recorded===false?'Unknown':s.quantity_on_hand??'Unknown'}`).join(' · ')||'No stock records':'Select a catalogue material to see stock.'}</p>}<button onClick={()=>changeItem(entry.id,item.id,i=>{i.lines=i.lines.filter(l=>l.id!==line.id);})}>Remove resource</button></article>)}{workTab==='Quotes'&&<section><p>Reference quotes do not calculate. A replacement quote excludes all materials and labor for this work item. Additive quotes remain included. Saving active quotes requires updated HQ accounting.</p>{(item.blankQuotes||[]).map(quote=><article className="blank-resource" key={quote.id}><div className="blank-grid"><label>Description<BufferedWorkInput value={quote.name} onDraft={value=>stageWork('quote:'+quote.id+':name',i=>{i.blankQuotes.find(q=>q.id===quote.id).name=value;})} onCommit={flushWork}/></label>{[['cost','Hard cost / work unit'],['markup','Quote markup %']].map(([key,label])=><label key={key}>{label}<BufferedWorkInput inputMode="decimal" value={quote[key]??''} onDraft={value=>stageWork('quote:'+quote.id+':'+key,i=>{i.blankQuotes.find(q=>q.id===quote.id)[key]=value;})} onCommit={flushWork}/></label>)}<label>Use<select value={quote.mode} onChange={e=>changeItem(entry.id,item.id,i=>{i.blankQuotes.find(q=>q.id===quote.id).mode=e.target.value;})}><option value="reference">Reference only</option><option value="add">Add to components</option><option value="replace">Replace materials and labor</option></select></label></div><button onClick={()=>changeItem(entry.id,item.id,i=>{i.blankQuotes=i.blankQuotes.filter(q=>q.id!==quote.id);})}>Remove quote</button></article>)}</section>}{workTab==='Notes'&&<label>Internal notes<BufferedWorkInput multiline value={item.notes||''} onDraft={value=>stageWork('item:notes',i=>{i.notes=value;})} onCommit={flushWork}/></label>}</div></div>))}<nav className="actions" aria-label="Work item sections bottom">{['Materials','Labor','Quotes','Notes'].map(t=><button key={t} aria-pressed={workTab===t} onClick={()=>{flushWork();setWorkTab(t);}}>{t}</button>)}</nav><div className="actions">{workTab==='Materials'&&<button onClick={()=>addResource({id:editing.entryId},editing.item,'material')}>Add material</button>}{workTab==='Labor'&&<button onClick={()=>addResource({id:editing.entryId},editing.item,'labor')}>Add extra labor</button>}{workTab==='Quotes'&&<button onClick={()=>addQuote({id:editing.entryId},editing.item)}>Add quote / allowance</button>}</div>{recipeDialog==='save'&&recipeClient&&!locked&&<DefaultRecipeReview item={editing.item} document={data} client={recipeClient} division={recipeDivision} onClose={()=>setRecipeDialog(null)}/>}{catalogueCreate&&canEditCatalog&&onCatalogueMaterial&&<CatalogueLineCreate line={catalogueCreate} materials={catalogue} onClose={()=>setCatalogueCreate(null)} onSave={async(line,values)=>{if(locked||!canEditCatalog)throw Error('Catalogue editing is unavailable.');const saved=await onCatalogueMaterial(line,null,values);catalogueSaved.current.set(saved.id,saved);return saved;}} onLink={material=>{if(locked||!canEditCatalog)throw Error('Work item editing is unavailable.');changeItem(editing.entryId,editing.item.id,i=>{i.lines=i.lines.map(l=>l.id===catalogueCreate.id?linkCataloguePreservingEstimate(l,material):l);});}}/>}{catalogueEdit&&canEditCatalog&&onCatalogueMaterial&&<CatalogueLineEditor line={catalogueEdit.line} material={catalogueEdit.material} onClose={()=>setCatalogueEdit(null)} onSave={async(line,material,values)=>{if(locked||!canEditCatalog)throw Error('Catalogue editing is unavailable.');const saved=await onCatalogueMaterial(line,material,values);catalogueSaved.current.set(saved.id,saved);return saved;}} onApply={line=>{if(locked||!canEditCatalog)throw Error('Work item editing is unavailable.');changeItem(editing.entryId,editing.item.id,i=>{i.lines=i.lines.map(l=>l.id===line.id?line:l);});}}/>}<footer className="actions"><button disabled={locked} onClick={cancelWork}>Cancel changes</button><button disabled={locked} onClick={includeWork}>Include in estimate</button><button disabled={locked} onClick={persistWork}>Save work item to estimate</button></footer></dialog>}
 <Discount label="Whole-estimate discount" value={data.estimateDiscount} onChange={value=>update(d=>{d.estimateDiscount=value;})}/></fieldset>
 <p>Resource discounts apply to extended selling amounts. Whole-estimate discount follows; tax applies to the discounted subtotal, then the card fee applies to subtotal plus tax.</p><button disabled={busy} onClick={loadStock}>Read inventory availability</button>{stockError&&<p role="alert">{stockError}</p>}<p>{catalogue.length} catalogue materials available. Inventory selection does not reserve or consume stock.</p></>}
 </div>{total&&<EstimateSummary total={total}/>}
 </main>{exportDialog&&<EstimateExportDialog getSupplierRows={getSupplierRows} supplierDetails={supplierDetails} onSupplierDetail={setSupplierDetail} entries={(approvedSnapshot?.workbench_document||data).entries} onExport={exportProposal} onClose={()=>setExportDialog(false)}/>}
 {preview&&<PdfPreviewOverlay {...preview} onClose={()=>setPreview(null)}/>}</>;
}
