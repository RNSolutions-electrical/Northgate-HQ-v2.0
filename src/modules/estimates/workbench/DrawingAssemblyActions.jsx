import React,{useEffect,useRef,useState} from 'react';
import {DefaultRecipeReview,RecipePreview} from './DefaultRecipeLibrary.jsx';
import {listDefaultRecipes,readDefaultRecipe} from './defaultRecipeService.mjs';
import {prepareRecipe,reuseRecipe} from './defaultAssemblyRecipe.mjs';
import {regularAssemblyForDrawing} from './drawingAssemblies.mjs';
import './drawingAssemblyActions.css';

const fresh=()=>crypto.randomUUID();
const emptyLine=()=>({id:fresh(),name:'',qty:'1',unit:'EA',price:'',hours:'',notes:'',stage:'Rough-in',blankResourceKind:'material',fixed:false});
const values=v=>v===''||v==null?'Unresolved':String(v);
function AssemblyDialog({label,onClose,busy=false,children}){
 const dialog=useRef(null);
 useEffect(()=>{const node=dialog.current;node.showModal();return()=>{if(node.open)node.close();};},[]);
 return <dialog ref={dialog} className="editor assembly-work-dialog" aria-label={label} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <header><h2>{label}</h2><button type="button" disabled={busy} onClick={onClose}>Close</button></header>{children}
 </dialog>;
}
function ExistingAssembly({item,loadAssemblies,recipeClient,division,onUse,onUseAsNew,useLabel,onClose}){
 const [lists,setLists]=useState({regular:[],copies:[],errors:[]}),[loaded,setLoaded]=useState(false);
 const [picked,setPicked]=useState(null),[saving,setSaving]=useState(false),[error,setError]=useState(''),[query,setQuery]=useState('');
 const flight=useRef(false),current=useRef(true),request=useRef(0);
 const session=useRef({loadAssemblies,recipeClient,division}).current;
 useEffect(()=>{
  current.current=true;let active=true;
  Promise.allSettled([
   Promise.resolve().then(()=>session.loadAssemblies?.()??[]),
   Promise.resolve().then(async()=>session.recipeClient?listDefaultRecipes(await session.recipeClient(),session.division):[]),
  ]).then(([regular,copies])=>{
   if(!active)return;
   setLists({regular:regular.value??[],copies:copies.value??[],errors:[regular.status==='rejected'?'Regular assemblies could not load.':null,copies.status==='rejected'?'Saved Default copies could not load.':null].filter(Boolean)});
   setLoaded(true);
  });
  return()=>{active=false;current.current=false;request.current++;};
 },[session]);
 async function choose(row,copy){
  const token=++request.current;
  setError('');setPicked(null);
  try{
   if(!copy){setPicked({row,assembly:regularAssemblyForDrawing(row)});return;}
   const source=await readDefaultRecipe(await session.recipeClient(),row.id);
   const assembly={...reuseRecipe(source.recipe),recipeProvenance:{id:source.id??row.id,createdAt:source.created_at,source:'default_assembly_snapshot'}};
   if(current.current&&token===request.current)setPicked({row,assembly,recipe:source.recipe});
  }catch(e){if(current.current&&token===request.current)setError(e?.message||'Could not open this assembly.');}
 }
 async function use(handler){
  if(!picked||flight.current)return;
  flight.current=true;setSaving(true);setError('');
  try{if(await handler(picked.assembly)!==false)onClose();}
  catch(e){if(current.current)setError(e?.message||'Could not add this assembly.');}
  finally{flight.current=false;if(current.current)setSaving(false);}
 }
 const filtered=rows=>rows.filter(row=>String(row.name||'').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name));
 const regular=filtered(lists.regular),copies=filtered(lists.copies);
 return <AssemblyDialog label="Use existing assembly" onClose={onClose} busy={saving}>
  {item?<p>Review before adding resources to <strong>{item.name||'this work item'}</strong>. Adding to a selected draft keeps its existing resources, rates, quantities and drawing counts. No action here includes pricing in Estimate totals.</p>:<p>Review the assembly before making a new work draft. Nothing is included in Estimate totals.</p>}
  {lists.errors.map(message=><p role="alert" key={message}>{message}</p>)}{error&&<p role="alert">{error}</p>}
  {!loaded?<p role="status">Loading assembly library…</p>:<>
   <label>Find an assembly <input value={query} disabled={saving} onChange={event=>setQuery(event.target.value)}/></label>
   <div className="assembly-work-sources">
    {[['Regular Assembly Library',regular,false],['Saved Default copies',copies,true]].map(([title,rows,copy])=><section key={title}><h3>{title}</h3>
      {rows.length?<ul>{rows.map(row=><li key={row.id}><button type="button" disabled={saving} aria-pressed={picked?.row===row} onClick={()=>choose(row,copy)}>{row.name}</button></li>)}</ul>:<p>No matching assemblies.</p>}
    </section>)}
   </div>
  </>}
  {picked&&<section aria-label="Assembly preview">
   <h3>{picked.assembly.name}</h3>
   {picked.recipe?<RecipePreview recipe={picked.recipe}/>:<><p>Assembly quantity: {values(picked.assembly.qty)}. Prices and labor are saved snapshots.</p><ul>{picked.assembly.lines.map(line=><li key={line.id}>{line.name} · {values(line.qty)} {line.unit}{line.fixed?' (fixed total)':''} · Unit cost: {values(line.price)} · Hours/unit: {values(line.hours)}</li>)}</ul>{picked.assembly.laborRateOverride!=null&&<p>Saved labor rate override: ${picked.assembly.laborRateOverride}/hour.</p>}</>}
   <div className="assembly-work-actions">
    {onUse&&<button type="button" disabled={saving||(!picked.assembly.lines.length&&!picked.assembly.blankQuotes.length)} onClick={()=>use(onUse)}>{saving?'Saving…':useLabel||(item?'Add resources to work draft':'Use as a new work draft')}</button>}
    {onUseAsNew&&<button type="button" disabled={saving||(!picked.assembly.lines.length&&!picked.assembly.blankQuotes.length)} onClick={()=>use(onUseAsNew)}>Use as a new work draft</button>}
   </div>
  </section>}
 </AssemblyDialog>;
}
function CreateAssembly({onClose,onReview,initial,document}){
 const [draft,setDraft]=useState(()=>initial??{name:'',qty:'1',lines:[emptyLine()],blankQuotes:[]});
 const [error,setError]=useState('');
 const patch=fields=>setDraft(previous=>({...previous,...fields}));
 const patchLine=(id,fields)=>setDraft(previous=>({...previous,lines:previous.lines.map(row=>row.id===id?{...row,...fields}:row)}));
 return <AssemblyDialog label="Create new assembly" onClose={onClose}>
  <p>Build a reusable assembly from scratch. It won’t change this estimate or work item. Review it before saving a new copy to the library.</p>
  {error&&<p role="alert">{error}</p>}
  <form onSubmit={event=>{event.preventDefault();try{prepareRecipe(draft,document,{acknowledgeSharedReview:true});onReview(draft);}catch(error){setError(error.message||'Check the assembly details before continuing.');}}}>
   <label>Assembly name <input required maxLength={300} value={draft.name} onChange={event=>patch({name:event.target.value})}/></label>
   <label>Default work quantity <input required type="number" min="0.000001" step="any" value={draft.qty} onChange={event=>patch({qty:event.target.value})}/></label>
   {draft.lines.map((row,index)=><fieldset key={row.id}><legend>Resource {index+1}</legend><div className="assembly-work-create-row">
    <label>Resource type <select value={row.blankResourceKind} onChange={event=>patchLine(row.id,event.target.value==='labor'?{blankResourceKind:'labor',unit:'HR',price:'0'}:{blankResourceKind:'material',unit:'EA',price:''})}><option value="material">Material</option><option value="labor">Labor</option></select></label>
    <label>Description <input required maxLength={160} value={row.name} onChange={event=>patchLine(row.id,{name:event.target.value})}/></label>
    <label>Quantity <input required type="number" min="0" step="any" value={row.qty} onChange={event=>patchLine(row.id,{qty:event.target.value})}/></label>
    <label>Unit <input required maxLength={30} value={row.unit} onChange={event=>patchLine(row.id,{unit:event.target.value})}/></label>
    <label>Unit cost <input required readOnly={row.blankResourceKind==='labor'} type="number" min="0" step="any" value={row.price} onChange={event=>patchLine(row.id,{price:event.target.value})}/></label>
    <label>Hours per unit <input required type="number" min="0" step="any" value={row.hours} onChange={event=>patchLine(row.id,{hours:event.target.value})}/></label>
    <label><input type="checkbox" checked={row.fixed} onChange={event=>patchLine(row.id,{fixed:event.target.checked})}/> Fixed total</label>
    <button type="button" disabled={draft.lines.length<=1} onClick={()=>setDraft(previous=>({...previous,lines:previous.lines.filter(line=>line.id!==row.id)}))}>Remove resource</button>
   </div></fieldset>)}
   <p><button type="button" onClick={()=>setDraft(previous=>({...previous,lines:[...previous.lines,emptyLine()]}))}>Add resource</button> <button type="submit">Review library copy</button></p>
  </form>
 </AssemblyDialog>;
}
export default function DrawingAssemblyActions({item,document,loadAssemblies,recipeClient,recipeDivision,onUse,onUseAsNew,useLabel,disabled,canApply=true,onDialogChange}){
 const [mode,setMode]=useState(''),[created,setCreated]=useState(null);
 const notify=useRef(onDialogChange);notify.current=onDialogChange;
 useEffect(()=>()=>notify.current?.(false),[]);
 const toggle=next=>{setMode(next);onDialogChange?.(!!next);};
 const close=()=>{setCreated(null);toggle('');};

 const canShare=typeof recipeClient==='function'&&!!recipeDivision&&!!document;
 if(!canShare&&!loadAssemblies)return null;
 return <div className="assembly-work-actions" role="group" aria-label="Assembly actions">
  {canShare&&<button type="button" disabled={disabled} onClick={()=>toggle('create')}>Create new assembly</button>}
  {(recipeClient||loadAssemblies)&&<button type="button" disabled={disabled||(!onUseAsNew&&(!canApply||!onUse))} onClick={()=>toggle('pick')}>Use existing assembly</button>}
  {canShare&&<button type="button" disabled={disabled||!item?.name?.trim()||(!item?.lines?.length&&!item?.blankQuotes?.some(q=>q.mode!=='reference'))} onClick={()=>toggle('save')}>Save item as new assembly</button>}
  {mode==='create'&&<CreateAssembly initial={created} document={document} onClose={close} onReview={draft=>{setCreated(draft);toggle('review');}}/>}
  {mode==='pick'&&<ExistingAssembly item={item} loadAssemblies={loadAssemblies} recipeClient={recipeClient} division={recipeDivision} onUse={canApply?onUse:undefined} onUseAsNew={onUseAsNew} useLabel={useLabel} onClose={close}/>}
  {(mode==='save'||mode==='review')&&canShare&&<DefaultRecipeReview item={mode==='review'?created:item} document={document} client={recipeClient} division={recipeDivision} onClose={close}/>}
 </div>;
}
