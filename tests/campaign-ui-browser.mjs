import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {PNG} from 'pngjs';
import {chromium} from 'playwright';
import {resumeCampaign,closeCampaignDialogs,mainMenu,newCampaign,collection,openPanel,revealAction} from './campaign-navigation.mjs';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',GAME='banner-season-dynasties-v2',PROFILE='banner-season-legacy-v1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(15000);
const errors=[],remote=[],results=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404 (File not found)'))errors.push(m.text())});page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(BASE))remote.push(r.url())});
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),GAME);
const diagnostics=()=>page.evaluate(()=>window.__bannerCampaign.getDiagnostics());
async function test(name,body){if(process.env.BANNER_QA_FILTER&&!new RegExp(process.env.BANNER_QA_FILTER,'i').test(name))return;try{await body();results.push({name,passed:true});console.log('PASS '+name)}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-campaign-ui-fail-${results.filter(r=>!r.passed).length}.png`,fullPage:true}).catch(()=>{})}}
async function action(name,id,arg){let q=`[data-action="${name}"]`;if(id!==undefined)q+=`[data-id="${id}"]`;if(arg!==undefined)q+=`[data-arg="${arg}"]`;await revealAction(page,name,q);await page.locator(q).filter({visible:true}).first().click()}
async function close(){await closeCampaignDialogs(page)}
async function idle(){await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view?.loading)}
async function fixture(fn=()=>{}){const s=await page.evaluate(async()=>{const E=await import('./engine.mjs');const s=E.fresh({difficulty:'gentle',fog:false,lifespan:84});s.enemies=[];s.gold=500;return s});fn(s);await page.evaluate(async s=>(await import('./engine.mjs')).migrate(s),s);await page.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:GAME,s});await page.reload();await resumeCampaign(page);await idle();return s}
async function pick(x,y){await close();await mainMenu(page);await page.locator('#menu-settings').click();const d=page.locator('#inspect-x').locator('xpath=ancestor::details');if(await d.count()&&!await d.evaluate(e=>e.open))await d.locator('summary').click();await page.locator('#inspect-x').fill(String(x+1));await page.locator('#inspect-y').fill(String(y+1));await page.locator('#inspect-tile').click()}
async function bounded(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal document scrolling');assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+1),false,'no vertical document scrolling')}
await page.goto(BASE,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__bannerCampaign);
await test('fresh main menu does not create a campaign and collection browsing cannot silently start one',async()=>{
  assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);assert.equal(await page.locator('#menu-continue').isDisabled(),true);assert.equal(await saved(),null);
  const picker=page.waitForEvent('filechooser');await page.locator('#menu-import').click();const chooser=await picker;assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);await chooser.setFiles([]);assert.equal(await saved(),null);await collection(page);assert.equal(await saved(),null);assert.equal(await page.locator('[data-action="sealCards"]:not(:disabled)').count(),0);await close();assert.equal(await saved(),null);
});
await test('New Campaign offers inheritance and starts the actual campaign in WebGL',async()=>{
  await newCampaign(page);await page.locator('#setup-difficulty').selectOption('gentle');await action('startCampaign');await action('skipCards');await idle();
  assert.equal(await page.locator('dialog[open]').count(),0,'starting and skipping inheritance returns directly to map');const s=await saved();assert.equal(s.version,2);assert.equal(s.settings.fog,true);assert.equal(s.year,1);
  const d=await diagnostics();assert.equal(d.view.renderer,'3d');assert.ok(d.view.scene.drawCalls>0);assert.ok(d.view.scene.triangles>100);
  const png=PNG.sync.read(await page.locator('#campaign-scene-host canvas').screenshot()),colors=new Set();for(let i=0;i<png.data.length;i+=20)colors.add(`${png.data[i]>>4},${png.data[i+1]>>4},${png.data[i+2]>>4}`);assert.ok(colors.size>35);
  await bounded();await page.screenshot({path:'/tmp/banner-campaign-qa-desktop.png',fullPage:true});
});
await test('fog conceals uncharted towns enemies and landmarks while scouting reveals actual tiles',async()=>{
  const before=await state(),d=(await diagnostics()).view.scene,known=new Set(before.explored);assert.ok(d.unknownTileKeys.length>0);
  for(const [kind,list]of [['cities','visibleCityIds'],['enemies','visibleEnemyIds'],['pois','visiblePoiIds']])for(const id of d[list]){const item=before[kind].find(i=>i.id===id);assert.ok(known.has(`${item.x},${item.y}`),`${id} is explored`)}
  assert.deepEqual([...d.visibleArmyIds].sort(),before.armies.map(a=>a.id).sort());await action('scout');await idle();assert.ok((await state()).explored.length>before.explored.length);assert.ok((await diagnostics()).view.scene.visibleTileKeys.length>d.visibleTileKeys.length);
});
await test('menus camera and Continue preserve exact campaign state',async()=>{
  const before=await state();for(const name of ['household','realm','diplomacy','journal','chronicle']){await openPanel(page,name);assert.equal(await page.locator('#panel-'+name).isVisible(),true);await close()}
  for(const id of ['rotate-left','rotate-right','zoom-in','zoom-out','zoom-reset'])if(await page.locator('#'+id).isVisible())await page.locator('#'+id).click();
  await mainMenu(page);await page.screenshot({path:'/tmp/banner-campaign-qa-menu.png',fullPage:true});await resumeCampaign(page);assert.deepEqual(await state(),before);
  await page.reload();assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);await resumeCampaign(page);assert.deepEqual(await state(),before);
});
await test('coordinate selection previews and executes a legal move without aging',async()=>{
  await fixture();const before=await state(),target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__bannerCampaign.getState();return E.reachable(s).find(t=>E.distance(E.activeArmy(s),t)===1&&E.preview(s,t.x,t.y)?.kind==='move')});assert.ok(target);
  await pick(target.x,target.y);assert.equal((await state()).armies[0].ap,before.armies[0].ap);await page.locator('#confirm-route').click();await idle();const after=await state();assert.equal(after.armies[0].x,target.x);assert.equal(after.armies[0].y,target.y);assert.equal(after.year,before.year);assert.deepEqual(after.people.map(p=>p.age),before.people.map(p=>p.age));
});
await test('two recruited armies can be selected and moved independently in the 3D scene',async()=>{
  await fixture();await action('recruitDialog');await page.locator('#recruit-person').selectOption('ren');await action('recruitSelected');await close();await idle();
  const before=await state(),army=before.armies.find(a=>a.leaderId==='ren');assert.ok(army);assert.equal((await diagnostics()).view.scene.visibleArmyIds.length,2);await action('selectArmy',army.id);
  const target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__bannerCampaign.getState();return E.reachable(s).find(t=>E.distance(E.activeArmy(s),t)===1&&E.preview(s,t.x,t.y)?.kind==='move')});await pick(target.x,target.y);await page.locator('#confirm-route').click();await idle();const after=await state();assert.equal(after.armies.find(a=>a.id===army.id).x,target.x);assert.equal(after.armies.find(a=>a.id===army.id).y,target.y);assert.deepEqual(after.armies.find(a=>a.id!==army.id),before.armies.find(a=>a.id!==army.id));
});
await test('battle forecast remains honest in the real 3D campaign',async()=>{
  await fixture(s=>{const a=s.armies[0],p=s.map.find(t=>!['water','mountain'].includes(t.terrain)&&Math.max(Math.abs(t.x-a.x),Math.abs(t.y-a.y))===1&&!s.cities.some(c=>c.x===t.x&&c.y===t.y));s.enemies=[{id:'qa-raider',faction:'raiders',name:'QA raider',x:p.x,y:p.y,hp:95,ap:0,troops:{spear:34,bow:33,horse:33}}]});
  const before=await state(),enemy=before.enemies[0],forecast=await page.evaluate(async({x,y})=>(await import('./engine.mjs')).preview(window.__bannerCampaign.getState(),x,y),enemy);await pick(enemy.x,enemy.y);assert.match(await page.locator('#route-info').textContent(),new RegExp(`Deal ${forecast.dealt}`));await page.locator('#confirm-route').click();await page.locator('[data-battle=continue]').click();await idle();const after=await state();assert.equal(enemy.hp-(after.enemies.find(e=>e.id===enemy.id)?.hp||0),forecast.dealt);assert.equal(before.armies[0].hp-after.armies[0].hp,forecast.received);
});
await test('a captured town is shown in the battle scene and never repeats simulation rewards',async()=>{
  await fixture(s=>{const city=s.cities.find(c=>c.owner==='neutral');city.guard=1;s.armies[0].x=city.x;s.armies[0].y=city.y+1;s.map.find(t=>t.x===city.x&&t.y===city.y+1).terrain='plain';});
  const city=(await state()).cities.find(c=>c.owner==='neutral');await pick(city.x,city.y);await page.locator('#confirm-route').click();await page.locator('.battle-result').waitFor({state:'visible'});
  assert.equal(await page.locator('dialog[open]').count(),1);const resolved=await state();assert.equal(resolved.cities.find(c=>c.id===city.id).owner,'you');assert.match(await page.locator('.battle-rewards').innerText(),new RegExp(`${city.name} is yours`));
  await page.locator('[data-battle=continue]').click();await idle();assert.equal((await state()).gold,resolved.gold);assert.equal((await state()).year,resolved.year);assert.deepEqual((await state()).cities,resolved.cities);assert.equal(await page.locator('#campaign-moment-dialog').evaluate(e=>e.open),false);
});
await test('visible shrine and ruin actions remain discoverable and expedition blocks year ending',async()=>{
  await fixture(s=>{const shrine=s.pois.find(p=>p.type==='shrine');s.armies[0].x=shrine.x;s.armies[0].y=shrine.y});const shrine=(await state()).pois.find(p=>p.type==='shrine');assert.ok((await diagnostics()).view.scene.visiblePoiIds.includes(shrine.id));await action('visit',shrine.id);await idle();assert.ok((await state()).pois.find(p=>p.id===shrine.id).done);
  await fixture(s=>{const ruin=s.pois.find(p=>p.type==='ruin');s.armies[0].x=ruin.x;s.armies[0].y=ruin.y});const ruin=(await state()).pois.find(p=>p.type==='ruin');await action('planExpedition',ruin.id);await page.locator('[name="expedition-party"][value="ren"]').check();await action('startExpeditionSelected',ruin.id);await idle();const year=(await state()).year;await close();await page.locator('#end-year').click();assert.equal((await state()).year,year);assert.ok((await state()).expedition);await action('expeditionChoice','','return');await idle();assert.equal((await state()).expedition,null);
});
await test('heir succession opens fresh inheritance without stacking management dialogs',async()=>{
  await fixture();await action('chooseHeir','ren');await action('succeed');await page.locator('#campaign-moment-dialog').waitFor({state:'visible'});assert.equal((await diagnostics()).moments.kind,'succession');await page.locator('#campaign-moment-skip').click();await idle();assert.equal((await state()).ruler,'ren');assert.equal(await page.locator('dialog[open]').count(),1);assert.equal(await page.locator('[data-action="skipCards"]').isVisible(),true);await action('toggleCard','wayfarer-sign');await action('sealCards');await action('skipCards');assert.equal((await state()).legacy.loadouts.ren.sealed,true);await close();await idle();
});
await test('annual report and Journal decisions stay reachable through the menu shell',async()=>{
  await fixture();await page.locator('#end-year').click();assert.equal((await state()).year,2);assert.equal(await page.locator('#game-dialog').evaluate(e=>e.open),true);await action('resolveEvent');await close();await openPanel(page,'journal');assert.equal(await page.locator('#story-panel').isVisible(),true);await action('resolveStory','fund');assert.equal((await state()).stories.active.stage,2);await close();
});
await test('saved completed campaigns reopen their ending and offer continuation',async()=>{
  await fixture(s=>{s.generation=3;s.people.find(p=>p.id===s.ruler).age=29;s.heir='ren';});await page.locator('#end-year').click();assert.equal((await state()).campaign.won,true);
  const before=await state();await page.reload();await resumeCampaign(page);assert.match(await page.locator('#dialog-title').innerText(),/fulfilled/i);assert.equal(await page.locator('#game-dialog').evaluate(e=>e.open),true);assert.deepEqual(await state(),before);await action('continueCampaign');assert.equal((await state()).campaign.ended,false);assert.equal((await state()).campaign.continued,true);await close();
});
await test('context loss preserves campaign state and offers playable 2D fallback',async()=>{
  await fixture();const before=await state();await page.locator('#campaign-scene-host canvas').evaluate(canvas=>canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().view.renderer==='2d');assert.deepEqual(await state(),before);assert.equal(await page.locator('#map').isVisible(),true);assert.equal(await page.locator('#campaign-view-notice').isVisible(),true);
  const target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__bannerCampaign.getState();return E.reachable(s).find(t=>E.distance(E.activeArmy(s),t)===1&&E.preview(s,t.x,t.y)?.kind==='move')});await page.locator(`.map-tile[data-x="${target.x}"][data-y="${target.y}"]`).click();await page.locator('#confirm-route').click();await idle();assert.equal((await state()).armies[0].x,target.x);const fallbackState=await state();await mainMenu(page);await page.locator('#menu-settings').click();await page.locator('#setting-renderer').selectOption('2d');await page.locator('#setting-renderer').selectOption('3d');await resumeCampaign(page);await idle();assert.equal((await diagnostics()).view.renderer,'3d');assert.deepEqual(await state(),fallbackState);
});
await test('mobile board stays bounded and keyboard menus retain visible focus',async()=>{
  await page.reload();await resumeCampaign(page);await idle();await page.setViewportSize({width:390,height:844});await bounded();await page.screenshot({path:'/tmp/banner-campaign-qa-mobile.png',fullPage:true});
  await page.locator('#open-main-menu').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);await resumeCampaign(page);await openPanel(page,'household');await bounded();await page.screenshot({path:'/tmp/banner-campaign-qa-mobile-household.png',fullPage:true});await page.keyboard.press('Escape');assert.equal(await page.locator('#management-dialog').evaluate(e=>e.open),false);assert.equal(await page.evaluate(()=>document.activeElement!==document.body),true);
});
await test('normal-motion campaign movement locks orders and saves the final position',async()=>{
  await fixture();await mainMenu(page);await page.locator('#menu-settings').click();await page.locator('#setting-reduced-motion').uncheck();await resumeCampaign(page);await idle();
  const before=await state(),target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__bannerCampaign.getState();return E.reachable(s).find(t=>{const p=E.preview(s,t.x,t.y);return p?.kind==='move'&&p.path.length>=3&&p.path.length<=4})});assert.ok(target);
  await pick(target.x,target.y);const immediate=await page.locator('#confirm-route').evaluate(button=>{button.click();const d=window.__bannerCampaign.getDiagnostics();return {busy:d.busy,locked:button.disabled,menuLocked:document.querySelector('#open-main-menu').disabled}});assert.equal(immediate.busy,true);assert.equal(immediate.locked,true);assert.equal(immediate.menuLocked,true);
  await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().view.scene.activeMoves>0);assert.equal((await diagnostics()).busy,true);await idle();const after=await state();assert.equal(after.armies[0].x,target.x);assert.equal(after.armies[0].y,target.y);assert.ok(after.armies[0].ap<before.armies[0].ap);assert.equal(after.year,before.year);assert.deepEqual((await saved()).armies,after.armies);assert.equal((await diagnostics()).view.scene.activeMoves,0);
  await mainMenu(page);await page.locator('#menu-settings').click();await page.locator('#setting-reduced-motion').check();await resumeCampaign(page);await idle();
});
await test('corrupt saved campaigns remain preserved and recovery is accessible from the main menu',async()=>{
  const raw='{"version":2,"year":44,"people":[]}';await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:GAME,raw});await page.reload();assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);assert.equal(await page.locator('#menu-continue').isDisabled(),true);assert.ok(await page.evaluate(raw=>Object.values(localStorage).includes(raw),raw));assert.equal(await page.locator('#menu-recovery').isVisible(),true);
  await page.locator('#menu-recovery').click();assert.ok(await page.locator('[data-action="exportBackup"]').isVisible());assert.equal(await page.locator('#management-dialog [data-tab]:disabled').count(),4);await page.keyboard.press('Escape');assert.equal(await page.locator('#main-menu').evaluate(e=>e.open),true);assert.ok(await page.evaluate(raw=>Object.values(localStorage).includes(raw),raw));
});
await test('full campaign has no unexpected browser errors or remote runtime assets',async()=>{assert.deepEqual(errors,[]);assert.deepEqual(remote,[])});
await writeFile(process.env.BANNER_QA_RESULT||(process.env.BANNER_QA_FILTER?'/tmp/banner-campaign-ui-focused-results.json':'/tmp/banner-campaign-ui-results.json'),JSON.stringify({results,errors,remote},null,2));await browser.close();if(results.some(r=>!r.passed)||errors.length||remote.length)process.exitCode=1;
