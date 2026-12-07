import {useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,ShoppingCart} from 'lucide-react';
import {balance,requestRfqRows} from '../../forms/materialRequestRows.mjs';
import {supplierRfqCsv,supplierRfqPdf} from '../../forms/supplierMaterialPricingV1.mjs';
import {materialStockroomPdf} from '../../forms/materialStockroomV1.mjs';
import './materialRequest.css';

const empty=()=>({active:'',drafts:{}});
const jobKey=job=>'job:'+job.trim().toUpperCase();
function read(key){
 try { const x=JSON.parse(localStorage.getItem(key)||'null'); return x?.drafts && typeof x.active==='string'?x:empty(); }catch{return empty();}
}
export function useMaterialRequest(user,division){
 const key=user?'hq.material-request.v1:'+JSON.stringify([user,division]):'';
 const [cache,setCache]=useState(()=>({key,data:key?read(key):empty()}));
 const [open,setOpen]=useState(false);
 const [storageError,setStorageError]=useState(false);
 const data=cache.key===key?cache.data:empty();
 useEffect(()=>{if(cache.key!==key){setCache({key,data:key?read(key):empty()});return;}
  if(key){try{localStorage.setItem(key,JSON.stringify(cache.data));setStorageError(false);}catch{setStorageError(true);}}},[key,cache]);
 const change=callback=>setCache(prev=>prev.key!==key?prev:{key,data:callback(prev.data)});
 const job=data.drafts[data.active];
 const update=callback=>change(d=>d.drafts[d.active]?{...d,drafts:{...d.drafts,[d.active]:callback(d.drafts[d.active])}}:d);
 const pick=ref=>change(d=>({...d,active:ref}));
 const create=label=>{const ref=jobKey(label);if(!label.trim())return;
  change(d=>({...d,active:ref,drafts:{...d.drafts,[ref]:d.drafts[ref]??{job:label.trim(),lines:[]}}}));};
 const blank=()=>({id:crypto.randomUUID(),description:'',part:'',unit:'EA',needed:'1',onHand:'',pulled:''});
 function insert(fields){
  const candidate={...blank(),...fields};
  change(d=>{
   const active=d.active||'unassigned', current=d.drafts[active]??{job:'Unassigned draft',lines:[]};
   if(candidate.catalogueId&&current.lines.some(x=>x.catalogueId===candidate.catalogueId))return {...d,active};
   return {...d,active,drafts:{...d.drafts,[active]:{...current,lines:[...current.lines,candidate]}}};
  });
 }
 function assign(label){
  const ref=jobKey(label);if(!label.trim())return;
  change(d=>{
   const unassigned=d.drafts.unassigned;
   if(!unassigned || Object.hasOwn(d.drafts,ref))return d;
   const {unassigned:_unused,...drafts}=d.drafts;
   return {active:ref,drafts:{...drafts,[ref]:{...unassigned,job:label.trim()}}};
  });
 }
 return {data,job,open,setOpen,pick,create,assign,update,storageError,
  addOneOff:()=>insert({}),
  addCatalogue:item=>insert({catalogueId:item.id,description:item.name,part:item.material_code||'',unit:item.unit_of_measure||'EA'})};
}
const fileName=(job,form,ext)=>((job.replace(/[^a-z0-9 -]/gi,'').trim()||'job')+' - '+form+'.'+ext);
function save(payload,type,name){
 const url=URL.createObjectURL(new Blob([payload],{type}));
 const a=document.createElement('a'); a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function MaterialRequestPanel({request}){
 const [ref,setRef]=useState(''),[mode,setMode]=useState('shortage'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const {data,job}=request;
 const bodyId=useId(),toggle=useRef(null),count=job?.lines.length??0;
 const setRow=(id,patch)=>request.update(d=>({...d,lines:d.lines.map(r=>r.id===id?{...r,...patch}:r)}));
 async function output(kind){
  setBusy(true);setError('');
  try{
   if(data.active==='unassigned')throw Error('Enter and assign a job number or reference first.');
   if(kind==='stock'){
    const lines=job.lines;
    if(!lines.length)throw Error('Add materials before printing the checklist.');
    for(const row of lines){
     balance(row);
     if(!row.description.trim()||!row.unit.trim()||Number(row.needed)<=0)throw Error('Enter a description, unit and positive quantity for every material.');
    }
    save(await materialStockroomPdf(job),'application/pdf',fileName(job.job,'Stockroom Checklist','pdf'));
   } else {
    const rows=requestRfqRows(job.lines,mode);
    if(kind==='csv')save(supplierRfqCsv(rows),'text/csv;charset=utf-8',fileName(job.job,'Supplier Material Pricing','csv'));
    else save(await supplierRfqPdf(rows),'application/pdf',fileName(job.job,'Supplier Material Pricing','pdf'));
   }
  }catch(e){setError(e.message);} finally{setBusy(false);}
 }
 return <aside className="card material-request" aria-label="Material Request cart" onKeyDown={e=>{if(request.open&&e.key==='Escape'){e.stopPropagation();request.setOpen(false);toggle.current?.focus();}}}>
  <button ref={toggle} type="button" className="secondary-button material-request-toggle" aria-expanded={request.open} aria-controls={bodyId} onClick={()=>request.setOpen(!request.open)}>
   <ShoppingCart size={17} aria-hidden="true"/><span>Material Request</span>
   <span className="material-request-count" aria-live="polite" aria-label={`${count} material lines`}>{count}</span>
   <ChevronDown className="material-request-chevron" size={16} aria-hidden="true"/>
  </button>
  <div className="material-request-body" id={bodyId} hidden={!request.open}>
   <p className="material-request-note">Drafts stay in this browser. Nothing changes stock or sends to a supplier.</p>
   {request.storageError&&<p role="alert">This browser could not save the draft. Keep this page open and export before leaving.</p>}
   <div className="material-request-actions">
    <label>Saved job lists<select value={data.active} onChange={e=>request.pick(e.target.value)}><option value="">Select a draft</option>{Object.entries(data.drafts).map(([k,d])=><option key={k} value={k}>{d.job}</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();if(data.active==='unassigned'){if(Object.hasOwn(data.drafts,jobKey(ref))){setError('A list already exists for that job; enter a different reference or open the saved draft.');return;}request.assign(ref);}else request.create(ref);setError('');setRef('');}}>
     <label>Job number or reference<input value={ref} maxLength={60} required onChange={e=>setRef(e.target.value)} /></label>
     <button type="submit" className="secondary-button">{data.active==='unassigned'?'Assign draft to job':'Open or start list'}</button>
    </form>
    <button type="button" className="secondary-button" onClick={request.addOneOff}>Add one-off material</button>
   </div>
   {job&&<>
    <p aria-live="polite">{job.job}: {job.lines.length} material line(s)</p>
    <div className="material-request-lines">{job.lines.map((r,i)=>{
     let shortage='—';try{shortage=balance(r);}catch{}
     return <fieldset key={r.id}><legend>Material {i+1}</legend><div className="material-request-line">
      {[['description','Material',150],['part','Catalogue / part #',48],['unit','Unit',12],['needed','Need',10],['onHand','On hand',10],['pulled','Pulled',10]].map(([k,label,maxLength])=><label key={k}>{label}<input value={r[k]} maxLength={maxLength} inputMode={['needed','onHand','pulled'].includes(k)?'decimal':undefined} onChange={e=>setRow(r.id,{[k]:e.target.value})}/></label>)}
      <div>To order<strong>{shortage}</strong></div>
      <button type="button" className="secondary-button" aria-label={`Remove material ${i+1}`} onClick={()=>request.update(d=>({...d,lines:d.lines.filter(x=>x.id!==r.id)}))}>Remove</button>
     </div></fieldset>;
    })}</div>
    <div className="material-request-actions">
     <button type="button" className="secondary-button" disabled={busy} onClick={()=>output('stock')}>Stockroom checklist PDF</button>
     <label>Vendor quote quantities<select value={mode} onChange={e=>setMode(e.target.value)}><option value="shortage">To order only</option><option value="all">All needed</option></select></label>
     <button type="button" className="secondary-button" disabled={busy} onClick={()=>output('pdf')}>Vendor pricing PDF</button>
     <button type="button" className="secondary-button" disabled={busy} onClick={()=>output('csv')}>Vendor pricing CSV</button>
    </div>
   </>}
   {error&&<p role="alert">{error}</p>}
  </div>
 </aside>;
}
