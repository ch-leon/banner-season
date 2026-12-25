// Missions and dungeons at phone size: found on the map, played, saved and reloaded.
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const url=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',KEY='banner-season-dynasties-v2';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:390,height:664},hasTouch:true,isMobile:true});
await context.addInitScript(()=>localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'3d',moments:'off',reducedMotion:true})));
const page=await context.newPage(),errors=[],report={checks:[]};
page.setDefaultTimeout(30000);page.on('pageerror',e=>errors.push(e.message));
const check=name=>{report.checks.push(name);console.log('ok',name);};
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const diagnostics=()=>page.evaluate(()=>window.__bannerCampaign.getDiagnostics());
const shot=name=>page.screenshot({path:`/tmp/banner-adventures-${name}.png`});

/** Saves a guided game in year 5 with the ruler beside a ruin, then opens it. */
async function start(change=''){
  await page.goto(url);
  await page.evaluate(async({KEY,change})=>{
    const E=await import('./engine.mjs');
    const s=E.fresh({rules:'core',autoHeir:true,graceYears:3,freshMap:true,ambition:'unify',fog:true,guided:true,seed:4242});
    const settle=()=>{while(s.event)if(!s.event.choices.some(c=>E.resolveEvent(s,c.id)))throw new Error('No open choice');};
    s.cities.find(c=>c.id==='mossfield').owner='you';
    while(s.year<5){settle();s.enemies=[];if(!E.endYear(s))throw new Error(s.last);}
    settle();s.enemies=[];
    const poi=s.pois.find(p=>p.type==='ruin'),a=s.armies[0],free=t=>!['water','mountain'].includes(t.terrain)&&!s.cities.some(c=>c.x===t.x&&c.y===t.y);
    const t=s.map.find(t=>E.distance(t,poi)===1&&free(t));Object.assign(a,{x:t.x,y:t.y,hp:100,ap:8});
    const spot=s.map.find(m=>E.distance(m,a)===1&&free(m)&&(m.x!==poi.x||m.y!==poi.y));
    s.missions.open=[{id:'mission-90',kind:'den',x:spot.x,y:spot.y,until:s.year+2,hp:40,troop:'bow'}];
    s.explored=[...new Set([...s.explored,...s.map.filter(m=>E.distance(m,poi)<4).map(m=>`${m.x},${m.y}`)])];
    if(change)new Function('s',change)(s);
    localStorage.setItem(KEY,JSON.stringify(s));
  },{KEY,change});
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);
  await page.locator('#menu-continue').tap();
  await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().view.scene?.ready);
}
/** Opens a tile's sheet the way the journal does. */
const show=p=>press('showPlace',`${p.x},${p.y}`);
async function press(action,id){
  await page.evaluate(({action,id})=>{const b=document.createElement('button');Object.assign(b.dataset,{action,id});document.body.append(b);b.click();b.remove();},{action,id});
}
async function skipBattle(){
  await page.waitForFunction(()=>{const d=window.__bannerCampaign.getDiagnostics();return d.battle.open||!d.busy&&!d.dungeon.working;});
  if((await diagnostics()).battle.open){
    if(await page.locator('[data-battle=skip]').isVisible())await page.locator('[data-battle=skip]').tap();
    await page.locator('[data-battle=continue]').tap();
  }
  await page.waitForFunction(()=>{const d=window.__bannerCampaign.getDiagnostics();return !d.battle.open&&!d.busy&&!d.dungeon.working;});
}
async function comfortable(selector){
  for(const button of await page.locator(`${selector} button:visible`).all()){
    const box=await button.boundingBox();
    assert.ok(box.height>=43.5&&box.x>=0&&box.x+box.width<=390.5&&box.y+box.height<=664.5,`${await button.textContent()} ${JSON.stringify(box)}`);
  }
}

try{
  await start();
  let s=await state();const mission=s.missions.open[0],ruin=s.pois.find(p=>p.type==='ruin');
  await show(mission);
  await page.locator('[data-action=doMission]').waitFor();await shot('mission');
  assert.match(await page.locator('#campaign-dock').innerText(),/lose \d+ strength/);
  await page.locator('[data-action=doMission]').tap();await skipBattle();
  const after=await state();assert.equal(after.missions.open.some(m=>m.id===mission.id),false);assert.ok(after.gold>s.gold);
  check('a mission is found on the map, fought and paid');

  await start();await press('planExpedition',ruin.id);
  await page.locator('[data-action=enterDungeon]').first().waitFor();
  assert.equal(await page.locator('.party-picker').count(),0,'The old expedition must not open in a core game');
  await page.locator('[data-action=enterDungeon]').first().waitFor();await shot('ruin');
  await page.locator('[data-action=enterDungeon]').first().tap();
  await page.waitForFunction(()=>window.__bannerCampaign.getDiagnostics().dungeon.scene);
  await comfortable('#dungeon-screen');await shot('doors');
  assert.equal(await page.evaluate(()=>{const e=document.querySelector('#dungeon-screen');return e.scrollWidth<=innerWidth&&[...e.querySelectorAll('*')].every(n=>!n.textContent.trim()||n.closest('.sr-only')||parseFloat(getComputedStyle(n).fontSize)>=12);}),true);
  check('the dungeon fits a phone, with large buttons and readable text');

  await page.locator('[data-door]').first().tap();await skipBattle();
  s=await state();assert.ok(!s.expedition||s.expedition.depth===1);
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#menu-continue').tap();
  s=await state();assert.equal(s.expedition.depth,1);
  await page.locator('#end-year').tap();
  await page.locator('#dungeon-screen[open] [data-dungeon=leave]').tap();
  await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().dungeon.open);
  s=await state();assert.equal(s.expedition,null);assert.equal(s.pois.find(p=>p.id===ruin.id).done,true);
  await show(ruin);assert.match(await page.locator('#campaign-dock').innerText(),/opens again in year/);
  check('a visit survives a reload, and leaving closes the ruin');

  await start("s.armies[0].hp=100;s.armies[0].ap=3;s.expedition={poiId:s.pois.find(p=>p.type==='ruin').id,armyId:s.armies[0].id,party:[s.armies[0].leaderId],depth:5,loot:50,risk:0,findings:[],dungeon:{seed:9,tier:1,treasure:true}};");
  await page.locator('#end-year').tap();
  assert.equal(await page.locator('[data-treasure]').count(),2);await comfortable('#dungeon-screen');await shot('treasure');
  await page.locator('[data-treasure]').first().tap();await page.locator('[data-dungeon=close]').tap();
  s=await state();assert.equal(s.relics.length,1);assert.equal(s.expedition,null);
  check('the guardian offers two treasures and the relic is kept');

  await start("delete s.missions;delete s.relics;for(const p of s.pois)delete p.dungeon;");
  s=await state();assert.ok(s.missions.next>s.year);assert.ok(s.pois.find(p=>p.type==='ruin').dungeon);
  await show(ruin);await page.locator('[data-action=enterDungeon]').first().waitFor();
  check('a save from before dungeons opens and can go down');
  assert.deepEqual(errors,[]);report.passed=true;
}catch(error){report.passed=false;report.error=String(error?.stack||error);await shot('failure').catch(()=>{});throw error;}
finally{report.errors=errors;await writeFile('/tmp/banner-adventures.json',JSON.stringify(report,null,2));await browser.close();}
