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
await test('a pin on the map points at the goal, clear of every panel',async()=>{
  const pin=await page.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),p=r('.map-goal'),hits=e=>{const b=r(e);return p.left<b.right&&p.right>b.left&&p.top<b.bottom&&p.bottom>b.top};
    return {goal:window.__bannerCampaign.getDiagnostics().view.scene.goal,shown:p.height>0,covered:['#objective','.board-camera','#campaign-dock'].filter(hits)};});
  const mossfield=(await state()).cities.find(c=>c.id==='mossfield');
  assert.deepEqual([pin.goal.x,pin.goal.y],[mossfield.x,mossfield.y]);assert.ok(pin.shown);assert.deepEqual(pin.covered,[]);
});
await test('Show me, march and attack capture the first village',async()=>{
  assert.match(await page.locator('#objective').innerText(),/Take Mossfield/);assert.equal(await page.locator('[data-action="cardOffer"]').count(),0);
  await page.locator('[data-action="showGoal"]').tap();assert.equal(await sheet(),'tile');
  for(let i=0;i<4&&(await state()).cities.find(c=>c.id==='mossfield').owner!=='you';i++){
    assert.match(await page.locator('#route-info').innerText(),/(March to|Attack) Mossfield/);
    if(/^Attack/.test(await page.locator('#route-info').innerText())){
      const forecast=await page.locator('.forecast').innerText();assert.match(forecast,/Result\s+(You take the town|They hold with \d+ strength left)/);assert.match(forecast,/Risk\s+\S/);
      assert.ok(forecast.split(/\s+/).length<=30,forecast);assert.equal(await page.locator('#route-info .fold[open]').count(),0);
      const leaves=/(\d+) stay to hold/.exec(forecast),lost=/lose (\d+)/.exec(forecast),before=(await state()).armies[0].hp;
      await page.locator('#confirm-route').tap();await ready();
      if(leaves)assert.equal((await state()).armies[0].hp,before-Number(leaves[1])-Number(lost?.[1]||0),'the forecast names everything the attack costs');
      continue;
    }
    await page.locator('#confirm-route').tap();await ready();
  }
  const s=await state();assert.equal(s.cities.find(c=>c.id==='mossfield').owner,'you');assert.equal(s.year,1);
  assert.match(await page.locator('#objective').innerText(),/Build a Market Hall/);
});
await test('legacy cards are offered once the first deed earns one, and taken in one tap',async()=>{
  await page.locator('#board-alerts [data-action="cardOffer"]').tap();
  const offer=await page.locator('.card-offer li').count(),size=await page.locator('#game-dialog').evaluate(e=>e.scrollHeight-e.clientHeight);assert.ok(offer>0&&offer<=4);assert.ok(size<=2,`${size}px below the fold`);
  await page.locator('[data-action="takeCards"]').tap();const s=await state(),hand=s.legacy.loadouts[s.ruler];
  assert.equal(hand.sealed,true);assert.equal(hand.cards.length,offer);assert.equal(await anyDialog(),0);assert.equal(await page.locator('[data-action="cardOffer"]').count(),0);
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
await test('early years fit one phone screen and the yearly choice is one tap',async()=>{
  for(let i=0;i<3;i++){
    const year=(await state()).year;await page.locator('#end-year').tap();await ready();await page.locator('#game-dialog[open] .year-review').waitFor();
    const over=await page.locator('.year-review').evaluate(e=>Math.ceil([...e.querySelectorAll('.event-choice,.dialog-actions button')].at(-1).getBoundingClientRect().bottom-innerHeight)),words=(await page.locator('.year-review').innerText()).split(/\s+/).length;
    assert.ok(over<=0,`Year ${year+1} runs ${over}px past the screen`);assert.ok(words<=120,`${words} words`);
    if((await state()).event)await page.locator('.event-choice:enabled').first().tap();else await page.locator('.year-review [data-action="closeDialog"]').tap();
    await ready();assert.equal(await anyDialog(),0);assert.equal((await state()).event,null);assert.equal((await state()).year,year+1);
  }
});
await test('zoomed out, no label is hidden by another',async()=>{
  if(await page.locator('#close-sheet').isVisible())await page.locator('#close-sheet').tap();await page.locator('#zoom-reset').tap();await page.waitForTimeout(100);
  const d=await page.evaluate(()=>window.__bannerCampaign.getDiagnostics().view.scene);assert.equal(d.labelDetail,'compact');
  // Play picks a new country each time, and some show only four places this early.
  assert.ok(d.visibleLabelIds.length>=Math.min(5,d.visibleCityIds.length+d.visiblePoiIds.length));assert.deepEqual(d.crowdedLabelIds,[]);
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
