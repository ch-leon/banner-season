import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import * as E from '../dist/engine.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction} from './campaign-navigation.mjs';

// Mechanism fixtures declare quiet NPCs, funded care and induced strain. These
// mobile journeys verify actual controls and costs, not earned pacing/balance.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1200,height:900},reducedMotion:'reduce'});await seedRegressionPreferences(context);
const page=await context.newPage(),results=[],errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState()),known=()=>page.evaluate(()=>window.__bannerCampaign.getKnowledge());
const idle=()=>page.waitForFunction(()=>window.__bannerCampaign&&!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
const person=(s,id='hana')=>E.person(s,id),army=(s,id='hana')=>s.armies.find(a=>a.leaderId===id);
async function action(name,id,arg){const selector=`[data-action="${name}"]${id?`[data-id="${id}"]`:''}${arg?`[data-arg="${arg}"]`:''}`;await revealAction(page,name,selector);let target=page.locator(selector).filter({visible:true});for(const dialog of ['#game-dialog','#management-dialog']){const local=page.locator(`${dialog}[open] ${selector}`).filter({visible:true});if(await local.count()){target=local;break;}}await target.first().click();await idle();}
async function install(s){await closeCampaignDialogs(page);await page.evaluate(s=>localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s)),s);await page.reload();await resumeCampaign(page);await idle();}
async function reload(){await page.reload();assert.equal(await page.locator('#menu-continue').isEnabled(),true);await resumeCampaign(page);await idle();}
async function resolveEvent(){const event=(await state()).event;if(event){await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();await action('resolveEvent',event.choices[0].id);}}
async function advance(){await resolveEvent();await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();}
async function inspect(id='hana'){await openPanel(page,'household');await action('personDialog',id);}
async function bounded(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false,'viewport remains bounded');}
async function chronicle(){await openPanel(page,'chronicle');await action('summaryDialog');const [download]=await Promise.all([page.waitForEvent('download'),action('downloadChronicle')]);return readFile(await download.path(),'utf8');}
function resolveModelEvent(s){if(s.event)assert.equal(E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false}),true);}
function fixture({id='hana',stage='exposed',remote=false,mortality='ruthless',heir=false}={}){
 const s=E.fresh({fog:false,actions:12,seed:614923,mortality});s.enemies=[];s.gold=240;for(const r of s.rivals)r.truceUntil=1000;for(const t of s.map){t.terrain='plain';t.road=true;}
 if(id!=='hana'){assert.equal(E.recruitArmy(s,id,'willow-home'),true);if(remote)Object.assign(army(s,id),{x:9,y:2});}
 if(heir)assert.equal(E.chooseHeir(s,'ren'),true);
 delete s.characterKnowledge;E.initializeCharacterKnowledge(s,{newCampaign:true});E.startKnowledge(s);
 E.observe(s,()=>{person(s,id).stress=74;},{source:id,location:E.personLocation(s,id),report:false});
 assert.equal(E.endYear(s),true);assert.equal(person(s,id).illness.stage,'exposed');
 if(stage==='ill'){resolveModelEvent(s);assert.equal(E.endYear(s),true);assert.equal(person(s,id).illness.stage,'ill');}
 return s;
}
async function check(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name);}catch(error){results.push({name,passed:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:`/tmp/banner-illness-fail-${results.length}.png`}).catch(()=>{});}await writeFile('/tmp/banner-illness-browser-results.json',JSON.stringify({results,errors},null,2));}
try{
 await page.goto(process.env.BANNER_QA_URL||'http://127.0.0.1:4173');await idle();
 await check('received warning and forecasts remain inert across desktop panels and repeated inspection',async()=>{
  await page.setViewportSize({width:1200,height:900});await install(fixture());await resolveEvent();const before=await state();await closeCampaignDialogs(page);assert.match(await page.locator('#illness-alert').innerText(),/recorded illness Exposed/);assert.match(await page.locator('#end-year').getAttribute('title'),/illness|expos|strain/i);
  await inspect();assert.equal(await page.locator('#dialog-content [data-illness-stage="exposed"]').count(),1);assert.match(await page.locator('#dialog-content').innerText(),/Recorded onset Year 2/);assert.match(await page.locator('#dialog-content').innerText(),/12 gold.*1 court decision.*2 AP/);await bounded();await page.screenshot({path:'/tmp/banner-illness-warning-desktop.png'});
  for(let n=0;n<3;n++){await inspect();await action('yearDialog');}const after=await state();assert.equal(after.rng,before.rng);assert.equal(after.gold,before.gold);assert.equal(after.court,before.court);assert.deepEqual(after.armies,before.armies);assert.deepEqual(person(after).illness,person(before).illness);
 });
 await check('mobile warning paid care spends actual gold court time and army AP, then recovers across reload',async()=>{
  await page.setViewportSize({width:390,height:844});await install(fixture());await inspect();const before=await state();await action('recover','hana','care');let after=await state();assert.equal(after.gold,before.gold-12);assert.equal(after.court,before.court-1);assert.equal(army(after).ap,army(before).ap-2);assert.equal(person(after).illness.stage,'treated');assert.equal(person(after).illness.plan,'care');await inspect();assert.equal(await page.locator('[data-action="recover"][data-id="hana"][data-arg="care"]').isDisabled(),true);await bounded();await page.screenshot({path:'/tmp/banner-illness-care-mobile.png'});
  const combined=fixture({stage:'ill'});E.observe(combined,()=>person(combined).injury=3,{remote:false});await install(combined);await inspect();await action('recover','hana','care');const paid=await state();assert.equal(person(paid).injury,3);assert.equal(person(paid).illness.plan,'care');await inspect();assert.equal(await page.locator('[data-action="recover"][data-id="hana"][data-arg="rest"]').isEnabled(),true);await action('recover','hana','rest');const rested=await state();assert.equal(person(rested).injury,1);assert.equal(person(rested).illness.plan,'care');assert.equal(rested.court,paid.court-1);assert.equal(army(rested).ap,army(paid).ap);await reload();assert.equal(person(await state()).injury,1);
  await install(after);
  const treated=structuredClone(person(after).illness);await reload();assert.deepEqual(person(await state()).illness,treated);await advance();after=await state();assert.equal(person(after).illness.stage,'recovered');assert.equal(person(after).role,'Ruler');await reload();assert.equal(person(await state()).illness.stage,'recovered');await inspect();assert.match(await page.locator('#dialog-content').innerText(),/Illness · Recovered/);
 });
 await check('mobile untreated warning progresses before a costly rest choice changes fatal risk and persists its outcome',async()=>{
  await install(fixture());await advance();let s=await state();assert.equal(person(s).illness.stage,'ill');await inspect();assert.match(await page.locator('#dialog-content').innerText(),/20%/);const before=await state();await action('recover','hana','rest');s=await state();assert.equal(s.court,before.court-1);assert.equal(army(s).ap,army(before).ap-2);assert.equal(s.gold,before.gold);assert.equal(person(s).illness.plan,'rest');await inspect();assert.match(await page.locator('#dialog-content').innerText(),/5%/);await bounded();await page.screenshot({path:'/tmp/banner-illness-rest-mobile.png'});
  const resting=structuredClone(person(s).illness),rng=s.rng;await reload();assert.deepEqual(person(await state()).illness,resting);assert.equal((await state()).rng,rng);await advance();s=await state();assert.ok(['recovered','fatal'].includes(person(s).illness.stage));const outcome=structuredClone(person(s).illness);await reload();assert.deepEqual(person(await state()).illness,outcome);
 });
 await check('mobile illness death immediately inherits through a present adult or ends an unprepared dynasty and remains final after reload',async()=>{
  for(const heir of [true,false]){const s=fixture({stage:'ill',heir});resolveModelEvent(s);s.rng=1;await install(s);await inspect();assert.match(await page.locator('#dialog-content').innerText(),/20%/);await advance();const after=await state();assert.equal(person(after).deathCause,'illness');assert.equal(person(after).illness.stage,'fatal');assert.equal(after.ruler,heir?'ren':'hana');assert.equal(after.campaign.ended,!heir);assert.equal(after.generation,heir?2:1);await reload();assert.equal(person(await state()).deathCause,'illness');assert.equal((await state()).ruler,after.ruler);assert.equal((await state()).campaign.ended,!heir);await bounded();}
  const battle=fixture({id:'ren',stage:'ill'});E.observe(battle,()=>E.resolveDeath(battle,'ren','battle'),{remote:false});await install(battle);await openPanel(page,'household');await action('treeDialog');await action('personDialog','ren');let history=await page.locator('#dialog-content').innerText();assert.match(history,/Historical illness/);assert.match(history,/This account is historical/);assert.ok(!history.includes('At court, rest costs'));assert.equal(await page.locator('#dialog-content [data-action="recover"]').count(),0);await reload();await openPanel(page,'household');await action('treeDialog');await action('personDialog','ren');assert.match(await page.locator('#dialog-content').innerText(),/Historical illness/);
 });
 await check('unreceived remote illness leaves paired screens and downloaded chronicles unchanged, then arrives as dated stale evidence with care disabled',async()=>{
  const ill=fixture({id:'ren',remote:true});const hidden=structuredClone(ill);delete person(hidden,'ren').illness;person(hidden,'ren').stress=0;
  const render=async s=>{await install(s);await inspect('ren');const relative=await page.locator('#dialog-content').innerText();await action('yearDialog');const annual=await page.locator('#dialog-content').innerText();const prose=await chronicle();return {relative,annual,prose};};assert.deepEqual(await render(ill),await render(hidden));
  await install(ill);await advance();assert.equal(person(await state(),'ren').illness.stage,'ill');assert.equal(person(await known(),'ren').illness.stage,'exposed');await reload();await inspect('ren');assert.match(await page.locator('#dialog-content').innerText(),/Recorded onset Year 2/);assert.match(await page.locator('#dialog-content').innerText(),/Forecast recorded in Year 2/);assert.equal(await page.locator('[data-action="recover"][data-id="ren"][data-arg="care"]').isDisabled(),true);assert.equal(await page.locator('[data-action="recover"][data-id="ren"][data-arg="rest"]').isDisabled(),true);assert.match(await page.locator('[data-action="recover"][data-id="ren"][data-arg="care"]').getAttribute('title'),/absent|remote|recall|present/i);await bounded();await page.screenshot({path:'/tmp/banner-illness-remote-receipt-mobile.png'});
 });
 await check('insufficient gold or personal AP gives visible honest care rejection without changing progress',async()=>{
  const s=fixture();E.observe(s,()=>{s.gold=0;army(s).ap=1;},{remote:false});await install(s);await inspect();const before=await state();const care=page.locator('[data-action="recover"][data-id="hana"][data-arg="care"]'),rest=page.locator('[data-action="recover"][data-id="hana"][data-arg="rest"]');assert.equal(await care.isDisabled(),true);assert.equal(await rest.isDisabled(),true);assert.match((await care.getAttribute('title'))+' '+(await rest.getAttribute('title')),/AP|gold|actions/i);assert.deepEqual(await state(),before);await reload();assert.equal(person(await state()).illness.plan,'none');
 });
 await check('malformed actual and future illness snapshots reject atomically without replacing the live save',async()=>{
  await install(fixture());const before=await state(),raw=fixture({id:'ren',remote:true}),badActual=structuredClone(raw);person(badActual,'ren').illness.resolveYear+=99;const badReport=structuredClone(raw),report=badReport.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='ren'));assert.ok(report);report.patches=[{path:['people','ren','illness'],present:true,value:{...person(raw,'ren').illness,stage:'unknown'}}];
  for(const bad of [badActual,badReport]){await page.locator('#import-file').setInputFiles({name:'bad-illness.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await page.waitForFunction(()=>document.getElementById('dialog-title')?.textContent==='Could not import that save');assert.deepEqual(await state(),before);await closeCampaignDialogs(page);}await reload();assert.deepEqual(person(await state()).illness,person(before).illness);
 });
 await check('legacy illness forecasts remain nonfatal and the real annual outcome reloads normally',async()=>{
  await install(fixture({stage:'ill',mortality:'legacy'}));await inspect();assert.match(await page.locator('#dialog-content').innerText(),/illness death risk is 0%/);await advance();assert.equal(person(await state()).illness.stage,'recovered');assert.equal(person(await state()).role,'Ruler');await reload();assert.equal((await state()).settings.mortality,'legacy');assert.equal(person(await state()).illness.stage,'recovered');
 });
 assert.deepEqual(errors,[]);assert.equal(results.filter(r=>!r.passed).length,0,JSON.stringify(results.filter(r=>!r.passed)));
}finally{await browser.close();}
