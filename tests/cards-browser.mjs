import {seedRegressionPreferences,afterReload,closeCampaignDialogs,newCampaign,collection,openPanel,revealAction} from './campaign-navigation.mjs';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {readFile, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const BASE = process.env.BANNER_QA_URL || 'http://127.0.0.1:4173';
const GAME = 'banner-season-dynasties-v2';
const PROFILE = 'banner-season-legacy-v1';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
await seedRegressionPreferences(context);
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors=[],results=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!m.location().url.includes('favicon')&&!m.text().includes('404 (File not found)'))errors.push(m.text())});
const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),GAME);
const profile=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),PROFILE);
async function test(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name)}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-cards-fail-${results.filter(r=>!r.passed).length}.png`,fullPage:true}).catch(()=>{})}}
async function action(name,id){let q=`[data-action="${name}"]`;if(id!==undefined)q+=`[data-id="${id}"]`;await revealAction(page,name,q);await page.locator(q).filter({visible:true}).first().click()}
async function close(){await closeCampaignDialogs(page)}
async function cards(){await close();await collection(page)}
async function engineInfo(){return page.evaluate(async k=>{const E=await import('./engine.mjs');const s=JSON.parse(localStorage.getItem(k));return {loadout:E.loadoutInfo(s),modifiers:E.cardModifiers(s),ambition:E.cardAmbitionProgress(s),catalog:E.CARD_CATALOG,limits:E.CARD_LIMITS}},GAME)}
async function replaceCampaign(fn){const s=await state();E.observe(s,()=>fn(s),{remote:false});E.migrate(s);await page.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:GAME,s});await page.reload();await afterReload(page);return s}
async function idle(){await page.waitForFunction(()=>!document.querySelector('#phase').textContent.includes('moving'))}

await page.goto(BASE,{waitUntil:'networkidle'});await newCampaign(page);


let catalog=[],starters=[],chosen=[],oldGame=null,earnedId=null,sealedModifiers=null,sealedAttrs=null;
await test('collection is discoverable and new campaign offers optional inheritance',async()=>{
  await page.locator('#setup-difficulty').selectOption('gentle');
  await action('startCampaign');
  catalog=(await engineInfo()).catalog;starters=catalog.filter(c=>c.starter);
  assert.ok(catalog.length>=14);assert.equal(starters.length,5);
  assert.equal(await page.locator('#main-menu #legacy-cards').count(),1); // Entry now lives in the main menu; the collection itself is open below.
  assert.equal(await page.locator('#game-dialog').evaluate(e=>e.open),true);
  assert.match(await page.locator('#dialog-content').innerText(),/1 heirloom, 2 teachings, 1 ambition/);
  assert.equal(await page.locator('.legacy-card').count(),catalog.length);
  assert.equal((await engineInfo()).loadout.sealed,false);
  assert.equal(await page.locator('[data-action="sealCards"]').isDisabled(),true);
});
await test('typed filters work by keyboard and locked cards explain requirements',async()=>{
  for(const type of ['heirloom','teaching','ambition']){
    const filter=page.locator(`[data-card-filter="${type}"]`);await filter.focus();await page.keyboard.press('Enter');
    assert.equal(await filter.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.legacy-card').count(),catalog.filter(c=>c.type===type).length);
  }
  await page.locator('[data-card-filter="all"]').click();
  for(const card of catalog.filter(c=>!c.starter)){
    const item=page.locator(`[data-card-id="${card.id}"]`);
    assert.equal(await item.locator('button').isDisabled(),true);
    assert.ok((await item.innerText()).includes(card.unlock));
  }
});
await test('draft respects teaching slots and grants no effects before sealing',async()=>{
  const before=await engineInfo();sealedAttrs=(await state()).people.map(p=>p.attrs);
  const teachings=starters.filter(c=>c.type==='teaching');
  await action('toggleCard',teachings[0].id);await action('toggleCard',teachings[1].id);
  assert.equal(await page.locator(`[data-action="toggleCard"][data-id="${teachings[2].id}"]`).isDisabled(),true);
  const heirloom=starters.find(c=>c.type==='heirloom'),ambition=starters.find(c=>c.type==='ambition');
  await action('toggleCard',heirloom.id);await action('toggleCard',ambition.id);
  chosen=[teachings[0].id,teachings[1].id,heirloom.id,ambition.id];
  assert.equal(await page.locator('.legacy-card.is-selected').count(),4);
  assert.deepEqual((await engineInfo()).modifiers,before.modifiers);
  assert.deepEqual((await state()).people.map(p=>p.attrs),sealedAttrs);
  assert.equal((await engineInfo()).loadout.sealed,false);
});
await test('sealing activates exactly the chosen loadout and reload cannot stack',async()=>{
  await action('sealCards');const info=await engineInfo();
  assert.equal(info.loadout.sealed,true);assert.deepEqual([...info.loadout.cards].sort(),[...chosen].sort());
  assert.ok(Object.values(info.modifiers).some(v=>v!==0));sealedModifiers=info.modifiers;
  assert.deepEqual((await state()).people.map(p=>p.attrs),sealedAttrs);
  assert.equal(await page.locator('[data-action="sealCards"]').count(),0);
  assert.equal(await page.locator('[data-action="toggleCard"]:not(:disabled)').count(),0);
  oldGame=structuredClone(await state());
  await page.reload();await afterReload(page);await cards();assert.equal((await engineInfo()).loadout.sealed,true);
  assert.deepEqual((await engineInfo()).modifiers,sealedModifiers);
  assert.deepEqual((await state()).people.map(p=>p.attrs),sealedAttrs);
  await action('skipCards');
});
await test('a real shrine visit unlocks a permanent card without interrupting play',async()=>{
  earnedId=catalog.find(c=>!c.starter&&/shrine/i.test(c.unlock))?.id;assert.ok(earnedId,'catalog includes shrine unlock');
  const before=await profile();assert.equal(before.unlocked.includes(earnedId),false);
  await replaceCampaign(s=>{const shrine=s.pois.find(p=>p.type==='shrine');s.enemies=[];s.armies[0].x=shrine.x;s.armies[0].y=shrine.y;s.armies[0].ap=8;s.settings.fog=false;});
  const shrine=(await state()).pois.find(p=>p.type==='shrine');await action('visit',shrine.id);await idle();
  assert.ok((await profile()).unlocked.includes(earnedId));
  assert.ok((await state()).legacy.unlocked.includes(earnedId));
  assert.equal(await page.locator('#game-dialog').evaluate(e=>e.open),false);
  await openPanel(page,'journal');assert.equal(await page.locator('#card-notices').isVisible(),true);
  assert.ok((await page.locator('#card-notices').innerText()).includes(catalog.find(c=>c.id===earnedId).name));
});
await test('NEW campaign preserves collection, resets loadout and can use earned card',async()=>{
  await newCampaign(page);assert.match(await page.locator('#dialog-content').innerText(),/collection/);
  await action('startCampaign');assert.equal((await state()).year,1);assert.equal((await engineInfo()).loadout.sealed,false);
  assert.ok((await profile()).unlocked.includes(earnedId));assert.ok((await state()).legacy.unlocked.includes(earnedId));
  assert.equal(await page.locator(`[data-action="toggleCard"][data-id="${earnedId}"]`).isDisabled(),false);
  await action('toggleCard',earnedId);await action('sealCards');
  assert.deepEqual((await engineInfo()).loadout.cards,[earnedId]);
  await page.reload();await afterReload(page);assert.ok((await profile()).unlocked.includes(earnedId));assert.equal((await engineInfo()).loadout.sealed,true);
});
await test('export carries profile and importing an older campaign cannot erase it',async()=>{
  await openPanel(page,'chronicle');
  const promise=page.waitForEvent('download');await action('exportSave');const download=await promise;
  const exported=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(exported.version,2);assert.ok(exported.legacyProfile.unlocked.includes(earnedId));
  const old=structuredClone(oldGame);delete old.legacyProfile;
  await page.locator('#import-file').setInputFiles({name:'older-campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))});
  assert.ok((await profile()).unlocked.includes(earnedId),'merely selecting import never clears collection');
  await page.locator('#confirm-import').click();
  assert.ok((await profile()).unlocked.includes(earnedId));assert.ok((await state()).legacy.unlocked.includes(earnedId));
  await page.reload();await afterReload(page);assert.ok((await profile()).unlocked.includes(earnedId));
});
await test('combat forecast remains honest with an active sealed inheritance',async()=>{
  await replaceCampaign(s=>{
    const a=s.armies[0];const pos=s.map.find(t=>!['water','mountain'].includes(t.terrain)&&Math.max(Math.abs(t.x-a.x),Math.abs(t.y-a.y))===1&&!s.cities.some(c=>c.x===t.x&&c.y===t.y));
    assert.ok(pos);s.enemies=[{id:'qa-raider',faction:'raiders',name:'QA raider',x:pos.x,y:pos.y,hp:95,ap:0,troops:{spear:34,bow:33,horse:33}}];a.ap=8;a.hp=100;s.settings.fog=false;
  });
  const before=await state(),enemy=before.enemies[0];
  const forecast=await page.evaluate(async({key,x,y})=>{const E=await import('./engine.mjs');return E.preview(JSON.parse(localStorage.getItem(key)),x,y)},{key:GAME,x:enemy.x,y:enemy.y});
  assert.ok(forecast&&forecast.kind==='attack');
  await page.locator(`.map-tile[data-x="${enemy.x}"][data-y="${enemy.y}"]`).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
  assert.match(await page.locator('#route-info').textContent(),new RegExp(`Deal ${forecast.dealt}`));
  await page.locator('#confirm-route').click();await idle();
  const after=await state();assert.equal(enemy.hp-(after.enemies.find(e=>e.id===enemy.id)?.hp||0),forecast.dealt);assert.equal(before.armies[0].hp-after.armies[0].hp,forecast.received);
});
await test('successor receives fresh choices and prior ruler cards stop applying',async()=>{
  await replaceCampaign(s=>{s.enemies=[];s.heir='ren';s.court=3;s.people.find(p=>p.id==='ren').age=19;});
  const oldRuler=(await state()).ruler;await action('succeed');
  let info=await engineInfo();assert.equal((await state()).ruler,'ren');assert.equal(info.loadout.sealed,false);assert.equal(info.loadout.cards.length,0);
  assert.ok(Object.values(info.modifiers).every(v=>v===0));
  assert.ok((await state()).legacy.loadouts[oldRuler].sealed);
  assert.match(await page.locator('#dialog-content').innerText(),/earlier rulers/);
  await action('toggleCard',earnedId);await action('sealCards');assert.deepEqual((await engineInfo()).loadout.cards,[earnedId]);
  await action('skipCards');
});
await test('mobile collection fits, filters remain keyboard usable, and can be skipped',async()=>{
  await cards();await page.screenshot({path:'/tmp/banner-cards-qa-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const box=await page.locator('#game-dialog').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=391);
  const filter=page.locator('[data-card-filter="teaching"]');await filter.focus();await page.keyboard.press('Enter');assert.equal(await filter.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.legacy-card').count(),catalog.filter(c=>c.type==='teaching').length);
  await page.screenshot({path:'/tmp/banner-cards-qa-mobile.png',fullPage:true});
  await action('skipCards');assert.equal(await page.locator('#game-dialog').evaluate(e=>e.open),false);
});
await test('corrupt profile is preserved and explicit recovery keeps earned cards',async()=>{
  const malformed='{"version":1,"unlocked":"unreadable earned collection"}';
  await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:PROFILE,raw:malformed});await page.reload();await afterReload(page);await cards();
  assert.match(await page.locator('#dialog-content').innerText(),/needs recovery/);
  const values=await page.evaluate(()=>Object.values(localStorage));assert.ok(values.includes(malformed));
  const downloadPromise=page.waitForEvent('download');await action('exportProfileBackup');const d=await downloadPromise;assert.equal(await readFile(await d.path(),'utf8'),malformed);
  await action('recoverProfile');assert.ok((await profile()).unlocked.includes(earnedId));
  assert.ok(await page.evaluate(raw=>Object.values(localStorage).includes(raw),malformed));
  await page.reload();await afterReload(page);assert.ok((await profile()).unlocked.includes(earnedId));
});
await test('a current unsealed ruler can choose a card earned during this campaign',async()=>{
  const isolated=await browser.newContext({viewport:{width:1440,height:1000}}),p=await isolated.newPage();
  await seedRegressionPreferences(isolated);p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.goto(BASE,{waitUntil:'networkidle'});await newCampaign(p);await p.locator('[data-action="startCampaign"]').click();await p.locator('[data-action="skipCards"]').click();
    await p.evaluate(async key=>{const E=await import('./engine.mjs');const s=E.fresh({difficulty:'gentle',fog:false});const shrine=s.pois.find(p=>p.type==='shrine');s.enemies=[];s.armies[0].x=shrine.x;s.armies[0].y=shrine.y;localStorage.setItem(key,JSON.stringify(s))},GAME);await p.reload();await afterReload(p);await openPanel(p,'journal');
    const shrineId=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).pois.find(p=>p.type==='shrine').id,GAME);
    await p.locator(`#nearby [data-action="visit"][data-id="${shrineId}"]`).click();await p.waitForFunction(()=>!document.querySelector('#phase').textContent.includes('moving'));
    await collection(p);await p.locator(`[data-action="toggleCard"][data-id="${earnedId}"]`).click();
    await p.setViewportSize({width:390,height:844});await p.locator('.legacy-card').last().scrollIntoViewIfNeeded();
    const panel=await p.locator('.legacy-seal-panel').boundingBox(),dialog=await p.locator('#game-dialog').boundingBox();
    assert.ok(panel.y>=dialog.y&&panel.y<dialog.y+90,'seal controls stick near the dialog top');
    assert.ok(panel.height<dialog.height*.5,'seal controls leave room for collection browsing');
    await p.screenshot({path:'/tmp/banner-cards-qa-mobile-sticky.png',fullPage:true});
    await p.locator('[data-action="sealCards"]').click();
    const loadout=await p.evaluate(async key=>{const E=await import('./engine.mjs');return E.loadoutInfo(JSON.parse(localStorage.getItem(key)))},GAME);
    assert.equal(loadout.rulerId,'hana');assert.equal(loadout.sealed,true);assert.deepEqual(loadout.cards,[earnedId]);
  }finally{await isolated.close()}
});
await test('malformed card evidence import is rejected without changing campaign or profile',async()=>{
  await close();const before=await state(),beforeProfile=await profile();
  const bad={...structuredClone(before),legacyProfile:structuredClone(beforeProfile)};bad.legacyProfile.discoveries[bad.legacyProfile.unlocked[0]].year=-1;
  await page.locator('#import-file').setInputFiles({name:'bad-card-evidence.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
  await page.waitForFunction(()=>document.getElementById('dialog-title')?.textContent==='Could not import that save');
  assert.equal(await page.locator('#dialog-title').innerText(),'Could not import that save');
  assert.deepEqual(await state(),before);assert.deepEqual(await profile(),beforeProfile);await close();
});
await test('cards interactions have no uncaught browser errors' ,async()=>assert.deepEqual(errors,[]));


await writeFile('/tmp/banner-cards-browser-results.json',JSON.stringify({results,errors},null,2));
await browser.close();
if(results.some(r=>!r.passed)||errors.length)process.exitCode=1;
