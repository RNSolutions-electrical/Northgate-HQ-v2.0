import RibbonGlyph from '../workbench/RibbonGlyph.jsx';
import {useEffect,useId,useRef,useState} from 'react';
import {drawingPreviewChannel,estimatorManifestFor} from './estimatorApp.mjs';
import './estimator-app.css';

export function EstimatorInstall(){
 const [prompt,setPrompt]=useState(()=>window.__hqEstimatorInstallPrompt||null),[help,setHelp]=useState(false);
 const installed=window.matchMedia('(display-mode: standalone)').matches;
 useEffect(()=>{
  const listener=e=>{e.preventDefault();window.__hqEstimatorInstallPrompt=e;setPrompt(e);};
  const done=()=>{window.__hqEstimatorInstallPrompt=null;setPrompt(null);setHelp(false);};
  const {manifestPath,favicon}=estimatorManifestFor(import.meta.env.VITE_APP_ENV||'production');
  if(!document.querySelector('link[data-estimator-manifest]')){
   const l=document.createElement('link');l.rel='manifest';l.href=manifestPath;l.dataset.estimatorManifest='';document.head.append(l);
  }
  if(!document.querySelector('link[data-estimator-favicon]')){
   const icon=document.createElement('link');icon.rel='icon';icon.type='image/svg+xml';icon.href=favicon;icon.dataset.estimatorFavicon='';document.head.append(icon);
  }
  window.addEventListener('beforeinstallprompt',listener);window.addEventListener('appinstalled',done);
  return()=>{window.removeEventListener('beforeinstallprompt',listener);window.removeEventListener('appinstalled',done);};
 },[]);
 if(installed)return null;
 return <div className="est-app-install"><button type="button" className="secondary-button" onClick={async()=>{
  if(!prompt){setHelp(x=>!x);return;}
  try {await prompt.prompt();} catch {setHelp(true);}
  window.__hqEstimatorInstallPrompt=null;setPrompt(null);
 }}><RibbonGlyph id="install"/>Install Estimator App</button>{help&&<p>In Edge or Chrome, use the install icon in the address bar or the browser menu and choose <strong>Install this site as an app</strong>. The app uses your existing HQ sign-in and needs internet access.</p>}</div>;
}

export function useDrawingCounterPreview(storageKey){
 const [snapshot,setSnapshot]=useState(null);
 useEffect(()=>{
  setSnapshot(null);
  if(!storageKey||!window.BroadcastChannel)return;
  const ch=new BroadcastChannel(drawingPreviewChannel(storageKey));
  let expires;
  ch.onmessage=({data:m})=>{
   if(m?.type==='closed'){clearTimeout(expires);setSnapshot(null);}
   if(m?.type==='preview'&&typeof m.preview?.item==='string'&&typeof m.preview?.sheet==='string'&&
     (m.preview.quantity===null||Number.isSafeInteger(m.preview.quantity))){
    clearTimeout(expires);setSnapshot({storageKey,data:m.preview});expires=setTimeout(()=>setSnapshot(null),9000);
   }
  };
  ch.postMessage({type:'request'});
  return()=>{clearTimeout(expires);ch.close();};
 },[storageKey]);
 return snapshot?.storageKey===storageKey?snapshot?.data:null;
}

export function CounterPreview({data}){
 const [visible,setVisible]=useState(false);
 const previewId=useId();
 return <div className="est-count-control">
  <button type="button" className="secondary-button" aria-expanded={visible} aria-controls={previewId} onClick={()=>setVisible(value=>!value)}>
   <RibbonGlyph id="preview"/>{visible?'Hide counter preview':'Show counter preview'}
  </button>
  <div id={previewId}>
  {visible&&<div className="est-count-preview" role="status">
  {data ? (data.item ? <><strong>{data.item}: {data.quantity} counted</strong> · drawing package · {data.dirty?'Unsaved drawing marks':'Drawing count'} · not applied to pricing</>
    : <>Drawings connected. Choose a work item in the Drawings window.</>) : <>No drawing counter connected.</>}
  </div>}
  </div>
 </div>;
}
export function useCounterPublisher(key,enabled){
 const bus=useRef(null),last=useRef(null);
 useEffect(()=>{
  last.current=null;
  if(!enabled||!key||!window.BroadcastChannel)return;
  const ch=new BroadcastChannel(drawingPreviewChannel(key));bus.current=ch;
  ch.onmessage=({data:m})=>{if(m?.type==='request'&&last.current)ch.postMessage({type:'preview',preview:last.current});};
  const ping=setInterval(()=>{if(last.current)ch.postMessage({type:'preview',preview:last.current});},3000);
  return()=>{clearInterval(ping);ch.postMessage({type:'closed'});ch.close();if(bus.current===ch)bus.current=null;};
 },[key,enabled]);
 return useRef(preview=>{
  last.current=preview;
  if(bus.current)bus.current.postMessage({type:preview?'preview':'closed',preview});
 }).current;
}

export function openEstimatorCompanion(event){
 if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 window.open(event.currentTarget.href,'_blank','popup,noopener,noreferrer,width=1200,height=900');
}
