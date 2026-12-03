import RibbonGlyph from './RibbonGlyph.jsx';
import React,{useCallback,useEffect,useId,useRef,useState} from 'react';
import {DRAWING_COVERAGE_PREFS_EVENT,drawingCoveragePreferencesKey,normalizeDrawingCoveragePreferences,readDrawingCoveragePreferences,writeDrawingCoveragePreferences} from './drawingCoveragePreferences.mjs';
import {COVERAGE_COLORS,COUNTER_SHAPES,COUNTER_SIZES} from './drawingCoverage.mjs';
import './drawingCoverageRibbon.css';

const colorNames=['Red','Blue','Green','Amber','Purple'];

const storage=()=>{try{return globalThis.window?.localStorage;}catch{return undefined;}};

export function useDrawingCoveragePreferences(actorId){
 const key=drawingCoveragePreferencesKey(actorId);
 const [state,setState]=useState(()=>({key,value:readDrawingCoveragePreferences(storage(),key)}));
 const current=useRef(state);
 const prefs=state.key===key?state.value:readDrawingCoveragePreferences(storage(),key);
 useEffect(()=>{
  const refresh=()=>{const next={key,value:readDrawingCoveragePreferences(storage(),key)};current.current=next;setState(next);};
  const onStorage=event=>{if(key&&(event.key===null||event.key===key))refresh();};
  const onShared=event=>{if(key&&event.detail===key)refresh();};
  refresh();
  window.addEventListener('storage',onStorage);
  window.addEventListener(DRAWING_COVERAGE_PREFS_EVENT,onShared);
  return ()=>{window.removeEventListener('storage',onStorage);window.removeEventListener(DRAWING_COVERAGE_PREFS_EVENT,onShared);};
 },[key]);
 const setPreferences=useCallback(update=>{
  const previous=current.current.key===key?current.current.value:readDrawingCoveragePreferences(storage(),key);
  const patch=typeof update==='function'?update(previous):update;
  const next={key,value:normalizeDrawingCoveragePreferences({...previous,...patch})};
  current.current=next;
  setState(next);
  if(writeDrawingCoveragePreferences(storage(),key,next.value))window.dispatchEvent(new CustomEvent(DRAWING_COVERAGE_PREFS_EVENT,{detail:key}));
 },[key]);
 return [prefs,setPreferences];
}

