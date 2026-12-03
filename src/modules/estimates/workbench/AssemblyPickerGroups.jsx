import React from 'react';
import {groupAssemblyPickerRows} from './assemblyCategories.mjs';

export default function AssemblyPickerGroups({rows,query,disabled,selected,onChoose}){
 const groups=groupAssemblyPickerRows(rows,query);
 if(!groups.length)return <p role="status">No matching assemblies.</p>;
 return <div className="assembly-work-sources" aria-label="Assembly categories">
  {groups.map(group=><section key={group.title} aria-label={group.title}><h3>{group.title}</h3><ul>
   {group.rows.map(row=><li key={row.pickerKey??row.id}><button type="button" disabled={disabled} aria-pressed={selected===(row.pickerKey??row.id)} onClick={()=>onChoose(row)}>{row.name}</button>
    {row.pickerSource&&<small> {row.pickerSource}</small>}</li>)}
  </ul></section>)}
 </div>;
}
