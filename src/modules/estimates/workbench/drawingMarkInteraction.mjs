import {nearestCounter} from './drawingCoverage.mjs';
import {nearestRun} from './linearTakeoff.mjs';

// Measured in CSS pixels, independent of the zoom on the drawing.
export function shouldPanDrawGesture(mode,travel){
 return travel>(mode==='count'?11:6);
}

// Counter symbols are visually distinct and take precedence when drawn on a run.
export function markAtDrawingPoint(visible,x,y,rect,sequence){
 return nearestCounter(visible,x,y,rect,sequence)||nearestRun(visible,x,y,rect)||annotationAtDrawingPoint(visible,x,y,rect);
}

function segmentDistance(x,y,[ax,ay],[bx,by]){
 const dx=bx-ax,dy=by-ay;
 const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(x-ax-t*dx,y-ay-t*dy);
}
export function annotationAtDrawingPoint(marks,x,y,rect){
 if(!rect.width||!rect.height)return null;
 const project=([a,b])=>[rect.left+a*rect.width,rect.top+b*rect.height];
 for(let i=marks.length-1;i>=0;i--){
  const m=marks[i];
  if(m.kind==='highlight'){
   const points=m.points.map(project);
   const tolerance=Math.max(8,Math.min(19,Math.max(rect.width,rect.height)*.0065));
   if(points.some((p,j)=>j>0&&segmentDistance(x,y,points[j-1],p)<=tolerance))return m.id;
  }else if(m.kind==='rectangle'){
   const [a,b]=[project(m.points[0]),project(m.points.at(-1))];
   if(x>=Math.min(a[0],b[0])-5&&x<=Math.max(a[0],b[0])+5&&y>=Math.min(a[1],b[1])-5&&y<=Math.max(a[1],b[1])+5)return m.id;
  }
 }
 return null;
}
