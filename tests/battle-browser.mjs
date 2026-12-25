// Battles as a player meets them on a phone: watch, skip, collect, return to the map.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resumeCampaign} from './campaign-navigation.mjs';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],failures=[];
async function open({reducedMotion=false,settings={},noWebGL=false}={}){
  const context=await browser.newContext({viewport:{width:390,height:664},hasTouch:true,isMobile:true,reducedMotion:reducedMotion?'reduce':'no-preference'});
  await context.addInitScript(({settings,noWebGL})=>{
    if(!localStorage.getItem('banner-season-ui-v1'))localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'2d',...settings}));
    if(noWebGL){const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...rest){return /webgl/.test(type)?null:get.call(this,type,...rest);};}
  },{settings:{...settings,reducedMotion},noWebGL});
  const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(BASE);await page.waitForFunction(()=>window.__bannerCampaign);return page;
}
const state=page=>page.evaluate(()=>window.__bannerCampaign.getState());
const battle=page=>page.evaluate(()=>window.__bannerCampaign.getDiagnostics().battle);
const idle=page=>page.waitForFunction(()=>{const d=window.__bannerCampaign.getDiagnostics();return !d.busy&&!d.view.loading;});
/** An army beside a target, selected and ready to strike. */
async function face(page,kind){
  await page.evaluate(async kind=>{
    const E=await import('./engine.mjs'),s=E.fresh({fog:false,difficulty:'gentle'}),a=s.armies[0],c=s.cities.find(c=>c.id==='mossfield');
    s.enemies=[];s.map.forEach(t=>{if(Math.abs(t.x-c.x)<2&&Math.abs(t.y-c.y)<2)t.terrain='plain';});
    if(kind==='town'){a.x=c.x;a.y=c.y+1;}
    else{a.x=c.x+1;a.y=c.y+1;a.troops={spear:70,bow:15,horse:15};s.enemies=[{id:'qa',faction:'raiders',name:'Hill raiders',x:c.x+1,y:c.y,hp:95,ap:kind==='answer'?2:0,troops:{spear:15,bow:15,horse:70},veteran:0}];}
    localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s));
  },kind);
  await page.reload();await resumeCampaign(page);await idle(page);
  const target=kind==='town'?(await state(page)).cities.find(c=>c.id==='mossfield'):(await state(page)).enemies[0];
  await page.locator(`#map [data-x="${target.x}"][data-y="${target.y}"]`).first().dispatchEvent('click');
  await page.locator('#confirm-route').waitFor();return target;
}
async function test(name,page,fn){try{await fn();console.log(`PASS ${name}`);}catch(e){failures.push(name);console.error(`FAIL ${name}: ${e.message}`);await page.screenshot({path:`/tmp/banner-battle-fail-${failures.length}.png`});}}
const still=await open({reducedMotion:true}),moving=await open();

await test('the attack sheet names the troop advantage and keeps the button on screen',still,async()=>{
  await face(still,'field');
  assert.match(await still.locator('.matchup-line').innerText(),/Your spears beat their horses/);
  const seen=await still.locator('#confirm-route').evaluate(e=>{const r=e.getBoundingClientRect(),d=document.querySelector('#campaign-dock').getBoundingClientRect();
    return {height:r.height,inside:r.top>=d.top&&r.bottom<=d.bottom&&r.bottom<=innerHeight,onTop:e.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-3))};});
  assert.ok(seen.height>=44&&seen.inside&&seen.onTop,JSON.stringify(seen));
  await still.screenshot({path:'/tmp/banner-battle-sheet.png'});
});
await test('an attack plays by default, saves first and shows every loss from the rules',moving,async()=>{
  const enemy=await face(moving,'field'),before=await state(moving);
  await moving.locator('#confirm-route').tap();await moving.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().battle.view?.frames>1);
  const resolved=await state(moving);
  assert.deepEqual(await moving.evaluate(()=>JSON.parse(localStorage.getItem('banner-season-dynasties-v2'))),resolved);
  for(const b of await moving.locator('.battle-controls button').all())assert.ok((await b.boundingBox()).height>=44);
  await moving.locator('[data-battle=speed]').tap();assert.equal(await moving.locator('[data-battle=speed]').getAttribute('aria-pressed'),'true');
  await moving.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().battle.finished,null,{timeout:90000});
  const left=resolved.enemies.find(e=>e.id===enemy.id).hp;
  assert.equal(Number(await moving.locator('[data-side=enemy] .battle-strength').innerText()),left);
  assert.match(await moving.locator('.battle-result').innerText(),new RegExp(`You lost ${before.armies[0].hp-resolved.armies[0].hp}, they lost ${enemy.hp-left}`));
  await moving.locator('[data-battle=continue]').tap();await idle(moving);
  // The household and rivals still take their turn afterwards; the fight itself is not repeated.
  const after=await state(moving);assert.equal(after.enemies.find(e=>e.id===enemy.id).hp,left);assert.equal(after.armies[0].hp,resolved.armies[0].hp);
  const d=await battle(moving);assert.equal(d.open,false);assert.equal(d.last.disposed,true);
  assert.equal(await moving.locator('.battle-field canvas').count(),0);
});
await test('taking a town ends on its reward with no second scene, and speed is remembered',moving,async()=>{
  await face(moving,'town');await moving.locator('#confirm-route').tap();
  await moving.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().battle.view?.frames>0);
  assert.equal(await moving.locator('[data-battle=speed]').getAttribute('aria-pressed'),'true');
  await moving.locator('[data-battle=skip]').tap();
  assert.match(await moving.locator('.battle-result').innerText(),/Victory[\s\S]*Mossfield is yours[\s\S]*\+15 gold/);
  await moving.screenshot({path:'/tmp/banner-battle-town.png'});
  await moving.locator('[data-battle=continue]').tap();await idle(moving);
  assert.equal(await moving.locator('dialog[open]').count(),0);assert.equal((await state(moving)).cities.find(c=>c.id==='mossfield').owner,'you');
});
await test('a rival’s answer is a second battle, in order',still,async()=>{
  await face(still,'answer');await still.locator('#confirm-route').tap();
  await still.locator('.battle-result').waitFor();const first=await still.locator('[data-side=you] .battle-strength').innerText();
  await still.locator('[data-battle=continue]').tap();
  await still.waitForFunction(first=>{const el=document.querySelector('#battle-stage [data-side=you] .battle-strength');return document.querySelector('#battle-stage').open&&el.textContent!==first&&!document.querySelector('.battle-result').hidden;},first);
  await still.locator('[data-battle=continue]').tap();await idle(still);assert.equal((await battle(still)).open,false);
});
await test('without WebGL the result still appears and play continues',moving,async()=>{
  const page=await open({noWebGL:true});await face(page,'town');await page.locator('#confirm-route').tap();
  await page.locator('.battle-result').waitFor();await page.locator('[data-battle=continue]').tap();await idle(page);
  assert.equal((await state(page)).cities.find(c=>c.id==='mossfield').owner,'you');await page.context().close();
});
await test('turning scenes off keeps battles on the map',still,async()=>{
  const page=await open({reducedMotion:true,settings:{moments:'off'}});await face(page,'field');await page.locator('#confirm-route').tap();await idle(page);
  assert.equal((await battle(page)).open,false);assert.ok((await state(page)).enemies[0].hp<95);await page.context().close();
});
if(errors.length){failures.push('errors');console.error(errors);}
await browser.close();if(failures.length)process.exit(1);
