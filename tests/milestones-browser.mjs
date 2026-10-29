import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resumeCampaign,openPanel,revealAction,closeCampaignDialogs} from './campaign-navigation.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1200,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>window.__bannerCampaign.getState());
const idle=()=>page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy&&!window.__bannerCampaign.getDiagnostics().view.loading);
async function action(name,id,arg){let q=`[data-action="${name}"]`;if(id)q+=`[data-id="${id}"]`;if(arg)q+=`[data-arg="${arg}"]`;await revealAction(page,name,q);await page.locator(q).filter({visible:true}).first().click()}
async function fixture(change=()=>{},preference='all'){
 const s=await page.evaluate(async()=>{const E=await import('./engine.mjs'),s=E.fresh({fog:false,difficulty:'gentle'});s.gold=500;s.enemies=[];return s});change(s);
 await page.evaluate(({s,preference})=>{localStorage.setItem('banner-season-dynasties-v2',JSON.stringify(s));localStorage.setItem('banner-season-ui-v1',JSON.stringify({renderer:'3d',moments:preference,reducedMotion:true}))},{s,preference});await page.reload();await resumeCampaign(page);await idle();
}
async function moment(kind){
 await page.waitForFunction(k=>window.__bannerCampaign.getDiagnostics().moments.kind===k&&window.__bannerCampaign.getDiagnostics().moments.view?.frames>0,kind);
 assert.equal(await page.locator('dialog[open]').count(),1);const resolved=await state();const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('banner-season-dynasties-v2')));assert.deepEqual(saved,resolved);
 await page.screenshot({path:`/tmp/banner-milestone-${kind}.png`});await page.locator('#campaign-moment-skip').click();await idle();assert.deepEqual(await state(),resolved);assert.equal(await page.locator('#campaign-moment-host canvas').count(),0);console.log('PASS actual '+kind+' scene saves first, skips safely and disposes renderer');
}
try{
 await page.goto('http://127.0.0.1:4173');await page.waitForFunction(()=>window.__bannerCampaign);
 await fixture();await action('birth');await moment('birth');
 await fixture(undefined,'important');await action('chooseHeir','ren');await action('succeed');await moment('succession');assert.equal(await page.locator('[data-action="skipCards"]').isVisible(),true);await action('skipCards');
 await fixture(s=>{const c=s.cities.find(c=>c.owner==='you');s.realm.towns[c.id].project={id:'infirmary',remaining:1,started:s.year}});await page.locator('#end-year').click();await moment('construction');await closeCampaignDialogs(page);
 await page.setViewportSize({width:390,height:844});
 await fixture();await action('personDialog','ren');await action('choosePersonalGoal','ren','governor');await page.locator('#role-choice').selectOption('Governor');await action('roleSelected','ren');await page.locator('#governor-town').selectOption('willow-home');await page.locator('#governor-budget').fill('0');await action('submitGovernor','ren');await idle();await closeCampaignDialogs(page);await action('waitSchedule');await idle();await action('waitSchedule');await idle();await openPanel(page,'household');await action('personDialog','ren');await action('claimPersonalGoal','ren');await moment('ambition');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await fixture(s=>{const p=s.people.find(p=>p.id==='aki');p.age=19;p.resentment=96;p.grievances=[{year:1,reason:'Passed over',resolved:false}];s.heir='ren'},'important');
 for(let i=0;i<5;i++){
  await closeCampaignDialogs(page);if((await state()).event){await page.locator('#end-year').click();await page.locator('[data-action="resolveEvent"]:not(:disabled)').first().click();await idle();await closeCampaignDialogs(page)}await page.locator('#end-year').click();await page.waitForFunction(()=>!window.__bannerCampaign.getDiagnostics().busy||window.__bannerCampaign.getDiagnostics().moments.active);
  if((await state()).people.find(p=>p.id==='aki').role==='Rebel'){await moment('revolt');break}
 }
 assert.equal((await state()).people.find(p=>p.id==='aki').role,'Rebel');
 await fixture(s=>{for(const c of s.cities){s.realm.towns[c.id].built=['market','watchpost'];}} ,'off');await page.setViewportSize({width:1200,height:900});await page.screenshot({path:'/tmp/banner-new-town-assets.png'});
 // Exercise every new animation without reduced motion independently of game outcomes.
 for(const kind of ['succession','birth','construction','revolt','ambition']){
  await page.evaluate(async kind=>{const {createVignette}=await import('./vignettes-3d.mjs');const host=document.createElement('div');host.id='asset-qa-stage';host.style.cssText='position:fixed;inset:100px;z-index:9999;background:white';document.body.append(host);window.assetScene=createVignette(host,{kind,building:'granary'});},kind);
  await page.waitForFunction(()=>window.assetScene.getDiagnostics().elapsed>.2);const d=await page.evaluate(()=>window.assetScene.getDiagnostics());assert.ok(d.triangles>100);assert.ok(d.frames>1);
  await page.evaluate(()=>{window.assetScene.skip();window.assetScene.dispose();document.querySelector('#asset-qa-stage').remove()});
 }
 console.log('PASS all five normal-motion scenes animate and dispose');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
