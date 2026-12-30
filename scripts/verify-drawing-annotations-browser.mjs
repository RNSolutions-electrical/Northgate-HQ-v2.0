import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/Ryan/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({headless:true,channel:'msedge'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1050}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 const url='http://127.0.0.1:5320/tests/browser/drawing-annotations.html';
 await page.goto(url); await page.getByRole('tab',{name:'Tools'}).click();
 await page.locator('.coverage-sheet').waitFor({state:'visible'});
 const highlighter=page.getByRole('button',{name:'Highlighter',exact:true});
 const rectangle=page.getByRole('button',{name:'Coverage box',exact:true});
 assert.equal(await highlighter.isEnabled(),true);assert.equal(await rectangle.isEnabled(),true);
 assert.equal(await page.getByRole('button',{name:'Count devices',exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Linear Takeoff',exact:true}).isDisabled(),true);
 async function drag(button,y){
   await button.click(); const rect=await page.locator('.coverage-sheet').boundingBox();
   const x=rect.x+rect.width*.25, yy=rect.y+rect.height*y;
   await page.mouse.move(x,yy);await page.mouse.down();await page.mouse.move(x+90,yy+20,{steps:10});await page.mouse.up();
 }
 await drag(highlighter,.25);await page.locator('.coverage-sheet svg polyline').waitFor({timeout:5000});
 await drag(rectangle,.5);await page.locator('.coverage-sheet svg rect').waitFor();
 await page.getByRole('tab',{name:'Files'}).click(); await page.getByRole('button',{name:'Save drawing marks',exact:true}).click();
 await page.waitForFunction(()=>window.fixture.saved.marks.length===2);
 const marks=await page.evaluate(()=>window.fixture.saved.marks);
 assert.deepEqual(marks.map(m=>[m.kind,m.item]),[['highlight',''],['rectangle','']]);
 await page.reload();await page.locator('.coverage-sheet svg polyline').waitFor({timeout:5000});await page.locator('.coverage-sheet svg rect').waitFor();
 await page.goto(url+'?viewer'); await page.getByRole('tab',{name:'Tools'}).click();await page.locator('.coverage-sheet').waitFor({state:'visible'});
 assert.equal(await highlighter.isDisabled(),true);assert.equal(await rectangle.isDisabled(),true);assert.deepEqual(errors,[]);
 console.log('PASS editable empty estimate: highlight and box pointer gestures, saves and reloads with no work item; count and linear remain disabled; readonly preserved.');
}finally{await browser.close()}


