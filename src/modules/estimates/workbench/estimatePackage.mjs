export const MAX_BASIS_BYTES=15*1024*1024;
export const MAX_BASIS_FILES=8;
export const MAX_BASIS_PAGES=200;

export function drawingName(input){
 const name=String(input||'Drawing.pdf').normalize('NFC').replace(/^.*[/\\]/,'').replace(/[\u0000-\u001f\u007f]/g,'').trim();
 if(!name||!name.toLowerCase().endsWith('.pdf')||name.length>160)throw Error('Use a PDF with a filename of 160 characters or fewer.');
 return name;
}
const clean=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,' ').replace(/\s+/g,' ').trim();
function clipped(s,font,max,size){
 if(font.widthOfTextAtSize(s,size)<=max)return s;
 let text=s;while(text&&font.widthOfTextAtSize(text+'...',size)>max)text=text.slice(0,-1);
 return text+'...';
}
export function sheetSuggestion(items,viewport){
 const locations=items.filter(x=>x.str?.trim()&&x.transform).map(x=>{
  const [px,py]=viewport.convertToViewportPoint(x.transform[4],x.transform[5]);
  return {t:x.str.trim(),px,py};
 }).filter(x=>x.px>=viewport.width*.75&&x.py>=viewport.height*.65);
 const re=/^(?:[A-Z]{1,3}[- ]?\d{1,3}(?:\.\d{1,3})?)$/;
 const matches=locations.filter(x=>re.test(x.t));
 const IDs=[...new Set(matches.map(x=>x.t))];
 if(IDs.length!==1)return {number:'',title:''};
 const titleBlock=locations.filter(x=>/^SHEET TITLE:?$/i.test(x.t));
 const numberBlock=locations.filter(x=>/^SHEET (NUMBER|NO\.?):?$/i.test(x.t));
 let title='';
 if(titleBlock.length===1&&numberBlock.length===1){
  const anchor=titleBlock[0],stop=numberBlock[0];
  const labels=locations.filter(x=>x.py>anchor.py&&x.py<stop.py&&Math.abs(x.px-anchor.px)<viewport.width*.022).sort((a,b)=>a.py-b.py||a.px-b.px);
  if(labels.length&&labels.length<=4&&labels.every(x=>/^[\p{L}0-9][\p{L}0-9 /&(),.-]{2,74}$/u.test(x.t)))title=labels.map(x=>x.t).join(' ').slice(0,120);
 }
 return {number:IDs[0],title};
}
export async function inspectDrawing(file,getDocument){
 const name=drawingName(file.name);
 if(!file.size||file.size>MAX_BASIS_BYTES)throw Error('A drawing must be between 1 byte and 15 MiB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error(name+' is not a valid PDF.');
 const {PDFDocument}=await import('pdf-lib');
 const pdf=await PDFDocument.load(bytes);
 const pages=pdf.getPageCount();
 if(!pages||pages>MAX_BASIS_PAGES)throw Error('Use at most 200 pages per package.');
 let sheets=Array.from({length:pages},()=>({number:'',title:''}));
 if(getDocument){
  const task=getDocument({data:bytes.slice(),isEvalSupported:false});
  try{
   const doc=await task.promise;
   for(let i=0;i<pages;i++){
    const page=await doc.getPage(i+1);
    sheets[i]=sheetSuggestion((await page.getTextContent()).items,page.getViewport({scale:1}));
    page.cleanup();
   }
  }catch{/* Scanned or unusual PDFs can still be labeled manually. */}
  finally{try{await task.destroy();}catch{/* Nothing to release. */}}
 }
 return {name,bytes,sheets};
}
export async function stampDrawing({bytes,name,sheets},date){
 const {PDFDocument,StandardFonts,rgb,degrees}=await import('pdf-lib');
 const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
 const font=await pdf.embedFont(StandardFonts.Helvetica);
 if(pdf.getPageCount()!==sheets.length)throw Error('Drawing page metadata does not match the file.');
 for(const [i,page] of pdf.getPages().entries()){
  const box=page.getCropBox(),media=page.getMediaBox(),angle=((page.getRotation().angle%360)+360)%360;
  const {x,y,width:w,height:h}=box, pad=34, size=10;
  // Extend the visible bottom margin instead of covering the title block.
  const added=angle===90?{x,y,width:w+pad,height:h}:angle===180?{x,y,width:w,height:h+pad}:angle===270?{x:x-pad,y,width:w+pad,height:h}:{x,y:y-pad,width:w,height:h+pad};
  if(![x,y,w,h].every(Number.isFinite)||w<50||h<50||![0,90,180,270].includes(angle))throw Error('Unsupported drawing page geometry.');
  const mx=Math.min(added.x,media.x),my=Math.min(added.y,media.y);
  page.setMediaBox(mx,my,Math.max(added.x+added.width,media.x+media.width)-mx,Math.max(added.y+added.height,media.y+media.height)-my);
  page.setCropBox(added.x,added.y,added.width,added.height);
  const band=angle===90?{x:x+w,y,width:pad,height:h}:angle===180?{x,y:y+h,width:w,height:pad}:angle===270?{x:x-pad,y,width:pad,height:h}:{x,y:y-pad,width:w,height:pad};
  page.drawRectangle({...band,color:rgb(1,1,1)});
  const t=angle===90?[x+w+pad-8,y+10,0,1,-1,0,h]:angle===180?[x+w-10,y+h+pad-8,-1,0,0,-1,w]:angle===270?[x-pad+8,y+h-10,0,-1,1,0,h]:[x+10,y-pad+8,1,0,0,1,w];
  const [tx,ty,_dx,_dy,nx,ny,span]=t;
  const sheet=[sheets[i].number,sheets[i].title].map(clean).filter(Boolean).join(' - ');
  const lines=['Basis of Estimate | Packaged '+date+' | Page '+(i+1)+' of '+sheets.length,clean(name)+(sheet?' | '+sheet:'')];
  for(const [j,line] of lines.entries())page.drawText(clipped(line,font,span-20,size),{x:tx+nx*(1-j)*13,y:ty+ny*(1-j)*13,font,size,rotate:degrees(angle),color:rgb(.48,.09,.08)});
 }
 return pdf.save();
}

const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c;});
function crc32(bytes){let c=0xffffffff;for(const n of bytes)c=crcTable[(c^n)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const utf=new TextEncoder();
export function zipFiles(entries){
 const parts=[],central=[];let offset=0,size=0;const seen=new Set();
 for(const {name,bytes} of entries){
  if(seen.has(name)||!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(part=>part==='..'||part==='.'))throw Error('Invalid or duplicate package path.');
  seen.add(name);
  const fn=utf.encode(name),crc=crc32(bytes);
  const header=new Uint8Array(30+fn.length),dir=new Uint8Array(46+fn.length);
  const h=new DataView(header.buffer),d=new DataView(dir.buffer);
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);h.setUint16(26,fn.length,true);header.set(fn,30);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x21,true);d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,fn.length,true);d.setUint32(42,offset,true);dir.set(fn,46);
  parts.push(header,bytes);central.push(dir);offset+=header.length+bytes.length;size+=dir.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:'application/zip'});
}
const sha=async bytes=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
export function includeEstimateReports(document,approved=false){
 return approved||document?.blankSlateVersion!==1||(document.entries||[]).some(e=>e.items?.length);
}
export async function buildEstimatePackage({drawings,date,estimateId,version,saveRevision,proposal,breakdown}){
 if(!drawings.length||drawings.length>MAX_BASIS_FILES||drawings.reduce((n,d)=>n+d.bytes.length,0)>MAX_BASIS_BYTES||drawings.reduce((n,d)=>n+d.sheets.length,0)>MAX_BASIS_PAGES)throw Error('Package limit: 8 PDFs, 15 MiB total, and 200 pages.');
 if(Boolean(proposal)!==Boolean(breakdown))throw Error('Provide both estimate PDFs or save a drawings-only package.');
 const drawingsOnly=!proposal;
 const client=drawingsOnly?[]:[{name:'Proposal.pdf',bytes:proposal}], originals=[],manifest=[];
 for(const [i,drawing] of drawings.entries()){
  const name=drawingName(drawing.name),unique=String(i+1).padStart(2,'0')+' - '+name;
  const stamped=await stampDrawing(drawing,date);
  client.push({name:'Stamped drawings/'+unique,bytes:stamped});
  originals.push({name:'Original drawings/'+unique,bytes:drawing.bytes});
  manifest.push({name,originalSha256:await sha(drawing.bytes),stampedSha256:await sha(stamped),sourceDocumentId:drawing.sourceDocumentId||null,sheets:drawing.sheets,...(drawingsOnly?{drawingsOnly:true}:{})});
 }
 const note=utf.encode(JSON.stringify({estimateId,estimateVersion:version,savedRevision:saveRevision,packageDate:date,drawingsOnly,drawings:manifest},null,2));
 return {customer:zipFiles(client),internal:zipFiles([...client,...originals,...(drawingsOnly?[]:[{name:'Internal breakdown.pdf',bytes:breakdown}]),{name:'Drawing basis manifest.json',bytes:note}]),manifest};
}
