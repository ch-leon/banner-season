import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {PNG} from '/opt/codex/cua_node/lib/node_modules/pngjs/lib/png.js';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const BASE=process.env.BANNER_QA_URL||'http://127.0.0.1:4173',URL=BASE+'/preview-3d.html';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
page.setDefaultTimeout(12000);
const errors=[],remote=[],results=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404 (File not found)'))errors.push(m.text())});
page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(BASE))remote.push(r.url())});
await context.addInitScript(()=>{
  const keys=['banner-season-dynasties-v2','banner-season-legacy-v1'];
  if(!sessionStorage.getItem('qa-seeded')){for(const key of keys)localStorage.setItem(key,'QA preserved '+key);sessionStorage.setItem('qa-seeded','yes')}
  window.__qaSaveWrites=[];const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(this===localStorage&&keys.includes(k))window.__qaSaveWrites.push(k);return original.call(this,k,v)};
});
const state=()=>page.evaluate(()=>window.__banner3d.getState());
const diag=()=>page.evaluate(()=>window.__banner3d.getDiagnostics());
async function test(name,fn){if(process.env.BANNER_QA_FILTER&&!new RegExp(process.env.BANNER_QA_FILTER,'i').test(name))return;try{await fn();results.push({name,passed:true});console.log('PASS '+name)}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message);await page.screenshot({path:`/tmp/banner-3d-fail-${results.filter(r=>!r.passed).length}.png`,fullPage:true}).catch(()=>{})}}
async function menu(){if(!await page.locator('#menu-dialog').evaluate(e=>e.open))await page.locator('#open-menu').click()}
async function closeMenu(){if(await page.locator('#menu-dialog').evaluate(e=>e.open))await page.locator('[data-close-menu]').click()}
async function preference(value){await menu();await page.locator('#moment-preference').selectOption(value);await closeMenu()}
async function reset(){await menu();await page.locator('#reset-preview').click();await closeMenu();await page.waitForTimeout(100)}
async function pick(x,y){await menu();const details=page.locator('#tile-x').locator('xpath=ancestor::details');if(await details.count()&&!await details.evaluate(e=>e.open))await details.locator('summary').click();await page.locator('#tile-x').fill(String(x+1));await page.locator('#tile-y').fill(String(y+1));await page.locator('#inspect-tile').click()}
async function idle(){await page.waitForFunction(()=>!window.__banner3d.getDiagnostics().busy);await page.waitForTimeout(80)}
async function pixels(locator){const png=PNG.sync.read(await locator.screenshot()),colors=new Set();for(let i=0;i<png.data.length;i+=16)colors.add(`${png.data[i]>>4},${png.data[i+1]>>4},${png.data[i+2]>>4}`);assert.ok(colors.size>35,`actual rendered canvas has only ${colors.size} color bins`);return colors.size}
await page.goto(URL,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.__banner3d);
await test('the map renders actual WebGL geometry and varied canvas pixels',async()=>{
  await page.waitForFunction(()=>{const d=window.__banner3d.getDiagnostics();return(d.scene||d).frames>2});
  const d=await diag(),scene=d.scene||d;assert.ok(scene.ready);assert.ok(scene.drawCalls>0);assert.ok(scene.triangles>100);
  const canvas=page.locator('#scene-host canvas');assert.equal(await canvas.isVisible(),true);await pixels(canvas);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-3d-qa-desktop.png',fullPage:true});
  const bounds=await canvas.boundingBox();await canvas.click({position:{x:bounds.width/2,y:bounds.height/2}});assert.notEqual(await page.locator('#tile-preview-title').innerText(),'Choose your next move','raycast click selects a real tile');
  const picked=await page.locator('#tile-x').inputValue()+','+await page.locator('#tile-y').inputValue(),beforeDrag=(await diag()).scene;await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.5+85,bounds.y+bounds.height*.5,{steps:5});await page.mouse.up();assert.equal(await page.locator('#tile-x').inputValue()+','+await page.locator('#tile-y').inputValue(),picked,'drag does not accidentally select another tile');assert.equal((await diag()).scene.rotation,beforeDrag.rotation);assert.notDeepEqual((await diag()).scene.focusTarget,beforeDrag.focusTarget);await page.locator('#reset-camera').click();
});
await test('legal movement animates without changing year or ages and camera controls work',async()=>{
  await preference('off');const before=await state();
  const target=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=window.__banner3d.getState();return E.reachable(s).find(t=>E.distance(E.activeArmy(s),t)===1&&E.preview(s,t.x,t.y)?.kind==='move')});assert.ok(target);
  await pick(target.x,target.y);assert.equal((await state()).armies[0].ap,before.armies[0].ap);await page.locator('#confirm-action').click();await idle();
  const after=await state();assert.equal(after.armies[0].x,target.x);assert.equal(after.armies[0].y,target.y);assert.ok(after.armies[0].ap<before.armies[0].ap);assert.equal(after.year,before.year);assert.deepEqual(after.people.map(p=>p.age),before.people.map(p=>p.age));
  const viewBefore=(await diag()).scene;await page.locator('#rotate-left').click();assert.notEqual((await diag()).scene.rotation,viewBefore.rotation);await page.locator('#zoom-in').click();assert.ok((await diag()).scene.cameraZoom>viewBefore.cameraZoom);for(const id of ['rotate-right','zoom-out','reset-camera'])await page.locator('#'+id).click();assert.ok((await diag()).scene.ready);
});
await test('actual battle uses the displayed forecast and off preference skips its moment',async()=>{
  await reset();await preference('off');const before=await state(),enemy=before.enemies[0];
  const preview=await page.evaluate(async({x,y})=>(await import('./engine.mjs')).preview(window.__banner3d.getState(),x,y),enemy);assert.equal(preview.kind,'attack');
  await pick(enemy.x,enemy.y);assert.ok((await page.locator('#attack-forecast').innerText()).includes(String(preview.dealt)));
  await page.locator('#confirm-action').click();await idle();const after=await state();
  assert.equal(enemy.hp-(after.enemies.find(e=>e.id===enemy.id)?.hp||0),Math.min(enemy.hp,preview.dealt));assert.equal(before.armies[0].hp-after.armies[0].hp,preview.received);
  assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),false);
});
await test('battle capture and learning samples can always be skipped or closed without simulation changes',async()=>{
  await preference('all');const before=await state();
  for(const kind of ['battle','capture','learning']){
    await menu();await page.locator(`[data-moment="${kind}"]`).click();assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),true);
    await page.waitForFunction(()=>document.querySelector('#vignette-host canvas')?.width>0);await page.waitForTimeout(120);
    await pixels(page.locator('#vignette-host canvas'));await page.screenshot({path:`/tmp/banner-3d-qa-${kind}.png`,fullPage:true});
    await page.locator(kind==='capture'?'#close-moment':'#skip-moment').click();assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),false);await closeMenu();
    assert.deepEqual(await state(),before);
  }
});
await test('important preference suppresses automatic ordinary battle presentation',async()=>{
  await reset();await preference('important');const enemy=(await state()).enemies[0];await pick(enemy.x,enemy.y);await page.locator('#confirm-action').click();await idle();
  assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),false);
});
await test('automatic battle and friendly capture moments report actual outcomes and yearly events remain playable',async()=>{
  await reset();await preference('all');await menu();await page.locator('#reduced-motion').check();await closeMenu();
  const enemy=(await state()).enemies[0];await pick(enemy.x,enemy.y);await page.locator('#confirm-action').click();await page.locator('#moment-dialog').waitFor({state:'visible'});
  assert.equal((await state()).enemies.some(e=>e.id===enemy.id),false);assert.match(await page.locator('#moment-title').innerText(),/opposing banner falls/i);await page.locator('#close-moment').click();await idle();
  await preference('important');await pick(6,5);await page.locator('#confirm-action').click();await idle();
  const city=(await state()).cities.find(c=>c.id==='rivergate');await pick(city.x,city.y);await page.locator('#confirm-action').click();await page.locator('#moment-dialog').waitFor({state:'visible'});
  assert.equal((await state()).cities.find(c=>c.id===city.id).owner,'you');assert.match(await page.locator('#moment-title').innerText(),/joins your realm/i);assert.equal((await diag()).vignette.faction,'you');
  await page.screenshot({path:'/tmp/banner-3d-qa-actual-capture.png',fullPage:true});await page.locator('#skip-moment').click();await idle();
  const before=await state();await page.locator('#end-year-action').click();await page.locator('#event-dialog').waitFor({state:'visible'});
  assert.equal((await state()).year,before.year+1);assert.equal((await state()).people.find(p=>p.id==='hana').age,before.people.find(p=>p.id==='hana').age+1);
  await page.locator('[data-event-choice]').first().click();assert.equal((await state()).event,null);assert.equal(await page.locator('#event-dialog').evaluate(e=>e.open),false);
  await menu();await page.locator('#reduced-motion').uncheck();await closeMenu();
});
await test('rival attacks at year end show the actual battle then the household event and respect Off',async()=>{
  await reset();await preference('all');await menu();await page.locator('#reduced-motion').check();await closeMenu();
  const before=await state();await page.locator('#end-year-action').click();await page.locator('#moment-dialog').waitFor({state:'visible'});
  const after=await state();assert.equal(after.year,before.year+1);assert.match(await page.locator('#moment-title').innerText(),/Rivals take their turn/i);
  const description=await page.locator('#moment-description').innerText(),battles=after.log.filter(e=>e.type==='battle');assert.ok(battles.length>0);assert.ok(battles.some(e=>description.includes(e.text)),'moment uses the actual resolved battle log');
  await page.locator('#close-moment').click();await page.locator('#event-dialog').waitFor({state:'visible'});await page.locator('[data-event-choice]').first().click();assert.equal((await state()).event,null);await idle();
  await reset();await preference('off');await page.locator('#end-year-action').click();await page.locator('#event-dialog').waitFor({state:'visible'});assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),false);assert.ok((await state()).log.some(e=>e.type==='battle'));
  await page.locator('[data-event-choice]').first().click();await idle();await menu();await page.locator('#reduced-motion').uncheck();await closeMenu();
});
await test('preview never writes the campaign or legacy card profile',async()=>{
  assert.deepEqual(await page.evaluate(()=>window.__qaSaveWrites),[]);
  assert.deepEqual(await page.evaluate(()=>['banner-season-dynasties-v2','banner-season-legacy-v1'].map(k=>localStorage.getItem(k))),['QA preserved banner-season-dynasties-v2','QA preserved banner-season-legacy-v1']);
});
await test('390px layout keyboard picking and modal Escape remain usable',async()=>{
  await reset();await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'/tmp/banner-3d-qa-mobile.png',fullPage:true});
  await page.locator('#open-menu').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#menu-dialog').evaluate(e=>e.open),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#menu-dialog').evaluate(e=>e.open),false);
  await pick(4,6);assert.equal(await page.locator('#confirm-action').isEnabled(),true);
  await menu();await page.locator('[data-moment="learning"]').click();await page.screenshot({path:'/tmp/banner-3d-qa-mobile-learning.png',fullPage:true});
  const box=await page.locator('#moment-dialog').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=391);await page.keyboard.press('Escape');assert.equal(await page.locator('#moment-dialog').evaluate(e=>e.open),false);await closeMenu();
});
await test('reduced motion produces a static skippable scene and retains legal controls',async()=>{
  const ctx=await browser.newContext({reducedMotion:'reduce',viewport:{width:390,height:844}}),p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  try{await p.goto(URL,{waitUntil:'networkidle'});await p.waitForFunction(()=>window.__banner3d);await p.locator('#open-menu').click();assert.equal(await p.locator('#reduced-motion').isChecked(),true);
    await p.locator('[data-moment="capture"]').click();assert.equal(await p.locator('#moment-dialog').evaluate(e=>e.open),true);await p.locator('#skip-moment').click();assert.equal(await p.locator('#moment-dialog').evaluate(e=>e.open),false);
  }finally{await ctx.close()}
});
await test('WebGL initialization failure offers a usable fallback to the campaign',async()=>{
  const ctx=await browser.newContext(),p=await ctx.newPage();await p.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args)}});
  try{await p.goto(URL,{waitUntil:'networkidle'});assert.equal(await p.locator('#scene-fallback').isVisible(),true);assert.ok(await p.locator('#scene-fallback a').count());assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}finally{await ctx.close()}
});
await test('context loss switches to fallback and releases the active scene',async()=>{
  const ctx=await browser.newContext(),p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  try{await p.goto(URL,{waitUntil:'networkidle'});await p.waitForFunction(()=>window.__banner3d?.getDiagnostics().scene?.frames>1);
    const supported=await p.locator('#scene-host canvas').evaluate(canvas=>{const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true});assert.equal(supported,true);
    await p.locator('#scene-fallback').waitFor({state:'visible'});assert.equal((await p.evaluate(()=>window.__banner3d.getDiagnostics())).failed,true);
  }finally{await ctx.close()}
});
await test('renderers dispose pending animation promises and stop producing frames',async()=>{
  await page.bringToFront();const lifecycle=await page.evaluate(async()=>{
    const {createScene}=await import('./scene-3d.mjs'),{createVignette}=await import('./vignettes-3d.mjs'),E=await import('./engine.mjs');
    const host=document.createElement('div');host.style.cssText='position:fixed;width:500px;height:400px;left:0;top:0';document.body.append(host);
    let sceneErrors=0;const s=E.fresh({fog:false}),scene=createScene(host,{onError:()=>sceneErrors++});scene.setState(s);await new Promise(r=>setTimeout(r,100));const army=s.armies[0];const moving=scene.animateMove(army.id,{x:army.x,y:army.y},{x:army.x+1,y:army.y},{duration:3000});let mid;const deadline=performance.now()+2500;do{await new Promise(r=>setTimeout(r,80));mid=scene.getDiagnostics().entityPositions[army.id]}while(mid.x===army.x-5&&performance.now()<deadline);scene.dispose();
    const resolved=await Promise.race([moving.then(()=>true),new Promise(r=>setTimeout(()=>r(false),500))]);const stopped=scene.getDiagnostics();await new Promise(r=>setTimeout(r,100));const after=scene.getDiagnostics();
    let completions=0;const vig=createVignette(host,{kind:'capture',faction:'enemy',onComplete:()=>completions++});await new Promise(r=>setTimeout(r,120));const capture=vig.getDiagnostics();vig.skip();vig.skip();vig.dispose();const vd=vig.getDiagnostics();await new Promise(r=>setTimeout(r,100));const vdAfter=vig.getDiagnostics();host.remove();
    return{sceneErrors,resolved,mid,startX:army.x-5,stopped,after,capture,completions,vd,vdAfter};
  });
  assert.ok(lifecycle.mid.x>lifecycle.startX&&lifecycle.mid.x<lifecycle.startX+1,'hero interpolates in actual scene');assert.equal(lifecycle.sceneErrors,0,'intentional teardown must not report context loss');assert.equal(lifecycle.resolved,true);assert.equal(lifecycle.stopped.frames,lifecycle.after.frames);assert.equal(lifecycle.completions,1);assert.equal(lifecycle.vd.frames,lifecycle.vdAfter.frames);assert.equal(lifecycle.capture.faction,'enemy');
});
await test('preview has no unexpected browser errors or remote runtime requests',async()=>{assert.deepEqual(errors,[]);assert.deepEqual(remote,[])});
await writeFile(process.env.BANNER_QA_FILTER?'/tmp/banner-3d-browser-focused-results.json':'/tmp/banner-3d-browser-results.json',JSON.stringify({results,errors,remote},null,2));await browser.close();if(results.some(r=>!r.passed)||errors.length||remote.length)process.exitCode=1;
