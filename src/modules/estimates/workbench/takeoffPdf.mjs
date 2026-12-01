import {counterSequence,counterStyle,COUNTER_SIZES} from './drawingCoverage.mjs';
import {drawingPaint,extendDrawingBottom,fitPdfText,pdfText,sheetGeometry} from './drawingStamp.mjs';
import {stampDrawing} from './estimatePackage.mjs';

const colorOf=m=>/^#[\da-f]{6}$/i.test(m.color)?m.color.toLowerCase():'#cd2739';

export function sheetCountRows(marks,work,file,page){
 const items=new Map(work.map(w=>[w.id,w])),rows=new Map();
 for(const m of marks){
  if(m.kind!=='marker'||m.file!==file||m.page!==page)continue;
  if(!rows.has(m.item)){
   const item=items.get(m.item);
   rows.set(m.item,{title:item?(item.name||'Untitled work item'):'Unavailable work item',count:0,symbols:new Map()});
  }
  const row=rows.get(m.item),shape=counterStyle(m).markerShape,color=colorOf(m);
  row.count++;
  row.symbols.set(shape+color,{shape,color});
 }
 return [...rows.values()].map(({title,count,symbols})=>({title,count,symbols:[...symbols.values()]}));
}

export async function buildTakeoffPdf({drawing,marks,work,file,date,generatedBy}){
 const lib=await import('pdf-lib'),{PDFDocument,StandardFonts,rgb,degrees}=lib;
 const stamped=await stampDrawing(drawing,date,generatedBy);
 const pdf=await PDFDocument.load(stamped,{updateMetadata:false});
 const original=await PDFDocument.load(drawing.bytes,{updateMetadata:false});
 const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.1,.17,.24),muted=rgb(.39,.43,.46),rule=rgb(.78,.82,.86),white=rgb(1,1,1);
 const sequence=counterSequence(marks),pages=pdf.getPages();
 const toRgb=color=>rgb(...[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255));
 function symbol(page,g,paint,u,v,r,shape,color){
  const [x,y]=g.point(u,v),stroke=Math.max(.45,r*.17),fill=toRgb(color);
  if(shape==='X'){
   for(const [a,b,c,d] of [[-1,-1,1,1],[-1,1,1,-1]]){
    for(const [tone,thickness] of [[white,stroke*3.4],[fill,stroke*2.1]])
     paint.line(u+a*r,v+b*r,u+c*r,v+d*r,{color:tone,thickness});
   }
  }else if(shape==='Circle')page.drawCircle({x,y,size:r,color:fill,borderColor:white,borderWidth:stroke});
  else if(shape==='Square')paint.rect(u-r,v-r,r*2,r*2,{color:fill,borderColor:white,borderWidth:stroke});
  else{
   const path=shape==='Diamond'?`M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`:`M 0 ${-r} L ${r} ${r} L ${-r} ${r} Z`;
   page.drawSvgPath(path,{x,y,rotate:degrees(g.angle),color:fill,borderColor:white,borderWidth:stroke});
  }
 }
 function wrapTitle(title,width){
  const lines=[''];
  for(const ch of pdfText(title,font)){
   const end=lines.length-1,added=lines[end]+ch;
   if(font.widthOfTextAtSize(added,9)<=width){lines[end]=added;continue;}
   const space=lines[end].lastIndexOf(' ');
   if(space>0){const part=lines[end];lines[end]=part.slice(0,space);lines.push((part.slice(space+1)+ch).trimStart());}
   else lines.push(ch.trimStart());
  }
  return lines;
 }
 function panels(rows,maxW){
  const panelW=Math.min(448,maxW),countWidth=42;
  const symbolsWidth=Math.min(122,panelW*.31),titleWidth=panelW-countWidth-symbolsWidth;
  const perLine=Math.max(1,Math.floor((symbolsWidth-8)/15));
  const rowHeight=row=>Math.max(20,Math.ceil(row.symbols.length/perLine)*15+6,wrapTitle(row.title,titleWidth-12).length*11+8);
  const groups=[[]];let height=0;
  for(const row of rows){
   const h=rowHeight(row);
   if(height+h>450&&groups.at(-1).length){groups.push([]);height=0;}
   groups.at(-1).push(row);height+=h;
  }
  return {groups,panelW,titleWidth,countWidth,perLine,rowHeight};
 }
 function drawPanel(page,g,paint,rows,x,y,layout,title,total){
  const {panelW,titleWidth,countWidth,perLine,rowHeight}=layout;
  const numberX=x+titleWidth,symbolX=numberX+countWidth;
  paint.rect(x,y,panelW,21,{color:ink});
  paint.text(fitPdfText(title,bold,panelW-16,11),x+8,y+14,{font:bold,size:11,color:white});
  y+=21;
  paint.rect(x,y,panelW,18,{color:rgb(.9,.93,.96)});
  for(const [label,l] of [['Work item',x+7],['Count',numberX+4],['Symbol',symbolX+4]])
   paint.text(label,l,y+12,{font:bold,size:9,color:ink});
  y+=18;
  if(!rows.length){
   paint.text('No devices counted on this sheet.',x+7,y+14,{font,size:9,color:muted});
   return;
  }
  for(const [idx,row] of rows.entries()){
   const h=rowHeight(row);
   paint.rect(x,y,panelW,h,{color:idx%2?rgb(.96,.97,.98):white,borderWidth:.4,borderColor:rule});
   wrapTitle(row.title,titleWidth-12).forEach((line,j)=>paint.text(line,x+7,y+13+j*11,{font,size:9,color:ink}));
   paint.text(String(row.count),numberX+4,y+13,{font:bold,size:9,color:ink});
   row.symbols.forEach((s,i)=>symbol(page,g,paint,symbolX+10+(i%perLine)*15,y+11+Math.floor(i/perLine)*15,4.6,s.shape,s.color));
   y+=h;
  }
  if(total!==null){
   paint.rect(x,y,panelW,20,{color:rgb(.9,.93,.96)});
   paint.text('Sheet total',x+7,y+14,{font:bold,size:9,color:ink});
   paint.text(String(total),numberX+4,y+14,{font:bold,size:9,color:ink});
  }
 }
 const originalPages=original.getPages();
 for(const [i,page] of pages.entries()){
  const orig=sheetGeometry(originalPages[i]),g=sheetGeometry(page),paint=drawingPaint(page,g,lib);
  for(const m of marks){
   if(m.kind!=='marker'||m.file!==file||m.page!==i+1)continue;
   const [u,v]=m.points[0],{markerShape,markerSize}=counterStyle(m);
   const r=Math.max(2.2,COUNTER_SIZES[markerSize]*Math.min(orig.width,orig.height)/1000);
   const x=u*orig.width,y=v*orig.height;
   symbol(page,orig,paint,x,y,r,markerShape,colorOf(m));
   const label=String(sequence.get(m.id)),size=Math.max(6,Math.min(r*1.08,19));
   const w=bold.widthOfTextAtSize(label,size);
   const tx=x+r+3+w<=orig.width?x+r+2:Math.max(1,x-r-w-2),ty=Math.max(size,Math.min(y-r*.46,orig.height-1));
   paint.rect(tx-1,ty-size,w+2,size+2,{color:white,opacity:.86});
   paint.text(label,tx,ty,{font:bold,size,color:ink});
  }
  const rows=sheetCountRows(marks,work,file,i+1),total=rows.reduce((n,r)=>n+r.count,0);
  const layout=panels(rows,g.width>=170?g.width-20:448),{groups,panelW,rowHeight}=layout;
  const fit=g.width>=170?Math.max(0,Math.floor((g.width-10)/(panelW+10))):0;
  const remaining=groups.slice(fit),sheet=drawing.sheets[i]?.number;
  const title='Total Count'+(sheet?' | '+sheet:'')+' | '+total;
  const show=groups.slice(0,fit),summary=show.length?Math.max(...show.map(rows=>rows.reduce((n,r)=>n+rowHeight(r),0))):0;
  const pad=show.length?72+Math.max(19,summary):36;
  extendDrawingBottom(page,g,pad);
  paint.rect(0,g.height,g.width,pad,{color:white});
  show.forEach((group,j)=>drawPanel(page,g,paint,group,10+j*(panelW+10),g.height+7,layout,j?title+' (continued)':title,j===show.length-1&&!remaining.length?total:null));
  if(remaining.length){
   paint.text(fitPdfText('Count table continues on an appended page.',font,g.width-8,7),4,g.height+pad-5,{font,size:7,color:muted});
   for(const [j,group] of remaining.entries()){
    const next=pdf.addPage([612,792]),geom=sheetGeometry(next),out=drawingPaint(next,geom,lib);
    out.text(fitPdfText(drawing.name+' | Source page '+(i+1)+' of '+pages.length,bold,550,14),25,34,{font:bold,size:14,color:ink});
    out.text(fitPdfText('Generated by: '+(generatedBy||'Name unavailable')+' | '+date,font,550,10),25,53,{font,size:10,color:muted});
    drawPanel(next,geom,out,group,25,69,layout,title+' (continued)',j===remaining.length-1?total:null);
   }
  }
 }
 return pdf.save();
}
