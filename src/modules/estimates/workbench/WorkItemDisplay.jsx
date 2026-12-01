import React,{useEffect,useMemo,useState} from 'react';
import {id} from './model.mjs';
import {workItemSections} from './workItemDisplay.mjs';

export default function WorkItemDisplay({document,locked,reviewOnly,include,renderItem,onChange}){
 const [organizing,setOrganizing]=useState(false);
 const [name,setName]=useState(''),[rename,setRename]=useState(null);
 const sections=useMemo(()=>workItemSections(document),[document]);
 const groups=sections.filter(s=>s.id);
 const controls=organizing&&!locked;
 useEffect(()=>{if(locked)setRename(null);},[locked]);
 const usable=(value,except)=>value.trim()&&!groups.some(g=>g.id!==except&&g.name.toLowerCase()===value.trim().toLowerCase());
 function addGroup(){
  if(!usable(name))return;
  onChange({type:'create',groupId:id(),name});setName('');
 }
 function renameGroup(){
  if(!rename||!usable(rename.name,rename.id))return;
  onChange({type:'rename',groupId:rename.id,name:rename.name});setRename(null);
 }
 const workName=item=>item.name||'Untitled work item';
 const move=(name,type,change,index,length)=><span className="work-display-move" role="group" aria-label={'Move '+name}><button type="button" disabled={index===0||(reviewOnly&&type==='moveItem')} aria-label={'Move '+name+' up'} title="Move up" onClick={()=>onChange({type,...change,direction:-1})}>↑</button><button type="button" disabled={index===length-1||(reviewOnly&&type==='moveItem')} aria-label={'Move '+name+' down'} title="Move down" onClick={()=>onChange({type,...change,direction:1})}>↓</button></span>;
 return <div className="work-display">
  {!locked&&(groups.length>0||sections.some(s=>s.rows.length))&&<div className="actions"><button type="button" aria-expanded={controls} onClick={()=>{setOrganizing(!organizing);setRename(null);}}>{controls?'Done organizing':'Organize work items'}</button>{controls&&<small>Display only. Save the estimate draft to keep this layout. {reviewOnly&&'Turn off the review filter to rearrange items.'}</small>}</div>}
  {controls&&<div className="work-display-bar"><label>New group <input placeholder="e.g. Receptacles and wire" value={name} maxLength={80} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addGroup();}}}/></label><button type="button" onClick={addGroup} disabled={!usable(name)}>Add group</button></div>}
  {sections.map((section,index)=>{
   const shown=section.rows.filter(({item})=>include(item));
   if(!shown.length&&(!controls||!section.id))return null;
   const heading=section.id||groups.length>0;
   return <section key={section.id||'unassigned'} className={heading?'work-display-section':undefined} aria-label={section.id?section.name:'Ungrouped work items'}>
    {heading&&<div className="work-display-bar"><h3>{section.name} <small>({section.rows.length})</small></h3>{controls&&section.id&&<>
     {rename?.id===section.id?<><label>Group name <input value={rename.name} maxLength={80} onChange={e=>setRename({...rename,name:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();renameGroup();}if(e.key==='Escape')setRename(null);}}/></label><button type="button" disabled={!usable(rename.name,section.id)} onClick={renameGroup}>Save name</button><button type="button" onClick={()=>setRename(null)}>Cancel rename</button></>:<button type="button" aria-label={'Rename '+section.name} onClick={()=>setRename({id:section.id,name:section.name})}>Rename</button>}
     {move(section.name,'moveGroup',{groupId:section.id},index,groups.length)}
     <button type="button" aria-label={'Remove group '+section.name} title="Remove group; keep all work items" onClick={()=>{if(rename?.id===section.id)setRename(null);onChange({type:'remove',groupId:section.id});}}>Remove group</button>
    </>}</div>}
    {!shown.length&&controls&&<small>{section.rows.length?'No items match the review filter.':'No work items yet. Assign items using their Group controls.'}</small>}
    <div className="blank-line-list">{shown.map(({entry,item})=>{
     const rowIndex=section.rows.findIndex(row=>row.item.id===item.id), label=workName(item);
     return renderItem(entry,item,controls?<div className="work-display-item-controls">
      {!!groups.length&&<label>Group <select aria-label={'Group for '+label} value={section.id} onChange={e=>onChange({type:'assign',itemId:item.id,groupId:e.target.value})}><option value="">Ungrouped</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
      {move(label,'moveItem',{itemId:item.id},rowIndex,section.rows.length)}
     </div>:null);
    })}</div>
   </section>;
  })}
 </div>;
}
