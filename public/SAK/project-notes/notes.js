import {createQrSvg} from './qr.js';
import {makeNotesPdf} from './notes-pdf.js';
const KEY='rnsolutions.sak.projectNotes.v1';
const ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ID=/^CN-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;
const MAX_SHEETS=500;
const DEFAULT_TITLE='SAK Notes';
const sheetTitle=p=>p.title?.trim()||DEFAULT_TITLE;
const preserveLegacyTitle=p=>p.title===undefined?{...p,title:'Project Notes'}:p;
function printTitleClass(value){
 const ctx=document.createElement('canvas').getContext('2d');
 for(const size of [29,24,20,16,12,9]){
  ctx.font='bold '+size+'pt Arial';if(ctx.measureText(value).width<=6.1*96)return 'title-'+size;
 }
 return 'title-9';
}
const $=id=>document.getElementById(id);
let state, storageAvailable=true, printPrepared=false;
let knownIDs=new Set();
function newID(){
 let id;
 do {
  const bytes=crypto.getRandomValues(new Uint8Array(12));
  id='CN-'+Array.from(bytes,b=>ALPHABET[b%32]).join('');
 }while(knownIDs.has(id));
 knownIDs.add(id);return id;
}
function blankPage(title=DEFAULT_TITLE){return {id:newID(),title:title.trim()||DEFAULT_TITLE,date:'',project:'',lines:Array(25).fill('')};}
function validPage(p){return p&&ID.test(p.id)&&(p.title===undefined||(typeof p.title==='string'&&p.title.length<=48&&!/[\r\n]/.test(p.title)))&&typeof p.date==='string'&&p.date.length<=20&&typeof p.project==='string'&&p.project.length<=40&&Array.isArray(p.lines)&&p.lines.length===25&&p.lines.every(x=>typeof x==='string'&&x.length<=88&&!/[\r\n]/.test(x));}
function load(){
 try{
  const raw=localStorage.getItem(KEY);
  if(raw){
   const a=JSON.parse(raw);
   if(Array.isArray(a.pages)&&a.pages.length&&a.pages.length<=MAX_SHEETS&&a.pages.every(validPage)&&new Set(a.pages.map(p=>p.id)).size===a.pages.length){
    const trash=a.trash??[];if(!Array.isArray(trash)||trash.length+a.pages.length>MAX_SHEETS||!trash.every(t=>validPage(t.page)&&typeof t.deletedAt==='string')||new Set([...a.pages,...trash.map(t=>t.page)].map(p=>p.id)).size!==a.pages.length+trash.length)throw new Error('invalid trash');knownIDs=new Set([...a.pages,...trash.map(t=>t.page)].map(p=>p.id)); return {pages:a.pages.map(preserveLegacyTitle),active:a.pages.some(p=>p.id===a.active)?a.active:a.pages[0].id,trash:trash.map(t=>({...t,page:preserveLegacyTitle(t.page)}))};
   }
   throw new Error('invalid draft');
  }
 }catch(e){storageAvailable=false;}
 const p=blankPage();return {pages:[p],active:p.id,trash:[]};
}
function persist(){
 const label=$('saveStatus');
 try{
  if(!storageAvailable)throw new Error();
  localStorage.setItem(KEY,JSON.stringify(state));
  label.textContent='Saved in this browser. Export a backup anytime.';label.classList.remove('warning');
 }catch{storageAvailable=false;label.textContent='Local saving unavailable. Export your notes to keep a copy.';label.classList.add('warning');}
}
function activePage(){return state.pages.find(p=>p.id===state.active);}
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function bindInput(input,page,key,i){
 input.value=i===undefined?(page[key]??(key==='title'?DEFAULT_TITLE:'')):page.lines[i];
 input.addEventListener('input',()=>{
  if(i===undefined)page[key]=input.value;else page.lines[i]=input.value;
  persist();if(key==='project'||key==='title')renderList();
 });
}
function makeSheet(page,idx,total,editable){
 const s=el('article','sheet '+(editable?'screen-sheet':'print-sheet'));s.dataset.pageId=page.id;
 const header=el('div','sheet-head');
 if(editable){
  const title=el('input','paper-title title-input');title.type='text';title.maxLength=48;title.placeholder=DEFAULT_TITLE;title.setAttribute('aria-label','Sheet title');title.autocomplete='off';bindInput(title,page,'title');header.append(title);
 }else{
  const title=el('h2','paper-title',sheetTitle(page));title.classList.add(printTitleClass(sheetTitle(page)));header.append(title);
 }
 const qr=el('div','sheet-qr');qr.innerHTML=createQrSvg(page.id,{margin:4});qr.setAttribute('aria-label','QR code for '+page.id);header.append(qr);
 const meta=el('div','meta');
 for(const [key,name,max] of [['date','DATE',20],['project','PROJECT',40]]){
  const label=el(editable?'label':'div','field '+key);label.append(el('b','',name));
  if(editable){const input=el('input');input.type='text';input.maxLength=max;input.autocomplete='off';input.setAttribute('aria-label',name==='DATE'?'Date':'Project');bindInput(input,page,key);label.append(input);}
  else label.append(el('span','meta-value',page[key]));
  meta.append(label);
 }
 header.append(meta);
 const idrow=el('div','id-row');idrow.append(el('b','','PAGE ID'),el('code','',page.id));header.append(idrow);s.append(header);
 const lines=el('div','lines');
 page.lines.forEach((line,i)=>{
  const r=el(editable?'label':'div','note-line');
  r.append(el('span','line-num',String(i+1)));
  if(editable){
   const input=el('input');input.type='text';input.autocomplete='off';input.maxLength=88;input.setAttribute('aria-label','Line '+(i+1));bindInput(input,page,'lines',i);
   input.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key==='ArrowDown'||e.key==='ArrowUp'){const target=e.key==='ArrowUp'?i-1:i+1;if(target>=0&&target<25){e.preventDefault();lines.children[target].querySelector('input').focus();}}
   });
   r.append(input);
  }else r.append(el('span','line-text',line));
  lines.append(r);
 });
 s.append(lines);const foot=el('footer','sheet-footer');foot.append(el('span','','SAK NOTES / RN SOLUTIONS'),el('span','',`SHEET ${String(idx+1).padStart(2,'0')} / ${String(total).padStart(2,'0')}`));s.append(foot);return s;
}
function renderList(){
 $('pageCount').textContent=state.pages.length+' sheet'+(state.pages.length===1?'':'s');
 const list=$('pageList');list.replaceChildren();
 state.pages.forEach((p,i)=>{
  const b=el('button');b.type='button';b.setAttribute('aria-current',String(p.id===state.active));b.append(el('span','',`${i+1}. ${p.project||sheetTitle(p)}`),el('small','',p.id));b.addEventListener('click',()=>{state.active=p.id;persist();render();});list.append(b);
 });
 $('addPage').disabled=state.pages.length+state.trash.length>=MAX_SHEETS;
 $('deletePage').disabled=state.pages.length===1&&state.pages.length+state.trash.length>=MAX_SHEETS;
 $('trashCount').textContent=String(state.trash.length);const trashList=$('trashList');trashList.replaceChildren();state.trash.forEach(t=>{const row=el('div','trash-row');row.append(el('span','',sheetTitle(t.page)+' · '+t.page.id));const b=el('button','','Restore');b.type='button';b.onclick=()=>{state.trash=state.trash.filter(x=>x!==t);state.pages.push(t.page);state.active=t.page.id;persist();render()};row.append(b);trashList.append(row)});
}
function render(){
 renderList();const idx=state.pages.findIndex(p=>p.id===state.active);$('editorLabel').textContent='Sheet '+(idx+1)+' of '+state.pages.length;
 $('sheetHost').replaceChildren(makeSheet(activePage(),idx,state.pages.length,true));
}
function stage(pages){
 const area=$('printArea');area.replaceChildren(...pages.map((p,i)=>makeSheet(p,i,pages.length,false)));printPrepared=true;
}
function printPages(pages){stage(pages);window.print();}
function newBatch(count,title){return Array.from({length:count},()=>blankPage(title));}
state=load();render();persist();
$('addPage').addEventListener('click',()=>{
 if(state.pages.length+state.trash.length>=MAX_SHEETS)return;
 const p=blankPage(sheetTitle(activePage()));state.pages.push(p);state.active=p.id;persist();render();$('sheetHost').querySelector('input').focus();
});
$('deletePage').addEventListener('click',()=>{
 const p=activePage();if(!confirm('Move "'+sheetTitle(p)+'" ('+p.id+') to Trash? You can restore it later.'))return;
 if(state.pages.length===1&&state.pages.length+state.trash.length>=MAX_SHEETS)return;
 const i=state.pages.indexOf(p);state.trash.push({page:p,deletedAt:new Date().toISOString()});state.pages.splice(i,1);
 if(!state.pages.length)state.pages.push(blankPage());state.active=state.pages[Math.min(i,state.pages.length-1)].id;persist();render();$('trashPanel').open=true;
});
function saveFile(blob,name){const u=URL.createObjectURL(blob);const a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
async function exportPdf(pages,name){const buttons=[$('pdfCurrent'),$('pdfAll')];buttons.forEach(b=>b.disabled=true);try{const copy=structuredClone(pages);saveFile(await makeNotesPdf(copy),name)}catch(err){alert('Could not create PDF: '+err.message)}finally{buttons.forEach(b=>b.disabled=false)}}
$('pdfCurrent').onclick=()=>exportPdf([activePage()],'SAK-Notes-'+activePage().id+'.pdf');
$('pdfAll').onclick=()=>exportPdf(state.pages,'SAK-Notes-'+new Date().toISOString().slice(0,10)+'.pdf');
$('printCurrent').addEventListener('click',()=>printPages([activePage()]));
$('printAll').addEventListener('click',()=>printPages(state.pages));
$('printBlank').addEventListener('click',()=>{
 const count=Number($('batchCount').value);
 if(!Number.isInteger(count)||count<1||count>100){$('batchCount').setCustomValidity('Enter a whole number from 1 to 100.');$('batchCount').reportValidity();return;}
 $('batchCount').setCustomValidity('');printPages(newBatch(count,$('batchTitle').value));
});
$('batchCount').addEventListener('input',()=>$('batchCount').setCustomValidity(''));
document.querySelectorAll('[data-count]').forEach(b=>b.addEventListener('click',()=>{$('batchCount').value=b.dataset.count;$('batchCount').setCustomValidity('');}));
window.addEventListener('beforeprint',()=>{if(!printPrepared)stage([activePage()]);});
window.addEventListener('afterprint',()=>{$('printArea').replaceChildren();printPrepared=false;});
$('downloadNotes').addEventListener('click',()=>{
 const blob=new Blob([JSON.stringify({format:'RN-Project-Notes-1',pages:[...state.pages,...state.trash.map(t=>t.page)],active:state.active,trash:state.trash.map(t=>({id:t.page.id,deletedAt:t.deletedAt}))},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=el('a');a.href=u;a.download='SAK-Notes-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
});
$('importNotes').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>5*1024*1024)throw new Error();
  const data=JSON.parse(await f.text());
  if(data.format!=='RN-Project-Notes-1'||!Array.isArray(data.pages)||!data.pages.every(validPage)||new Set(data.pages.map(p=>p.id)).size!==data.pages.length)throw new Error();
  const deleted=data.trash??[];if(!Array.isArray(deleted)||!deleted.every(t=>t&&data.pages.some(p=>p.id===t.id)&&typeof t.deletedAt==='string')||new Set(deleted.map(t=>t.id)).size!==deleted.length)throw new Error();const trashed=new Map(deleted.map(t=>[t.id,t.deletedAt]));const current=new Set([...state.pages,...state.trash.map(t=>t.page)].map(p=>p.id));
  const add=data.pages.filter(p=>!current.has(p.id)).map(preserveLegacyTitle);
  if(state.pages.length+state.trash.length+add.length>MAX_SHEETS)throw new Error();
  add.forEach(p=>{knownIDs.add(p.id);if(trashed.has(p.id))state.trash.push({page:p,deletedAt:trashed.get(p.id)});else state.pages.push(p)});
  const first=add.find(p=>!trashed.has(p.id));if(first)state.active=first.id;
  persist();render();alert(add.length+' sheets imported. Existing page IDs were left unchanged.');
 }catch{alert('Could not import this SAK Notes backup. Your existing sheets are unchanged.');}
});
