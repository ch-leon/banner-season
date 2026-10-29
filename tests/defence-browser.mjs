import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,openPanel,revealAction} from './campaign-navigation.mjs';

// Declared fixtures isolate geography, ownership and remote battle conditions.
// Main-path recruitment, appointment, waiting and paid requests use visible UI.
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',KEY='banner-season-dynasties-v2';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
await seedRegressionPreferences(context);
const page=await context.newPage(),errors=[],consoleErrors=[],results=[];
page.setDefaultTimeout(12000);
page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR '+e.message);});
page.on('console',m=>{if(m.type()==='error'){consoleErrors.push(m.text());console.log('CONSOLE ERROR '+m.text());}});
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const known=()=>page.evaluate(()=>window.__bannerCampaign.getKnowledge());
const idle=()=>page.waitForFunction(()=>window.__bannerCampaign&&!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
async function action(name,id,arg){
  const selector=`[data-action="${name}"]${id?`[data-id="${id}"]`:''}${arg?`[data-arg="${arg}"]`:''}`;
  await revealAction(page,name,selector);
  let target=page.locator(selector).filter({visible:true});
  for(const dialog of ['#game-dialog','#management-dialog','#main-menu']){
    const local=page.locator(`${dialog}[open] ${selector}`).filter({visible:true});
    if(await local.count()){target=local;break;}
  }
  await target.first().click();await idle();
}
async function install(s){await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:KEY,s});await page.reload();await resumeCampaign(page);await idle();}
async function makeFixture(mode='base'){
  return page.evaluate(async mode=>{
    const E=await import('./engine.mjs'),K=await import('./knowledge.mjs');
    const s=E.fresh({fog:false,difficulty:'gentle',mortality:'ruthless',actions:12,lifespan:84});
    s.enemies=[];for(const t of s.map)t.terrain='plain';
    s.cities.find(c=>c.id==='mossfield').owner='you';
    if(mode==='base')return s;
    if(!E.recruitArmy(s,'ren','willow-home'))throw new Error('Fixture recruitment failed');
    const army=s.armies.find(a=>a.leaderId==='ren');army.x=7;army.y=7;
    const town=s.cities.find(c=>c.id==='mossfield');town.x=8;town.y=8;town.guard=0;
    if(!E.issueDefence(s,'ren',town.id,{priority:'town',risk:'cautious',budget:10}))throw new Error('Fixture appointment failed');
    E.selectArmy(s,army.id);
    if(mode==='account')K.observe(s,()=>{army.x=7;army.y=6;army.hp=37;},{source:'ren',location:army,remote:true});
    if(mode==='fatal'){
      // A remote reposition and wound are setup; death and capture use real NPC combat.
      K.observe(s,()=>{army.x=8;army.y=7;army.hp=1;army.retreatAt=0;},{source:'ren',location:army,remote:true});
      K.observe(s,()=>{s.enemies=[{id:'remote-raiders',name:'Unseen raiders',faction:'bandits',x:9,y:7,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];},{source:'ren',location:army,remote:true});
      E.npc(s);E.npc(s);E.npc(s);
      if(E.person(s,'ren').role!=='Deceased')throw new Error('Remote fatal combat fixture did not kill Ren');
      if(town.owner==='you')throw new Error('Remote NPC fixture did not capture town');
    }
    return s;
  },mode);
}
async function bounded(){
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false,'document exceeds mobile viewport');
  assert.equal(await page.locator('#game-dialog').evaluate(e=>!e.open||e.getBoundingClientRect().left>=0&&e.getBoundingClientRect().right<=innerWidth+1),true,'dialog exceeds viewport');
}
async function check(name,fn){
  try{await fn();results.push({name,passed:true});console.log('PASS '+name);}
  catch(e){results.push({name,passed:false,error:e.stack});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-defence-fail-${results.length}.png`}).catch(()=>{});}
  await writeFile('/tmp/banner-defence-browser-results.json',JSON.stringify({results,errors,consoleErrors},null,2));
}
let played;
try{
  await page.goto(BASE,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__bannerCampaign);
  await check('visible recruitment and appointment reserve real funds without advancing any banner',async()=>{
    await install(await makeFixture());await openPanel(page,'household');await action('recruitDialog');
    await page.locator('#recruit-person').selectOption('ren');await page.locator('#recruit-city').selectOption('willow-home');await action('recruitSelected');
    const recruited=await state();assert.equal(recruited.gold,35);assert.equal(recruited.court,2);
    await openPanel(page,'household');await action('appointmentDialog','ren');
    await page.locator('#defence-town').selectOption('mossfield');await page.locator('#defence-priority').selectOption('people');await page.locator('#defence-risk').selectOption('balanced');
    await page.locator('#defence-budget').fill('301');assert.equal(await page.locator('[data-action="submitDefence"]').isEnabled(),false);
    await page.locator('#defence-budget').fill('20');assert.match(await page.locator('#defence-price').innerText(),/Reserve 20 gold.*Total now: 20 gold/);
    await action('submitDefence','ren');const after=await state();assert.equal(after.gold,15);assert.equal(after.court,1);assert.equal(after.year,1);
    assert.deepEqual(after.armies.map(a=>({id:a.id,x:a.x,y:a.y,ap:a.ap})),recruited.armies.map(a=>({id:a.id,x:a.x,y:a.y,ap:a.ap})));
    assert.equal(after.appointments.items[0].budget,20);assert.equal(after.appointments.orders[0].status,'pending');
    await page.screenshot({path:'/tmp/banner-defence-appointment-desktop.png'});played=after;
  });
  await check('reopening views is inert and Wait moves a defender without manual selection or movement',async()=>{
    assert.ok(played);await install(played);const before=await state();
    for(let i=0;i<3;i++){await openPanel(page,'household');await action('appointmentDialog','ren');await action('reportsDialog');await closeCampaignDialogs(page);}
    const inspected=await state();assert.deepEqual(inspected.armies,before.armies);assert.deepEqual(inspected.appointments,before.appointments);assert.equal(inspected.gold,before.gold);assert.equal(inspected.knowledge.sequence,before.knowledge.sequence);assert.equal(inspected.rng,before.rng);
    const ren=before.armies.find(a=>a.leaderId==='ren'),ruler=before.armies.find(a=>a.leaderId==='hana');
    await action('waitSchedule');const rested=await state(),resting=rested.armies.find(a=>a.leaderId==='ren');
    assert.ok(resting.hp>ren.hp,'new commander sensibly recovers strength at home before travel');assert.equal(resting.restedYear,1);assert.equal(resting.ap,ren.ap-2);
    assert.equal(rested.armies.find(a=>a.leaderId==='hana').ap,ruler.ap-1);
    await action('waitSchedule');const after=await state(),moved=after.armies.find(a=>a.leaderId==='ren');
    assert.notDeepEqual({x:moved.x,y:moved.y},{x:ren.x,y:ren.y});assert.equal(moved.ap,ren.ap-3);assert.equal(after.armies.find(a=>a.leaderId==='hana').ap,ruler.ap-2);
    assert.equal(after.selectedArmy,before.selectedArmy);assert.equal(await page.locator('[data-action="scout"]').isEnabled(),false);assert.equal(await page.locator('#confirm-route').isEnabled(),false);
    await action('armyDialog');assert.equal(await page.locator('[data-action="setTroops"]').first().isEnabled(),false);assert.equal(await page.locator('[data-action="retreatSelected"]').isEnabled(),false);
  });
  await check('remote pending directions survive reload with their dates and no extra actions',async()=>{
    await install(await makeFixture('pending'));await openPanel(page,'household');await action('appointmentDialog','ren');
    assert.match(await page.locator('#dialog-content').innerText(),/direction sent in year 1.*year 2/s);
    const before=await state();await page.reload();await resumeCampaign(page);await idle();await openPanel(page,'household');await action('appointmentDialog','ren');
    const after=await state();assert.deepEqual(after.appointments,before.appointments);assert.deepEqual(after.armies,before.armies);assert.equal(after.gold,before.gold);
    assert.match(await page.locator('#dialog-content').innerText(),/arrival has not yet been confirmed/i);
  });
  await check('ordinary account costs five gold and remains delayed after a shared step',async()=>{
    await install(await makeFixture('account'));const before=await state(),prior=await known(),id=before.appointments.items[0].id;
    await openPanel(page,'household');await action('appointmentDialog','ren');await action('requestAccount',id);
    const paid=await state();assert.equal(paid.gold,before.gold-5);assert.deepEqual((await known()).armies,prior.armies);assert.equal(paid.knowledge.requests.length,1);
    await closeCampaignDialogs(page);await action('waitSchedule');const stepped=await state();
    assert.equal(stepped.knowledge.requests.length,0);assert.ok(stepped.knowledge.reports.some(r=>!r.received&&r.arrivalYear===2));
    assert.equal((await known()).armies.find(a=>a.leaderId==='ren').hp,70);await openPanel(page,'household');await action('reportsDialog');assert.equal(await page.locator('[data-received-report]').count(),0);
    await closeCampaignDialogs(page);await page.locator('#end-year').click();await idle();assert.equal((await state()).year,2);
    await openPanel(page,'household');await action('reportsDialog');
    assert.ok(await page.locator('[data-received-report]').count()>0);assert.match(await page.locator('#dialog-content').innerText(),/37 strength.*Event year 1.*dispatched year 1.*arrived year 2/s);
  });
  await check('urgent account costs ten gold, reveals nothing on click, and delivers on the next step',async()=>{
    await install(await makeFixture('account'));const before=await state(),prior=await known(),id=before.appointments.items[0].id;
    await openPanel(page,'household');await action('appointmentDialog','ren');await action('requestAccount',id,'urgent');
    assert.equal((await state()).gold,before.gold-10);assert.deepEqual((await known()).armies,prior.armies);
    await action('reportsDialog');assert.equal(await page.locator('[data-received-report]').count(),0);
    await closeCampaignDialogs(page);await action('waitSchedule');assert.equal((await known()).armies.find(a=>a.leaderId==='ren').hp,37);
    await openPanel(page,'household');await action('reportsDialog');assert.equal(await page.locator('[data-received-report]').count(),1);
    assert.match(await page.locator('[data-received-report]').innerText(),/Ren.*37 strength.*Event year 1.*dispatched year 1.*arrived year 1/s);
  });
  await check('unreceived remote death, strength, location and town loss stay hidden across all reader surfaces',async()=>{
    await install(await makeFixture('fatal'));const actual=await state(),projection=await known(),id=projection.armies.find(a=>a.leaderId==='ren').id;
    assert.equal(actual.people.find(p=>p.id==='ren').role,'Deceased');assert.equal(projection.people.find(p=>p.id==='ren').role,'Commander');
    assert.equal(projection.armies.find(a=>a.id===id).hp,70);assert.equal(projection.cities.find(c=>c.id==='mossfield').owner,'you');
    const marker=page.locator(`#map [data-army="${id}"]`);assert.match(await marker.getAttribute('aria-label'),/strength 70/);assert.equal(await marker.getAttribute('data-x'),'7');assert.equal(await marker.getAttribute('data-y'),'7');
    assert.doesNotMatch(await page.locator('#status').innerText(),/dies|killed|captures Mossfield/i);
    await page.screenshot({path:'/tmp/banner-defence-hidden-map-desktop.png'});
    await openPanel(page,'household');const renCard=page.locator('.person-card').filter({has:page.locator('h3',{hasText:'Ren'})});assert.match(await renCard.innerText(),/Commander/);assert.doesNotMatch(await renCard.innerText(),/Deceased|Remembered/);
    await action('personDialog','ren');assert.match(await page.locator('#dialog-content').innerText(),/Last reported Year 1/);assert.doesNotMatch(await page.locator('#dialog-content').innerText(),/Died in Year|death is permanent|Unseen raiders/);
    await closeCampaignDialogs(page);await action('armyDialog');assert.equal(await page.locator('#dialog-content .stat strong').first().innerText(),'70');
    await openPanel(page,'realm');await action('cityDialog','mossfield');assert.match(await page.locator('#dialog-content .badge').first().innerText(),/You/);assert.doesNotMatch(await page.locator('#dialog-content').innerText(),/Captured by Unseen raiders/);
    await openPanel(page,'chronicle');assert.doesNotMatch(await page.locator('#panel-chronicle').innerText(),/Unseen raiders|Ren.*(?:dies|killed)|captures Mossfield/i);
    await action('summaryDialog');assert.doesNotMatch(await page.locator('#dialog-content').innerText(),/Unseen raiders|Ren.*(?:dies|killed)|captures Mossfield/i);
    await openPanel(page,'household');await action('reportsDialog');assert.equal(await page.locator('[data-received-report]').count(),0);
    await page.screenshot({path:'/tmp/banner-defence-hidden-report-desktop.png'});
  });
  await check('appointment, reports and map stay bounded at 390 by 844',async()=>{
    await page.setViewportSize({width:390,height:844});await install(await makeFixture('pending'));
    await bounded();await page.screenshot({path:'/tmp/banner-defence-map-mobile.png'});
    await openPanel(page,'household');await action('appointmentDialog','ren');await bounded();await page.screenshot({path:'/tmp/banner-defence-appointment-mobile.png'});
    await action('reportsDialog');await bounded();await page.screenshot({path:'/tmp/banner-defence-reports-mobile.png'});
  });
  await check('3D keeps the last reported banner and friendly town with no remote animation or death scene',async()=>{
    await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'3d',moments:'all',reducedMotion:false})));
    await install(await makeFixture('fatal'));
    await page.waitForFunction(()=>{const d=window.__bannerCampaign.getDiagnostics().view;return d.renderer==='3d'&&!d.loading&&d.scene?.ready&&d.scene.frames>3;},undefined,{timeout:20000});
    await page.locator('#focus-army').click();await page.locator('#zoom-in').click();
    const projection=await known(),actual=await state(),id=projection.armies.find(a=>a.leaderId==='ren').id,army=projection.armies.find(a=>a.id===id);
    assert.equal(actual.people.find(p=>p.id==='ren').role,'Deceased');assert.equal(actual.cities.find(c=>c.id==='mossfield').owner,'bandits');
    await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().view.scene.labelDetails.some(c=>c.id==='mossfield'));
    const diagnostics=await page.evaluate(()=>window.__bannerCampaign.getDiagnostics()),scene=diagnostics.view.scene;
    assert.ok(scene.visibleArmyIds.includes(id));assert.ok(scene.visibleCityIds.includes('mossfield'));assert.equal(scene.visibleEnemyIds.includes('remote-raiders'),false);
    assert.equal(scene.entityPositions[id].x,army.x-(projection.mapSize-1)/2);assert.equal(scene.entityPositions[id].z,army.y-(projection.mapSize-1)/2);
    assert.equal(scene.labelDetails.find(c=>c.id==='mossfield').owner,'you');assert.equal(scene.activeMoves,0);assert.equal(diagnostics.moments.open,false);
    assert.equal(await page.locator('#campaign-scene-host canvas').isVisible(),true);
    assert.match(await page.locator('.realm-map-label[data-location-id="mossfield"]').innerText(),/Mossfield|Willow|Your/);
    await page.evaluate(id=>{
      window.__defenceProjectionFrames=[];window.__defenceProjectionRecording=true;
      const frame=()=>{if(!window.__defenceProjectionRecording)return;const d=window.__bannerCampaign.getDiagnostics();window.__defenceProjectionFrames.push({moves:d.view.scene?.activeMoves,position:d.view.scene?.entityPositions[id],moment:d.moments.open,kind:d.moments.kind});requestAnimationFrame(frame);};frame();
    },id);
    await action('waitSchedule');await page.waitForTimeout(180);
    const frames=await page.evaluate(()=>{window.__defenceProjectionRecording=false;return window.__defenceProjectionFrames;});
    assert.ok(frames.length>1);assert.ok(frames.every(f=>f.moves===0&&!f.moment&&f.kind===null),'unreceived remote action must produce neither motion nor event scenes');
    assert.ok(frames.every(f=>f.position?.x===scene.entityPositions[id].x&&f.position?.z===scene.entityPositions[id].z));
    const after=await page.evaluate(()=>window.__bannerCampaign.getDiagnostics().view.scene);assert.ok(after.visibleArmyIds.includes(id));assert.equal(after.labelDetails.find(c=>c.id==='mossfield')?.owner,'you');
    await page.screenshot({path:'/tmp/banner-defence-hidden-3d-desktop.png'});
  });
  await check('reported commander links and received notice acknowledgement preserve the real save',async()=>{
    await page.evaluate(()=>localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'2d',moments:'off',reducedMotion:true})));
    const fixture=await makeFixture('fatal');
    fixture.notices.push({id:'known-ren-notice',year:1,kind:'appointment',title:'Inspect Ren’s responsibility',detail:'A previously received appointment record.',priority:2,read:false,target:{type:'person',id:'ren'}});
    await install(fixture);await closeCampaignDialogs(page);await page.locator('#commander').click();
    assert.match(await page.locator('#dialog-title').innerText(),/Ren/);assert.doesNotMatch(await page.locator('#dialog-content').innerText(),/Deceased|Death is permanent/);
    await closeCampaignDialogs(page);await page.locator('[data-action="focusNotice"][data-id="known-ren-notice"]').click();
    assert.match(await page.locator('#dialog-title').innerText(),/Ren/);assert.equal((await state()).notices.find(n=>n.id==='known-ren-notice').read,true);
    const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
    assert.ok(stored.knowledge.state);assert.equal(stored.people.find(p=>p.id==='ren').role,'Deceased');
    await page.reload();await resumeCampaign(page);await idle();assert.equal((await state()).notices.find(n=>n.id==='known-ren-notice').read,true);
    assert.equal((await known()).people.find(p=>p.id==='ren').role,'Commander');
  });
  await check('actual file imports reject a dead governor and an impossible living death date without replacing the campaign',async()=>{
    await page.evaluate(()=>localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'2d',moments:'off',reducedMotion:true})));
    await install(await makeFixture('pending'));const before=await state(),prior=await known();
    for(const kind of ['dead-governor','living-death-date']){
      const invalid=structuredClone(before);
      if(kind==='dead-governor'){
        const p=invalid.people.find(p=>p.id==='yui');p.role='Deceased';p.diedYear=invalid.year;p.deathCause='battle';invalid.cities.find(c=>c.id==='willow-home').governorId=p.id;
      }else invalid.people.find(p=>p.id==='aki').diedYear=invalid.year;
      await page.locator('#import-file').setInputFiles({name:`${kind}.json`,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});
      await page.locator('#dialog-title').filter({hasText:'Could not import that save'}).waitFor({state:'visible'});
      assert.match(await page.locator('#dialog-content').innerText(),/invalid|death|governor|settlement/i);assert.match(await page.locator('#dialog-content').innerText(),/current campaign has not been changed/i);
      assert.equal(await page.locator('#confirm-import').count(),0);assert.deepEqual(await state(),before);assert.deepEqual(await known(),prior);
      assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY),before);
      if(kind==='living-death-date')await page.screenshot({path:'/tmp/banner-defence-corrupt-import-desktop.png'});
      await action('closeDialog');
    }
  });
}finally{
  await writeFile('/tmp/banner-defence-browser-results.json',JSON.stringify({results,errors,consoleErrors},null,2));await browser.close();
}
assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors.filter(x=>!/favicon\.ico.*404/.test(x)),[]);assert.equal(results.filter(r=>!r.passed).length,0);
