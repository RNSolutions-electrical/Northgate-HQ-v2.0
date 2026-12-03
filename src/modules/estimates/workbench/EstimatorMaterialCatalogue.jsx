import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {catalogueFamilies,cataloguePage,materialCatalogueValues,CATALOGUE_PAGE_SIZE} from './estimatorCatalogueView.mjs';
import './estimatorMaterialCatalogue.css';
import CatalogueMaterialForm from './CatalogueMaterialForm.jsx';

export default function EstimatorMaterialCatalogue({catalogue=[],initialView='standard',embedded=false,requestedView,onViewChange,onClose,onUse,canEditMaterial,onEditMaterial,catalogueManagement,itemLabel,onDialogChange}){
 const [localView,setLocalView]=useState(initialView==='full'?'full':'standard');
 const view=requestedView??localView;
 const [query,setQuery]=useState(''),[family,setFamily]=useState(''),[page,setPage]=useState(0);
 const [adding,setAdding]=useState(null),[added,setAdded]=useState(new Set()),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [editing,setEditing]=useState(null),[saving,setSaving]=useState(false),[editError,setEditError]=useState('');
 const [creating,setCreating]=useState(null),[archiving,setArchiving]=useState(null),[restore,setRestore]=useState(null),[reason,setReason]=useState('');
 const departments=catalogueManagement?.departments||[];
 const search=useRef(null);
 const dialog=useRef(null),busy=useRef(false),mounted=useRef(false);
 const titleId=useId(),searchId=useId(),formId=useId();
 const families=useMemo(()=>catalogueFamilies(catalogue,view),[catalogue,view]);
 const {matches,hasMore}=useMemo(()=>cataloguePage(catalogue,{view,query,family,page}),[catalogue,view,query,family,page]);

 useEffect(()=>{
  const node=dialog.current;
  mounted.current=true;
  node?.showModal();
  return()=>{mounted.current=false;if(node?.open)node.close();};
 },[]);
 useEffect(()=>{setFamily('');setPage(0);},[view]);
 useEffect(()=>{onDialogChange?.(!!(adding||editing||creating||archiving||saving));return()=>onDialogChange?.(false);},[adding,editing,creating,archiving,saving,onDialogChange]);
 function close(){if(!busy.current)onClose?.();}
 function canEdit(material){return !!onEditMaterial&&canEditMaterial?.(material)===true;}
 function backToResults(){if(busy.current)return;setEditing(null);setCreating(null);setArchiving(null);setEditError('');requestAnimationFrame(()=>search.current?.focus());}
 async function saveEdit(values){
  if(!editing||!canEdit(editing)||busy.current)return;
  busy.current=true;setSaving(true);setEditError('');
  try{
   const saved=await onEditMaterial(editing,values);
   if(mounted.current){setEditing(null);setStatus((saved?.name||editing.name)+' saved to the shared catalogue. Estimate lines were not changed.');requestAnimationFrame(()=>search.current?.focus());}
  }catch(error){if(mounted.current)setEditError(error?.message||'Could not save the catalogue item.');}
  finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 function newMaterial(source=null){
  if(!departments.length)return;
  setStatus('');setError('');setEditError('');
  const preferred=source?.division||catalogueManagement.defaultDepartment;
  setCreating({source,id:crypto.randomUUID(),department:departments.includes(preferred)?preferred:departments[0]});
 }
 async function create(values){
  if(!creating||!departments.includes(creating.department)||busy.current)return;
  busy.current=true;setSaving(true);setEditError('');
  try{
   const saved=await catalogueManagement.onCreate(creating.id,creating.department,values);
   if(mounted.current){
    setCreating(null);changeView('full');setFamily('');setPage(0);setQuery(saved.material_code||saved.name);
    setStatus(saved.name+' added to the shared catalogue.');requestAnimationFrame(()=>search.current?.focus());
   }
  }catch(e){if(mounted.current)setEditError(e?.message||'Could not create the catalogue item.');}
  finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 async function archive(material,enabled){
  if(!catalogueManagement?.canArchive(material)||busy.current)return;
  busy.current=true;setSaving(true);setEditError('');setError('');
  try{
   const saved=await catalogueManagement.onVisibility(material,enabled,enabled?'Undo archive from the catalogue':reason);
   if(mounted.current){setArchiving(null);setRestore(enabled?null:saved);setStatus(saved.name+(enabled?' restored to the estimating catalogue.':' archived from estimating. Inventory and existing estimate values were not changed.'));setPage(0);}
  }catch(e){if(mounted.current)(enabled?setError:setEditError)(e?.message||'Could not change the catalogue status.');}
  finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 function changeView(next){if(onViewChange)onViewChange(next);else setLocalView(next);}
 async function add(material){
  if(!onUse||busy.current)return;
  busy.current=true;setAdding(material.id);setStatus('');setError('');
  try{
   const result=await onUse(material);
   if(mounted.current&&result!==false){
    setAdded(previous=>new Set([...previous,material.id]));
    setStatus(material.name+' added to the work draft.');
   }
  }catch(error){if(mounted.current)setError(error?.message||'Could not add the material.');}
  finally{busy.current=false;if(mounted.current)setAdding(null);}
 }
 const formAccess=editing?canEdit(editing):departments.includes(creating?.department);
 const content=archiving?<><header className="estimator-catalogue-header"><div><h2 id={titleId}>Archive catalogue item</h2><p>{archiving.name}</p></div><button type="button" disabled={saving} onClick={backToResults}>Cancel</button></header>
  <p>This removes the item from estimating searches. It does not delete the material, its inventory, or historical pricing.</p>
  {editError&&<p role="alert">{editError}</p>}
  <form className="estimator-catalogue-edit" onSubmit={event=>{event.preventDefault();void archive(archiving,false);}}>
   <label>Reason for archiving<textarea required maxLength={500} value={reason} disabled={saving} onChange={e=>setReason(e.target.value)}/></label>
   <button type="submit" className="primary-button" disabled={saving||!reason.trim()}>{saving?'Archiving…':'Archive from estimating'}</button>
  </form>
 </>:editing||creating?<><header className="estimator-catalogue-header"><div><h2 id={titleId}>{editing?'Edit catalogue item':creating.source?'Duplicate material':'New catalogue material'}</h2><p>{editing?.name??(creating?.source?'Starts a new record. Catalogue code, aliases, vendor quotes, prices, and stock are not copied.':'Add a new material to the shared catalogue.')}</p></div>
   <div className="estimator-catalogue-edit-actions"><button type="button" autoFocus disabled={saving} onClick={backToResults}>Back to results</button>
    {formAccess&&<button type="submit" form={formId} className="primary-button" disabled={saving}>{saving?'Saving…':'Save catalogue item'}</button>}</div></header>
   {formAccess?<div className="estimator-catalogue-edit">
    {creating&&<label>Department <select disabled={saving} value={creating.department} onChange={e=>setCreating({...creating,department:e.target.value})}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>}
    <CatalogueMaterialForm key={editing?.id??creating.id} material={editing} copyFrom={creating?.source} catalogueItems={catalogue} formId={formId} externalSave stockReview={false} busy={saving} error={editError} onSave={editing?saveEdit:create}/>
   </div>:<p role="alert">Catalogue edit permission is no longer available.</p>}
  </>:<>
  <header className="estimator-catalogue-header"><div><h2 id={titleId}>{embedded?(view==='standard'?'Standard materials':'Full catalogue'):'Material Catalogue'}</h2><p>{onUse?(itemLabel?'Add materials to '+itemLabel+'.':'Add materials to the current work draft.'):'Browse catalogue materials and their saved unit values.'}</p></div>
   <div className="estimator-catalogue-edit-actions">
    {departments.length>0&&<button type="button" className="primary-button" disabled={saving||adding!=null} onClick={()=>newMaterial()}>New material</button>}
    {!embedded&&<button type="button" disabled={saving||adding!=null} onClick={close}>Close</button>}
   </div></header>
  <div className="estimator-catalogue-filters">
   <div role="group" aria-label="Catalogue view">
    <button type="button" aria-pressed={view==='standard'} onClick={()=>changeView('standard')}>Standard</button>
    <button type="button" aria-pressed={view==='full'} onClick={()=>changeView('full')}>Full</button>
   </div>
   <label htmlFor={searchId}>Search <input id={searchId} ref={search} autoFocus type="search" value={query} placeholder="Description, code or alias" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
   {families.length>0&&<label>Family <select value={families.includes(family)?family:''} onChange={e=>{setFamily(e.target.value);setPage(0);}}><option value="">All families</option>{families.map(name=><option key={name}>{name}</option>)}</select></label>}
  </div>
  <p>{view==='standard'?'Standard shows the electrical starter set. Full searches every available catalogue record.':'Full shows all available catalogue records, including items outside Standard.'}</p>
  {error&&<p role="alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {restore&&catalogueManagement?.canArchive(restore)&&<button type="button" disabled={saving} onClick={()=>void archive(restore,true)}>Undo archive</button>}
  {matches.length>0?<div className="estimator-catalogue-results" role="region" aria-label="Scrollable material results" tabIndex={0}><table data-can-add={!!onUse} data-can-edit={!!onEditMaterial}>
   <caption className="estimator-catalogue-sr-only">{view==='standard'?'Standard':'Full'} catalogue search results</caption>
   <colgroup><col className="catalogue-description-col"/><col className="catalogue-unit-col"/><col className="catalogue-value-col"/><col className="catalogue-value-col"/>{onUse&&<col className="catalogue-action-col"/>}</colgroup>
   <thead><tr><th scope="col">Material</th><th scope="col">Unit</th><th scope="col">Unit cost</th><th scope="col">Hours/unit</th>{onUse&&<th scope="col">Draft</th>}</tr></thead>
   <tbody>{matches.map(material=>{
    const values=materialCatalogueValues(material);
    const label=material.material_code||'No catalogue code';
    return <tr key={material.id}><th scope="row">{material.name||'Unnamed material'} <small>{label}{material.catalogue_draft?' · Catalogue draft':''}</small>
     {canEdit(material)&&<div className="catalogue-row-actions" role="group" aria-label={'Manage '+(material.name||label)}>
      <button type="button" disabled={saving||adding!=null} aria-label={'Edit '+(material.name||label)} onClick={()=>{setStatus('');setError('');setEditError('');setEditing(material);}}>Edit</button>
      {departments.includes(material.division)&&<button type="button" disabled={saving||adding!=null} aria-label={'Duplicate '+(material.name||label)} onClick={()=>newMaterial(material)}>Duplicate</button>}
      {catalogueManagement?.canArchive(material)&&<button type="button" disabled={saving||adding!=null} aria-label={'Archive '+(material.name||label)} onClick={()=>{setReason('');setEditError('');setArchiving(material);}}>Archive</button>}
     </div>}</th><td>{material.unit||'—'}</td><td>{values.price}</td><td>{values.hours}</td>
     {onUse&&<td><button type="button" disabled={adding!=null} aria-label={(added.has(material.id)?'Add another ':'Add ')+(material.name||label)} onClick={()=>add(material)}>{adding===material.id?'Adding…':added.has(material.id)?'Add another':'Add'}</button></td>}
     </tr>;
   })}</tbody>
  </table></div>:<p role="status">{catalogue.length?'No matching materials. Try another search or switch catalogue views.':'No catalogue materials are available.'}</p>}
  {(page>0||hasMore)&&<footer className="estimator-catalogue-pagination" aria-label="Catalogue results pages">
   <button type="button" disabled={!page} onClick={()=>setPage(current=>current-1)}>Previous</button>
   {matches.length>0&&<span aria-live="polite">Results {page*CATALOGUE_PAGE_SIZE+1}–{page*CATALOGUE_PAGE_SIZE+matches.length}</span>}
   <button type="button" disabled={!hasMore} onClick={()=>setPage(current=>current+1)}>Next</button>
  </footer>}
  </>;
 return embedded?<section className="estimator-catalogue-embedded" aria-labelledby={titleId}>{content}</section>:<dialog ref={dialog} className="estimator-catalogue-dialog" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();e.stopPropagation();if(editing||creating||archiving)backToResults();else close();}}>{content}</dialog>;
}
