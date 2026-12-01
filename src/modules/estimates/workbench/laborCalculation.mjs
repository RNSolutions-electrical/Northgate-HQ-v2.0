import {describeResourceRun} from './resourceRunQuantity.mjs';
import {blankResourceMeasure} from './blankSlate.mjs';

const number = new Intl.NumberFormat('en-US',{maximumSignificantDigits:12});

export function explainLaborCalculation(line,item){
 if(item.blankQuotes?.some(q=>q.mode==='replace'))return ['An included replacement quote excludes this line from calculated labor.'];
 if(line.hoursNotApplicable===true)return ['Labor is marked not applicable. This line contributes no hours.'];
 if(line.hours==null||String(line.hours).trim()==='')return ['No labor hours have been entered for this resource.'];
 const unit=line.unit?.trim()||'unit';
 try{
  const qtyWork=line.fixed?1:item.qty;
  const result=blankResourceMeasure(line,qtyWork);
  const f=value=>number.format(Number(value));
  const basis=item.workQuantityUnit==='LF'?'LF of work':'work units';
  const qtyLabel=line.drawingRunQuantity?describeResourceRun(line)+'. Work quantity does not multiply this line.':line.fixed
   ? 'Resource quantity is locked at '+f(result.quantity)+' '+unit+'.'
   : f(line.qty)+' '+unit+' per '+(item.workQuantityUnit==='LF'?'LF of work':'work unit')+' × '+f(qtyWork)+' '+basis+' = '+f(result.quantity)+' '+unit+'.';
  const hoursLabel=f(result.quantity)+' '+unit+' × '+f(line.hours)+' hours per '+unit+' = '+f(result.hours)+(result.hours===1?' labor hour.':' labor hours.');
  const rateLabel=line.laborOverride
   ? 'Uses the labor rate entered on this estimate.'
   : line.catalogueId
    ? 'Uses the saved catalog rate in hours per '+unit+'. A source rate entered per multiple units is already converted; HQ does not divide it again.'
    : 'Uses the labor hours per unit entered on this line.';
  return [qtyLabel,hoursLabel,rateLabel];
 }catch{return ['Enter a valid resource quantity, work quantity, and labor rate to see the calculation.'];}
}
