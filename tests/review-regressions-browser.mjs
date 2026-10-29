import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import * as E from '../dist/engine.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction} from './campaign-navigation.mjs';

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
  await revealAction(page,name,selector);await page.locator(selector).filter({visible:true}).first().click();await idle();
}
async function advance(){await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();}
async function reload(){await page.reload();await resumeCampaign(page);await idle();}
async function check(name,fn){
  try{await fn();results.push({name,passed:true});console.log('PASS '+name);}
  catch(e){results.push({name,passed:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-review-fail-${results.length}.png`}).catch(()=>{});}
  await writeFile('/tmp/banner-review-browser-results.json',JSON.stringify({results,errors},null,2));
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
  await check('visible delayed reduction remains reloadable after spending and refunds only remaining cash',async()=>{
    const fixture=defence({remote:true});fixture.year=2;E.scheduleStep(fixture);fixture.year=3;E.deliverReports(fixture);
    E.observe(fixture,()=>{banner(fixture).hp=30;},{source:'ren',location:banner(fixture)});fixture.court=1;
    await install(fixture);await openPanel(page,'household');await action('appointmentDialog','ren');
    await page.locator('#defence-budget').fill('0');await action('submitDefence','ren');
    await closeCampaignDialogs(page);const gold=(await state()).gold;await action('waitSchedule');
    let s=await state();assert.equal(s.appointments.items[0].spent,15);assert.equal(s.appointments.items[0].funds,15);assert.equal(s.gold,gold);
    await reload();s=await state();assert.equal(s.appointments.items[0].spent,15);assert.equal(s.appointments.orders.at(-1).status,'pending');
    // Isolate courier arrival from another annual reinforcement/income payment.
    banner(s).ap=0;s.year=s.appointments.orders.at(-1).arrivalYear;await install(s);await action('waitSchedule');
    s=await state();assert.deepEqual([s.appointments.items[0].budget,s.appointments.items[0].spent,s.appointments.items[0].funds],[15,15,0]);
    assert.equal(s.gold,gold+15);await reload();assert.equal((await state()).gold,gold+15);
    await page.setViewportSize({width:390,height:844});await openPanel(page,'household');await action('appointmentDialog','ren');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:'/tmp/banner-review-budget-mobile.png'});
  });
  await check('urgent travelling account hides unobserved ownership and capture history in Realm and downloaded chronicle',async()=>{
    await page.setViewportSize({width:1200,height:900});const s=defence({budget:0,target:'cedar-keep'});
    for(let i=0;i<4;i++)E.scheduleStep(s);
    const city=s.cities.find(c=>c.id==='cedar-keep');
    E.observe(s,()=>{city.owner='bandits';city.history.push('HIDDEN_CEDAR_CAPTURE');s.log.unshift({year:s.year,type:'capture',text:'HIDDEN_CEDAR_CAPTURE'});},{source:'Cedar watch',location:city});
    await install(s);await openPanel(page,'household');await action('appointmentDialog','ren');
    await action('requestAccount',s.appointments.items[0].id,'urgent');await closeCampaignDialogs(page);await action('waitSchedule');
    const actual=await state(),view=await known();assert.equal(actual.gold,s.gold-10);assert.equal(E.distance(banner(actual),city),4);
    assert.equal(actual.cities.find(c=>c.id===city.id).owner,'bandits');assert.equal(view.cities.find(c=>c.id===city.id).owner,'you');
    assert.ok(actual.knowledge.reports.some(r=>r.source==='ren'&&r.received));assert.ok(actual.knowledge.reports.some(r=>r.source==='Cedar watch'&&!r.received));
    await openPanel(page,'realm');await action('cityDialog',city.id);assert.ok(!(await page.locator('body').innerText()).includes('HIDDEN_CEDAR_CAPTURE'));
    await openPanel(page,'chronicle');await action('summaryDialog');
    const [download]=await Promise.all([page.waitForEvent('download'),action('downloadChronicle')]);
    const prose=await readFile(await download.path(),'utf8');assert.ok(!prose.includes('HIDDEN_CEDAR_CAPTURE'));
    await reload();assert.equal((await known()).cities.find(c=>c.id===city.id).owner,'you');
  });
  await check('annual remote income cannot open victory before receipt, survives reload and later confirms once',async()=>{
    const fixture=E.fresh({ambition:'prosper',fog:false,seed:614923});fixture.enemies=[];fixture.gold=226;
    for(const c of fixture.cities.slice(0,3))c.owner='you';fixture.realm.forecast='fair';E.startKnowledge(fixture);
    await install(fixture);await advance();let actual=await state(),view=await known();
    assert.equal(actual.gold,250);assert.equal(view.gold,234);assert.equal(actual.campaign.won,false);assert.equal(actual.campaign.ended,false);
    assert.match(await page.locator('#objective').innerText(),/384\s*\/\s*400/);assert.notEqual(await page.locator('#dialog-title').innerText(),'An ambition fulfilled.');
    await reload();assert.equal((await state()).campaign.won,false);assert.equal((await known()).gold,234);
    // Household-event choices are covered elsewhere; preserve treasury while
    // isolating the next annual courier delivery and visible victory presentation.
    actual=await state();E.observe(actual,()=>{actual.event=null;actual.realm.forecast='fair';},{remote:false});await install(actual);await advance();
    actual=await state();assert.equal(actual.campaign.won,true);assert.equal(actual.campaign.achievement.eventYear,2);assert.equal(actual.campaign.achievement.confirmedYear,3);
    assert.equal(await page.locator('#dialog-title').innerText(),'An ambition fulfilled.');assert.match(await page.locator('#objective').innerText(),/400\s*\/\s*400/);
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/banner-review-confirmed-victory-mobile.png'});await reload();
    assert.equal((await state()).log.filter(e=>e.text.includes('fulfilled its ambition')).length,1);
  });
  await check('unobserved annual enemy refresh never enters reports or received state after reload',async()=>{
    const fixture=E.fresh({fog:false,difficulty:'gentle',seed:614923});fixture.enemies=fixture.enemies.filter(e=>e.faction==='cedar');
    Object.assign(fixture.enemies[0],{x:9,y:0,hp:50,ap:0});E.startKnowledge(fixture);
    await install(fixture);await advance();const actual=await state();assert.equal(actual.enemies[0].hp,55);
    assert.equal((await known()).enemies[0].hp,50);assert.equal((await known()).enemies[0].ap,0);
    assert.equal(actual.knowledge.reports.some(r=>r.patches.some(p=>p.path[0]==='enemies')),false);
    await reload();assert.equal((await known()).enemies[0].hp,50);
    await openPanel(page,'household');await action('reportsDialog');assert.ok(!(await page.locator('#dialog-content').innerText()).includes('Cedar vanguard'));
  });
}finally{await browser.close();}
await writeFile('/tmp/banner-review-browser-results.json',JSON.stringify({results,errors},null,2));
if(results.some(r=>!r.passed)||errors.length)process.exitCode=1;
