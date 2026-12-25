// Building a town on a phone: touch, forecasts, people, coins and the flat plot.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',GAME='banner-season-dynasties-v2',HOME='willow-home';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],failures=[];
async function phone(settings,rules='classic'){
  const context=await browser.newContext({viewport:{width:390,height:664},hasTouch:true,isMobile:true});
  await context.addInitScript(v=>{if(!localStorage.getItem('banner-season-ui-v1'))localStorage.setItem('banner-season-ui-v1',JSON.stringify(v))},{moments:'off',...settings});
  const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(BASE);await page.waitForFunction(()=>window.__bannerCampaign);
  await page.evaluate(async([key,rules])=>{const E=await import('./engine.mjs'),s=E.fresh({difficulty:'gentle',fog:false,rules});s.enemies=[];s.gold=300;localStorage.setItem(key,JSON.stringify(s));},[GAME,rules]);
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#menu-continue').tap();
  return page;
}
const saved=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),GAME);
const idle=page=>page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy);
async function enter(page){await page.locator('[data-shell-panel="realm"]').tap();await page.locator(`[data-action="openTown"][data-id="${HOME}"]`).tap();await page.locator('#town-screen').waitFor();}
async function tapTile(page,tile){const r=await page.locator(`[data-tile="${tile}"]`).boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);}
const best=page=>page.locator('.town-tiles button:has(b.is-best)').first().getAttribute('data-tile');
async function test(name,page,fn){try{await fn();console.log(`PASS ${name}`);}catch(e){failures.push(name);console.error(`FAIL ${name}: ${e.message}`);await page.screenshot({path:`/tmp/banner-town-fail-${failures.length}.png`});}}

