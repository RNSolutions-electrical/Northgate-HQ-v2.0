import {useMemo,useState} from 'react';
import {builderCatalogueOptions,selectedBuilderCatalogueEntries} from './builderCatalogue.mjs';

export default function BuilderCatalogueStarter({kind,catalogue,lines,onAdd}){
 const options=useMemo(()=>builderCatalogueOptions(kind,catalogue),[kind,catalogue]);
 const [selection,setSelection]=useState({}),[status,setStatus]=useState('');
 if(!options.length)return null;
 function add(){
  const {selected,issues}=selectedBuilderCatalogueEntries(options,selection,lines);
  if(selected.length)onAdd(selected);
  setStatus([selected.length?'Added '+selected.length+' catalog '+(selected.length===1?'line':'lines')+'. Saved unit costs and labor are used where available.':'',...issues].filter(Boolean).join(' '));
 }
 return <details className="eb-box" open><summary>Build from catalog</summary>
  <p>Choose the exact parts you want. Each selected part uses the carried count. Add anything else needed for the installation below.</p>
  <div className="eb-row">
   {options.map(group=><label key={group.key}>{group.label}<select value={selection[group.key]||''} onChange={event=>{setStatus('');setSelection({...selection,[group.key]:event.target.value});}}>
    <option value="">{group.rows.length?'Choose a catalog item':'No matching catalog items'}</option>
    {group.rows.map(row=><option value={row.id} key={row.id}>{row.name}{row.material_code?' · '+row.material_code:''}</option>)}
   </select></label>)}
   <button type="button" onClick={add} disabled={options.some(g=>g.required&&!selection[g.key])}>Add catalog parts</button>
  </div>
  <p>Missing catalog prices or labor stay unresolved. Nothing changes the catalog or the Estimate totals automatically.</p>
  {status&&<p role="status">{status}</p>}
 </details>;
}
