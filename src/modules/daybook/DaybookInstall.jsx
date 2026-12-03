import React,{useEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {canOpenDaybookApp,daybookAppAvailable,daybookManifestFor,isDaybookWindow} from './daybookApp.mjs';

export default function DaybookInstall({permissions}){
 const environment=import.meta.env.VITE_APP_ENV||'production';
 const {pathname,search}=useLocation();
 const [installed,setInstalled]=useState(()=>window.matchMedia('(display-mode: standalone)').matches);
 const [help,setHelp]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const finish=()=>{window.__hqDaybookInstallPrompt=null;setInstalled(true);};
  window.addEventListener('appinstalled',finish);return()=>window.removeEventListener('appinstalled',finish);
 },[]);
 if(!daybookAppAvailable(environment)||!canOpenDaybookApp(permissions)||installed)return null;
 if(!isDaybookWindow(environment,pathname,search))return <a className="secondary-button" href={daybookManifestFor(environment).manifest.start_url} target="_blank" rel="noopener noreferrer">Open Daybook install page</a>;
 return <div className="daybook-install-control"><button type="button" className="secondary-button" disabled={busy} onClick={async()=>{
  const prompt=window.__hqDaybookInstallPrompt;
  if(!prompt){setHelp(v=>!v);return;}
  window.__hqDaybookInstallPrompt=null;setBusy(true);
  try{await prompt.prompt();}catch{setHelp(true);}finally{setBusy(false);}
 }}>Install Daybook App</button>{help&&<p role="status">Use the app install option in the Edge or Chrome menu while on this page. Daybook uses your existing HQ sign-in and needs internet access.</p>}</div>;
}