const page=await phone({renderer:'3d',reducedMotion:false});
await test('entering a town fills the phone with controls that can be tapped and read',page,async()=>{
  await enter(page);await page.locator('.has-scene .town-canvas').waitFor();
  const m=await page.evaluate(()=>{const root=document.querySelector('#town-screen'),shown=e=>e.checkVisibility()&&e.getClientRects().length;return {
    full:root.getBoundingClientRect().height===innerHeight&&root.getBoundingClientRect().width===innerWidth,
    outside:[...root.querySelectorAll('.town-tiles button')].filter(e=>{const r=e.getBoundingClientRect(),s=document.querySelector('.town-stage').getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||r.top<s.top-1||r.bottom>s.bottom+1}).length,
    small:[...root.querySelectorAll('button')].filter(shown).filter(e=>{const r=e.getBoundingClientRect();return r.width<44||r.height<44}).map(e=>e.innerText||e.ariaLabel),
    tiny:[...root.querySelectorAll('*')].filter(e=>shown(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className)};});
  assert.deepEqual(m,{full:true,outside:0,small:[],tiny:[]});
});
await test('a tile shows its worth, previews without paying, and builds on confirm',page,async()=>{
  const before=await saved(page);await page.locator('[data-kind="house"]').tap();const tile=await best(page);
  await tapTile(page,tile);assert.match(await page.locator('.town-detail').innerText(),/House here[\s\S]*\+1 gold a year/);assert.deepEqual((await saved(page)).realm,before.realm);
  await page.locator('[data-town="build"]').tap();await idle(page);
  const s=await saved(page);assert.equal(s.gold,before.gold-10);assert.deepEqual(s.realm.towns[HOME].plots,[{tile,kind:'house',year:1}]);
  assert.equal(await page.locator('#town-gold').innerText(),String(s.gold));
});
await test('neighbours raise the forecast and the town pays exactly that',page,async()=>{
  await page.locator('[data-kind="market"]').tap();const tile=await best(page);
  assert.equal(await page.locator(`[data-tile="${tile}"] b`).innerText(),'+6');await tapTile(page,tile);await page.locator('[data-town="build"]').tap();await idle(page);
  assert.equal(await page.locator('#town-income').innerText(),'7 a year');
});
await test('people walk the lanes and coins carry real amounts',page,async()=>{
  assert.equal((await page.evaluate(()=>window.__bannerCampaign.getDiagnostics().town.scene)).villagers,4);
  await page.waitForFunction(()=>[...document.querySelectorAll('.town-pops span:not(.is-big)')].some(e=>['+1','+6'].includes(e.textContent)),null,{timeout:40000});
});
await test('the third building grows the town and opens land',page,async()=>{
  assert.equal(await page.locator('.town-tiles .is-locked').count()>0,true);const locked=await page.locator('.town-tiles .is-locked').count();
  await page.locator('[data-kind="field"]').tap();await tapTile(page,await best(page));await page.locator('[data-town="build"]').tap();await idle(page);
  assert.match(await page.locator('.town-toast').innerText(),/level 2/);assert.ok(await page.locator('.town-tiles .is-locked').count()<locked);
});
await test('clearing asks twice and refunds half',page,async()=>{
  const s=await saved(page),market=s.realm.towns[HOME].plots.find(p=>p.kind==='market');await tapTile(page,market.tile);
  assert.match(await page.locator('.town-detail').innerText(),/Market Hall[\s\S]*1 house next door/);
  await page.locator('[data-town="remove"]').tap();assert.deepEqual((await saved(page)).realm,s.realm);
  await page.locator('[data-town="remove"]').tap();await idle(page);const after=await saved(page);assert.equal(after.gold,s.gold+15);assert.equal(after.realm.towns[HOME].plots.length,2);
});
await test('leaving releases the drawing and returns to the map; the town is kept after a reload',page,async()=>{
  const plots=(await saved(page)).realm.towns[HOME].plots;
  await page.locator('[data-town="close"]').tap();assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.locator('.town-canvas').count(),0);
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#menu-continue').tap();await enter(page);
  assert.equal(await page.locator('.town-tiles .is-built').count(),plots.length+1);assert.deepEqual((await saved(page)).realm.towns[HOME].plots,plots);
  await page.locator('[data-town="affairs"]').tap();assert.match(await page.locator('#dialog-title').innerText(),/Willow Home/);
});
const flat=await phone({renderer:'2d',reducedMotion:true});
await test('without 3D the same plot works as a flat grid from the keyboard',flat,async()=>{
  await enter(flat);assert.equal(await flat.locator('.town-canvas').count(),0);
  await flat.locator('[data-kind="garden"]').focus();await flat.keyboard.press('Enter');
  await flat.locator('.town-tiles .is-free:has(b)').first().focus();await flat.keyboard.press('Enter');
  await flat.locator('[data-town="build"]').focus();await flat.keyboard.press('Enter');await idle(flat);
  assert.deepEqual((await saved(flat)).realm.towns[HOME].built,['garden']);
  await flat.keyboard.press('Escape');assert.equal(await flat.locator('#town-screen').isVisible(),false);
});
const core=await phone({renderer:'3d',reducedMotion:false},'core');
await test('a new level offers two rewards that can wait, then pays the one picked',core,async()=>{
  await enter(core);
  for(const kind of ['house','field','garden']){await core.locator(`[data-kind="${kind}"]`).tap();const tile=kind==='garden'?await core.locator('.town-tiles .is-free:has(b)').first().getAttribute('data-tile'):await best(core);await tapTile(core,tile);await core.locator('[data-town="build"]').tap();await idle(core);}
  const picks=core.locator('.town-reward [data-reward]');assert.equal(await picks.count(),2);assert.equal(await core.locator('.town-tray').isVisible(),false);
  await core.screenshot({path:'/tmp/banner-town-reward.png'});
  const box=await core.locator('.town-reward').boundingBox();assert.ok(box.y+box.height<=664&&box.x>=0&&box.x+box.width<=390);
  await tapTile(core,(await saved(core)).realm.towns[HOME].plots[0].tile);assert.match(await core.locator('.town-detail').innerText(),/House/);await tapTile(core,(await saved(core)).realm.towns[HOME].plots[0].tile);
  await core.locator('[data-town="reward"]').tap();assert.equal(await picks.count(),2);await core.locator('[data-town="later"]').tap();assert.equal(await core.locator('.town-tray').isVisible(),true);
  await core.locator('[data-town="reward"]').tap();const gold=(await saved(core)).gold;
  await core.locator('[data-reward="war-chest"]').tap();await idle(core);
  assert.equal((await saved(core)).gold,gold+40);assert.deepEqual((await saved(core)).realm.towns[HOME].rewards,{2:'war-chest'});
  assert.equal(await core.locator('.town-reward').isVisible(),false);assert.equal(await core.locator('[data-town="reward"]').count(),0);
  await core.reload();await core.waitForFunction(()=>window.__bannerCampaign);await core.locator('#menu-continue').tap();await enter(core);
  assert.equal(await core.locator('.town-reward').isVisible(),false);
});
await test('no uncaught browser errors',page,async()=>assert.deepEqual(errors,[]));
await browser.close();if(failures.length)process.exit(1);
