import {cValue} from './engine.mjs';
import {studyResults} from './model.mjs';
// Replace only table-based steel segments in an independent scenario, not the actual study.
// Optional custom impedance and explicitly entered external results are held unchanged.
export function scenarios(study){
 const actual=studyResults(study),alternate=structuredClone(study);
 const changes=[];
 for(const node of alternate.nodes)for(const seg of node.segments||[]){
  if(seg.mode==='table'&&seg.raceway==='steel'){
   const before=cValue(seg);seg.raceway='pvc';const after=cValue(seg);
   changes.push({node:node.name,segment:seg.id,before,after});
  }
 }
 const pvc=studyResults(alternate);
 return {actual,pvc,changes};
}
export function modeledEnvelope(a,b){
 const x=a?.maximum?.amps,y=b?.maximum?.amps;
 return Number.isFinite(x)&&Number.isFinite(y)?Math.max(x,y):null;
}
