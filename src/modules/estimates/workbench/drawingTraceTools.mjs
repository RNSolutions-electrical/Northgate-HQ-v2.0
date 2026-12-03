import {LENGTH_UNITS} from './linearTakeoff.mjs';

export function workItemCounterIds(marks,item){
 return item?marks.filter(m=>m.kind==='marker'&&m.item===item).map(m=>m.id):[];
}

export function traceAnnotations(annotations,pointCount){
 if(!Array.isArray(annotations))return [];
 const seen=new Set();
 return annotations.slice(0,240).filter(a=>{
  if(!a||!Number.isInteger(a.index)||a.index<0||a.index>=pointCount||seen.has(a.index))return false;
  if(a.kind!=='box'&&(a.kind!=='rise'&&a.kind!=='drop'||!Number.isFinite(a.feet)||a.feet<=0||a.feet>10000))return false;
  seen.add(a.index);
  return true;
 });
}

export function traceMeasurement(planMeasurement,annotations,pointCount){
 if(planMeasurement.method!=='calibrated')return planMeasurement; // Manual is the entered all-in length.
 const verticalFeet=traceAnnotations(annotations,pointCount).reduce((n,a)=>n+(a.kind==='box'?0:a.feet),0);
 if(!verticalFeet)return planMeasurement;
 const distance=Number((planMeasurement.distance+verticalFeet*LENGTH_UNITS.ft/LENGTH_UNITS[planMeasurement.unit]).toFixed(6));
 if(distance>1e7)throw Error('The measured route exceeds the allowed length.');
 return {...planMeasurement,distance};
}

export function finishTracePoints(points,endpoint){
 if(!endpoint||points.at(-1)?.every((v,i)=>Math.abs(v-endpoint[i])<1e-6))return points;
 if(points.length>=240)throw Error('The trace already has 240 points. Finish at the last point or undo one first.');
 return [...points,endpoint];
}
