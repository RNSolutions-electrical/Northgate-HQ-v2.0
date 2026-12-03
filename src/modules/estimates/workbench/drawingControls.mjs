export function drawingKeyboardDelta(event,pane,delta){
 if(event.defaultPrevented||!pane.isConnected)return null;
 const owner=pane.ownerDocument,dialog=pane.closest('dialog');
 const modal=owner.querySelector('dialog:modal'),active=owner.activeElement;
 if((dialog&&!dialog.open)||(modal&&modal!==dialog))return null;
 const interactive='[data-drawing-wheel],.coverage-ribbon-popover,[role="tablist"],dialog';
 for(const node of [active,event.target]){
  const blocked=node?.closest?.(interactive);
  if(blocked&&blocked!==dialog)return null;
 }
 const workspace=pane.closest('.coverage-controls');
 if(active&&active!==owner.body&&!workspace?.contains(active))return null;
 return delta(event);
}

// Eight non-overlapping, clockwise slots around the close button.
const slots=[[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1],[0,0]];
const slotOrder={2:[0,4],4:[0,2,4,6],5:[0,1,3,5,7],7:[0,1,2,3,4,5,6]};
export function drawingWheelLayout({width,height,x,y,count}){
 const buttonWidth=112,buttonHeight=38,gap=8,margin=6;
 const diameterX=3*buttonWidth+2*gap,diameterY=3*buttonHeight+2*gap;
 const compact=width<diameterX+2*margin||height<diameterY+2*margin;
 const w=compact?Math.min(164,Math.max(1,width-2*margin)):diameterX;
 const h=compact?Math.min((count+1)*buttonHeight+count*gap+2*margin,Math.max(1,height-2*margin)):diameterY;
 const start=(point,span,size)=>Math.max(margin,Math.min(span-size-margin,point-size/2));
 return {compact,width:w,height:h,left:start(x,width,w),top:start(y,height,h),
  positions:Array.from({length:count},(_,i)=>{
   const [col,row]=slots[slotOrder[count]?.[i]??i%slots.length];
   return {left:col*(buttonWidth+gap),top:row*(buttonHeight+gap)};
  })};
}
