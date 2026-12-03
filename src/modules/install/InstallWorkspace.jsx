import React from 'react';
import {WorkspaceHeader} from '../../components/ui/WorkspaceHeader.jsx';
import {installableHQApps} from './installApps.mjs';
import './installWorkspace.css';

export default function InstallWorkspace({permissions}){
 const environment=import.meta.env.VITE_APP_ENV||'production';
 const apps=installableHQApps({environment,estimatorFlag:import.meta.env.VITE_ELECTRICAL_BETA,permissions});
 return <main className="hq-install">
  <WorkspaceHeader title="Install" description="Install HQ apps in their own windows instead of keeping browser tabs open." descriptionIsDiagnostic={false} status={environment==='staging'?'STAGING · Test data only':null}/>
  {apps.length>0?<><p>From Edge or Chrome, open an app below and choose its install button. These apps use your existing HQ sign-in and require internet.</p>
   <ul className="hq-install-grid">{apps.map(app=><li key={app.id}>
    <img src={app.icon} width="48" height="48" alt=""/>
    <div><h3>{app.label}</h3><p>{app.description}</p>
     <a className="secondary-button" href={app.href} target="_blank" rel="noopener noreferrer" aria-label={'Open '+app.label+' install page (new tab)'}>Open install page ↗</a>
     <p className="hq-install-detail">{app.id==='catalogue'?'Files → ':''}{app.installLabel}</p>
    </div>
   </li>)}</ul>
  </>:<p role="status">No installable apps are available for this account in this environment.</p>}
 </main>;
}
