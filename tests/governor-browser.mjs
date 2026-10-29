import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import * as E from '../dist/engine.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction,mainMenu} from './campaign-navigation.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1200,height:900},reducedMotion:'reduce'});await seedRegressionPreferences(context);
const page=await context.newPage(),results=[],errors=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState()),known=()=>page.evaluate(()=>window.__bannerCampaign.getKnowledge());
const idle=()=>page.waitForFunction(()=>window.__bannerCampaign&&!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
const task=s=>s.appointments.items.find(a=>a.kind==='govern');
async function install(s){await closeCampaignDialogs(page);await page.evaluate(s=>localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s)),s);await page.reload();await resumeCampaign(page);await idle();}
async function reload(){await page.reload();assert.equal(await page.locator('#menu-continue').isEnabled(),true);await resumeCampaign(page);await idle();}
async function action(name,id,arg){const selector=`[data-action="${name}"]${id?`[data-id="${id}"]`:''}${arg?`[data-arg="${arg}"]`:''}`;await revealAction(page,name,selector);let t=page.locator(selector).filter({visible:true});for(const d of ['#game-dialog','#management-dialog']){const local=page.locator(`${d}[open] ${selector}`).filter({visible:true});if(await local.count()){t=local;break;}}await t.first().click();await idle();}
async function wait(){await closeCampaignDialogs(page);await action('waitSchedule');}
async function advance(){await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();}
async function pick(x,y){await mainMenu(page);await page.locator('#menu-settings').click();const d=page.locator('#inspect-x').locator('xpath=ancestor::details');if(!await d.evaluate(e=>e.open))await d.locator('summary').click();await page.locator('#inspect-x').fill(String(x+1));await page.locator('#inspect-y').fill(String(y+1));await page.locator('#inspect-tile').click();await idle();}
async function bounded(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false);}
function fresh(){const s=E.fresh({fog:false,actions:12,seed:614923});s.enemies=[];s.gold=200;for(const t of s.map){t.terrain='plain';t.road=true;}return s;}
async function appoint(budget=0,id='ren'){await openPanel(page,'household');await action('governorDialog',id);await page.locator('#governor-town').selectOption('willow-home');await page.locator('#governor-budget').fill(String(budget));await page.locator('#governor-risk').selectOption('bold');await page.locator('#direction-urgent').check();await action('submitGovernor',id);}
async function check(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name);}catch(e){results.push({name,passed:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-governor-fail-${results.length}.png`}).catch(()=>{});}await writeFile('/tmp/banner-governor-browser-results.json',JSON.stringify({results,errors},null,2));}
let played;
try{
 await page.goto(process.env.BANNER_QA_URL||'http://127.0.0.1:4173');await idle();
 await check('visible governor appointment costs money and court, creates no army and travels before installation',async()=>{
  await install(fresh());const before=await state();await appoint();let s=await state();assert.equal(s.gold,before.gold-10);assert.equal(s.court,2);assert.equal(s.armies.length,1);assert.equal(task(s).status,'pending');assert.equal(task(s).actor.ap,12);assert.equal(s.cities[0].governorId,null);
  await wait();assert.equal((await state()).cities[0].governorId,null);await wait();s=await state();assert.equal(s.cities[0].governorId,'ren');assert.equal(task(s).actor.ap,10);played=s;
  await openPanel(page,'household');await action('appointmentDialog','ren');assert.match(await page.locator('#dialog-content').innerText(),/personal AP/);await page.screenshot({path:'/tmp/banner-governor-desktop.png'});
 });
 await check('ruler visibly departs; unseen local attack receives autonomous response and dated report after mobile reload',async()=>{
  assert.ok(played);await install(played);await pick(7,9);await page.locator('#confirm-route').click();await idle();let s=await state();assert.deepEqual([s.armies[0].x,s.armies[0].y],[7,9]);assert.ok(task(s).actor.ap>=2);
  const beforeKnown=await known();E.observe(s,()=>s.enemies.push({id:'governor-browser-raiders',name:'Unseen governor raiders',faction:'bandits',x:1,y:9,hp:25,ap:2,troops:{spear:34,bow:33,horse:33}}),{source:'ren',location:task(s).actor,report:false});E.npc(s);assert.equal(s.cities[0].guard,15);await install(s);
  assert.equal((await known()).enemies.some(e=>e.id==='governor-browser-raiders'),false);await wait();s=await state();assert.equal(task(s).history.at(-1).action,'defend');assert.equal(s.enemies.some(e=>e.id==='governor-browser-raiders'),false);assert.deepEqual((await known()).cities,beforeKnown.cities);
  const pending=s.knowledge.reports.find(r=>!r.received&&r.entries.some(e=>e.text.includes('garrison')));assert.ok(pending);await page.setViewportSize({width:390,height:844});await reload();assert.deepEqual((await state()).knowledge.reports.find(r=>r.id===pending.id),pending);
  await openPanel(page,'household');await action('appointmentDialog','ren');assert.ok(!(await page.locator('#dialog-content').innerText()).includes('Unseen governor raiders'));await bounded();await page.screenshot({path:'/tmp/banner-governor-unreceived-mobile.png'});
  await advance();await reload();const received=(await state()).knowledge.reports.find(r=>r.id===pending.id);assert.equal(received.received,true);assert.equal(received.eventYear,1);assert.equal(received.arrivalYear,2);
  await openPanel(page,'household');await action('reportsDialog');assert.match(await page.locator('#dialog-content').innerText(),/Event year 1/);await bounded();await page.screenshot({path:'/tmp/banner-governor-report-mobile.png'});
 });
 await check('budgeted construction, revision and removal use shared controls and actual ledger',async()=>{
  await page.setViewportSize({width:1200,height:900});const setup=fresh();E.person(setup,'aki').age=18;await install(setup);await appoint(60);await wait();await wait();await wait();let s=await state();assert.equal(task(s).spent,30);assert.equal(s.realm.towns['willow-home'].project.id,'market');
  await openPanel(page,'household');await action('appointmentDialog','ren');await page.locator('#governor-priority').selectOption('people');await page.locator('#governor-budget').fill('30');await page.locator('#direction-urgent').check();await action('submitGovernor','ren');await wait();s=await state();assert.equal(task(s).budget,30);assert.equal(task(s).funds,0);assert.equal(task(s).priority,'people');
  await openPanel(page,'household');await action('appointmentDialog','ren');await action('removeDefence',task(s).id);await advance();s=await state();assert.equal(task(s).status,'holding');assert.equal(s.cities[0].governorId,null);await reload();assert.equal(task(await state()).status,'holding');
  const event=(await state()).event;if(event){await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();await action('resolveEvent',event.choices[0].id);}
  await openPanel(page,'realm');await action('cityDialog','willow-home');assert.equal(await page.locator('[data-action="specialize"][data-id="willow-home"][data-arg="trade"]').isEnabled(),true);await action('specialize','willow-home','trade');
  await appoint(0,'aki');await wait();await wait();s=await state();assert.equal(s.cities[0].governorId,'aki');assert.equal(task(s).status,'holding');await reload();assert.equal((await state()).cities[0].governorId,'aki');
 });
 await check('mobile paid account and physical recall expose dates and cannot refill personal actions',async()=>{
  await page.setViewportSize({width:390,height:844});await install(fresh());await appoint(0);await wait();await wait();let s=await state(),ap=task(s).actor.ap;
  await openPanel(page,'household');await action('appointmentDialog','ren');await action('requestAccount',task(s).id,'urgent');s=await state();assert.equal(task(s).actor.ap,ap);assert.equal(s.knowledge.requests.length,1);await wait();s=await state();ap=task(s).actor.ap;assert.ok(s.knowledge.reports.some(r=>r.received&&r.text.includes('personal actions')));
  for(let i=0;i<2;i++){await openPanel(page,'household');await action('appointmentDialog','ren');await closeCampaignDialogs(page);await openPanel(page,'household');}assert.equal(task(await state()).actor.ap,ap);
  await action('appointmentDialog','ren');await action('recallDefence',task(s).id);await advance();s=await state();assert.equal(task(s).status,'ended');await reload();assert.equal(task(await state()).status,'ended');await bounded();
 });
 await check('malformed future governor actor cannot replace campaign or disable Continue',async()=>{
  await install(played);let s=await state();E.observe(s,()=>{task(s).actor.x=8;task(s).actor.y=8;},{source:'ren',location:{x:8,y:8}});assert.ok(s.knowledge.reports.length);
  s.knowledge.reports.at(-1).patches=[{path:['appointments','items',task(s).id,'actor','ap'],present:true,value:null}];const before=await state();await page.locator('#import-file').setInputFiles({name:'bad-governor-report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))});await page.waitForFunction(()=>document.getElementById('dialog-title')?.textContent==='Could not import that save');assert.deepEqual(await state(),before);await reload();assert.equal(task(await state()).actor.ap,task(before).actor.ap);
 });

 await check('paired hidden worlds render identical governor and realm accounts before receipt',async()=>{
  const a=structuredClone(played);E.observe(a,()=>Object.assign(a.armies[0],{x:7,y:9}),{remote:false});const b=structuredClone(a);
  E.observe(b,()=>{b.cities.find(c=>c.id==='cedar-keep').owner='bandits';b.cities.find(c=>c.id==='cedar-keep').history.push('Unreceived governor secret');},{source:'Cedar watch',location:{x:9,y:2},report:false});
  const render=async s=>{await install(s);await openPanel(page,'household');await action('appointmentDialog','ren');const governor=await page.locator('#dialog-content').innerText();await openPanel(page,'realm');const realm=await page.locator('#management-dialog').innerText();return {governor,realm};};
  assert.deepEqual(await render(a),await render(b));await bounded();
 });
 assert.deepEqual(errors,[]);assert.equal(results.filter(r=>!r.passed).length,0,JSON.stringify(results.filter(r=>!r.passed)));
}finally{await browser.close();}
