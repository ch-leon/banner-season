// Places a phone player got stuck in the first full playtest. Each one must
// offer the next step on the map itself.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
await context.addInitScript(()=>{if(!localStorage.getItem('banner-season-ui-v1'))localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'2d',moments:'off',battles:'off',reducedMotion:true}))});
const page=await context.newPage(),errors=[],failures=[];
page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
async function test(name,fn){try{await fn();console.log(`PASS ${name}`);}catch(e){failures.push(name);console.error(`FAIL ${name}: ${e.message}`);await page.screenshot({path:`/tmp/banner-dead-end-${failures.length}.png`});}}
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const idle=()=>page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy);
/** Plays on from the current save after an edit to it. */
async function edit(change){
  const s=await state();change(s);
  await page.evaluate(raw=>localStorage.setItem('banner-season-dynasties-v2',raw),JSON.stringify(s));
  await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#menu-continue').tap();await idle();
}
await page.goto(BASE);await page.waitForFunction(()=>window.__bannerCampaign);await page.locator('#restart').tap();await idle();
// Delayed knowledge is off in core games, so a save can drop it and start clean.
const place=(s,at)=>{delete s.knowledge;delete s.characterKnowledge;Object.assign(s.armies[0],{x:at.x,y:at.y,ap:8});s.explored=s.map.map(t=>`${t.x},${t.y}`);};

await test('a banner standing on a landmark can visit it from its own sheet',async()=>{
  const poi=(await state()).pois.find(p=>p.type==='shrine');
  await edit(s=>place(s,poi));
  await page.locator('#open-army').tap();
  await page.locator('#army-tools [data-action="visit"]').tap();await idle();
  assert.equal((await state()).pois.find(p=>p.id===poi.id).done,true);
});
await test('a banner inside a town can enter it from its own sheet',async()=>{
  await edit(s=>place(s,s.cities.find(c=>c.id==='willow-home')));
  await page.locator('#open-army').tap();
  await page.locator('#army-tools [data-action="openTown"]').tap();
  assert.equal(await page.locator('#town-screen').evaluate(e=>e.open),true);
  await page.locator('[data-town="close"]').tap();
});
await test('a blocked order says why when it is tapped',async()=>{
  if(await page.locator('#campaign-dock').getAttribute('data-sheet')!=='army')await page.locator('#open-army').tap();
  const rest=page.locator('#army-tools [data-action="reinforce"]');assert.equal(await rest.isDisabled(),true);
  const box=await rest.boundingBox();await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  assert.match(await page.locator('#status').innerText(),/already at full strength/);
});
const openRecruit=async()=>{await page.locator('[data-shell-panel="household"]').tap();await page.locator('.family-actions [data-action="recruitDialog"]').tap();};
await test('a second banner can be raised while the ruler stands in the town',async()=>{
  await edit(s=>{s.gold=60;});
  await openRecruit();
  const raise=page.locator('[data-action="recruitSelected"]');
  assert.match(await raise.innerText(),/40/);assert.equal(await page.locator('#recruit-reason').isVisible(),false);
  await raise.tap();await idle();
  const s=await state();assert.equal(s.armies.length,2);assert.equal(s.gold,20);
});
await test('raising a banner away from every town explains what to do',async()=>{
  await edit(s=>{place(s,s.pois.find(p=>p.type!=='ruin'&&s.cities.every(c=>c.owner!=='you'||Math.max(Math.abs(c.x-p.x),Math.abs(c.y-p.y))>1)));s.gold=60;s.people.find(p=>p.id==='aki').age=18;});
  await openRecruit();
  assert.equal(await page.locator('[data-action="recruitSelected"]').isDisabled(),true);
  assert.match(await page.locator('#recruit-reason').innerText(),/Bring Hana’s banner/);
  await page.locator('[data-close]').tap();
});
await test('the end of a campaign leads straight into the next one',async()=>{
  await edit(s=>{delete s.knowledge;s.campaign.ended=true;s.campaign.defeated=true;s.campaign.reason='House Cedar holds the valley.';});
  await page.locator('#game-dialog [data-action="quickStart"]').tap();await idle();
  const s=await state();assert.equal(s.year,1);assert.equal(s.campaign.ended,false);assert.equal(s.settings.guided,true);
});
assert.deepEqual(errors,[]);
await browser.close();
if(failures.length){console.error(`${failures.length} dead end checks failed`);process.exit(1);}
