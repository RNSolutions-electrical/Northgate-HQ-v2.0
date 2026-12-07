import {proposalBranding} from '../modules/estimates/workbench/proposalBranding.mjs';
import {balance} from './materialRequestRows.mjs';

export async function materialStockroomPdf({job, lines}){
 const [{PDFDocument,rgb},{default:fontkit},brand]=await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit'), proposalBranding()]);
 const pdf=await PDFDocument.create(); pdf.registerFontkit(fontkit);
 const font=await pdf.embedFont(brand.regular,{subset:true}), bold=await pdf.embedFont(brand.bold,{subset:true});
 let page,y;
 const edges=[36,290,354,411,467,522,576];
 const line=(x1,y1,x2,y2)=>page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},color:rgb(.68,.68,.68),thickness:.6});
 const txt=(s,x,y,size=10,f=font)=>page.drawText(String(s??'').replace(/[\r\n]/g,' '),{x,y,size,font:f});
 function start(){
  page=pdf.addPage([612,792]); y=666;
  txt('Material Stockroom Checklist',36,744,22,bold);
  txt('INTERNAL USE ONLY  /  Job '+String(job).slice(0,70),36,722,12,bold);
  txt('Record what is on hand and what you pulled. Check Got all once the line is complete.',36,700);
  txt('Checked by: _______________________   Date: ________________',36,680);
  drawRow(['Material','Need','On hand','Pulled','Order','Got all'],24,true);
 }
 function drawRow(fields,h,header=false,description=[],checked=false){
  if(header)page.drawRectangle({x:36,y:y-h,width:540,height:h,color:rgb(.94,.94,.94)});
  for(const x of edges)line(x,y,x,y-h);
  line(36,y,576,y); line(36,y-h,576,y-h);
  fields.forEach((v,i)=>{if(header||i>0)txt(v,edges[i]+4,y-15,10,header?bold:font);});
  if(!header){
   description.forEach((v,i)=>txt(v,40,y-14-i*12));
   page.drawRectangle({x:543,y:y-17,width:11,height:11,borderWidth:.8,borderColor:rgb(.2,.2,.2)});
   if(checked) txt('X',545,y-15,9,bold);
  }
  y-=h;
 }
 function wrap(s){
  const out=[];let t='';
  for(const ch of s){if(font.widthOfTextAtSize(t+ch,10)>245){out.push(t);t='';}t+=ch;}
  if(t)out.push(t);
  return out;
 }
 start();
 for(const r of lines){
  const description=wrap([r.description,r.part].filter(Boolean).join(' / '));
  const h=Math.max(27,description.length*12+10);
  if(y-h<65)start();
  drawRow(['',r.needed?String(r.needed)+' '+r.unit:'',r.onHand,r.pulled,r.needed ? balance(r) : '',''],h,false,description,Boolean(r.needed && balance(r)===0));
 }
 return pdf.save();
}
