import {seedRegressionPreferences,afterReload,closeCampaignDialogs,mainMenu,newCampaign,openPanel,revealAction} from './campaign-navigation.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const BASE = process.env.BANNER_QA_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), headless: true, args: ['--no-sandbox']});
const context = await browser.newContext({viewport: {width: 1440, height: 1000}, reducedMotion: 'reduce'});
await seedRegressionPreferences(context);
const page = await context.newPage();
const errors = [];
const failures = [];
const results = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error' && !message.location().url.includes('favicon') && !message.text().includes('404 (File not found)')) errors.push(message.text()); });

async function test(name, body) {
  try { await body(); results.push({name, passed: true}); console.log(`PASS ${name}`); }
  catch (error) { failures.push({name, error: error.message}); results.push({name, passed: false, error: error.message}); console.log(`FAIL ${name}: ${error.message}`); await page.screenshot({path: `/tmp/banner-v2-fail-${failures.length}.png`, fullPage: true}).catch(() => {}); }
}

async function saved() {
  return page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      try { const value = JSON.parse(localStorage.getItem(key)); if (value?.version === 2 && value.people && value.armies) return {key, state: value}; } catch {}
    }
    return null;
  });
}

async function fixture(mutator) {
  const record = await saved();
  assert.ok(record, 'v2 save exists');
  const state = await page.evaluate(async ({source}) => {
    const E = await import('./engine.mjs');
    const state = E.fresh({fog: false, difficulty: 'gentle'});
    return {state, exports: Object.keys(E)};
  }, {source: ''});
  mutator(state.state);
  await page.evaluate(({key, state}) => localStorage.setItem(key, JSON.stringify(state)), {key: record.key, state: state.state});
  await page.reload();await afterReload(page);
  await page.waitForTimeout(100);
  return state.state;
}

await page.goto(BASE, {waitUntil: 'networkidle'});await newCampaign(page);
await test('v2 modules load', async () => {
  const state = await page.evaluate(async () => (await import('./engine.mjs')).fresh());
  assert.equal(state.version, 2);
  assert.ok(state.armies.length);
});


