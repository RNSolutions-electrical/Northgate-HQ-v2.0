import {PDFName} from "pdf-lib";
export const cleanPdfText=s=>String(s??'').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
export function pdfText(s,font){
 return Array.from(cleanPdfText(s),char=>{
  try{font.encodeText(char);return char;}catch{
   const ascii=char.normalize('NFKD').replace(/[^\x20-\x7e]/g,'');
   return ascii||'?';
  }
 }).join('');
}
export function fitPdfText(s,font,max,size){
 let value=pdfText(s,font);
 if(font.widthOfTextAtSize(value,size)<=max)return value;
 while(value&&font.widthOfTextAtSize(value+'…',size)>max)value=value.slice(0,-1);
 return value+'…';
}

export function sheetGeometry(page){
 const {x,y,width:w,height:h}=page.getCropBox();
 const angle=((page.getRotation().angle%360)+360)%360;
 if(![x,y,w,h].every(Number.isFinite)||w<50||h<50||![0,90,180,270].includes(angle))throw Error('Unsupported drawing page geometry.');
 const sideways=angle===90||angle===270;
 const point=(u,v)=>angle===90?[x+v,y+u]:angle===180?[x+w-u,y+v]:angle===270?[x+w-v,y+h-u]:[x+u,y+h-v];
 return {width:sideways?h:w,height:sideways?w:h,angle,point,unit:page.node.lookup(PDFName.of("UserUnit"))?.asNumber?.()||1};
}
export function extendDrawingBottom(page,g,pad){
 const [a,b]=g.point(0,0),[c,d]=g.point(g.width,g.height+pad);
 const x=Math.min(a,c),y=Math.min(b,d),r=Math.max(a,c),t=Math.max(b,d);
 const media=page.getMediaBox(),mx=Math.min(x,media.x),my=Math.min(y,media.y);
 page.setMediaBox(mx,my,Math.max(r,media.x+media.width)-mx,Math.max(t,media.y+media.height)-my);
 page.setCropBox(x,y,r-x,t-y);
}
export function drawingPaint(page,g,{degrees,rgb}){
 return {
  rect(u,v,w,h,opts){
   const [x,y]=g.point(u,v+h);
   page.drawRectangle({x,y,width:w,height:h,rotate:degrees(g.angle),...opts});
  },
  text(text,u,v,opts){
   const [x,y]=g.point(u,v);
   page.drawText(text,{x,y,rotate:degrees(g.angle),...opts});
  },
  line(u,v,a,b,opts){
   const [x,y]=g.point(u,v),[ex,ey]=g.point(a,b);
   page.drawLine({start:{x,y},end:{x:ex,y:ey},...opts});
  },
  white:rgb(1,1,1)
 };
}

// Only use in-sheet placement when a title label, surrounding vertical rules,
// and an ink-free rectangle agree. Never paint over an unidentified title block.
export function titleBlockArea({width,height,anchor,scale,left,pixels,pixelWidth,pixelHeight}){
 const ax=Math.round(anchor.x*scale)-left,ay=Math.round(anchor.y*scale);
 if(ax<0||ax>=pixelWidth||ay<height*scale*.45)return null;
 const minW=Math.ceil(135*scale),maxW=Math.round(238*scale),boxH=Math.ceil(60*scale),gap=Math.max(3,Math.ceil(4*scale));
 const stride=pixelWidth+1,sat=new Uint32Array(stride*(pixelHeight+1));
 for(let y=0;y<pixelHeight;y++){
  let sum=0;
  for(let x=0;x<pixelWidth;x++){
   const p=4*(y*pixelWidth+x);
   sum+=pixels[p+3]>16&&Math.min(pixels[p],pixels[p+1],pixels[p+2])<245?1:0;
   sat[(y+1)*stride+x+1]=sum+sat[y*stride+x+1];
  }
 }
 const ink=(x,y,w,h)=>sat[(y+h)*stride+x+w]-sat[y*stride+x+w]-sat[(y+h)*stride+x]+sat[y*stride+x];
 const end=Math.round(pixelHeight*.96),top=Math.ceil(pixelHeight*.035);
 const isRule=x=>ink(x,top,1,end-top)>(end-top)*.45;
 // A labeled title column normally starts just before the label.
 let inner=-1,outer=-1;
 for(let x=ax-1;x>=Math.max(0,ax-Math.ceil(40*scale));x--)if(isRule(x)){inner=x;break;}
 if(inner<0)return null;
 for(let x=inner+minW+2*gap+4;x<pixelWidth-gap;x++)if(isRule(x)){outer=x;break;}
 if(outer<0||outer-inner>Math.max(350*scale,width*scale*.22))return null;
 const w=Math.min(maxW,outer-inner-gap*2-4),x=outer-gap-2-w;
 if(w<minW)return null;
 const isClear=(x,y,w,h)=>x>=gap&&y>=gap&&x+w+gap<=pixelWidth&&y+h+gap<=pixelHeight&&!ink(x-gap,y-gap,w+gap*2,h+gap*2);
 let best=null;
 for(let y=top;y<end-boxH;y+=Math.max(1,Math.floor(scale*3))){
  if(!isClear(x,y,w,boxH))continue;
  const distance=Math.abs(ay-(y+boxH/2));
  if(!best||distance<best.distance)best={x,y,distance};
 }
 if(!best)return null;
 return {x:(best.x+left)/scale,y:best.y/scale,width:w/scale,height:boxH/scale};
}

function defaultCanvas(w,h){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;
}
export async function findTitleBlockArea(page,items,{makeCanvas=defaultCanvas}={}){
 const original=page.getViewport({scale:1});
 const label=items.filter(t=>/^SHEET\s+TITLE\s*:?$/i.test(t.str?.trim())&&t.transform)
  .map(t=>original.convertToViewportPoint(t.transform[4],t.transform[5]))
  .filter(([x,y])=>x>=original.width*.74&&y>=original.height*.45);
 if(label.length!==1||original.width<250||original.height<150)return null;
 const scale=Math.min(1,2650/Math.max(original.width,original.height));
 if(scale<.55)return null;
 const viewport=page.getViewport({scale}),left=Math.floor(viewport.width*.72);
 const w=Math.ceil(viewport.width)-left,h=Math.ceil(viewport.height),canvas=makeCanvas(w,h);
 try{
  const context=canvas.getContext('2d',{willReadFrequently:true});
  await page.render({canvasContext:context,viewport,transform:[1,0,0,1,-left,0]}).promise;
  return titleBlockArea({width:original.width,height:original.height,anchor:{x:label[0][0],y:label[0][1]},scale,left,pixels:context.getImageData(0,0,w,h).data,pixelWidth:w,pixelHeight:h});
 }finally{canvas.width=1;canvas.height=1;}
}
