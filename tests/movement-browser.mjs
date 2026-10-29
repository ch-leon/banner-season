import assert from 'node:assert/strict';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {resumeCampaign,mainMenu} from './campaign-navigation.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const idle=()=>page.waitForFunction(()=>window.__bannerCampaign&&!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
async function pick(x,y){await mainMenu(page);await page.locator('#menu-settings').click();const d=page.locator('#inspect-x').locator('xpath=ancestor::details');if(!await d.evaluate(e=>e.open))await d.locator('summary').click();await page.locator('#inspect-x').fill(String(x+1));await page.locator('#inspect-y').fill(String(y+1));await page.locator('#inspect-tile').click();await idle()}
try{
 await page.goto('http://127.0.0.1:4173');
 // A quiet, revealed fixture isolates map feedback; movement still uses ordinary controls.
 await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=E.fresh({fog:false,difficulty:'gentle'});s.enemies=[];localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s));localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'3d',moments:'off',reducedMotion:true}))});
 await page.reload();await resumeCampaign(page);await idle();
 const target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__bannerCampaign.getState();for(const t of s.map){const p=E.preview(s,t.x,t.y);if(p?.kind==='move'&&p.path.length===3)return{...t,preview:p}}});assert.ok(target);
 const before=await state();await pick(target.x,target.y);
 const overlay=page.locator('.realm-movement-overlay');assert.equal(await overlay.locator('.movement-step').count(),3);assert.match(await overlay.textContent(),new RegExp(`Destination · ${target.preview.cost} AP`));assert.deepEqual(await state(),before);
 await page.screenshot({path:'/tmp/banner-movement-desktop.png'});
 const old=await overlay.locator('.movement-destination').innerHTML();await page.locator('#zoom-in').click();assert.notEqual(await overlay.locator('.movement-destination').innerHTML(),old);assert.deepEqual(await state(),before);
 console.log('PASS numbered route and destination cost follow camera without spending AP');
 await page.setViewportSize({width:390,height:844});await page.locator('#focus-army').click();await page.waitForTimeout(150);await page.screenshot({path:'/tmp/banner-movement-mobile.png'});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false);assert.equal(await overlay.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
 console.log('PASS mobile overlay stays bounded and does not intercept gestures');
 const blocked=before.map.find(t=>t.terrain==='water'&&!t.bridge);await pick(blocked.x,blocked.y);assert.match(await overlay.textContent(),/No route/);assert.equal(await overlay.locator('.movement-step').count(),0);assert.equal(await page.locator('#confirm-route').isEnabled(),false);
 console.log('PASS unavailable tile has a clear marker and cannot move');
 await pick(target.x,target.y);await page.locator('#confirm-route').click();await idle();const after=await state(),army=after.armies.find(a=>a.id===after.selectedArmy);assert.equal(army.x,target.x);assert.equal(army.y,target.y);assert.equal(army.ap,before.armies.find(a=>a.id===before.selectedArmy).ap-target.preview.cost);assert.equal(await overlay.locator('.movement-destination').count(),0);
 console.log('PASS confirmation follows preview and clears route after arrival');
 await pick(before.armies[0].x,before.armies[0].y);await page.locator('#campaign-scene-host canvas').evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().view.renderer==='2d');assert.equal(await page.locator('#map .movement-destination').count(),1);assert.ok(await page.locator('#map .movement-step').count()>0);assert.equal(await page.locator('.realm-movement-overlay').count(),0);await page.screenshot({path:'/tmp/banner-movement-fallback.png'});
 console.log('PASS 2D fallback preserves route and removes disposed 3D overlay');assert.deepEqual(errors,[]);
}finally{await browser.close()}