async function closeModal() {
  await closeCampaignDialogs(page);
}
async function clickAction(action, id, arg) {
  let selector = `[data-action="${action}"]`;
  if (id !== undefined) selector += `[data-id="${id}"]`;
  if (arg !== undefined) selector += `[data-arg="${arg}"]`;
  await revealAction(page,action,selector);
  await page.locator(selector).filter({visible: true}).first().click();
  if(action==='chooseHeir')await closeCampaignDialogs(page);
  // These regression cases test existing gameplay without optional legacy bonuses.
  // Dedicated cards-browser.mjs verifies the complete inheritance-selection flow.
  if (['startCampaign', 'succeed'].includes(action)) {
    const skip = page.locator('[data-action="skipCards"]');
    if (await skip.isVisible()) await skip.click();
  }
}
async function advanceYear() {
  await closeModal();
  if ((await saved()).state.event) { await page.locator('#end-year').click(); await clickAction('resolveEvent'); await closeModal(); }
  await page.locator('#end-year').click();
  if ((await saved()).state.event) await clickAction('resolveEvent');
  await closeModal();
}
async function freshFixture(fn = () => {}) {
  await fixture(state => { state.enemies = []; state.gold = 500; state.court = 3; fn(state); });
}
await test('campaign setup applies scenario and timing settings', async () => {
  await page.locator('#setup-scenario').selectOption('highlands');
  await page.locator('#setup-difficulty').selectOption('gentle');
  await page.locator('#setup-ambition').selectOption('prosper');
  await page.getByText('Adjust the pace', {exact: true}).click();
  await page.locator('#setup-actions').selectOption('10');
  await page.locator('#setup-lifespan').selectOption('84');
  await page.locator('#setup-fog').uncheck();
  await clickAction('startCampaign');
  const {state} = await saved();
  assert.deepEqual(state.settings, {scenario:'highlands', difficulty:'gentle', ambition:'prosper', actions:10, lifespan:84, fog:false, mapSize:11, mortality:'ruthless', rules:'core', autoHeir:false, guided:false, graceYears:0, freshMap:false});
  assert.equal(await page.locator('.map-tile').count(), 121);
  await page.screenshot({path:'/tmp/banner-v2-desktop.png', fullPage:true});
});
await test('map preview/confirm gives rivals a response without aging', async () => {
  const before = (await saved()).state;
  const target = await page.evaluate(async () => {
    const E = await import('./engine.mjs');
    const state = JSON.parse(localStorage.getItem('banner-season-dynasties-v2'));
    return E.reachable(state).find(p => E.distance(E.activeArmy(state), p) === 1 && E.preview(state,p.x,p.y)?.kind === 'move');
  });
  assert.ok(target);
  await page.locator(`.map-tile[data-x="${target.x}"][data-y="${target.y}"]`).click();
  assert.ok((await page.locator('#route-info').innerText()).includes('action'));
  assert.equal((await saved()).state.armies[0].ap, before.armies[0].ap, 'preview does not spend points');
  await page.locator('#confirm-route').click();
  await page.waitForFunction(() => !document.querySelector('#phase').textContent.includes('moving'));
  const after = (await saved()).state;
  assert.equal(after.year, before.year);
  assert.deepEqual(after.people.map(p=>p.age), before.people.map(p=>p.age));
  assert.ok(after.armies[0].ap < before.armies[0].ap);
  assert.ok(after.enemies.some((e,i) => e.ap < (before.enemies[i]?.ap || 0)), 'rivals spent AP');
});
await test('heir selection and yearly event preserve calendar rules', async () => {
  await clickAction('chooseHeir','aki');
  assert.equal((await saved()).state.heir,'aki');
  const before=(await saved()).state;
  await page.locator('#end-year').click();
  const after=(await saved()).state;
  assert.equal(after.year,before.year+1);
  for(const p of before.people) assert.equal(after.people.find(q=>q.id===p.id).age,p.age+1);
  assert.equal(await page.locator('#game-dialog').evaluate(el=>el.open),true);
  assert.ok(await page.locator('[data-action="resolveEvent"]').count());
  await clickAction('resolveEvent');
  assert.equal((await saved()).state.event,null);
  await closeModal();
});
await test('child education and adult appointment work through character dialog', async () => {
  await freshFixture();
  await clickAction('personDialog','yui');
  await page.locator('#education-choice').selectOption('diplomacy');
  await clickAction('educationSelected','yui');
  assert.equal((await saved()).state.people.find(p=>p.id==='yui').education,'diplomacy');
  await closeModal();
  await clickAction('personDialog','ren');
  await page.locator('#role-choice').selectOption('Governor');
  await clickAction('roleSelected','ren');
  assert.equal((await saved()).state.people.find(p=>p.id==='ren').role,'Child');
  await page.locator('#governor-town').selectOption('willow-home');
  await page.locator('#governor-budget').fill('0');
  await clickAction('submitGovernor','ren');await closeModal();
  await clickAction('waitSchedule');await clickAction('waitSchedule');
  assert.equal((await saved()).state.people.find(p=>p.id==='ren').role,'Governor');
  assert.equal((await saved()).state.cities.find(c=>c.owner==='you').governorId,'ren');
  await closeModal();
});
await test('marriage, heir handover and new child form second generation', async () => {
  await freshFixture();
  await clickAction('personDialog','ren');
  await clickAction('marry','ren');
  assert.ok((await saved()).state.people.find(p=>p.id==='ren').spouse);
  await closeModal();
  await clickAction('chooseHeir','ren');
  await clickAction('succeed');
  let state=(await saved()).state;
  assert.equal(state.ruler,'ren');assert.equal(state.generation,2);
  await advanceYear();
  await clickAction('birth');
  state=(await saved()).state;
  assert.ok(state.people.some(p=>p.parent==='ren' && p.age===0));
  await clickAction('treeDialog');
  assert.match(await page.locator('#dialog-content').innerText(), /heirlooms/i);
  await closeModal();
});
await test('army recruitment, composition and retreat orders', async () => {
  await freshFixture();
  await clickAction('recruitDialog');
  await page.locator('#recruit-person').selectOption('ren');
  await clickAction('recruitSelected');
  const state=(await saved()).state;
  assert.equal(state.armies.length,2);
  const army=state.armies.find(a=>a.leaderId==='ren');assert.ok(army);
  await clickAction('selectArmy',army.id);
  await clickAction('armyDialog');
  await clickAction('setTroops',army.id,'spear');
  assert.equal((await saved()).state.armies.find(a=>a.id===army.id).troops.spear,70);
  await page.locator('#retreat-threshold').selectOption('40');
  await clickAction('retreatSelected',army.id);
  assert.equal((await saved()).state.armies.find(a=>a.id===army.id).retreatAt,40);
  await closeModal();
});
await test('town specialization and diplomacy have concrete effects', async () => {
  await freshFixture(state=>state.rivals.find(r=>r.id==='cedar').relation=10);
  await openPanel(page,'realm');
  const city=(await saved()).state.cities.find(c=>c.owner==='you');
  await clickAction('cityDialog',city.id);await clickAction('specialize',city.id,'trade');
  assert.equal((await saved()).state.cities.find(c=>c.id===city.id).specialty,'trade');await closeModal();
  await clickAction('diplomacyDialog','cedar');
  await clickAction('diplomacy','cedar','trade');
  assert.ok((await saved()).state.rivals.find(r=>r.id==='cedar').tradeUntil>=1);
  await clickAction('diplomacy','cedar','truce');
  assert.ok((await saved()).state.rivals.find(r=>r.id==='cedar').truceUntil>=5);
  await advanceYear();
  await openPanel(page,'realm');await clickAction('diplomacyDialog','cedar');
  await clickAction('diplomacy','cedar','alliance');
  assert.ok((await saved()).state.rivals.find(r=>r.id==='cedar').allianceUntil>=10);
  await closeModal();
});
await test('ruin party can enter, push and return with discoveries', async () => {
  await freshFixture(state=>{const poi=state.pois.find(p=>p.type==='ruin');state.armies[0].x=poi.x;state.armies[0].y=poi.y;});
  const poi=(await saved()).state.pois.find(p=>p.type==='ruin');
  await clickAction('planExpedition',poi.id);
  await page.locator('[name="expedition-party"][value="ren"]').check();
  await clickAction('startExpeditionSelected',poi.id);
  assert.ok((await saved()).state.expedition);
  await page.locator('[data-action="expeditionChoice"][data-arg="push"]').evaluate(button => { button.click(); if (!document.querySelector('[data-action="expeditionChoice"][data-arg="return"]').disabled) throw new Error('Return remains enabled during rival response'); });
  await page.waitForFunction(() => !document.querySelector('#phase').textContent.includes('moving'));
  assert.ok((await saved()).state.expedition.depth>=1);
  await clickAction('expeditionChoice','','return');
  assert.equal((await saved()).state.expedition,null);
  assert.equal((await saved()).state.pois.find(p=>p.id===poi.id).done,true);
});
await test('revolt negotiation is reachable from character inspection', async () => {
  await freshFixture(state=>{const p=state.people.find(p=>p.id==='ren');p.role='Rebel';p.resentment=95;p.warned=true;state.enemies.push({id:'rebel-ren',faction:'rebel-ren',name:'Ren’s revolt',x:7,y:7,hp:60,ap:8,troops:{spear:40,bow:30,horse:30}});});
  await clickAction('personDialog','ren');
  await clickAction('resolveClaim','ren','pardon');
  assert.notEqual((await saved()).state.people.find(p=>p.id==='ren').role,'Rebel');
  await closeModal();
});
await test('save reload, export/import, malformed import safety', async () => {
  await freshFixture();
  await clickAction('chooseHeir','aki');
  const before=(await saved()).state;
  await page.reload();await afterReload(page);assert.equal((await saved()).state.heir,'aki');
  await openPanel(page,'chronicle');
  const downloadPromise=page.waitForEvent('download');await clickAction('exportSave');
  const download=await downloadPromise;assert.match(download.suggestedFilename(),/banner-season.*\.json/);
  const exported=await download.path();assert.ok(exported);
  await page.locator('#import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":2}')});
  await page.waitForFunction(() => /Could not import/.test(document.querySelector('#dialog-title').textContent));
  assert.match(await page.locator('#dialog-title').innerText(),/Could not import/);
  assert.deepEqual((await saved()).state,before);await closeModal();
  const imported={...before,gold:777};
  await page.locator('#import-file').setInputFiles({name:'campaign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});
  await page.locator('#confirm-import').click();assert.equal((await saved()).state.gold,777);
});
await test('three-generation completion permits continuation and chronicle', async () => {
  await freshFixture(state=>{state.generation=3;state.people.find(p=>p.id===state.ruler).age=29;state.heir='ren';});
  await page.locator('#end-year').click();
  assert.equal((await saved()).state.campaign.won,true);
  assert.ok((await page.locator('#dialog-title').innerText()).includes('fulfilled'));
  const downloadPromise=page.waitForEvent('download');await clickAction('downloadChronicle');assert.match((await downloadPromise).suggestedFilename(),/chronicle/);
  await clickAction('continueCampaign');assert.equal((await saved()).state.campaign.ended,false);
});
await test('desktop/mobile layout and keyboard dialog controls', async () => {
  await freshFixture();
  await page.screenshot({path:'/tmp/banner-v2-desktop.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'/tmp/banner-v2-mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await mainMenu(page);await page.locator('#help').focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('#game-dialog').evaluate(el=>el.open),true);
  await page.screenshot({path:'/tmp/banner-v2-mobile-dialog.png',fullPage:true});
  const dialogBox=await page.locator('#game-dialog').boundingBox();assert.ok(dialogBox.x>=0&&dialogBox.x+dialogBox.width<=391);
  await page.keyboard.press('Escape');assert.equal(await page.locator('#game-dialog').evaluate(el=>el.open),false);
  const tile=page.locator('.map-tile[tabindex="0"]').first();await tile.focus();await page.keyboard.press('Enter');
  assert.ok((await page.locator('#route-info').innerText()).length);
});
await test('all scenarios create playable maps from setup UI', async () => {
  await page.setViewportSize({width:1440,height:1000});
  for(const scenario of ['valley','highlands','crossroads']) {
    await newCampaign(page);await page.locator('#setup-scenario').selectOption(scenario);await clickAction('startCampaign');
    assert.equal((await saved()).state.settings.scenario,scenario);assert.equal(await page.locator('.map-tile').count(),121);
  }
});
await test('legacy household import preserves original save', async () => {
  const legacy={version:1,year:7,generation:2,gold:55,court:2,ruler:'ren',heir:null,nextId:8,lastBirth:3,army:{x:2,y:6,hp:80,ap:6},people:[{id:'hana',name:'Hana',age:48,trait:'Steadfast',skill:5,parent:null,resentment:0,role:'Mentor'},{id:'ren',name:'Ren',age:25,trait:'Ambitious',skill:5,parent:'hana',resentment:0,role:'Ruler'}],log:[{year:6,text:'Ren inherited the banner.'}]};
  const raw=JSON.stringify(legacy);
  await page.evaluate(value=>localStorage.setItem('banner-season-generations-v1',value),raw);
  await page.reload();await afterReload(page);await openPanel(page,'chronicle');
  await clickAction('legacyImport');await clickAction('legacyConfirm');
  const state=(await saved()).state;
  assert.equal(state.year,7);assert.equal(state.ruler,'ren');assert.equal(state.people.find(p=>p.id==='ren').age,25);
  assert.equal(await page.evaluate(()=>localStorage.getItem('banner-season-generations-v1')),raw);
});
await test('corrupt saved campaign is preserved for recovery', async () => {
  const corrupted='{"version":2,"year":44,"people":[]}';
  await page.evaluate(raw=>localStorage.setItem('banner-season-dynasties-v2',raw),corrupted);
  await page.reload();await afterReload(page);
  const contents=await page.evaluate(()=>Object.keys(localStorage).map(k=>({key:k,value:localStorage.getItem(k)})));
  assert.ok(contents.some(v=>v.value===corrupted),'corrupt original retained verbatim');
  await closeModal();await openPanel(page,'chronicle');
  assert.ok((await page.locator('#panel-chronicle').innerText()).toLowerCase().includes('recover'));
  await newCampaign(page);await clickAction('startCampaign');
  assert.equal((await saved()).state.version,2);
});
await test('no uncaught browser errors', async()=>assert.deepEqual(errors,[]));


await writeFile('/tmp/banner-v2-browser-results.json', JSON.stringify({results, failures, errors}, null, 2));
await browser.close();
if (failures.length || errors.length) process.exitCode = 1;
