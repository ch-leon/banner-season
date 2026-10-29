import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {seedRegressionPreferences,resumeCampaign,closeCampaignDialogs,newCampaign,openPanel,revealAction} from './campaign-navigation.mjs';

const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',KEY='banner-season-dynasties-v2';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
await seedRegressionPreferences(context);
const page=await context.newPage(),errors=[],results=[];page.setDefaultTimeout(10000);
page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
async function idle(){await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);}
async function action(name,id){const selector=`[data-action="${name}"]${id?`[data-id="${id}"]`:''}`;await revealAction(page,name,selector);await page.locator(selector).filter({visible:true}).first().click();await idle();}
async function fixture({heir=false,mortality='ruthless',wound=0,older=false}={}){
  const s=await page.evaluate(async options=>{
    const E=await import('./engine.mjs'),s=E.fresh({fog:false,mortality:options.mortality});
    const a=s.armies[0];a.x=2;a.y=8;a.hp=1;a.retreatAt=0;
    for(const t of s.map)if((t.x===2||t.x===3)&&t.y===8)t.terrain='plain';
    s.enemies=[{id:'fatal-raiders',faction:'bandits',name:'Fatal raiders',x:3,y:8,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];
    if(options.heir)E.chooseHeir(s,'ren');
    E.person(s,'hana').injury=options.wound;
    if(options.older)delete s.settings.mortality;
    return s;
  },{heir,mortality,wound,older});
  await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:KEY,s});await page.reload();await resumeCampaign(page);await idle();return s;
}
async function attack(){await closeCampaignDialogs(page);await page.locator('#map [data-x="3"][data-y="8"]').first().press('Enter');assert.match(await page.locator('#route-info').innerText(),/death risk.*100%/i);await page.locator('#confirm-route').click();await idle();}
async function bounded(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1),false);}
async function check(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name);}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-mortality-fail-${results.length}.png`});}}
await page.goto(BASE,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__bannerCampaign);

await check('new campaign explains lethal rules and begins with an actionable succession warning',async()=>{
  await newCampaign(page);assert.match(await page.locator('#mortality-rules').innerText(),/defeated commanders die/i);
  await action('startCampaign');await action('skipCards');assert.equal((await state()).settings.mortality,'ruthless');
  assert.match(await page.locator('#succession-alert').innerText(),/death ends/i);
  await openPanel(page,'household');assert.match(await page.locator('#succession-readiness').innerText(),/dynasty is at risk/i);
  await action('chooseHeir','ren');assert.match(await page.locator('#succession-readiness').innerText(),/succession prepared/i);
  await closeCampaignDialogs(page);assert.equal(await page.locator('#succession-alert').count(),0);await bounded();
});

await check('a real fatal attack without an heir shows permanent campaign loss and stays lost after reload',async()=>{
  await fixture();await attack();const s=await state();assert.equal(s.campaign.defeated,true);assert.equal(s.people.find(p=>p.id==='hana').deathCause,'battle');
  assert.match(await page.locator('#dialog-title').innerText(),/remembered/i);assert.equal(await page.locator('[data-action="continueCampaign"]').count(),0);
  await page.reload();await resumeCampaign(page);await idle();assert.equal((await state()).campaign.defeated,true);assert.equal(await page.locator('[data-action="continueCampaign"]').count(),0);
});

await check('an adult designated heir inherits through a real fatal attack, with a new warning and saved history',async()=>{
  await fixture({heir:true});await attack();const s=await state();assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(s.campaign.ended,false);
  assert.match(await page.locator('#succession-alert').innerText(),/no ready successor/i);
  await page.reload();await resumeCampaign(page);await idle();assert.equal((await state()).ruler,'ren');
  await openPanel(page,'household');await action('treeDialog');await action('personDialog','hana');assert.match(await page.locator('#dialog-content').innerText(),/death is permanent/i);
});

await check('extended household successor controls are exposed after inheritance',async()=>{
  await fixture({heir:true});await attack();await closeCampaignDialogs(page);
  // Advance Aki's declared fixture age; choose through the actual character UI.
  const s=await state();s.people.find(p=>p.id==='aki').age=18;
  await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:KEY,s});await page.reload();await resumeCampaign(page);await idle();
  await openPanel(page,'household');await action('treeDialog');await action('personDialog','aki');assert.equal(await page.locator('[data-action="chooseHeir"][data-id="aki"]').filter({visible:true}).isEnabled(),true);
  await action('chooseHeir','aki');assert.equal((await state()).heir,'aki');
});

await check('wound danger is visible and a real rest action removes serious-wound risk',async()=>{
  await fixture({wound:2});await openPanel(page,'household');await action('personDialog','hana');
  assert.match(await page.locator('[data-wound-risk="hana"]').innerText(),/20%/);
  await page.locator('[data-action="recover"][data-id="hana"][data-arg="rest"]').click();await idle();assert.match(await page.locator('[data-wound-risk="hana"]').innerText(),/0%/);
});

await check('deep ruin danger is presented before risking the party',async()=>{
  const s=await fixture({heir:true});const ruin=s.pois.find(p=>p.type==='ruin');s.armies[0].x=ruin.x;s.armies[0].y=ruin.y;s.armies[0].hp=100;
  s.expedition={poiId:ruin.id,armyId:s.armies[0].id,party:['hana'],depth:2,loot:40,risk:30,findings:[]};
  await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:KEY,s});await page.reload();await resumeCampaign(page);await idle();
  await openPanel(page,'journal');await action('expeditionDialog');assert.match(await page.locator('#expedition-death-risk').innerText(),/chance of a party member dying/);
});

await check('older saves preserve survival rules and new mortality controls fit a mobile viewport',async()=>{
  await fixture({older:true});assert.equal((await state()).settings.mortality,'legacy');assert.equal(await page.locator('#succession-alert').count(),0);
  await fixture({wound:2});await page.setViewportSize({width:390,height:844});await bounded();
  await page.screenshot({path:'/tmp/banner-mortality-map-mobile.png'});
  await openPanel(page,'household');await action('personDialog','hana');await bounded();await page.screenshot({path:'/tmp/banner-mortality-person-mobile.png'});
});

await browser.close();await writeFile('/tmp/banner-mortality-browser-results.json',JSON.stringify({results,errors},null,2));
assert.deepEqual(errors,[]);assert.equal(results.filter(r=>!r.passed).length,0);
