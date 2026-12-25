// The one-tap opening as a player meets it: a phone, the 3D map and no setup.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
await context.addInitScript(()=>{if(!localStorage.getItem('banner-season-ui-v1'))localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'3d',moments:'off',reducedMotion:true}))});
const page=await context.newPage(),errors=[],failures=[];
page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
async function test(name,fn){try{await fn();console.log(`PASS ${name}`);}catch(e){failures.push(name);console.error(`FAIL ${name}: ${e.message}`);await page.screenshot({path:`/tmp/banner-opening-fail-${failures.length}.png`});}}
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const ready=()=>page.waitForFunction(()=>{const d=window.__bannerCampaign?.getDiagnostics();return d&&!d.busy&&d.view.scene?.ready});
const sheet=()=>page.locator('#campaign-dock').getAttribute('data-sheet');
const anyDialog=()=>page.locator('dialog[open]').count();
await page.goto(BASE);await page.waitForFunction(()=>window.__bannerCampaign);

await test('Play is the first choice and lands on the map without forms or cards',async()=>{
  assert.equal(await page.locator('#menu-continue').isVisible(),false);
  assert.match(await page.locator('#restart').innerText(),/^Play/);
  await page.locator('#restart').tap();await ready();
  assert.equal(await anyDialog(),0);
  const s=await state();assert.equal(s.settings.guided,true);assert.ok(s.heir);assert.equal(s.year,1);
});
await test('the map fills most of a phone and every control can be tapped and read',async()=>{
  const m=await page.evaluate(()=>{
    const visible=e=>e.checkVisibility()&&e.getClientRects().length;
    const shell=document.querySelector('.game-shell');
    return {board:document.querySelector('.campaign-board').getBoundingClientRect().height/innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,
      small:[...shell.querySelectorAll('button')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.height<44||r.width<44}).map(e=>e.id||e.innerText),
      tiny:[...shell.querySelectorAll('*')].filter(e=>visible(e)&&!e.closest('svg')&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className||e.tagName)};
  });
  assert.ok(m.board>.8,`board is ${m.board}`);assert.ok(m.overflow<=0);assert.deepEqual(m.small,[]);assert.deepEqual(m.tiny,[]);
});
await test('Show me, march and attack capture the first village',async()=>{
  assert.match(await page.locator('#objective').innerText(),/Take Mossfield/);
  await page.locator('[data-action="showGoal"]').tap();assert.equal(await sheet(),'tile');
  for(let i=0;i<4&&(await state()).cities.find(c=>c.id==='mossfield').owner!=='you';i++){
    assert.match(await page.locator('#route-info').innerText(),/(March to|Attack) Mossfield/);
    await page.locator('#confirm-route').tap();await ready();
  }
  const s=await state();assert.equal(s.cities.find(c=>c.id==='mossfield').owner,'you');assert.equal(s.year,1);
  assert.match(await page.locator('#objective').innerText(),/Build a Market Hall/);
});
await test('the second goal opens the town that needs it',async()=>{
  await page.locator('[data-action="showGoal"]').tap();
  await page.locator('#context-actions [data-action="openTown"]').tap();
  await page.locator('#town-screen [data-kind="market"]').tap();
  await page.locator('#town-screen .is-free:has(b.is-best)').first().focus();await page.keyboard.press('Enter');
  await page.locator('[data-town="build"]').tap();await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy);
  await page.locator('[data-town="close"]').tap();
  assert.match(await page.locator('#objective').innerText(),/landmark|Visit/);
});
await test('one sheet at a time: tile, orders, then the resting banner',async()=>{
  assert.equal(await sheet(),'tile');await page.locator('#close-sheet').tap();assert.equal(await sheet(),'idle');
  assert.equal(await page.locator('[data-action="scout"]').isVisible(),false);
  await page.locator('#open-army').tap();assert.equal(await sheet(),'army');assert.ok(await page.locator('[data-action="scout"]').isVisible());
  await page.locator('#open-army').tap();assert.equal(await sheet(),'idle');
});
await test('More holds the quieter panels and closes itself',async()=>{
  await page.locator('#nav-more').tap();assert.ok(await page.locator('#more-menu').isVisible());
  await page.locator('#more-menu [data-shell-panel="journal"]').tap();
  assert.ok(await page.locator('#panel-journal').isVisible());await page.locator('#close-management').tap();
  assert.equal(await page.locator('#more-menu').isVisible(),false);
});
for(const [title,name] of [['Family','household'],['Towns','realm']])await test(`${title} fits in two phone screens and keeps its quieter parts folded`,async()=>{
  await page.locator(`.game-nav [data-shell-panel="${name}"]`).tap();
  const m=await page.evaluate(id=>{const panel=document.querySelector(`#panel-${id}`),scroll=panel.closest('.management-scroll');
    return {screens:scroll.scrollHeight/scroll.clientHeight,open:panel.querySelectorAll('.fold[open]').length,small:[...panel.querySelectorAll('button,summary')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().height<44).map(e=>e.innerText)};},name);
  assert.ok(m.screens<=2,`${m.screens} screens`);assert.equal(m.open,0);assert.deepEqual(m.small,[]);
  await page.locator(`#panel-${name} .fold summary`).first().tap();
  assert.equal(await page.locator(`#panel-${name} .fold[open]`).count(),1);
  await page.locator('#close-management').tap();
});
await test('a saved campaign resumes and a new game asks first',async()=>{
  const played=await state();await page.reload();await page.waitForFunction(()=>window.__bannerCampaign);
  const before=await state();assert.equal(before.settings.seed,played.settings.seed);assert.deepEqual(before.cities,played.cities);
  await page.locator('#restart').tap();assert.match(await page.locator('#dialog-content').innerText(),/will be replaced/);
  assert.deepEqual(await state(),before);
  await page.locator('[data-action="quickStart"]').tap();await ready();
  const after=await state();assert.equal(after.year,1);assert.notEqual(after.settings.seed,before.settings.seed);
});
await test('no uncaught browser errors',async()=>assert.deepEqual(errors,[]));
await browser.close();if(failures.length)process.exit(1);
