import {seedRegressionPreferences,afterReload,closeCampaignDialogs,newCampaign,collection,openPanel,revealAction} from './campaign-navigation.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173';
const GAME='banner-season-dynasties-v2',PROFILE='banner-season-legacy-v1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});await seedRegressionPreferences(context);const page=await context.newPage();
page.setDefaultTimeout(10000);
const results=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!m.location().url.includes('favicon')&&!m.text().includes('404 (File not found)'))errors.push(m.text())});
const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),GAME);
const profile=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),PROFILE);
async function test(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name)}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-realm-fail-${results.filter(r=>!r.passed).length}.png`,fullPage:true}).catch(()=>{})}}
async function action(name,id,arg){let q=`[data-action="${name}"]`;if(id!==undefined)q+=`[data-id="${id}"]`;if(arg!==undefined)q+=`[data-arg="${arg}"]`;await revealAction(page,name,q);await page.locator(q).filter({visible:true}).first().click()}
async function close(){await closeCampaignDialogs(page)}
async function realm(){await close();await openPanel(page,'realm')}
async function replace(s){await page.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:GAME,s});await page.reload();await afterReload(page);await realm()}
async function fixture(fn=()=>{}){const s=await page.evaluate(async()=>{const E=await import('./engine.mjs');const s=E.fresh({difficulty:'gentle',fog:false,lifespan:84});s.enemies=[];s.gold=500;return s});fn(s);await replace(s);return s}
async function settleEvent(){if((await state()).event){await close();await page.locator('#end-year').click();await page.locator('[data-action="resolveEvent"]:not(:disabled)').first().click()}await close()}
async function advance(){await settleEvent();const before=await state();await page.locator('#end-year').click();const after=await state();assert.equal(after.year,before.year+1);await close();return after}
async function view(){return page.evaluate(async k=>{const E=await import('./engine.mjs'),s=JSON.parse(localStorage.getItem(k));return{outlook:E.realmOutlook(s),story:E.storyView(s),buildings:E.BUILDINGS,edicts:E.EDICTS}},GAME)}
async function build(city,id){const detail=page.locator(`[data-town-build="${city}"]`);if(await detail.count()&&!await detail.evaluate(e=>e.open))await detail.locator('summary').click();await action('buildProject',city,id)}
await page.goto(BASE,{waitUntil:'networkidle'});await newCampaign(page);
await page.locator('#setup-difficulty').selectOption('gentle');await action('startCampaign');await action('skipCards');await realm();

await test('realm outlook and project orders are discoverable, cost exact resources and never age heroes',async()=>{
  const before=await state(),city=before.cities.find(c=>c.owner==='you'),info=await view();
  assert.equal(info.outlook.current.id,'fair');assert.ok(info.outlook.next.id);
  assert.equal(await page.locator('#realm-outlook').isVisible(),true);
  const cost=info.buildings.find(b=>b.id==='market').cost;assert.ok(cost>=20&&cost<=35);
  await build(city.id,'market');const after=await state();
  assert.equal(after.gold,before.gold-cost);assert.equal(after.court,before.court-1);
  assert.equal(after.realm.towns[city.id].project.id,'market');assert.equal(after.realm.towns[city.id].project.remaining,2);
  assert.equal(after.year,before.year);assert.deepEqual(after.people.map(p=>p.age),before.people.map(p=>p.age));assert.deepEqual(after.armies.map(a=>a.ap),before.armies.map(a=>a.ap));
  assert.equal(await page.locator(`[data-action="buildProject"][data-id="${city.id}"]:not(:disabled)`).count(),0);
});
await test('one edict locks per year and announced incoming weather matches next year',async()=>{
  const before=await state(),forecast=(await view()).outlook.next.id;
  await action('enactEdict','prosperity');let after=await state();assert.equal(after.gold,before.gold);assert.equal(after.court,before.court-1);
  assert.equal(after.realm.edict.id,'prosperity');assert.equal(await page.locator('[data-action="enactEdict"]:not(:disabled)').count(),0);
  const saved=structuredClone(after);await page.reload();await afterReload(page);await realm();assert.deepEqual(await state(),saved);
  after=await advance();assert.equal(after.realm.condition,forecast);assert.equal(after.realm.edict,null);
  assert.equal(after.realm.towns[before.cities.find(c=>c.owner==='you').id].project.remaining,1);
  assert.ok(after.yearReport.some(x=>/prosperity/i.test(typeof x==='string'?x:x.text)));
});
await test('project completes after exactly two transitions and completed slots reject duplicates',async()=>{
  await advance();await realm();const s=await state(),city=s.cities.find(c=>c.owner==='you');
  assert.ok(s.realm.towns[city.id].built.includes('market'));assert.equal(s.realm.towns[city.id].project,null);
  const d=page.locator(`[data-town-build="${city.id}"]`);if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
  assert.equal(await page.locator(`[data-action="buildProject"][data-id="${city.id}"][data-arg="market"]`).isDisabled(),true);
  await settleEvent();await realm();await build(city.id,'granary');await advance();await advance();await realm();
  assert.deepEqual([...(await state()).realm.towns[city.id].built].sort(),['granary','market']);
  assert.equal(await page.locator(`[data-action="buildProject"][data-id="${city.id}"]:not(:disabled)`).count(),0);
});
await test('built projects and edicts produce the stated income healing and guard effects',async()=>{
  await fixture(s=>{const city=s.cities.find(c=>c.owner==='you');s.realm.towns[city.id].built=['market','granary'];s.realm.forecast='drought';});
  await action('enactEdict','prosperity');let before=await state(),after=await advance();
  assert.equal(after.realm.condition,'drought');assert.equal(after.gold-before.gold,17,'8 base +4 market +2 granary +3 prosperity; granary blocks drought');
  assert.equal(after.armies[0].ap,after.settings.actions);
  await fixture(s=>{const city=s.cities.find(c=>c.owner==='you');s.realm.towns[city.id].built=['infirmary'];s.armies[0].x=city.x;s.armies[0].y=city.y;s.armies[0].hp=50;});
  await action('enactEdict','care');after=await advance();assert.equal(after.armies[0].hp,81,'50 +20 home +6 infirmary +5 care');
  await fixture(s=>{const city=s.cities.find(c=>c.owner==='you');s.realm.towns[city.id].built=['watchpost'];city.guard=5;});
  const city=(await state()).cities.find(c=>c.owner==='you');await action('enactEdict','defence');after=await advance();assert.equal(after.cities.find(c=>c.id===city.id).guard,25,'5 +8 base +4 watchpost +8 defence');
});
await test('occupation pauses a project and friendly recapture resumes it',async()=>{
  await fixture();const city=(await state()).cities.find(c=>c.owner==='you');await build(city.id,'watchpost');
  let s=await state();s.cities.find(c=>c.id===city.id).owner='cedar';await replace(s);await advance();
  assert.equal((await state()).realm.towns[city.id].project.remaining,2);
  s=await state();s.cities.find(c=>c.id===city.id).owner='you';await replace(s);await advance();
  assert.equal((await state()).realm.towns[city.id].project.remaining,1);
});
await test('story choices wait freely, branch, and complete through legal yearly play',async()=>{
  await fixture();await advance();let info=(await view()).story;assert.ok(info?.ready);await openPanel(page,'journal');assert.equal(await page.locator('#story-panel').isVisible(),true);
  const starting=structuredClone(await state()),first=info.choices.find(c=>c.allowed);assert.ok(first);
  await action('resolveStory',first.id);let waiting=(await view()).story;assert.equal(waiting.ready,false);assert.equal(waiting.due,starting.year+2);
  const branch1=structuredClone(await state());await page.reload();await afterReload(page);assert.deepEqual((await state()).stories,branch1.stories);
  await advance();assert.equal((await view()).story.ready,false);await advance();info=(await view()).story;assert.equal(info.ready,true);
  const followup=info.text;await action('resolveStory',info.choices.find(c=>c.allowed).id);
  const completed=await state();assert.ok(completed.stories.completed.length>=1);await page.reload();await afterReload(page);assert.deepEqual((await state()).stories,completed.stories);assert.equal((await state()).gold,completed.gold);
  await openPanel(page,'chronicle');assert.ok((await page.locator('#panel-chronicle').innerText()).includes(info.title));
  await replace(starting);const alternate=(await view()).story.choices.find(c=>c.allowed&&c.id!==first.id);assert.ok(alternate);await action('resolveStory',alternate.id);await advance();await advance();
  assert.notEqual((await view()).story.text,followup,'first decision changes followup text');
});
await test('pending story never adds an end-year blocker and free choices survive poverty',async()=>{
  await fixture(s=>s.gold=0);await advance();const ready=(await view()).story;assert.ok(ready?.ready);
  let s=await state();s.gold=0;await replace(s);const choices=(await view()).story.choices;assert.ok(choices.some(c=>c.allowed));assert.ok(choices.some(c=>!c.allowed));
  const before=(await state()).year;await advance();assert.equal((await state()).year,before+1);assert.equal((await view()).story.ready,true);
  await action('resolveStory',(await view()).story.choices.find(c=>c.allowed).id);assert.equal((await view()).story.ready,false);
});
await test('succession carries projects and the waiting story without granting legacy effects',async()=>{
  await fixture();const city=(await state()).cities.find(c=>c.owner==='you');await build(city.id,'infirmary');await advance();
  await action('resolveStory',(await view()).story.choices.find(c=>c.allowed).id);await settleEvent();
  const s=await state();s.heir='ren';s.people.find(p=>p.id==='ren').age=20;s.court=3;await replace(s);
  const before=await state();await openPanel(page,'household');await action('succeed');await action('skipCards');
  const after=await state();assert.equal(after.ruler,'ren');assert.deepEqual(after.realm,before.realm);assert.deepEqual(after.stories,before.stories);
});
await test('export/import round trip preserves realm story and permanent card collection',async()=>{
  await close();await openPanel(page,'chronicle');const before=await state(),collection=await profile();
  const downloading=page.waitForEvent('download');await action('exportSave');const d=await downloading,exported=JSON.parse(await readFile(await d.path(),'utf8'));
  assert.deepEqual(exported.realm,before.realm);assert.deepEqual(exported.stories,before.stories);
  await page.locator('#import-file').setInputFiles({name:'realm-roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});await page.locator('#confirm-import').click();
  assert.deepEqual((await state()).realm,before.realm);assert.deepEqual((await state()).stories,before.stories);assert.deepEqual((await profile()).unlocked,collection.unlocked);
});
await test('pre-realm v2 save migrates neutral without payouts or lost cards/history',async()=>{
  await fixture();await collection(page);await action('toggleCard','household-ledger');await action('sealCards');await action('skipCards');
  let old=await state();delete old.realm;delete old.stories;old.year=7;old.log.unshift({year:6,text:'QA older dynasty history',type:'legacy'});const before=structuredClone(old);
  await replace(old);const migrated=await state();assert.equal(migrated.gold,before.gold);assert.equal(migrated.year,7);assert.equal(migrated.realm.condition,'fair');assert.deepEqual(migrated.legacy,before.legacy);assert.ok(migrated.log.some(e=>e.text==='QA older dynasty history'));
  const saved=structuredClone(migrated);await page.reload();await afterReload(page);assert.deepEqual(await state(),saved);
});
await test('malformed realm/story imports cannot replace the current campaign',async()=>{
  const before=await state();for(const field of ['realm','stories']){const bad={...structuredClone(before),[field]:{version:1,broken:true}};
    await page.locator('#import-file').setInputFiles({name:`bad-${field}.json`,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
    await page.waitForFunction(()=>document.querySelector('#game-dialog').open&&document.querySelector('#dialog-title').textContent.includes('Could not import'));
    assert.match(await page.locator('#dialog-title').innerText(),/Could not import/);assert.deepEqual(await state(),before);await close();}
});
await test('desktop and mobile realm controls fit and remain keyboard operable',async()=>{
  await fixture();await advance();await realm();await page.screenshot({path:'/tmp/banner-realm-qa-desktop.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/banner-realm-qa-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const summary=page.locator('[data-town-build] summary').first(),wasOpen=await summary.evaluate(e=>e.parentElement.open);await summary.focus();await page.keyboard.press('Enter');assert.equal(await summary.evaluate(e=>e.parentElement.open),!wasOpen);
  const edict=page.locator('[data-action="enactEdict"][data-id="care"]');await edict.focus();await page.keyboard.press('Enter');assert.equal((await state()).realm.edict.id,'care');
  await openPanel(page,'journal');const story=page.locator('[data-action="resolveStory"]:not(:disabled)').first();await story.focus();await page.keyboard.press('Enter');assert.equal((await view()).story.ready,false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
});
await test('Living Realm has no uncaught browser errors',async()=>assert.deepEqual(errors,[]));
await writeFile('/tmp/banner-realm-browser-results.json',JSON.stringify({results,errors},null,2));
await browser.close();if(results.some(r=>!r.passed)||errors.length)process.exitCode=1;
