import {useEffect,useState} from 'react';
import {readBeta,previewBeta,watchBeta} from './electricalBetaSync.mjs';

export default function ElectricalBetaPreview({storageKey}){
 const getRows=()=>{try{return previewBeta(readBeta(window.localStorage,storageKey));}catch{return [];}};
 const [rows,setRows]=useState(getRows);
 const lineCount=rows.reduce((n,row)=>n+row.lineCount,0);
 useEffect(()=>{
  const read=()=>setRows(getRows());
  const dispose=watchBeta(window,storageKey,read);read();return dispose;
 },[storageKey]);
 if(!rows.length)return null;
 return <details className="estimate-beta-preview">
  <summary><span role="status"><strong>Electrical Beta drafts ({rows.length} work {rows.length===1?'item':'items'}, {lineCount} material {lineCount===1?'line':'lines'})</strong> · not included in estimate totals</span></summary>
  <ul>{rows.map(row=><li key={row.id}><strong>{row.name}</strong>
   {row.lines.length?<ul>{row.lines.map((line,i)=><li key={line.id||i}>{line.name} · {line.quantity==null?'Quantity unresolved':[line.quantity,line.unit].filter(Boolean).join(' ')}</li>)}</ul>:<span> · No material lines yet</span>}
   {row.lineCount>row.lines.length&&<p>{row.lineCount-row.lines.length} more lines in Electrical Beta</p>}
  </li>)}</ul>
 </details>;
}
