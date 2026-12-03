import {useEffect,useRef,useState} from 'react';
import {readWorkItemSelection,selectionForRole,workItemSelectionKey} from './workItemSelection.mjs';

export function useWorkItemSelection(key){
 const storageKey=workItemSelectionKey(key);
 const windowId=useRef(null),latestKey=useRef(storageKey),[current,setCurrent]=useState(null);
 if(!windowId.current)windowId.current=crypto.randomUUID();
 latestKey.current=storageKey;
 useEffect(()=>{
  if(!storageKey)return;
  const receive=({key,newValue})=>{
   if(key!==storageKey||latestKey.current!==storageKey)return;
   const selection=readWorkItemSelection(newValue);
   if(selection)setCurrent({storageKey,selection});
  };
  window.addEventListener('storage',receive);
  try{receive({key:storageKey,newValue:localStorage.getItem(storageKey)});}catch{}
  return()=>window.removeEventListener('storage',receive);
 },[storageKey]);
 const selection=storageKey&&current?.storageKey===storageKey?current.selection:null;
 return {
  current:selection,
  forRole:role=>selectionForRole(selection,role,windowId.current),
  select(role,id){
   if(!storageKey||latestKey.current!==storageKey)return;
   const next=readWorkItemSelection({role,id,token:crypto.randomUUID(),windowId:windowId.current});
   if(!next)return;
   setCurrent({storageKey,selection:next});
   try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  }
 };
}
