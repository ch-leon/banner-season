import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import * as E from '../dist/engine.mjs';
import {politicalFixture,advancePoliticalYear,resolvePoliticalEvent,remotePoliticalFixture,walkPoliticalArmy} from './political-threat-fixtures.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction} from './campaign-navigation.mjs';

// Mechanism fixtures declare quiet NPCs, funded choices and induced claimant resentment. These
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
async function inspect(id='hana'){await openPanel(page,'household');const target=page.locator(`#panel-household [data-action="personDialog"][data-id="${id}"]`).filter({visible:true});if(!await target.count())await action('treeDialog');await action('personDialog',id);}
async function bounded(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false,'viewport remains bounded');}
async function chronicle(){await openPanel(page,'chronicle');await action('summaryDialog');const [download]=await Promise.all([page.waitForEvent('download'),action('downloadChronicle')]);return readFile(await download.path(),'utf8');}
const due=()=>{const s=politicalFixture();advancePoliticalYear(s);resolvePoliticalEvent(s);s.rng=1;return s;};
async function check(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name);}catch(error){results.push({name,passed:false,error:error.stack});console.log('FAIL '+name+': '+error.message);await page.screenshot({path:`/tmp/banner-political-fail-${results.length}.png`}).catch(()=>{});}await writeFile('/tmp/banner-political-browser-results.json',JSON.stringify({results,errors},null,2));}
try {
 await page.goto(process.env.BANNER_QA_URL||'http://127.0.0.1:4173');await idle();
 await check('desktop political warning names its concrete cause costs and dated opportunity without advancing',async()=>{
  await install(politicalFixture());await resolveEvent();const before=await state();await closeCampaignDialogs(page);assert.match(await page.locator('#political-threat-alert').innerText(),/opportunity Year 4/);await inspect();const text=await page.locator('#dialog-content').innerText();assert.match(text,/local faction backing Ren/);assert.match(text,/Passed over when Aki/);assert.match(text,/20% fatal risk and 40%/);assert.match(text,/12 gold.*1 court decision/);assert.match(text,/20 gold.*1 court decision/);await bounded();await page.screenshot({path:'/tmp/banner-political-warning-desktop.png'});for(let n=0;n<3;n++){await inspect();await action('yearDialog');}const after=await state();assert.equal(after.rng,before.rng);assert.equal(after.gold,before.gold);assert.equal(after.court,before.court);assert.deepEqual(person(after).politicalThreat,person(before).politicalThreat);
 });
 await check('mobile warning protection actual payment outcome and reload',async()=>{
  await page.setViewportSize({width:390,height:844});await install(due());await inspect();const before=await state();await action('respondPoliticalThreat','hana','guard');let s=await state();assert.equal(s.gold,before.gold-12);assert.equal(s.court,before.court-1);assert.equal(army(s).ap,army(before).ap-2);await reload();await inspect();assert.equal(await page.locator('#dialog-content [data-action="respondPoliticalThreat"][data-arg="guard"]').isEnabled(),false);await bounded();await page.screenshot({path:'/tmp/banner-political-protected-mobile.png'});await advance();s=await state();assert.equal(person(s).politicalThreat.stage,'wounded');assert.equal(person(s).injury,1);assert.equal(person(s).role,'Ruler');await reload();assert.equal(person(await state()).politicalThreat.stage,'wounded');
 });
 await check('mobile local conciliation resolves once and remains averted after annual transitions',async()=>{
  await install(politicalFixture());await resolveEvent();await inspect();const before=await state();await action('respondPoliticalThreat','hana','conciliate');let s=await state();assert.equal(s.gold,before.gold-20);assert.equal(s.court,before.court-1);assert.equal(person(s).politicalThreat.stage,'averted');await reload();await inspect();assert.equal(await page.locator('#dialog-content [data-action="respondPoliticalThreat"]').count(),0);await advance();await advance();await reload();assert.equal(person(await state()).politicalThreat.stage,'averted');await bounded();
 });
 await check('mobile unaffordable protection is disabled with an honest reason',async()=>{
  const s=politicalFixture();resolvePoliticalEvent(s);E.observe(s,()=>s.gold=11,{remote:false});await install(s);await resolveEvent();await inspect();const guard=page.locator('#dialog-content [data-action="respondPoliticalThreat"][data-arg="guard"]');assert.equal(await guard.isEnabled(),false);assert.match(await page.locator('#dialog-content').innerText(),/Requires 12 gold/);const before=await state();await inspect();assert.deepEqual(await state(),before);await bounded();
 });
 await check('mobile fatal political attack immediately passes to the prepared adult and reloads',async()=>{
  await install(due());await advance();let s=await state();assert.equal(s.ruler,'aki');assert.equal(s.generation,2);assert.equal(person(s).deathCause,'politics');assert.equal(person(s).politicalThreat.stage,'fatal');await reload();assert.equal((await state()).ruler,'aki');await openPanel(page,'household');await action('treeDialog');await action('personDialog','hana');assert.match(await page.locator('#dialog-content').innerText(),/Died in Year 4.*politics/);assert.equal(await page.locator('#dialog-content [data-action="respondPoliticalThreat"]').count(),0);await bounded();await page.screenshot({path:'/tmp/banner-political-succession-mobile.png'});
 });
 await check('mobile unprepared political death ends the dynasty permanently',async()=>{
  const s=due();s.heir=null;await install(s);await advance();assert.equal((await state()).campaign.defeated,true);await reload();assert.equal((await state()).campaign.ended,true);assert.equal(person(await state()).deathCause,'politics');await bounded();
 });
 await check('mobile remote warning cannot buy court protection before its deadline',async()=>{
  await install(remotePoliticalFixture());await inspect();assert.equal(await page.locator('#dialog-content [data-action="respondPoliticalThreat"][data-arg="guard"]').isEnabled(),false);assert.match(await page.locator('#dialog-content').innerText(),/Recall this absent relative/);await reload();assert.equal(person(await state()).politicalThreat.stage,'warned');await bounded();
 });
 await check('paired remote outcomes preserve visible records prose and selection until dated receipt',async()=>{
  const base=remotePoliticalFixture(),views=[],outcomes=[];
  for(const seed of [1,614923]){const s=structuredClone(base);s.rng=seed;await install(s);await advance();outcomes.push(await state());const k=await known();assert.equal(person(k).role,'Commander');assert.equal(person(k).politicalThreat.stage,'warned');await inspect();const text=await page.locator('#dialog-content').innerText();assert.match(text,/outcome awaits an updated account/);assert.equal(await page.locator('#dialog-content [data-action="respondPoliticalThreat"]').count(),0);await action('yearDialog');const annual=await page.locator('#dialog-content').innerText();views.push({text,annual,prose:await chronicle(),selection:k.selectedArmy});await reload();assert.equal(person(await known()).role,'Commander');await bounded();if(seed===1)await page.screenshot({path:'/tmp/banner-political-unreceived-mobile.png'});}
  assert.equal(person(outcomes[0]).role,'Deceased');assert.equal(person(outcomes[1]).politicalThreat.stage,'survived');assert.deepEqual(views[0],views[1]);await install(outcomes[0]);await advance();assert.equal(person(await known()).deathCause,'politics');await reload();await openPanel(page,'household');await action('treeDialog');await action('personDialog','hana');assert.match(await page.locator('#dialog-content').innerText(),/Historical political threat.*Fatal/s);await bounded();await page.screenshot({path:'/tmp/banner-political-received-mobile.png'});
 });
 for(const width of [1440,320])await check(`selecting a reported army after hidden outcomes and reload stays identical at ${width}px`,async()=>{
  await page.setViewportSize({width,height:900});const base=remotePoliticalFixture(),id=army(base).id,other=army(base,'aki').id;assert.equal(E.selectArmy(base,other),true);const views=[];
  for(const seed of [1,614923]){
   const s=structuredClone(base);s.rng=seed;advancePoliticalYear(s);await install(E.migrate(s));await reload();await closeCampaignDialogs(page);
   const target=page.locator(`#army-switcher [data-action="selectArmy"][data-id="${id}"]`);assert.equal(await target.isEnabled(),true);await target.click();await idle();assert.equal((await known()).selectedArmy,id);assert.match(await target.getAttribute('class'),/active/);
   await reload();assert.equal((await known()).selectedArmy,id);await closeCampaignDialogs(page);
   await page.locator(`#army-switcher [data-id="${other}"]`).click();await idle();
   // Keyboard activation uses the same visible map marker path as a pointer click.
   const marker=page.locator(`#map [data-army="${id}"]`);await marker.focus();await page.keyboard.press('Enter');await idle();assert.equal((await known()).selectedArmy,id);
   views.push({switcher:await page.locator('#army-switcher').innerText(),commander:await page.locator('#commander').innerText(),strength:await page.locator('#strength').innerText(),selection:(await known()).selectedArmy});
   await bounded();await page.screenshot({path:`/tmp/banner-political-selection-${width}-${seed}.png`});
   if(seed===1){
    const before=await state();await action('armyDialog',id);assert.equal(await page.locator('[data-action="setTroops"][data-arg="bow"]').isEnabled(),true);
    await action('setTroops',id,'bow');assert.deepEqual(await state(),before,'a remembered banner cannot spend resources or change a surviving army');await reload();assert.equal((await known()).selectedArmy,id);
   }
  }
  assert.deepEqual(views[0],views[1]);
 });
 await check('malformed political import and future report preserve the existing live campaign',async()=>{
  await install(politicalFixture());const before=await state(),actual=structuredClone(before);person(actual).politicalThreat.resolveYear+=99;const report=remotePoliticalFixture();advancePoliticalYear(report);const pending=report.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='hana'));assert.ok(pending);pending.patches=[{path:['people','hana','politicalThreat'],present:true,value:null}];
  for(const bad of [actual,report]){await page.locator('#import-file').setInputFiles({name:'bad-political.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await page.waitForFunction(()=>document.getElementById('dialog-title')?.textContent==='Could not import that save');assert.deepEqual(await state(),before);await closeCampaignDialogs(page);}await reload();assert.deepEqual(person(await state()).politicalThreat,person(before).politicalThreat);
 });
 assert.deepEqual(errors,[]);assert.equal(results.filter(r=>!r.passed).length,0,JSON.stringify(results.filter(r=>!r.passed)));
} finally {await browser.close();}
