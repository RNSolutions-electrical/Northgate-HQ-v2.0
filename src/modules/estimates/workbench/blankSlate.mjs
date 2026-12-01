import {proposalCharges} from './proposalCharges.mjs';
import {cataloguePriceSnapshot} from './catalogueService.js';
export const BLANK_SLATE_BLOCKER='Blank-slate server accounting is unavailable. Drafts and proposal previews remain available; retry after the staging accounting migration is verified.';
export function hasResourceAdjustments(document){return [...(document.entries||[]).flatMap(e=>e.items||[]),...(document.blankWorkDrafts||[]).map(d=>d.item)].some(i=>(i?.lines||[]).some(l=>['materialAdjustment','laborAdjustment'].some(k=>l[k]!=null)));}
export async function requireBlankAccounting(document,client){
 if(document?.blankSlateVersion!==1)return;
 if(!client)throw new Error(BLANK_SLATE_BLOCKER);
 const result=await (await client()).rpc('blank_slate_accounting_version');
 const needsQuotes=(document.entries||[]).some(e=>(e.items||[]).some(i=>(i.blankQuotes||[]).some(q=>q.mode!=='reference')));
 if(result.error||!Number.isInteger(result.data)||result.data<(hasResourceAdjustments(document)?3:needsQuotes?2:1))throw new Error(BLANK_SLATE_BLOCKER);
}
export function amount(value,label='Amount'){
 if(value==null||value===''||String(value).length>100||!/^([0-9]+([.][0-9]*)?|[.][0-9]+)$/.test(String(value)))throw new Error(label+' is required and must be nonnegative.');
 const n=Number(value);if(!Number.isFinite(n)||n>1e9)throw new Error(label+' is outside the supported range.');return n;
}
// Exact decimal fractions and half-up integer cents match PostgreSQL numeric.
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a;};
const fraction=(n,d=1n)=>{const g=gcd(n,d);return {n:n/g,d:d/g};};
const decimal=(value,label)=>{amount(value,label);const [whole,tail='']=String(value).split('.');return fraction(BigInt((whole||'0')+tail),10n**BigInt(tail.length));};
const add=(a,b)=>fraction(a.n*b.d+b.n*a.d,a.d*b.d);
const multiply=(a,b)=>fraction(a.n*b.n,a.d*b.d);
const cents=a=>(a.n*200n+a.d)/(a.d*2n);
const moneyValue=n=>{if(n>99999999999999n||n< -99999999999999n)throw new Error('Estimate total is outside the supported range.');return Number(n)/100;};
const percentCents=(base,value)=>cents(multiply(fraction(base,100n),multiply(decimal(value,'Percentage'),fraction(1n,100n))));
function discountCents(base,d,resource=false){
 if(d==null)return 0n;
 const isAddition=resource&&d.direction==='addition';
 if(!['percent','amount'].includes(d.type))throw new Error('Choose a percentage or amount discount.');
 const value=amount(d.value,'Discount');if(!isAddition&&d.type==='percent'&&value>100)throw new Error('Discount percentage cannot exceed 100.');
 const result=d.type==='percent'?percentCents(base,d.value):cents(decimal(d.value,'Discount'));
 if(isAddition)return -result;
 if(result>base)throw new Error('Discount cannot exceed its selling amount.');return result;
}
function resourceAdjustmentCents(base,line,kind){
 const adjustment=line[kind+'Adjustment'],legacy=line[kind+'Discount'];
 if(adjustment!=null&&!['discount','addition'].includes(adjustment.direction))throw Error('Invalid adjustment direction.');
 if(adjustment!=null&&legacy!=null)throw Error('Conflicting legacy discount and price adjustment.');
 return discountCents(base,adjustment??legacy,adjustment!=null);
}
export function discountAmount(base,d){return moneyValue(discountCents(cents(decimal(base,'Selling amount')),d));}
function resourceMeasure(line,factor){
 const quantity=multiply(decimal(line.qty,'Resource quantity'),line.fixed?fraction(1n):factor);
 return {quantity,hours:multiply(quantity,decimal(line.hours,'Labor hours'))};
}
const decimalValue=value=>Number(value.n)/Number(value.d);
/** Exactly the same quantity and hours arithmetic used in Default pricing. */
export function blankResourceMeasure(line,workQuantity){
 const {quantity,hours}=resourceMeasure(line,decimal(workQuantity,'Work quantity'));
 return {quantity:decimalValue(quantity),hours:decimalValue(hours)};
}
const hourRole=line=>{
 const name=String(line.name??'').trim().toLowerCase().replace(/[\s/_-]+/g,' ');
 if(/^(?:(?:project )?supervision|project management)(?: labor| hours)?$/.test(name))return 'supervision';
 if(/^(?:estimating|estimator)(?: labor| hours)?$/.test(name))return 'estimating';
 if(line.blankResourceKind==='material'||line.catalogueId||/^(?:field|install(?:ation)?|troubleshooting|cutover|demo(?:lition)?)(?:\b)/.test(name))return 'field';
 return 'unclassified';
};
const newBreakdown=()=>({materialSell:0n,laborSell:0n,quoteSell:0n,hoursByRole:Object.fromEntries(['field','supervision','estimating','unclassified'].map(role=>[role,fraction(0n)]))});
/** The estimate summary uses the same included resources, rounding, and discounts as proposal pricing. */
export function blankEstimateSummary(items,data){
 const breakdown=newBreakdown(),totals=blankSumPricing(items,data,true,breakdown);
 const {materialSell,laborSell,quoteSell,hoursByRole}=breakdown;
 return {...totals,materialSell:moneyValue(materialSell),laborSell:moneyValue(laborSell),quoteSell:moneyValue(quoteSell),
  hoursByRole:Object.fromEntries(Object.entries(hoursByRole).map(([role,hours])=>[role,decimalValue(hours)]))};
}
export function blankItemPricing(item,data,breakdown){
 if(item.quoteId)throw new Error('Blank-slate quote pricing is not supported.');
 const quotes=item.blankQuotes===undefined?[]:item.blankQuotes;if(!Array.isArray(quotes)||quotes.length>500)throw new Error('Invalid quote list.');const quoteIds=new Set();for(const q of quotes){if(!q||typeof q.id!=='string'||!q.id||quoteIds.has(q.id))throw new Error('Quote identifiers must be present and unique.');quoteIds.add(q.id);}if(quotes.some(q=>!['add','replace','reference'].includes(q.mode)))throw new Error('Choose a quote calculation mode.');if(quotes.filter(q=>q.mode==='replace').length>1)throw new Error('Only one replacement quote may be included per work item.');
 const replacement=quotes.some(q=>q.mode==='replace');
 const rate=decimal(item.laborRateOverride??data.rate,'Sales labor rate'),hard=decimal(item.blankSlateHardRate??data.blankSlateHardRate??data.rate,'Hard labor rate');
 const markup=item.materialMarkupOverride??data.materialMarkup??0,factor=decimal(item.qty,'Work quantity');
 const markupFactor=add(fraction(1n),multiply(decimal(markup,'Material markup'),fraction(1n,100n)));
 let material=0n,other=0n,hours=fraction(0n),selling=0n,resourceDiscount=0n,resourceAddition=0n;
 for(const line of replacement?[]:item.lines||[]){
  const {quantity:qty,hours:h}=resourceMeasure(line,factor);
  const cost=cents(multiply(qty,decimal(line.price,'Material price')));
  const mg=cents(multiply(fraction(cost,100n),markupFactor)),lg=cents(multiply(h,rate));
  const md=resourceAdjustmentCents(mg,line,'material'),ld=resourceAdjustmentCents(lg,line,'labor');
  if(breakdown){const role=hourRole(line);breakdown.hoursByRole[role]=add(breakdown.hoursByRole[role],h);breakdown.materialSell+=mg-md;breakdown.laborSell+=lg-ld;}
  material+=cost;hours=add(hours,h);selling+=mg+lg-md-ld;resourceDiscount+=(md>0n?md:0n)+(ld>0n?ld:0n);resourceAddition-=(md<0n?md:0n)+(ld<0n?ld:0n);
 }
 for(const quote of quotes.filter(q=>q.mode!=='reference')){const cost=cents(multiply(factor,decimal(quote.cost,'Quote cost'))),markup=decimal(quote.markup??item.materialMarkupOverride??data.materialMarkup??0,'Quote markup');const sell=cents(multiply(fraction(cost,100n),add(fraction(1n),multiply(markup,fraction(1n,100n)))));other+=cost;selling+=sell;if(breakdown)breakdown.quoteSell+=sell;}
 const labor=cents(multiply(hours,hard)),cost=material+labor+other;
 return {material:moneyValue(material),labor:moneyValue(labor),other:moneyValue(other),hours:Number(hours.n)/Number(hours.d),cost:moneyValue(cost),materialRate:amount(markup),materialMarkup:moneyValue(selling-cost),fee:0,markup:moneyValue(selling-cost),price:moneyValue(selling),subtotal:moneyValue(selling),resourceDiscount:moneyValue(resourceDiscount),...(resourceAddition?{resourceAddition:moneyValue(resourceAddition)}:{})};
}
export function blankSumPricing(items,data,includeFee=true,breakdown){
 const result={material:0,labor:0,other:0,hours:0,cost:0,materialMarkup:0,fee:0,markup:0,price:0,subtotal:0,resourceDiscount:0,resourceAddition:0};
 const sums=Object.fromEntries(Object.keys(result).filter(k=>k!=='hours').map(k=>[k,0n]));
 for(const item of items){const p=blankItemPricing(item,data,breakdown);for(const k of Object.keys(sums))sums[k]+=BigInt(Math.round((p[k]??0)*100));result.hours+=p.hours;}
 for(const k of Object.keys(sums))result[k]=moneyValue(sums[k]);
 if(!result.resourceAddition)delete result.resourceAddition;
 const fee=includeFee?percentCents(sums.subtotal,data.feePercent??0):0n,gross=sums.subtotal+fee;
 const estimateDiscount=includeFee?discountCents(gross,data.estimateDiscount):0n,net=gross-estimateDiscount;
 const charges=proposalCharges(moneyValue(net),includeFee?data.proposal:{});
 if(charges.price>999999999999.99)throw new Error('Estimate total is outside the supported range.');
 return {...result,...charges,fee:moneyValue(fee),grossPreDiscount:moneyValue(gross+sums.resourceDiscount),estimateDiscount:moneyValue(estimateDiscount),totalDiscount:moneyValue(sums.resourceDiscount+estimateDiscount),markup:moneyValue(net-sums.cost),margin:net?Number(net-sums.cost)/Number(net)*100:0,chargeError:''};
}
export function proportionalCents(value,cumulative,total){if(!total)return 0;const v=BigInt(value),c=BigInt(cumulative),t=BigInt(total);return Number((v*c*2n+t)/(t*2n));}
export function blankDocument(name='',customer=''){return {name,customer,template:'Default',blankSlateVersion:1,rate:0,blankSlateHardRate:0,materialMarkup:0,feePercent:0,quotes:[],packages:[],sections:[],library:[],entries:[],proposal:{scope:'',salesTaxPercent:0,creditCardPercent:0}};}
export function blankWorkItem(id){return {id,number:1,name:'',qty:1,kind:'Assembly',status:'Not started',notes:'',lines:[]};}
export function catalogueResource(material,id){return {id,catalogueId:material.id,name:material.name,unit:material.unit,qty:1,price:material.price,hours:material.hours,stage:'Rough-in',fixed:false,notes:'',...cataloguePriceSnapshot(material),catalogueUpdatedAt:material.updated_at??null};}
/** Choosing a catalogue item refreshes only its snapshots, not the user's row context. */
export function selectCatalogueResource(line,material){
 const next={...line,...catalogueResource(material,line.id),qty:line.qty,fixed:line.fixed??false,notes:line.notes??'',stage:line.stage??'Rough-in',priceOverride:false,laborOverride:false};
 delete next.overrideSource;delete next.priceNotApplicable;delete next.hoursNotApplicable;return next;
}
export async function readBlankInventory(client){
 const rows=[];for(let from=0;;from+=1000){const r=await client.from('inventory_cart_candidates_view').select('bin_item_id,item_id,bin_id,bin_code,bin_label,quantity_on_hand,quantity_recorded').order('bin_item_id').range(from,from+999);if(r.error)throw r.error;rows.push(...r.data);if(r.data.length<1000)return rows;}
}
/** Import is additive to an empty HQ estimate; full original payload is retained. */
export function importPrototype(source){
 if(source?.app!=='NorthgateBlankSlateEstimator'||![1,2].includes(source.schemaVersion)||!Array.isArray(source.lines)||!source.defaults)throw new Error('Choose a supported blank-slate estimator JSON backup.');
 const d=source.defaults;if(d.taxBase!=='all'&&amount(d.tax??0,'Tax')>0)throw new Error('Material-only tax imports require accounting review; the source file is unchanged.');
 const doc=blankDocument(source.title,source.customer);Object.assign(doc,{rate:d.salesRate,estimateLaborRateOverride:d.salesRate,blankSlateHardRate:d.hardRate,materialMarkup:d.markup,prototypeSource:structuredClone(source),proposal:{scope:source.scope||'',salesTaxPercent:d.tax??0,creditCardPercent:d.card?d.cardRate:0}});
 const ids=new Set();doc.entries=source.lines.filter(r=>r.committed).map((row,index)=>{
  if(!row.id||ids.has(row.id))throw new Error('Imported line identifiers must be unique.');ids.add(row.id);const line=row.committed,p=line.pricing||d;
  if(Number(p.tax??d.tax??0)!==Number(d.tax??0))throw new Error('Mixed per-line tax imports require accounting review; the source file is unchanged.');

  const item={...blankWorkItem(row.id),name:line.title,qty:line.qty,blankQuotes:(line.quotes||[]).map((q,n)=>({id:row.id+'-q'+n,name:q.name,cost:q.cost,mode:q.mode,markup:p.quoteMarkup??p.markup})),materialMarkupOverride:p.markup,laborRateOverride:p.salesRate,blankSlateHardRate:p.hardRate,notes:(line.notes||[]).join('\n'),lines:[...(line.materials||[]).map((m,n)=>({id:row.id+'-m'+n,name:m.name,unit:m.unit,qty:m.qty,price:m.cost,hours:m.hours,priceSource:'prototype_snapshot',fixed:false,stage:'Rough-in',notes:'',prototypeResource:structuredClone(m)})),...(line.labor||[]).map((l,n)=>({id:row.id+'-l'+n,name:l.name,unit:'HR',qty:1,price:0,hours:l.hours,fixed:false,stage:'Rough-in',notes:'',prototypeResource:structuredClone(l)}))]};
  return {id:row.id,number:index+1,name:line.subtitle||'',section:'',location:'',status:'Not started',items:[item]};
 });blankSumPricing(doc.entries.flatMap(e=>e.items),doc);return doc;
}
