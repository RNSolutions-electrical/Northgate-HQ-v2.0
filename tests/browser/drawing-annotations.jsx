import React from 'react';
import {createRoot} from 'react-dom/client';
import {PDFDocument} from 'pdf-lib';
import EstimateDrawingCoverage from '../../src/modules/estimates/workbench/EstimateDrawingCoverage.jsx';
import {zipFiles} from '../../src/modules/estimates/workbench/estimatePackage.mjs';
import '../../src/modules/estimates/workbench/drawingCoverage.css';
const pdf=await PDFDocument.create();pdf.addPage([800,600]);
const archive=zipFiles([{name:'Original drawings/01 - Sample.pdf',bytes:await pdf.save()}]);
const params=new URLSearchParams(location.search);
const entry={id:'sample',files:[{name:'Sample.pdf',sheets:[{number:'E1',title:'Sample'}]}]};
const estimate={estimate_id:'example',document:{entries:[],blankWorkDrafts:[]}};
let saved=JSON.parse(sessionStorage.getItem('demo-mark')||'{"revision":0,"marks":[]}'),calls=[];
window.fixture={calls,get saved(){return saved;}};
const client=async()=>({
 from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:saved})})})}),
 storage:{from:()=>({download:async()=>({data:archive})})},
 rpc:async(name,args)=>{
  calls.push({name,args});
  saved={revision:saved.revision+1,marks:args.p_marks};
  sessionStorage.setItem('demo-mark',JSON.stringify(saved));
  return {data:saved.revision};
 }
});
createRoot(document.getElementById('root')).render(<EstimateDrawingCoverage client={client} entry={entry} estimate={estimate} onDirty={()=>{}} modern={true} pageView={true} readOnly={params.has('viewer')}/>);


