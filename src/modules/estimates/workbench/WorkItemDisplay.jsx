import React,{useEffect,useMemo,useState} from 'react';
import {id} from './model.mjs';
import {workItemSections} from './workItemDisplay.mjs';

export default function WorkItemDisplay({document,locked,reviewOnly,include,renderItem,onChange}){
 const [organizing,setOrganizing]=useState(false);
 const [name,setName]=useState(''),[edit,setEdit]=useState(null);
 const sections=useMemo(()=>workItemSections(document),[document]);
 const groups=sections.filter(s=>s.id);
 const controls=organizing&&!locked;
 useEffect(()=>{if(locked){setEdit(null);setOrganizing(false);}},[locked]);
 const usable=(value,siblings,except)=>value.trim()&&!siblings.some(g=>g.id!==except&&g.name.toLowerCase()===value.trim().toLowerCase());
 function addGroup(){
  if(!usable(name,groups))return;
  onChange({type:'create',groupId:id(),name});setName('');
 }
 function saveEdit(section,siblings){
  const creating=edit.type==='create';
  if(!usable(edit.name,creating?section.children:siblings,creating?undefined:section.id))return;
  onChange(creating?{type:'create',groupId:id(),parentId:section.id,name:edit.name}:{type:'rename',groupId:section.id,name:edit.name});
  setEdit(null);
 }
 const move=(name,type,change,index,length)=><span className="work-display-move" role="group" aria-label={'Move '+name}><button type="button" disabled={index===0||(reviewOnly&&type==='moveItem')} aria-label={'Move '+name+' up'} title="Move up" onClick={()=>onChange({type,...change,direction:-1})}>↑</button><button type="button" disabled={index===length-1||(reviewOnly&&type==='moveItem')} aria-label={'Move '+name+' down'} title="Move down" onClick={()=>onChange({type,...change,direction:1})}>↓</button></span>;
 function renderSection(section,index,siblings,parent){
  const children=section.children||[];
  const shown=section.rows.filter(({item})=>include(item));
  if(!shown.length&&!children.some(child=>child.rows.some(({item})=>include(item)))&&(!controls||!section.id))return null;
  const heading=section.id||groups.length>0;
  const isEditing=edit?.id===section.id;
  const kind=parent?'subgroup':'group';
  const path=parent?parent.name+' / '+section.name:section.name;
  const currentGroup=parent||section;
  const total=section.rows.length+children.reduce((n,child)=>n+child.rows.length,0);
  const Heading=parent?'h4':'h3';
  return <section key={section.id||'unassigned'} className={heading?'work-display-section'+(parent?' work-display-subgroup':section.id?' work-display-group':''):undefined} aria-label={section.id?path:'Ungrouped work items'}>
   {heading&&<div className="work-display-bar"><Heading>{section.name} <small>({total})</small></Heading>{controls&&section.id&&<>
    {isEditing?<><label>{edit.type==='create'?'New subgroup':'Name'} <input autoFocus value={edit.name} maxLength={80} onChange={e=>setEdit({...edit,name:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();saveEdit(section,siblings);}if(e.key==='Escape')setEdit(null);}}/></label><button type="button" disabled={!usable(edit.name,edit.type==='create'?children:siblings,edit.type==='rename'?section.id:undefined)} onClick={()=>saveEdit(section,siblings)}>{edit.type==='create'?'Save subgroup':'Save name'}</button><button type="button" onClick={()=>setEdit(null)}>Cancel</button></>:<>
     {!parent&&<button type="button" aria-label={'Add subgroup to '+path} onClick={()=>setEdit({type:'create',id:section.id,name:''})}>Add subgroup</button>}
     <button type="button" aria-label={'Rename '+path} onClick={()=>setEdit({type:'rename',id:section.id,name:section.name})}>Rename</button>
    </>}
    {move(path,'moveGroup',{groupId:section.id},index,siblings.length)}
    <button type="button" aria-label={'Remove '+kind+' '+path} title={parent?'Remove subgroup; move its items to '+parent.name:'Remove group and its subgroups; move items to Ungrouped'} onClick={()=>{if(isEditing||children.some(child=>child.id===edit?.id))setEdit(null);onChange({type:'remove',groupId:section.id});}}>Remove {kind}</button>
   </>}</div>}
   {!shown.length&&controls&&!children.length&&<small>{total?'No items match the review filter.':'No work items yet. Assign items using their Group or Subgroup controls.'}</small>}
   {!!shown.length&&<div className="blank-line-list">{shown.map(({entry,item})=>{
    const label=item.name||'Untitled work item';
    const rowIndex=section.rows.findIndex(row=>row.item.id===item.id);
    return renderItem(entry,item,controls?<div className="work-display-item-controls">
     {!!groups.length&&<label>Group <select aria-label={'Group for '+label} value={currentGroup.id} onChange={e=>onChange({type:'assign',itemId:item.id,groupId:e.target.value})}><option value="">Ungrouped</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
     {!!currentGroup.children?.length&&<label>Subgroup <select aria-label={'Subgroup for '+label} value={parent?section.id:''} onChange={e=>onChange({type:'assign',itemId:item.id,groupId:e.target.value||currentGroup.id})}><option value="">No subgroup</option>{currentGroup.children.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
     {move(label,'moveItem',{itemId:item.id},rowIndex,section.rows.length)}
    </div>:null);
   })}</div>}
   {children.map((child,childIndex)=>renderSection(child,childIndex,children,section))}
  </section>;
 }
 return <div className="work-display">
  {!locked&&(groups.length>0||sections.some(s=>s.rows.length))&&<div className="actions"><button type="button" aria-expanded={controls} onClick={()=>{setOrganizing(!organizing);setEdit(null);}}>{controls?'Done organizing':'Organize work items'}</button>{controls&&<small>Display only. Save the estimate draft to keep this layout. {reviewOnly&&'Turn off the review filter to rearrange items.'}</small>}</div>}
  {controls&&<div className="work-display-bar"><label>New group <input placeholder="e.g. Receptacles" value={name} maxLength={80} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addGroup();}}}/></label><button type="button" onClick={addGroup} disabled={!usable(name,groups)}>Add group</button></div>}
  {sections.map((section,index)=>renderSection(section,index,groups))}
 </div>;
}
