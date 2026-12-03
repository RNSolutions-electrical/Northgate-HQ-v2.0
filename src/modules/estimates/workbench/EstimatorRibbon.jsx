import {catalogueAppAvailable,catalogueManifestFor} from '../../catalogue-app/catalogueApp.mjs';
import RibbonGlyph from './RibbonGlyph.jsx';
import React,{useState} from 'react';
import DrawingCoverageRibbon,{useDrawingCoveragePreferences} from './DrawingCoverageRibbon.jsx';
import EstimatorMaterialCatalogue from './EstimatorMaterialCatalogue.jsx';

export function workspaceFavoriteCommands(workspace,role){
 if(!workspace?.run)return [];
 return [
  ['save','Save','save',false],['save-all','Save All','save',true],
  ['refresh','Refresh','refresh',false],['refresh-all','Refresh All','refresh',true]
 ].map(([id,label,operation,all])=>({id,label,disabled:workspace.state.busy,onClick:()=>workspace.run(role,operation,all)}));
}

export default function EstimatorRibbon({actorId,preferences:sharedPreferences,setPreferences:setSharedPreferences,
 drawingSettings=false,tabs=[],actions=[],catalogue,onUseMaterial,canEditMaterial,onEditMaterial,catalogueManagement,itemLabel,children,workspaceNavigation}){
 const [localPreferences,setLocalPreferences]=useDrawingCoveragePreferences(sharedPreferences?null:actorId);
 const preferences=sharedPreferences||localPreferences,setPreferences=setSharedPreferences||setLocalPreferences;
 const [catalogueView,setCatalogueView]=useState(null);
 const catalogueActions=Array.isArray(catalogue)?[
  {id:'standard-catalogue',label:'Standard Catalog',onClick:()=>setCatalogueView('standard')},
  {id:'full-catalogue',label:'Full Catalog',onClick:()=>setCatalogueView('full')}
 ]:[];
 const catalogPanel=catalogueActions.length?<div className="coverage-toolbar" role="group" aria-label="Material catalog options">
  {catalogueActions.map(action=><button key={action.id} type="button" onClick={action.onClick}><RibbonGlyph id={action.id}/>{action.label}</button>)}
  {catalogueAppAvailable(import.meta.env.VITE_APP_ENV||'production')&&<a href={catalogueManifestFor(import.meta.env.VITE_APP_ENV||'production').scope} target="_blank" rel="noopener noreferrer"><RibbonGlyph id="catalog"/>Open Catalogue App</a>}
 </div>:null;
 const catalogTab= catalogPanel?{id:'catalog',label:'Catalog',content:catalogPanel}:null;
 // Same tab order in every surface, with unsupported tabs absent.
 const order=['files','edit','tools','catalog','assemblies','view'];
 const viewTab=tabs.find(tab=>tab.id==='view');
 const routedTabs=workspaceNavigation?[...tabs.filter(tab=>tab.id!=='view'),{...viewTab,id:'view',label:'View',
  content:<>{workspaceNavigation}{viewTab?.content}</>}]:tabs;
 const available=[...routedTabs,...(catalogTab?[catalogTab]:[])].sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
 const fallback=<div className="estimator-classic-tools">{available.filter(t=>t.fallback!==false).map(t=>
  <details key={t.id} open={t.id==='files'&&drawingSettings}><summary><RibbonGlyph id={t.id}/>{t.label}</summary>{t.content}</details>
 )}</div>;
 return <>
  <DrawingCoverageRibbon drawingSettings={drawingSettings} preferences={preferences} setPreferences={setPreferences}
   tabs={available} actions={[...actions,...catalogueActions]} fallback={fallback} initialTab="files"/>
  {children}
  {catalogueView&&<EstimatorMaterialCatalogue catalogue={catalogue} initialView={catalogueView} itemLabel={itemLabel}
   onClose={()=>setCatalogueView(null)} onUse={onUseMaterial} canEditMaterial={canEditMaterial} onEditMaterial={onEditMaterial} catalogueManagement={catalogueManagement}/>}
 </>;
}
