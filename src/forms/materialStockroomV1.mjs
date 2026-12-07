import {proposalBranding} from '../modules/estimates/workbench/proposalBranding.mjs';
import {balance} from './materialRequestRows.mjs';

export async function materialStockroomPdf({job, lines}){
 const [{PDFDocument,rgb},{default:fontkit},brand]=await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit'), proposalBranding()]);
 const pdf=await PDFDocument.create(); pdf.registerFontkit(fontkit);
 // The printer/browser compatibility of the stockroom form must match the supplier form:
 // some viewers drop most glyphs with pdf-lib's subset of this font.
 const fullFont={subset:false,features:{liga:false}};
 const font=await pdf.embedFont(brand.regular,fullFont), bold=await pdf.embedFont(brand.bold,fullFont);
 let page,y;
 const edges=[36,290,354,411,467,522,576];
 const line=(x1,y1,x2,y2)=>page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},color:rgb(.68,.68,.68),thickness:.6});
 const txt=(s,x,y,size=10,f=font)=>page.drawText(String(s??'').replace(/[\r\n]/g,' '),{x,y,size,font:f});
 function start(){
  page=pdf.addPage([612,792]); y=666;
  txt('Material Stockroom Checklist',36,744,22,bold);
  txt(wrap('INTERNAL USE ONLY  /  Job '+String(job),540,12,bold)[0]??'',36,722,12,bold);
  txt('Record what is on hand and what you pulled. Check Got all once the line is complete.',36,700);
  txt('Checked by: _______________________   Date: ________________',36,680);
  drawRow(['Material','Need','On hand','Pulled','Order','Got all'],24,true);
 }
 function drawRow(fields,h,header=false,description=[],checked=false){
  if(header)page.drawRectangle({x:36,y:y-h,width:540,height:h,color:rgb(.94,.94,.94)});
  for(const x of edges)line(x,y,x,y-h);
  line(36,y,576,y); line(36,y-h,576,y-h);
  fields.forEach((v,i)=>{
   if(header)txt(v,edges[i]+4,y-15,10,bold);
   else if(i>0&&i<5)v.forEach((row,j)=>txt(row,edges[i]+4,y-14-j*12));
  });
  if(!header){
   description.forEach(({text,part},i)=>txt(text,40,y-14-i*12,part?8.5:10));
   page.drawRectangle({x:543,y:y-17,width:11,height:11,borderWidth:.8,borderColor:rgb(.2,.2,.2)});
   if(checked) txt('X',545,y-15,9,bold);
  }
  y-=h;
 }
 function wrap(value,width,size=10,face=font){
  const result=[];let row='';
  for(const word of String(value??'').trim().split(/\s+/u)){
   if(!word)continue;
   const next=row?row+' '+word:word;
   if(face.widthOfTextAtSize(next,size)<=width){row=next;continue;}
   if(row)result.push(row);
   row='';
   for(const glyph of word){
    if(row&&face.widthOfTextAtSize(row+glyph,size)>width){result.push(row);row='';}
    row+=glyph;
   }
  }
  if(row)result.push(row);
  return result;
 }
 start();
 for(const r of lines){
  const description=[
   ...wrap(r.description,edges[1]-edges[0]-8).map(text=>({text})),
   ...wrap(r.part,edges[1]-edges[0]-8,8.5).map(text=>({text,part:true})),
  ];
  const fields=['',r.needed?String(r.needed)+' '+r.unit:'',r.onHand,r.pulled,r.needed ? balance(r) : '','']
   .map((v,i)=>i>0&&i<5?wrap(v,edges[i+1]-edges[i]-8):[]);
  const h=Math.max(27,Math.max(description.length,...fields.map(v=>v.length))*12+8);
  if(y-h<65)start();
  drawRow(fields,h,false,description,Boolean(r.needed && balance(r)===0));
 }
 return pdf.save();
}
