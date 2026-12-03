import React,{useRef,useState} from 'react';

const fields=['name','qty','unit','price','hours','fixed'];
const valueOf=(line,key)=>key==='fixed'?line.fixed===true:line[key]==null?'':String(line[key]);
const values=line=>Object.fromEntries(fields.map(key=>[key,valueOf(line,key)]));

// Edit the native Estimate resource in place. Do not materialize a second Beta
// row: that would lose the saved costing basis or carry both copies.
export default function SharedAssemblyMaterialRow({line,onCommit}){
 const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const flight=useRef(false);
 const shown=draft?.fields||values(line);
 const change=(key,value)=>setDraft(previous=>({original:previous?.original||line,fields:{...(previous?.fields||values(line)),[key]:value}}));
 async function save(remove=false){
  if(flight.current||(!remove&&!draft))return;
  if(remove&&!window.confirm('Remove this material from the work draft? The saved assembly will not change.'))return;
  flight.current=true;setBusy(true);setError('');
  try{
   const original=draft?.original||line;
   const patch=Object.fromEntries(fields.filter(key=>shown[key]!==valueOf(original,key)).map(key=>[key,shown[key]]));
   await onCommit({resourceId:line.id,original,patch,remove});
   setDraft(null);
  }catch(e){setError(e?.message||'The material could not be saved.');}
  finally{flight.current=false;setBusy(false);}
 }
 const input=(key,label,extra={})=><label>{label}<input {...extra} value={shown[key]} disabled={busy} onChange={e=>change(key,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void save();}}}/></label>;
 const numeric={type:'number',min:0,step:'any'};
 return <tr>
  <td>{input('name','Material name',{maxLength:1000,readOnly:!!line.drawingRunQuantity})}<small>Shared work draft</small></td>
  <td>{input('qty','Quantity factor',{...numeric,readOnly:!!line.drawingRunQuantity})}</td>
  <td><label>Quantity basis<select disabled={busy||!!line.drawingRunQuantity} value={shown.fixed?'fixed':'work'} onChange={e=>change('fixed',e.target.value==='fixed')}><option value="fixed">Fixed qty</option><option value="work">Per work unit</option></select></label></td>
  <td>{input('unit','Vendor / labor unit',{maxLength:100,readOnly:!!line.drawingRunQuantity})}</td>
  <td>{input('price','Unit price',{...numeric,placeholder:line.priceNotApplicable?'N/A':'Unresolved'})}</td>
  <td>{input('hours','Hours per unit',{...numeric,placeholder:line.hoursNotApplicable?'N/A':'Unresolved'})}</td>
  <td>—</td><td>See Estimate</td>
  <td><button type="button" disabled={busy||!draft} onClick={()=>void save()}>{busy?'Saving…':'Save row'}</button>
   <button type="button" disabled={busy} onClick={()=>void save(true)}>Remove</button>
   {draft&&<button type="button" disabled={busy} onClick={()=>{setDraft(null);setError('');}}>Reset row</button>}
   {error&&<p role="alert">{error}</p>}</td>
 </tr>;
}
