import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import * as E from '../dist/engine.mjs';
import {revoltFixture} from './revolt-fixtures.mjs';
import {courtHeirloomFixture,remoteHeirloomFixture,receivePetition} from './heirloom-fixtures.mjs';
import {newCampaign,seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction} from './campaign-navigation.mjs';

// Controlled geography, treasury and later circumstances isolate the four review
// failures. Direction, paid request, Wait, year advance and download use real UI.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1200,height:900},reducedMotion:'reduce'});
await seedRegressionPreferences(context);
const page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const known=()=>page.evaluate(()=>window.__bannerCampaign.getKnowledge());
const idle=()=>page.waitForFunction(()=>window.__bannerCampaign&&!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
const banner=s=>s.armies.find(a=>a.leaderId==='ren');
async function install(s){await page.evaluate(s=>localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s)),s);await page.reload();await resumeCampaign(page);await idle();}
async function action(name,id,arg){
  const selector=`[data-action="${name}"]${id?`[data-id="${id}"]`:''}${arg?`[data-arg="${arg}"]`:''}`;
  await revealAction(page,name,selector);let target=page.locator(selector).filter({visible:true});
  for(const dialog of ['#game-dialog','#management-dialog','#main-menu']){const local=page.locator(`${dialog}[open] ${selector}`).filter({visible:true});if(await local.count()){target=local;break;}}
  await target.first().click();await idle();
}
async function advance(){await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();}
async function reload(){await page.reload();await resumeCampaign(page);await idle();}
async function check(name,fn){
  try{await fn();results.push({name,passed:true});console.log('PASS '+name);}
  catch(e){results.push({name,passed:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-common-fail-${results.length}.png`}).catch(()=>{});}
  await writeFile('/tmp/banner-common-browser-results.json',JSON.stringify({results,errors},null,2));
}
function defence({budget=30,target='mossfield',remote=false}={}){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  const city=s.cities.find(c=>c.id===target);city.owner='you';
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);banner(s).hp=100;s.selectedArmy='willow';
  if(remote){banner(s).x=city.x;banner(s).y=city.y;}
  assert.equal(E.issueDefence(s,'ren',target,{budget}),true);
  return s;
}
try{
 await page.goto(process.env.BANNER_QA_URL||'http://127.0.0.1:4173');await idle();
 await check('urgent direction shows cost, dispatches without actions and survives mobile reload',async()=>{
  const s=E.fresh({fog:false});s.enemies=[];s.gold=200;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  await install(s);await openPanel(page,'household');await action('appointmentDialog','ren');
  await page.locator('#direction-urgent').check();
  assert.match(await page.locator('#direction-arrival').innerText(),/Messenger: 10 gold/);
  const before=await state();await action('submitDefence','ren');let after=await state();
  assert.equal(after.gold,before.gold-40);assert.deepEqual(after.armies.map(a=>a.ap),before.armies.map(a=>a.ap));
  assert.equal(after.appointments.orders[0].status,'pending');
  await page.setViewportSize({width:390,height:844});await reload();
  after=await state();assert.equal(after.appointments.orders[0].status,'pending');
  await closeCampaignDialogs(page);await action('waitSchedule');after=await state();
  assert.equal(after.appointments.orders[0].status,'delivered');
  await openPanel(page,'household');await action('appointmentDialog','ren');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-common-urgent-mobile.png'});
 });
 await check('invalid future town and character reports cannot replace progress or disable Continue',async()=>{
  await closeCampaignDialogs(page);const before=await state(),beforeProfile=await page.evaluate(()=>localStorage.getItem('banner-season-legacy-v1'));
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.recruitArmy(s,'ren','willow-home');
  Object.assign(s.armies.find(a=>a.leaderId==='ren'),{x:9,y:2});E.startKnowledge(s);
  E.observe(s,()=>{s.cities.find(c=>c.id==='mossfield').guard=17;},{source:'Mossfield watch',location:{x:3,y:3}});
  for(const patch of [{path:['cities','cedar-keep','guard'],present:true,value:null},{path:['people','ren','attrs'],present:true,value:null},{path:['people','ren','deeds'],present:true,value:[null]}]){
   const bad=structuredClone(s);bad.knowledge.reports.at(-1).patches=[patch];
   await page.locator('#import-file').setInputFiles({name:'bad-future-report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
   await page.waitForFunction(()=>document.getElementById('dialog-title')?.textContent==='Could not import that save');
   assert.deepEqual(await state(),before);assert.equal(await page.evaluate(()=>localStorage.getItem('banner-season-legacy-v1')),beforeProfile);
   await closeCampaignDialogs(page);
  }
  await page.reload();assert.equal(await page.locator('#menu-continue').isEnabled(),true);await resumeCampaign(page);await idle();
  assert.equal((await state()).ruler,before.ruler);assert.equal((await state()).gold,before.gold);
  await advance();await reload();assert.ok((await state()).knowledge?.state);
 });
 await check('returning adult successor combines court records with personal town and contact memories',async()=>{
  await page.setViewportSize({width:1200,height:900});const s=E.fresh({fog:false});s.enemies=[];s.gold=200;
  E.person(s,'aki').age=18;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);E.startKnowledge(s);
  const army=s.armies.find(a=>a.leaderId==='ren'),city=s.cities.find(c=>c.id==='cedar-keep');
  E.observe(s,()=>{army.x=9;army.y=2;city.owner='bandits';s.enemies.push({id:'unknown-contact',name:'Remote patrol',faction:'bandits',x:9,y:2,hp:44,ap:0,troops:{spear:34,bow:33,horse:33}});E.observeCharacterKnowledge(s,'ren');},{source:'ren',location:{x:9,y:2},report:false});
  E.observe(s,()=>{army.x=1;army.y=8;},{source:'ren',location:{x:9,y:2},report:false});
  E.observe(s,()=>{city.owner='cedar';},{source:'Cedar watch',location:city,report:false});
  E.observe(s,()=>{s.heir='ren';s.court=3;},{remote:false});
  assert.equal(E.knowledgeView(s).cities.find(c=>c.id===city.id).owner,'cedar');
  await install(s);await openPanel(page,'household');await action('succeed');
  const inherited=await known();assert.equal(inherited.ruler,'ren');assert.equal(inherited.cities.find(c=>c.id===city.id).owner,'bandits');
  await closeCampaignDialogs(page);await openPanel(page,'household');await action('reportsDialog');
  await page.locator('#inherited-memories summary').filter({hasText:'Forces encountered'}).click();
  assert.match(await page.locator('#dialog-content').innerText(),/Remote patrol/);
  assert.match(await page.locator('#dialog-content').innerText(),/44/);
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/tmp/banner-common-inherited-mobile.png'});
  await reload();assert.equal((await known()).cities.find(c=>c.id===city.id).owner,'bandits');
  await advance();const event=(await state()).event;if(event)await action('resolveEvent',event.choices[0].id);
  await closeCampaignDialogs(page);await openPanel(page,'household');
  await page.locator('summary').filter({hasText:'Extended household'}).click();await action('personDialog','aki');await action('chooseHeir','aki');await closeCampaignDialogs(page);await action('succeed');
  let inheritedAgain=await known();assert.equal(inheritedAgain.ruler,'aki');
  assert.equal(inheritedAgain.knowledge.memories.enemies.find(e=>e.id==='unknown-contact').hp,44);
  await closeCampaignDialogs(page);await openPanel(page,'household');await action('reportsDialog');
  await page.locator('#inherited-memories summary').filter({hasText:'Forces encountered'}).click();
  assert.match(await page.locator('#dialog-content').innerText(),/Remote patrol/);assert.match(await page.locator('#dialog-content').innerText(),/Observed Year 1 · Ren/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/tmp/banner-common-second-succession-mobile.png'});
  await reload();inheritedAgain=await known();assert.equal(inheritedAgain.knowledge.memories.enemies.find(e=>e.id==='unknown-contact').hp,44);
 });
 await check('new campaign plays the live world with the deep systems out of sight',async()=>{
  await newCampaign(page);await action('startCampaign');const fresh=await state();
  assert.equal(fresh.settings.rules,'core');assert.equal(fresh.knowledge,undefined);assert.equal(fresh.appointments.items.length,0);
  await closeCampaignDialogs(page);await openPanel(page,'household');
  for(const name of ['reportsDialog','governorDialog','appointmentDialog','explorationDialog','militaryCampaignDialog','manageInitiative','waitSchedule'])assert.equal(await page.locator(`[data-action="${name}"]`).count(),0,name);
  await action('personDialog','ren');
  for(const name of ['governorDialog','appointmentDialog','manageInitiative'])assert.equal(await page.locator(`#game-dialog [data-action="${name}"]`).count(),0,name);
  await reload();assert.equal((await state()).knowledge,undefined);
 });
 await check('a distant unappointed revolt remains unreceived through mobile End year and reload',async()=>{
  await page.setViewportSize({width:390,height:844});const s=revoltFixture(false);await install(s);await advance();
  assert.equal(E.person(await state(),'ren').role,'Rebel');assert.equal(E.person(await known(),'ren').role,'Commander');
  assert.ok((await known()).armies.some(a=>a.leaderId==='ren'));
  await reload();assert.equal(E.person(await known(),'ren').role,'Commander');
  await openPanel(page,'household');await action('personDialog','ren');
  assert.doesNotMatch(await page.locator('#dialog-content').innerText(),/Rebel|Observed Year 2 · eyewitness/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-common-remote-revolt-mobile.png'});
 });
 await check('an early partial force report survives actual year advance and mobile reload without inventing a force',async()=>{
  const s=revoltFixture(true);assert.equal(E.endYear(s),true);
  // Declared fixture: exhausted armies isolate courier arrival from subsequent
  // combat. Both the revolt and all report payloads are ordinary engine output.
  E.observe(s,()=>{for(const a of [...s.armies,...s.enemies])a.ap=0;},{source:'aki',location:{x:4,y:3},remote:true,report:false});
  if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});
  await install(s);await advance();assert.equal((await state()).year,3);
  const received=await known();assert.ok(!received.enemies.some(e=>e.id==='ren'));
  const fragment=(await state()).knowledge.fragments.find(p=>p.path.join('/')==='enemies/ren/hp');
  assert.deepEqual([fragment.value,fragment.year,fragment.source],[87,2,'aki']);
  await reload();assert.ok((await state()).knowledge.fragments.some(p=>p.path.join('/')==='enemies/ren/hp'));
  await openPanel(page,'household');await action('reportsDialog');
  const content=await page.locator('#incomplete-accounts').innerText();
  assert.match(content,/Unidentified force/);assert.match(content,/Strength 87 · position unknown/);assert.match(content,/Observed Year 2 · Aki/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-common-partial-force-mobile.png'});
 });
 await check('appointing a court Commander keeps succession and Return to court available on mobile after reload',async()=>{
  await page.setViewportSize({width:390,height:844});const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.startKnowledge(s);await install(s);
  await openPanel(page,'household');await action('personDialog','ren');await action('chooseHeir','ren');
  await page.locator('#role-choice').selectOption('Commander');await action('roleSelected','ren');
  assert.equal(E.person(await state(),'ren').role,'Commander');assert.ok(!(await state()).armies.some(a=>a.leaderId==='ren'));
  await closeCampaignDialogs(page);await openPanel(page,'household');assert.match(await page.locator('#succession-readiness').innerText(),/Succession prepared/);
  await reload();await openPanel(page,'household');assert.match(await page.locator('#succession-readiness').innerText(),/Succession prepared/);
  assert.equal(await page.locator('[data-action="succeed"]').filter({visible:true}).isEnabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-common-court-commander-mobile.png'});
  await action('personDialog','ren');await page.locator('#role-choice').selectOption('Child');
  assert.equal(await page.locator('[data-action="roleSelected"][data-id="ren"]').isEnabled(),true);
  await action('roleSelected','ren');assert.equal(E.person(await state(),'ren').role,'Child');
  await reload();assert.equal(E.person(await state(),'ren').role,'Child');assert.equal(E.successionReadiness(await state()).ready,true);
 });
 await check('a court Commander without an army inherits through an actual fatal battle and reload',async()=>{
  const s=E.fresh({fog:false,seed:614923});Object.assign(s.armies[0],{x:2,y:8,hp:1,retreatAt:0});
  for(const tile of s.map)if((tile.x===2||tile.x===3)&&tile.y===8)tile.terrain='plain';
  s.enemies=[{id:'fatal-raiders',faction:'bandits',name:'Fatal raiders',x:3,y:8,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];E.startKnowledge(s);await install(s);
  await openPanel(page,'household');await action('personDialog','ren');await action('chooseHeir','ren');
  await page.locator('#role-choice').selectOption('Commander');await action('roleSelected','ren');
  assert.equal(E.person(await state(),'ren').role,'Commander');assert.ok(!(await state()).armies.some(a=>a.leaderId==='ren'));
  await closeCampaignDialogs(page);await page.locator('#map [data-x="3"][data-y="8"]').first().press('Enter');
  assert.match(await page.locator('#route-info').innerText(),/death risk.*100%/i);await page.locator('#confirm-route').click();await idle();
  let after=await state();assert.equal(after.ruler,'ren');assert.equal(after.campaign.ended,false);assert.equal(E.person(after,'hana').deathCause,'battle');
  await reload();after=await state();assert.equal(after.ruler,'ren');assert.equal(after.campaign.ended,false);
  await openPanel(page,'household');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-common-court-commander-inherits-mobile.png'});
 });
 await check('all heirloom menus explain and block a distant recipient without changing progress on mobile',async()=>{
  await page.setViewportSize({width:390,height:844});await install(receivePetition(remoteHeirloomFixture()));const before=await state();
  await openPanel(page,'household');await action('treeDialog');await page.locator('#heirloom-willow-standard').selectOption('ren');
  assert.equal(await page.locator('[data-action="heirloomSelected"][data-id="willow-standard"]').isDisabled(),true);
  assert.match(await page.locator('#heirloom-reason-willow-standard').innerText(),/Both people must be present/);assert.deepEqual(await state(),before);
  await page.locator('#heirloom-reason-willow-standard').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/banner-common-remote-heirloom-transfer-mobile.png'});
  await closeCampaignDialogs(page);await openPanel(page,'household');await action('successionDialog');
  const row=page.locator('[data-settlement-person="ren"]'),option=row.locator('.settlement-option').filter({hasText:'The Willow Standard'});
  assert.equal(await option.locator('[data-action="offerSettlement"]').isDisabled(),true);assert.match(await option.innerText(),/Both people must be present/);
  assert.equal(await row.locator('[data-action="offerSettlement"]:not(:disabled)').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/tmp/banner-common-remote-heirloom-council-mobile.png'});assert.deepEqual(await state(),before);
  await closeCampaignDialogs(page);await openPanel(page,'household');await action('personDialog','ren');
  assert.equal(await page.locator('[data-action="answerDemand"][data-id="ren"]').isDisabled(),true);assert.match(await page.locator('[data-claimant="ren"]').innerText(),/Both people must be present/);
  await page.locator('[data-claimant="ren"]').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/tmp/banner-common-remote-heirloom-demand-mobile.png'});assert.deepEqual(await state(),before);
  await reload();assert.deepEqual(await state(),before);
 });
 await check('ordinary, settlement and petition heirloom menus preserve local cost and bonus exactly once through reload',async()=>{
  for(const mode of ['ordinary','settlement','petition']){
   const s=courtHeirloomFixture();if(mode==='petition')receivePetition(s);await install(s);const before=await state();
   await openPanel(page,'household');
   if(mode==='ordinary'){
    await action('treeDialog');await page.locator('#heirloom-willow-standard').selectOption('ren');
    assert.equal(await page.locator('[data-action="heirloomSelected"][data-id="willow-standard"]').isEnabled(),true);await action('heirloomSelected','willow-standard');
   }else if(mode==='settlement'){
    await action('successionDialog');const grant=page.locator('[data-settlement-person="ren"] .settlement-option').filter({hasText:'The Willow Standard'}).locator('[data-action="offerSettlement"]');
    assert.equal(await grant.isEnabled(),true);await grant.click();await idle();
   }else{await action('personDialog','ren');assert.equal(await page.locator('[data-action="answerDemand"][data-id="ren"]').isEnabled(),true);await action('answerDemand','ren');}
   const after=await state();assert.equal(after.heirlooms.find(h=>h.id==='willow-standard').holderId,'ren');assert.equal(after.court,before.court-1);assert.equal(after.gold,before.gold);
   assert.equal(E.person(after,'hana').attrs.leadership,E.person(before,'hana').attrs.leadership-1);assert.equal(E.person(after,'ren').attrs.leadership,E.person(before,'ren').attrs.leadership+1);
   assert.equal(after.heirlooms[0].history.length,before.heirlooms[0].history.length+1);await reload();assert.deepEqual((await state()).heirlooms,after.heirlooms);
   assert.equal(E.person(await state(),'ren').attrs.leadership,E.person(after,'ren').attrs.leadership);
  }
 });
 assert.deepEqual(errors,[]);assert.ok(results.every(r=>r.passed));
}finally{await browser.close();}
