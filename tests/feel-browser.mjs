// Sound and touch on a phone: starts on a tap, follows the screen, and can be silenced.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',GAME='banner-season-dynasties-v2',PREFS='banner-season-ui-v1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],failures=[];
async function phone(settings={},{width=390,silent=false}={}){
  const context=await browser.newContext({viewport:{width,height:664},hasTouch:true,isMobile:true});
  await context.addInitScript(([key,v,silent])=>{if(silent)delete window.AudioContext,delete window.webkitAudioContext;if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(v));},[PREFS,{renderer:'2d',moments:'off',...settings},silent]);
  const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(BASE);await page.waitForFunction(()=>window.__bannerCampaign);
  return page;
}
const sound=page=>page.evaluate(()=>window.__bannerCampaign.getDiagnostics().sound);
const idle=page=>page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy);
const tune=(page,name)=>page.waitForFunction(n=>window.__bannerCampaign.getDiagnostics().sound.tune===n,name);
const heard=(page,name)=>page.waitForFunction(n=>window.__bannerCampaign.getDiagnostics().sound.history.includes(n),name);
async function test(name,page,fn){try{await fn();console.log(`PASS ${name}`);}catch(e){failures.push(name);console.error(`FAIL ${name}: ${e.message}`);await page.screenshot({path:`/tmp/banner-feel-fail-${failures.length}.png`}).catch(()=>{});}}

const page=await phone();
await test('sound waits for the first tap, then the map has music',page,async()=>{
  assert.equal((await sound(page)).state,'none');
  await page.locator('#restart').tap();await tune(page,'map');await heard(page,'tap');
});
await test('one tap mutes everything, and the choice is remembered',page,async()=>{
  const mute=page.locator('.game-topbar .mute-button');const box=await mute.boundingBox();assert.ok(box.width>=44&&box.height>=44);
  await mute.tap();await tune(page,null);const count=(await sound(page)).history.length;
  await page.locator('#open-army').tap();assert.equal((await sound(page)).history.length,count);assert.equal(await mute.getAttribute('aria-label'),'Turn sound on');
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#menu-continue').tap();assert.equal((await sound(page)).state,'none');
  await mute.tap();await tune(page,'map');
});
await test('music can be off while sounds stay on',page,async()=>{
  await page.locator('#open-main-menu').tap();await page.locator('#menu-settings').tap();await page.locator('#setting-music').uncheck();await tune(page,null);
  await page.locator('#setting-music').check();await tune(page,'map');await page.locator('#settings-back').tap();await page.locator('#menu-continue').tap();
});
await test('ending a year rings the bell',page,async()=>{await page.locator('#end-year').tap();await heard(page,'year');await idle(page);});

const town=await phone();
await test('a town has its own tune and building is heard',town,async()=>{
  await town.evaluate(async key=>{const E=await import('./engine.mjs'),s=E.fresh({difficulty:'gentle',fog:false});s.enemies=[];s.gold=300;localStorage.setItem(key,JSON.stringify(s));},GAME);
  await town.reload();await town.waitForFunction(()=>window.__bannerCampaign);await town.locator('#menu-continue').tap();
  await town.locator('[data-shell-panel="realm"]').tap();await town.locator('[data-action="openTown"][data-id="willow-home"]').tap();await tune(town,'town');
  await town.locator('[data-kind="house"]').tap();await town.locator('.town-tiles .is-free:has(b)').first().tap();await town.locator('[data-town="build"]').tap();await idle(town);await heard(town,'build');
  await town.locator('[data-town="close"]').tap();await tune(town,'map');
});

const bare=await phone({},{silent:true});
await test('a browser without audio plays the same game',bare,async()=>{
  await bare.locator('#restart').tap();await bare.locator('#end-year').tap();await idle(bare);
  assert.equal((await sound(bare)).state,'none');assert.ok(await bare.evaluate(()=>window.__bannerCampaign.getState().year)>=2);
});
const small=await phone({},{width:320});
await test('the mute button fits the smallest phone beside the year, gold and court',small,async()=>{
  await small.locator('#restart').tap();
  const boxes=await small.evaluate(()=>[...document.querySelectorAll('.game-topbar button,.hud>div')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()).map(r=>[r.left,r.right]));
  boxes.forEach(([left,right],i)=>{assert.ok(left>=0&&right<=320);if(i)assert.ok(left>=boxes[i-1][1]-1,'overlap');});
});

await browser.close();
if(errors.length){console.error(errors);failures.push('page errors');}
if(failures.length){console.error(`${failures.length} failed`);process.exit(1);}
console.log('Sound and touch checks passed');
