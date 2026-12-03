export function drawingPositionKey(key,desk){
 return key?key+(desk?':counter-position':':estimate-drawing-position'):null;
}
export function readDrawingPosition(storage,key){
 if(!key)return null;
 try{
  const data=JSON.parse(storage.getItem(key)||'null');
  return typeof data?.packageId==='string'?data:null;
 }catch{return null;}
}
export function recordDrawingPosition(storage,key,position){
 if(!key)return;
 try{
  if(position)storage.setItem(key,JSON.stringify({...position,open:true}));
  else{
   const existing=readDrawingPosition(storage,key);
   if(existing)storage.setItem(key,JSON.stringify({...existing,open:false}));
  }
 }catch{/* A disabled browser store should not stop takeoff. */}
}
export function drawingStartPage(files,resume){
 const file=Number.isInteger(resume?.file)&&files[resume.file]?resume.file:0;
 const page=Number.isInteger(resume?.page)&&files[file]?.sheets?.[resume.page-1]?resume.page:1;
 return {file,page};
}
