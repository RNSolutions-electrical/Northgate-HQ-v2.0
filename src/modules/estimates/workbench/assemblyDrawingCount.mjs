// Use the selected work item's saved unit markers across the whole drawing
// package. A live sheet preview, an LF total, and the Estimate item quantity
// are deliberately not substitutes for a confirmed saved marker total.
export function savedAssemblyCount(drawingCounts,itemId){
 const pkg=drawingCounts?.package,counts=drawingCounts?.counts;
 if(!itemId||!pkg?.id||!counts||!Object.hasOwn(counts,itemId))return null;
 const quantity=counts[itemId];
 if(!Number.isSafeInteger(quantity)||quantity<=0)return null;
 return {quantity, packageId:pkg.id,date:pkg.package_date||''};
}

export function withCarriedDrawingCount(run,source){
 return {...run,count:source.quantity,countSheets:[],countSource:{packageId:source.packageId,date:source.date}};
}

// Live previews can show even zero after an on-drawing undo, but can never
// become the saved authority used to set the carried assembly quantity.
export function liveAssemblyCount(preview,itemId){
 const quantity=preview?.quantity;
 return itemId&&preview?.itemId===itemId&&preview.dirty===true&&Number.isSafeInteger(quantity)&&quantity>=0?quantity:null;
}

// After Save, the live window can announce a clean count just before the
// server-backed summary arrives. Don't apply the older number in that gap.
export function assemblyCountPending(preview,itemId,saved){
 if(!itemId||preview?.itemId!==itemId||!Number.isSafeInteger(preview.quantity)||preview.quantity<0)return false;
 if(preview.packageId&&saved?.packageId&&preview.packageId!==saved.packageId)return true;
 return preview.quantity!==(saved?.quantity??0);
}
