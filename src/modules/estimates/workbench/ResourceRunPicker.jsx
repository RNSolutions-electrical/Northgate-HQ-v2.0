import React,{useState} from 'react';
import {FieldHelp} from './FieldHelp.jsx';
import {describeResourceRun,isFeetUnit} from './resourceRunQuantity.mjs';

export default function ResourceRunPicker({line,drawingCounts,itemNames,locked,onAttach,onDetach,onSetFeet}){
 const link=line.drawingRunQuantity,pkg=drawingCounts?.package,runs=drawingCounts?.runs||[];
 const [selection,setSelection]=useState(null),[factor,setFactor]=useState(null);
 const runId=selection??(link?.packageId===pkg?.id?link?.runId:'')??'';
 const run=runs.find(row=>row.id===runId),multiplier=factor??String(link?.multiplier??1);
 const latest=link?.packageId===pkg?.id?runs.find(row=>row.id===link?.runId):null;
 const changed=latest&&latest.feet!==link.feet;
 const validMultiplier=/^\d+(?:\.\d{1,3})?$/.test(multiplier)&&Number(multiplier)>0;
 if(!isFeetUnit(line.unit)&&!link)return <small>Drawing takeoff is available for material priced per LF. {onSetFeet&&!locked&&<button type="button" onClick={onSetFeet}>Set material unit to LF</button>}</small>;
 return <div className="editor" style={{padding:'.55rem',margin:'.35rem 0'}} aria-label={'Drawing length: '+(line.name||'Unnamed material')}>
  {link&&<p><strong>{describeResourceRun(line)}</strong><br/><small>
   {changed?'The current run measures '+latest.feet+' LF. Apply it again to update the carried length.':
    !latest?'Source not in the latest marked package. The saved footage is retained.':'Saved footage does not change when the drawing is edited.'}
  </small></p>}
  <label>Drawing run <select value={run?.id||''} onChange={e=>setSelection(e.target.value)} disabled={locked||!runs.length}>
   <option value="">Choose a saved run</option>
   {runs.map(row=><option key={row.id} value={row.id}>R{row.number} · {row.feet} LF · {itemNames.get(row.item)||'Other work item'} · {row.location}</option>)}
  </select></label>
  {!runs.length&&<small>Save a linear run in Drawing Coverage first.</small>}
  {run&&<div>
   <div className="estimate-field-help-row">
    <label>Lengths per run <input inputMode="decimal" size="6" value={multiplier} disabled={locked} onChange={e=>setFactor(e.target.value)}/></label>
    <FieldHelp label="Lengths per run">How many full lengths of this material follow the selected route? On a 40-foot run, use 1 for 40 LF of conduit or 3 for 120 LF of wire (three conductors). This applies only to this material line. The work item quantity and fittings stay as entered.</FieldHelp>
   </div>
  </div>}
  <button type="button" disabled={locked||!run||!validMultiplier} onClick={()=>onAttach(run,pkg,multiplier)}>{link?'Update drawing length':'Use drawing length'}</button>
  {link&&<button type="button" disabled={locked} onClick={()=>{onDetach();setSelection('');setFactor(null);}}>Remove link, keep footage</button>}
  {!link&&runs.length>0&&<small>Only this line uses the run. Use cost and labor per foot, and enter 3 lengths per run for three conductors.</small>}
 </div>;
}
