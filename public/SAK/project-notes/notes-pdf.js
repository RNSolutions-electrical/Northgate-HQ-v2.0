import {createQrModules} from './qr.js';
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
function fit(ctx,text,max,start,min,font){let n=start;for(;n>min;n--){ctx.font=font(n);if(ctx.measureText(text).width<=max)break}ctx.font=font(n);}
const regular=n=>n+'px Arial, sans-serif',bold=n=>'bold '+n+'px Arial, sans-serif',mono=n=>n+'px monospace';
function renderPage(p,i,count){
 const canvas=document.createElement('canvas');canvas.width=1836;canvas.height=2376;const c=canvas.getContext('2d');c.scale(3,3);c.fillStyle='white';c.fillRect(0,0,612,792);c.fillStyle='#161616';c.textBaseline='alphabetic';
 const title=p.title?.trim()||'SAK Notes';fit(c,title,438,29,9,bold);c.fillText(title,49,81,438);
 const matrix=createQrModules(p.id),n=matrix.length+8,size=54,unit=size/n;const qx=509,qy=60;c.fillStyle='#fff';c.fillRect(qx,qy,size,size);c.fillStyle='#000';matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)c.fillRect(qx+(x+4)*unit,qy+(y+4)*unit,unit+.02,unit+.02)}));
 c.fillStyle='#363636';c.font=bold(8);c.fillText('DATE',49,110);c.fillText('PROJECT',226,110);
 c.fillStyle='#111';fit(c,p.date,125,9,6,mono);c.fillText(p.date,83,110,125);fit(c,p.project,222,9,6,mono);c.fillText(p.project,274,110,222);
 c.font=bold(8);c.fillText('PAGE ID',49,134);c.font=mono(11);c.fillText(p.id,110,134);
 const line=(x,y,x2,w=.45)=>{c.lineWidth=w;c.strokeStyle='#aaa';c.beginPath();c.moveTo(x,y);c.lineTo(x2,y);c.stroke()};line(49,145,563,1.25);
 for(let j=0;j<25;j++){const y=151+(j+1)*23;c.fillStyle='#555';c.font=bold(8);c.textAlign='right';c.fillText(String(j+1),44,y-4);c.textAlign='left';c.fillStyle='#111';fit(c,p.lines[j],512,9.25,5,mono);c.fillText(p.lines[j],51,y-4,512);line(49,y,563)}
 line(49,757,563);c.fillStyle='#555';c.font=regular(8);c.fillText('SAK NOTES / RN SOLUTIONS',49,770);c.textAlign='right';c.font=mono(9);c.fillText('SHEET '+String(i+1).padStart(2,'0')+' / '+String(count).padStart(2,'0'),563,770);
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?b.arrayBuffer().then(a=>resolve(new Uint8Array(a)),reject):reject(Error('PDF page rendering failed')),'image/jpeg',.92));
}
export async function makeNotesPdf(pages){
 if(!pages.length)throw Error('No sheets to export.');
 const chunks=[],offsets=[0];let length=0;const push=b=>{if(typeof b==='string')b=bytes(b);chunks.push(b);length+=b.length};
 const obj=(id,body,stream)=>{offsets[id]=length;push(id+' 0 obj\n'+body);if(stream){push('\nstream\n');push(stream);push('\nendstream')}push('\nendobj\n')};
 push('%PDF-1.4\n%');push(new Uint8Array([226,227,207,211,10]));
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<pages.length;i++){const id=3+i*3,jpeg=await renderPage(pages[i],i,pages.length);obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Img '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');obj(id+1,'<< /Type /XObject /Subtype /Image /Width 1836 /Height 2376 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>',jpeg);const stream=bytes('q 612 0 0 792 0 0 cm /Img Do Q\n');obj(id+2,'<< /Length '+stream.length+' >>',stream)}
 const start=length;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'});
}
