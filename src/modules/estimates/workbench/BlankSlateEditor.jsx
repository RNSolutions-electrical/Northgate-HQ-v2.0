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
import {beginWorkEdit,includeWorkEdit,removeWorkItem,saveWorkDraft} from './blankWorkEditing.mjs';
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
import {supplierRfqRows,supplierRfqCsv,supplierRfqPdf} from './supplierRfq.mjs';
import PdfPreviewOverlay from '../../../components/ui/PdfPreviewOverlay.jsx';
import logoUrl from './northgate-group-logo.jpg';
import EstimateSummary from './EstimateSummary.jsx';
const flaggedWork=item=>item.internalReview===true||(item.lines||[]).some(line=>line.internalReview===true);
function Discount({label,value,onChange}){return <div className="blank-discount"><label>{label}<select aria-label={label+' type'} value={value?.type||'percent'} onChange={e=>onChange({type:e.target.value,value:value?.value??0})}><option value="percent">Percent</option><option value="amount">Amount</option></select></label><label>Discount value<input aria-label={label+' value'} type="number" min="0" step="any" max={value?.type==='amount'?undefined:100} value={value?.value??0} onChange={e=>onChange({type:value?.type||'percent',value:e.target.value})}/></label></div>;}
export default function BlankSlateEditor({initialDocument,onSave,onDirty=()=>{},onExit,accountingClient,handoffClient,onHandoff,onOpenHandoff,existingHandoff,approvedSnapshot,checklistConfig,onReloadChecklist,readOnly=false,canEditCatalog=false,onCatalogueMaterial,recipeClient,recipeDivision,onLoadPricingMaterials,drawingCounts,drawingEditorRef,estimateRevision,onOpenPackages}){
 const [data,setData]=useState(()=>structuredClone(initialDocument)),[tab,setTab]=useState('Estimate'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState(null),[stock,setStock]=useState(null),[stockError,setStockError]=useState(''),[accounting,setAccounting]=useState(false),[handoff,setHandoff]=useState(false),[editing,setEditingState]=useState(null),[workTab,setWorkTab]=useState('Materials');
 const [reviewOnly,setReviewOnly]=useState(false);
 const [pricingReview,setPricingReview]=useState(false),[pricingMaterials,setPricingMaterials]=useState([]);
 useEffect(()=>{let alive=true;const ids=linkedPricingIds(initialDocument);if(ids.length&&onLoadPricingMaterials)onLoadPricingMaterials(ids).then(rows=>{if(alive)setPricingMaterials(rows);}).catch(()=>{});return()=>{alive=false;};},[]);
 const [recipeDialog,setRecipeDialog]=useState(null),[exportDialog,setExportDialog]=useState(false);
 const [catalogueEdit,setCatalogueEdit]=useState(null);
 const [catalogueCreate,setCatalogueCreate]=useState(null);
 const catalogueSaved=useRef(new Map());
 const workBuffer=useRef(null);if(!workBuffer.current)workBuffer.current=createWorkEditBuffer();
 function setEditing(next){workBuffer.current.reset(next);setEditingState(next);}
 function openWork(next){workBuffer.current.begin(next);setEditingState(next);setWorkTab('Materials');setError('');}
 function stageWork(key,apply){if(!locked)workBuffer.current.stage(key,apply);}
 function flushWork(){if(locked)return;const next=workBuffer.current.resolve();if(next)setEditing(next);}
 function stageLine(lid,key,value){stageWork(`line:${lid}:${key}`,i=>{const l=i.lines.find(l=>l.id===lid);if(!l)return;l[key]=value;if(key==='price'){l.priceOverride=true;l.overrideSource='estimate_only';}if(key==='hours')l.laborOverride=true;});}

 const editorRevision=useRef(estimateRevision);
 const baseline=useRef(null),saving=useRef(false),fileInput=useRef(),workDialog=useRef();
 useEffect(()=>{if(editing&&workDialog.current&&!workDialog.current.open)workDialog.current.showModal();},[!!editing]);
 if(baseline.current===null)baseline.current=JSON.stringify(initialDocument);
 const serialized=useMemo(()=>JSON.stringify(data),[data]);
 const locked=busy||readOnly||!!data.approvedAt,items=useMemo(()=>data.entries.flatMap(e=>e.items),[data.entries]),definitions=useMemo(()=>checklistDefinitions(data,checklistConfig,{locked:!!data.approvedAt}),[data,checklistConfig]);
 const priceUpdates=useMemo(()=>cataloguePriceUpdates(data,pricingMaterials),[data,pricingMaterials]);
 function choosePrices(choices){if(locked||editing)throw Error('Finish editing the work item before reviewing prices.');setData(reviewCataloguePrices(data,pricingMaterials,choices));}
 useEffect(()=>{onDirty(!!editing||serialized!==baseline.current);},[data,editing,onDirty]);
 useEffect(()=>{let active=true;requireBlankAccounting(data,handoffClient).then(()=>{if(active)setAccounting(true);}).catch(()=>{if(active)setAccounting(false);});return()=>{active=false;};},[handoffClient]);
 function update(fn){if(locked)return;setData(old=>{const d=structuredClone(old);fn(d);return d;});setError('');}
 function changeItem(eid,iid,fn){if(locked)return;if(editing){const next=workBuffer.current.resolve();fn(next.item);setEditing(next);setError('');}else update(d=>fn(d.entries.find(e=>e.id===eid).items.find(i=>i.id===iid)));}
 function changeLine(eid,iid,lid,fn){changeItem(eid,iid,i=>fn(i.lines.find(l=>l.id===lid)));}
 const {total,pricingError}=useMemo(()=>{try{return {total:blankEstimateSummary(items,data),pricingError:''};}catch(e){return {pricingError:e.message};}},[items,data]);
 const itemPrices=useMemo(()=>new Map(items.map(item=>{try{return [item.id,money(blankItemPricing(item,data).price)];}catch{return [item.id,'Check pricing'];}})),[items,data]);
 async function saveThroughEditor(...args){
  const result=await onSave(...args);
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
  async saveChange(transform,allowDirtySave,expectedRevision){
   if(editorRevision.current!==expectedRevision)throw Error('The saved estimate changed since this editor opened. Keep any unsaved work, then reopen the estimate before trying again.');
   if(editing)throw Error('Finish or keep the open work item in the estimate before making this drawing change. Your edits are still there.');
   if(serialized!==baseline.current&&!allowDirtySave)throw Error('The estimate has unsaved changes. Use the Save estimate action to keep them and continue.');
   await persistDraft(transform);
  }
 }));
 function openExport(options){if(options?.totalOnly)return exportProposal({totalOnly:true});setExportDialog(true);}
 async function exportProposal({totalOnly=false,internal=false,audit=false,rfqFormat,depth,sections,entryKeys,costs,notes}={}){
  setExportDialog(false);setBusy(true);setError('');
  try{
   if(rfqFormat){
    if(data.approvedAt&&!approvedSnapshot?.workbench_document)throw Error('The approved Workbench snapshot is unavailable. Reopen the estimate and try again.');
    const rows=supplierRfqRows(approvedSnapshot?.workbench_document||data,catalogue);
    if(rfqFormat==='csv')downloadFile(supplierRfqCsv(rows),'text/csv;charset=utf-8','northgate-supplier-material-request.csv');
    else setPreview({bytes:await supplierRfqPdf(rows),filename:'northgate-supplier-material-request.pdf',title:'Supplier material pricing request'});
   }else if(audit||internal){
    if(data.approvedAt&&!approvedSnapshot)throw new Error('The approved Workbench snapshot is unavailable. Reopen the estimate and try again.');
    const source=approvedSnapshot||data,approved=!!approvedSnapshot;
    const bytes=audit?await exportInternalEstimateAuditPdf(source,{approved,costs,notes}):await exportInternalEstimateReviewPdf(source,{approved,depth,sections,entryKeys});
    setPreview({bytes,filename:audit?'northgate-full-estimate-audit.pdf':'northgate-internal-estimate-review.pdf',title:audit?'Northgate full estimate audit':'Northgate internal estimate review'});
   }else{
    blankSumPricing(items,data);if(!items.length)throw new Error('Add work before exporting.');
    const bytes=approvedSnapshot?await exportApprovedProposalPdf(approvedSnapshot,{totalOnly}):await exportDraftProposalPdf(data);
    setPreview({bytes,filename:`northgate-blank-slate-${approvedSnapshot?'approved':'draft'}-proposal.pdf`,title:'Northgate proposal preview'});
   }
  }catch(e){setError(e.message||'Could not export the PDF.');}finally{setBusy(false);}
 }
 async function prepareHandoff(){if(existingHandoff){onOpenHandoff(existingHandoff);return;}try{await requireBlankAccounting(data,handoffClient);if(!items.length||items.some(i=>!i.name.trim()||(!i.lines.length&&!(i.blankQuotes||[]).some(q=>q.mode!=='reference'))))throw new Error('Add named work items and priced resources before creating a destination.');if(!data.approvedAt&&checklistIssues(data,definitions).length){setTab('Finalization checklist');throw new Error('Complete the finalization checklist before creating a destination.');}if(!data.approvedAt&&serialized!==baseline.current&&!await save())return;setHandoff(true);}catch(e){setError(e.message);}}
 async function loadStock(){setStockError('');try{if(!handoffClient)throw new Error('Inventory is unavailable for this estimate context.');setStock(await readBlankInventory(await handoffClient()));}catch(e){setStockError(e.message);}}
 async function importBackup(event){const file=event.target.files[0];event.target.value='';if(!file||locked)return;try{if(file.size>5e6)throw new Error('Backup exceeds 5 MB.');const next=importPrototype(JSON.parse(await file.text()));if(data.entries.length)throw new Error('Import into a new empty estimate to preserve this estimate.');update(d=>Object.assign(d,next));}catch(e){setError(e.message);}}
 function addWork(){openWork(beginWorkEdit(null,null,data,id()));}
 function editWork(entry,item){const draft=(data.blankWorkDrafts||[]).find(d=>d.item.id===item.id);openWork(draft?structuredClone(draft):beginWorkEdit(entry,item,data));}
 function cancelWork(){if(locked||saving.current)return;if(!workBuffer.current.hasChanges()||window.confirm('Discard changes to this work item? The included estimate stays unchanged.')){setEditing(null);setError('');}}
 function retainWorkDraft(){setData(saveWorkDraft(data,workBuffer.current.resolve()));setEditing(null);setError('');}
 function includeWork(){try{setData(includeWorkEdit(data,workBuffer.current.resolve()));setEditing(null);setError('');}catch(e){setError(e.message);}}
 async function persistWork(){if(locked||saving.current||!editing)return;saving.current=true;setBusy(true);setError('');try{const next=await saveWorkToEstimate(data,workBuffer.current.resolve(),saveThroughEditor,accountingClient||handoffClient);baseline.current=JSON.stringify(next);setData(next);setEditing(null);onDirty(false);}catch(e){setError(e.message||'Save failed. Your work item is still open and the included estimate is unchanged.');}finally{saving.current=false;setBusy(false);}}
 function exitEditor(){if(saving.current)return;if(editing&&workBuffer.current.hasChanges()&&!window.confirm('Leave without including this work item? Its changes will be discarded.'))return;onExit();}
 function addQuote(entry,item){changeItem(entry.id,item.id,i=>{i.blankQuotes=[...(i.blankQuotes||[]),{id:id(),name:'',cost:'',markup:i.materialMarkupOverride??data.materialMarkup??0,mode:'reference'}];});}
 function addResource(entry,item,kind){changeItem(entry.id,item.id,i=>i.lines.push({id:id(),name:kind==='labor'?'Additional labor':'',qty:1,unit:kind==='labor'?'HR':'EA',price:kind==='labor'?0:'',hours:'',stage:'Rough-in',fixed:false,notes:'',priceSource:'manual',blankResourceKind:kind}));}
 if(handoff)return <main><EstimateHandoff document={data} client={handoffClient} onSubmit={onHandoff} onOpen={onOpenHandoff} onBack={()=>setHandoff(false)}/></main>;
 return <>{pricingReview&&!locked&&!editing&&<CataloguePriceReview {...priceUpdates} onClose={()=>setPricingReview(false)} onChoose={choosePrices} preview={choices=>{const next=reviewCataloguePrices(data,pricingMaterials,choices);return {before:blankSumPricing(items,data).price,after:blankSumPricing(next.entries.flatMap(e=>e.items),next).price};}}/>}{recipeDialog==='use'&&recipeClient&&!locked&&<DefaultRecipePicker client={recipeClient} division={recipeDivision} onClose={()=>setRecipeDialog(null)} onUse={item=>{if(locked||editing)throw Error('Close the current work item first.');openWork({entryId:id(),isNew:true,item});}}/>}<header className="brand"><img src={logoUrl} alt="Northgate Group"/><strong>HQ / Default estimator</strong><button onClick={exitEditor}>All estimates</button></header><main className="blank-slate"><div className="blank-workspace-main">
 <div className="actions"><button disabled={locked||!!pricingError||!!editing} onClick={save}>{busy?'Working…':'Save draft'}</button><button disabled={busy} onClick={()=>openExport()}>Export Proposal</button><button disabled={locked} onClick={()=>fileInput.current.click()}>Import prototype backup</button><input hidden ref={fileInput} type="file" accept="application/json,.json" onChange={importBackup}/><button onClick={()=>downloadFile(JSON.stringify(data,null,2),'application/json','northgate-blank-slate-hq-backup.json')}>Download HQ backup</button></div>
 <p role="status">{editing?'Editing a work item. Include it before saving the estimate.':serialized===baseline.current?'Saved draft':'Unsaved changes'}</p>{(error||pricingError)&&<p role="alert">{error||pricingError}</p>}
 {!locked&&priceUpdates.updates.length>0&&<section role="status"><strong>Updated pricing available</strong><p>{priceUpdates.updates.length} catalogue values differ from saved snapshots. Nothing has changed.</p><button disabled={!!editing} onClick={()=>setPricingReview(true)}>Review pricing updates</button>{editing&&<small>Finish or keep the current work draft before reviewing prices.</small>}</section>}
 <nav className="actions" aria-label="Estimate sections">{['Estimate','Proposal','Finalization checklist','Destination'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}{onOpenPackages&&<button type="button" aria-haspopup="dialog" onClick={onOpenPackages}>Estimate Packages<