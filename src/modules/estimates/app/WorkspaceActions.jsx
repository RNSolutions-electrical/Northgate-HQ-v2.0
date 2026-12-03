import RibbonGlyph from '../workbench/RibbonGlyph.jsx';
import {useEffect,useRef,useState} from 'react';
import {connectWorkspaceActions} from './workspaceActions.mjs';
const viewLabel=role=>({Estimate:'Estimate',Beta:'Assemblies',Counter:'Drawings'})[role]||role;
const resultKey=key=>key+':workspace-refresh-result';
function previousResult(key){
 try{const text=sessionStorage.getItem(resultKey(key));sessionStorage.removeItem(resultKey(key));return text||'';}catch{return '';}
}
export function useWorkspaceActions(key,getViews){
 const [state,setState]=useState({});
 const connection=useRef(null),views=useRef(getViews),currentKey=useRef(key),reloading=useRef(false);
 views.current=getViews;currentKey.current=key;
 useEffect(()=>{
  if(!key)return;
  reloading.current=false;
  const restored=previousResult(key);setState(restored?{message:restored}:{});
  let timer;
  const local=()=>currentKey.current===key?views.current():{};
  const bus=connectWorkspaceActions({key,getViews:()=>Object.fromEntries(Object.entries(local()).map(([role,view])=>[role,{
   ...view,refresh:message=>{
    if(reloading.current)return;
    reloading.current=true;
    setState({message:'Refreshing…',busy:true});
    timer=setTimeout(()=>{
     if(currentKey.current!==key)return;
     const open=Object.values(local());
     const blocker=open.map(v=>v.refreshBlocker?.()).find(Boolean);
     if(blocker){reloading.current=false;setState({ok:false,message:'This window was not refreshed. '+blocker});return;}
     for(const v of open)v.beforeRefresh?.();
     try{sessionStorage.setItem(resultKey(key),message);}catch{}
     window.location.reload();
    },120);
   }
  }])),onRemote:(role,result)=>setState(previous=>previous.busy?previous:{...result,message:viewLabel(role)+': '+result.message})});
  connection.current=bus;
  return()=>{clearTimeout(timer);bus.close();if(connection.current===bus)connection.current=null;};
 },[key]);
 return {state,run:async(role,action,all)=>{
  if(!connection.current||state.busy)return;
  setState({busy:true,message:action==='save'?'Saving…':'Checking for unsaved work…'});
  const result=await connection.current.run(role,action,all);
  if(!reloading.current)setState(result);
 }};
}
export default function WorkspaceActions({role,actions}){
 const {state,run}=actions;
 return <div className="est-window-actions" style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center',paddingBlock:4}} role="group" aria-label={viewLabel(role)+' save and refresh'}>
  <button type="button" className="secondary-button" disabled={state.busy} onClick={()=>run(role,'save',false)}><RibbonGlyph id="save"/>Save</button>
  <button type="button" className="secondary-button" disabled={state.busy} onClick={()=>run(role,'save',true)}><RibbonGlyph id="save-all"/>Save All</button>
  <button type="button" className="secondary-button" disabled={state.busy} onClick={()=>run(role,'refresh',false)}><RibbonGlyph id="refresh"/>Refresh</button>
  <button type="button" className="secondary-button" disabled={state.busy} onClick={()=>run(role,'refresh',true)}><RibbonGlyph id="refresh-all"/>Refresh All</button>
  {state.message&&<small role={state.ok===false?'alert':'status'}>{state.message}</small>}
 </div>;
}
