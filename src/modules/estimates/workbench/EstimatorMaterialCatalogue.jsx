import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {catalogueFamilies,cataloguePage,materialCatalogueValues,CATALOGUE_PAGE_SIZE} from './estimatorCatalogueView.mjs';
import './estimatorMaterialCatalogue.css';

export default function EstimatorMaterialCatalogue({catalogue=[],initialView='standard',onClose,onUse,itemLabel,onDialogChange}){
 const [view,setView]=useState(initialView==='full'?'full':'standard');
 const [query,setQuery]=useState(''),[family,setFamily]=useState(''),[page,setPage]=useState(0);
 const [adding,setAdding]=useState(null),[added,setAdded]=useState(new Set()),[status,setStatus]=useState(''),[error,setError]=useState('');
 const dialog=useRef(null),busy=useRef(false),mounted=useRef(false);
 const titleId=useId(),searchId=useId();
 const families=useMemo(()=>catalogueFamilies(catalogue,view),[catalogue,view]);
 const {matches,hasMore}=useMemo(()=>cataloguePage(catalogue,{view,query,family,page}),[catalogue,view,query,family,page]);

 useEffect(()=>{
  const node=dialog.current;
  mounted.current=true;
  node.showModal();
  return()=>{mounted.current=false;if(node.open)node.close();};
 },[]);
 useEffect(()=>{onDialogChange?.(!!adding);return()=>onDialogChange?.(false);},[adding,onDialogChange]);
 function close(){if(!busy.current)onClose?.();}
 function changeView(next){setView(next);setFamily('');setPage(0);}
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
 return <dialog ref={dialog} className="estimator-catalogue-dialog" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();close();}}>
  <header className="estimator-catalogue-header"><div><h2 id={titleId}>Material Catalogue</h2><p>{onUse?(itemLabel?'Add materials to '+itemLabel+'.':'Add materials to the current work draft.'):'Browse catalogue materials and their saved unit values.'}</p></div>
   <button type="button" disabled={adding!=null} onClick={close}>Close</button></header>
  <div className="estimator-catalogue-filters">
   <div role="group" aria-label="Catalogue view">
    <button type="button" aria-pressed={view==='standard'} onClick={()=>changeView('standard')}>Standard</button>
    <button type="button" aria-pressed={view==='full'} onClick={()=>changeView('full')}>Full</button>
   </div>
   <label htmlFor={searchId}>Search <input id={searchId} autoFocus type="search" value={query} placeholder="Description, code or alias" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
   {families.length>0&&<label>Family <select value={families.includes(family)?family:''} onChange={e=>{setFamily(e.target.value);setPage(0);}}><option value="">All families</option>{families.map(name=><option key={name}>{name}</option>)}</select></label>}
  </div>
  <p>{view==='standard'?'Standard shows the electrical starter set. Full searches every available catalogue record.':'Full shows all available catalogue records, including items outside Standard.'}</p>
  {error&&<p role="alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {matches.length>0?<div className="estimator-catalogue-results"><table>
   <caption className="estimator-catalogue-sr-only">{view==='standard'?'Standard':'Full'} catalogue search results</caption>
   <thead><tr><th scope="col">Material</th><th scope="col">Unit</th><th scope="col">Unit cost</th><th scope="col">Hours/unit</th>{onUse&&<th scope="col">Draft</th>}</tr></thead>
   <tbody>{matches.map(material=>{
    const values=materialCatalogueValues(material);
    const label=material.material_code||'No catalogue code';
    return <tr key={material.id}><th scope="row">{material.name||'Unnamed material'} <small>{label}{material.catalogue_draft?' · Catalogue draft':''}</small></th><td>{material.unit||'—'}</td><td>{values.price}</td><td>{values.hours}</td>
     {onUse&&<td><button type="button" disabled={adding!=null} aria-label={(added.has(material.id)?'Add another ':'Add ')+(material.name||label)} onClick={()=>add(material)}>{adding===material.id?'Adding…':added.has(material.id)?'Add another':'Add'}</button></td>}</tr>;
   })}</tbody>
  </table></div>:<p role="status">{catalogue.length?'No matching materials. Try another search or switch catalogue views.':'No catalogue materials are available.'}</p>}
  {(page>0||hasMore)&&<footer className="estimator-catalogue-pagination" aria-label="Catalogue results pages">
   <button type="button" disabled={!page} onClick={()=>setPage(current=>current-1)}>Previous</button>
   {matches.length>0&&<span aria-live="polite">Results {page*CATALOGUE_PAGE_SIZE+1}–{page*CATALOGUE_PAGE_SIZE+matches.length}</span>}
   <button type="button" disabled={!hasMore} onClick={()=>setPage(current=>current+1)}>Next</button>
  </footer>}
 </dialog>;
}
