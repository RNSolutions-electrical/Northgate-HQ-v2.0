// Resolve an explicit drawing selection to the existing fixed-quantity contract.
// Persist the drawing reference separately; saved bids never change as marks change.
export const isFeetUnit=unit=>/^(?:lf|l\.?\s*f\.?|ft\.?|ft|feet|foot|lin\.?\s*(?:ft\.?|feet)|linear\s+(?:feet|foot|ft\.?))$/i.test(String(unit||'').trim());
export const resourceCanUseRun=line=>line.blankResourceKind!=='labor'&&isFeetUnit(line.unit);
const scaled=(value,name)=>{
 const raw=String(value??'').trim();
 if(raw.length>16||!/^\d+(?:\.\d{1,3})?$/.test(raw))throw Error(name+' must be positive, with up to three decimal places.');
 const [n,d='']=raw.split('.');
 const v=BigInt(n)*1000n+BigInt(d.padEnd(3,'0'));
 if(v<=0n)throw Error(name+' must be positive.');
 return v;
};
export function attachResourceRun(line,run,pkg,multiplier='1'){
 if(!resourceCanUseRun(line))throw Error('Select a material priced and measured in linear feet first.');
 if(!run?.id||!pkg?.id||!Number.isSafeInteger(run.number)||run.number<1)throw Error('Select a saved drawing run.');
 const feet=scaled(run.feet,'Run length'),factor=scaled(multiplier,'Lengths per run');
 const product=feet*factor;
 if(product>1_000_000_000_000_000n)throw Error('The resulting material quantity is too large.');
 const digits=product.toString().padStart(7,'0');
 const quantity=(digits.slice(0,-6)+'.'+digits.slice(-6)).replace(/\.?0+$/,'');
 const previous=line.drawingRunQuantity?.previous??{qty:line.qty??1,fixed:line.fixed===true};
 return {...line,qty:quantity,fixed:true,drawingRunQuantity:{
  packageId:pkg.id,runId:run.id,number:run.number,location:run.location||'',feet:run.feet,
  multiplier:Number(factor)/1000,previous
 }};
}
export function detachResourceRun(line,{restore=false}={}){
 const {drawingRunQuantity:link,...next}=line;
 if(restore&&link?.previous){next.qty=link.previous.qty;next.fixed=link.previous.fixed;}
 return next;
}
export function describeResourceRun(line){
 const link=line.drawingRunQuantity;
 if(!link)return '';
 return 'Drawing run R'+link.number+(link.location?' ('+link.location+')':'')+': '+link.feet+' LF × '+link.multiplier+' = '+line.qty+' LF total';
}