export default function DrawingCoverageRibbon({preferences,setPreferences,tabs=[],actions=[],fallback=null,children,drawingSettings=true,initialTab='files'}){
 const [active,setActive]=useState(initialTab),[settingsOpen,setSettingsOpen]=useState(false);
 const collapsed=preferences.ribbonCollapsed;
 const uid=useId(),panelId=id=>uid+'-panel-'+id;
 const refs=useRef({}),settings=useRef(null),gear=useRef(null);
 const selected=tabs.find(tab=>tab.id===active)||tabs[0];
 const preferred=preferences.favorites.map(id=>actions.find(action=>action.id===id)).filter(Boolean);
 const setOption=(key,value)=>setPreferences({[key]:value});
 const toggleFavorite=id=>setPreferences(value=>({favorites:value.favorites.includes(id)?value.favorites.filter(saved=>saved!==id):[...value.favorites,id]}));
 const selectTab=tab=>{if(collapsed)setOption('ribbonCollapsed',false);setActive(tab.id);};
 const onTabKey=(event,index)=>{
  const next={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
  if(next===undefined)return;
  event.preventDefault();selectTab(tabs[next]);refs.current[tabs[next].id]?.focus();
 };
 useEffect(()=>{
  if(!settingsOpen)return;
  const doc=settings.current?.ownerDocument;if(!doc)return;
  const closeOutside=event=>{if(!settings.current?.contains(event.target))setSettingsOpen(false);};
  const closeOnEscape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setSettingsOpen(false);gear.current?.focus();}};
  doc.addEventListener('pointerdown',closeOutside);
  settings.current.addEventListener('keydown',closeOnEscape);
  const element=settings.current;
  return ()=>{doc.removeEventListener('pointerdown',closeOutside);element?.removeEventListener('keydown',closeOnEscape);};
 },[settingsOpen]);
 return <>
  <section className="coverage-ribbon" aria-label="Estimator toolbar">
   <div className="coverage-ribbon-top">
    {preferences.showRibbon&&tabs.length>0&&<div role="tablist" aria-label="Estimator commands" className="coverage-ribbon-tabs">{tabs.map((tab,index)=><button
     key={tab.id} ref={button=>{refs.current[tab.id]=button;}} type="button" role="tab" id={uid+'-'+tab.id}
     aria-controls={panelId(tab.id)} aria-selected={selected?.id===tab.id} tabIndex={selected?.id===tab.id?0:-1}
     onKeyDown={event=>onTabKey(event,index)} onClick={()=>selectTab(tab)}><RibbonGlyph id={tab.id}/>{tab.label}</button>)}</div>}
    {preferred.length>0&&<div className="coverage-ribbon-favorites" role="group" aria-label="Favorite estimator controls">{preferred.map(action=><button
     key={action.id} type="button" disabled={action.disabled} aria-pressed={action.pressed} title={action.title} onClick={action.onClick}><RibbonGlyph id={action.id}/>{action.label}</button>)}</div>}
    <div className="coverage-ribbon-options">
     {preferences.showRibbon&&tabs.length>0&&<button type="button" aria-controls={panelId(selected.id)} aria-expanded={!collapsed} onClick={()=>setOption('ribbonCollapsed',!collapsed)}><RibbonGlyph id={collapsed?'expand':'collapse'}/>{collapsed?'Expand ribbon':'Collapse ribbon'}</button>}
     <div className="coverage-ribbon-settings" ref={settings}>
      <button type="button" ref={gear} aria-expanded={settingsOpen} aria-controls={uid+'-settings'} onClick={()=>setSettingsOpen(value=>!value)}><RibbonGlyph id="settings"/>Settings</button>
      {settingsOpen&&<div className="coverage-ribbon-popover" id={uid+'-settings'} role="group" aria-label="Estimator toolbar settings">
       <fieldset><legend>Layout</legend>
        <label><input type="checkbox" checked={preferences.showRibbon} onChange={event=>setOption('showRibbon',event.target.checked)}/> Use tabbed ribbon</label>
        {drawingSettings&&<><label><input type="checkbox" checked={preferences.rightClickWheel} onChange={event=>setOption('rightClickWheel',event.target.checked)}/> Enable right-click wheel</label>
        <label><input type="checkbox" checked={preferences.keepToolsAbove} onChange={event=>setOption('keepToolsAbove',event.target.checked)}/> Keep drawing tools above the sheet</label></>}
       </fieldset>
       {drawingSettings&&<fieldset><legend>New mark defaults</legend>
        <label>Color <select value={preferences.defaultColor} onChange={event=>setOption('defaultColor',event.target.value)}>{COVERAGE_COLORS.map((color,index)=><option key={color} value={color}>{colorNames[index]}</option>)}</select></label>
        <label>Counter shape <select value={preferences.defaultCounterShape} onChange={event=>setOption('defaultCounterShape',event.target.value)}>{COUNTER_SHAPES.map(shape=><option key={shape}>{shape}</option>)}</select></label>
        <label>Counter size <select value={preferences.defaultCounterSize} onChange={event=>setOption('defaultCounterSize',event.target.value)}>{Object.keys(COUNTER_SIZES).map(size=><option key={size}>{size}</option>)}</select></label>
       </fieldset>}
       {actions.length>0&&<fieldset><legend>Quick-access favorites</legend>
        {actions.map(action=><label key={action.id}><input type="checkbox" checked={preferences.favorites.includes(action.id)} onChange={()=>toggleFavorite(action.id)}/> {action.label}</label>)}
       </fieldset>}
       <small>Preferences are saved for your sign-in in this browser.</small>
      </div>}
     </div>
    </div>
   </div>
   {preferences.showRibbon&&tabs.map(tab=><div key={tab.id} id={panelId(tab.id)} role="tabpanel" aria-labelledby={uid+'-'+tab.id} hidden={collapsed||selected?.id!==tab.id} className="coverage-ribbon-panel">
    {!collapsed&&selected?.id===tab.id&&tab.content}
   </div>)}
  </section>
  {!preferences.showRibbon&&fallback}
  {children}
 </>;
}
