import * as E from './engine.mjs';
import {createScene} from './scene-3d.mjs';
import {createVignette} from './vignettes-3d.mjs';

const $=id=>document.getElementById(id);
const PREF_KEY='banner-season-3d-preferences-v1';
const media=matchMedia('(prefers-reduced-motion: reduce)');
let preferences={moments:'all',reducedMotion:media.matches};
try {const p=JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(p&&['all','important','off'].includes(p.moments))preferences.moments=p.moments;if(typeof p?.reducedMotion==='boolean')preferences.reducedMotion=p.reducedMotion;}catch{}
let s=previewState(),scene=null,selected=null,busy=false,failed=false,momentView=null,momentResolve=null,disposed=false;
const clone=value=>structuredClone(value);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The preview uses the existing rules but owns an isolated, unsaved study world.
function previewState(){
  const state=E.fresh({fog:false,difficulty:'gentle',seed:104729});
  for(const t of state.map){
    t.road=false;
    t.terrain=t.x===5?'water':t.x<4&&t.y<5&&!(t.x===3&&t.y===3)?'forest':t.x>=8&&t.y>=5&&t.y<=8?'mountain':'plain';
  }
  const road=(x,y)=>{const t=state.map.find(t=>t.x===x&&t.y===y);t.terrain='plain';t.road=true;};
  for(let y=3;y<=9;y++)road(3,y);
  for(let x=1;x<=9;x++)road(x,5);
  for(let y=1;y<=5;y++)road(9,y);
  for(let x=1;x<=3;x++)road(x,9);
  state.map.find(t=>t.x===5&&t.y===5).bridge=true;
  const gate=state.cities.find(c=>c.id==='rivergate');gate.x=7;gate.y=5;gate.guard=22;
  for(const c of state.cities)road(c.x,c.y);
  state.armies[0].x=3;state.armies[0].y=7;
  state.enemies=[{id:'preview-raiders',faction:'bandits',name:'Crossing raiders',x:4,y:6,hp:30,ap:8,troops:{spear:15,bow:70,horse:15},veteran:0}];
  state.pois=[];state.quests=[];
  state.log=[];state.last='Select a tile to plan a route. The raiders beside Hana make a good first battle.';
  return state;
}
function status(text){$('status-message').textContent=text;}
function savePreferences(){try{localStorage.setItem(PREF_KEY,JSON.stringify(preferences));}catch{}}
function positionCopies(){return new Map([...s.armies,...s.enemies].map(a=>[a.id,{x:a.x,y:a.y}]));}
function ownerCopies(){return new Map(s.cities.map(c=>[c.id,c.owner]));}
function captureChange(before){const c=s.cities.find(c=>before.get(c.id)!==c.owner&&(c.owner==='you'||before.get(c.id)==='you'));return c?{city:c.name,faction:c.owner==='you'?'you':'enemy'}:null;}
function closeMenu(){if($('menu-dialog').open)$('menu-dialog').close();}
function info(){return selected?E.preview(s,selected.x,selected.y):null;}

function render(){
  if(disposed)return;
  const a=E.activeArmy(s),p=E.ruler(s),plan=info();
  $('year-value').textContent=String(s.year).padStart(2,'0');
  $('generation-value').textContent=`Generation ${s.generation}`;
  $('gold-value').textContent=Math.floor(s.gold);
  $('leader-name').textContent=p?.name||'House Willow';
  $('leader-age').textContent=p?String(p.age):'—';
  $('strength-value').textContent=a?`${Math.round(a.hp)} / 100`:'No army';
  $('strength-fill').style.width=`${Math.max(0,a?.hp||0)}%`;
  $('ap-value').textContent=`${a?.ap||0} / ${s.settings.actions}`;
  $('ap-pips').innerHTML=Array.from({length:s.settings.actions},(_,i)=>`<i class="${i<(a?.ap||0)?'is-full':'spent'}"></i>`).join('');
  $('tile-preview-title').textContent=plan?.title||(selected?`Tile ${selected.x+1}, ${selected.y+1}`:'Choose your next move');
  $('tile-preview-detail').textContent=plan?.detail||(selected?'Select a reachable tile or an adjacent enemy. End the year to refresh action points.':'Select the map, or use the coordinate controls. Review the route before confirming.');
  $('attack-forecast').hidden=plan?.kind!=='attack';
  $('attack-forecast').textContent=plan?.kind==='attack'?`Deal ${plan.dealt} · Receive ${plan.received} · ${plan.cost} AP`:'';
  $('confirm-action').textContent=busy?'In motion…':plan?.kind==='attack'?`Attack · ${plan.cost} AP`:plan?`Move · ${plan.cost} AP`:'Choose a destination';
  $('confirm-action').disabled=busy||failed||!plan||s.campaign.ended;
  const nearby=a&&s.cities.some(c=>c.owner==='you'&&E.distance(c,a)<=1);
  const canRest=!!a&&nearby&&a.ap>=2&&a.restedYear!==s.year&&(a.hp<100||p.stress||p.injury);
  $('rest-action').disabled=busy||failed||s.campaign.ended||!canRest;
  $('rest-action').title=canRest?'Spend 2 AP to recover near a friendly town.':'Rest requires a friendly town within one tile, 2 AP and someone needing recovery.';
  $('end-year-action').disabled=busy||failed||s.campaign.ended;
  $('end-year-action').textContent=s.event?'Household decision':'End year →';
  for(const el of document.querySelectorAll('[data-moment],#reset-preview,#inspect-tile'))el.disabled=busy||failed;
  if(scene&&!failed)scene.setState(s,{selected,preview:plan,route:plan?.path||[],reachable:E.reachable(s)});
}
function selectTile(x,y){
  if(busy||failed||disposed||$('moment-dialog').open||$('menu-dialog').open||$('event-dialog').open)return;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=s.mapSize||y>=s.mapSize){status('Choose a column and row between 1 and 11.');return;}
  selected={x,y};$('tile-x').value=x+1;$('tile-y').value=y+1;render();
}
function sceneFailed(error){
  failed=true;
  $('scene-loading').hidden=true;$('scene-fallback').hidden=false;
  $('fallback-message').textContent='The 3D scene could not start or the graphics connection was lost. Your campaign is safe. Return to the original prototype, or reload to try again.';
  status('3D is unavailable in this browser. The original prototype is still playable.');
  if(scene)scene.dispose();
  render();
}
function startScene(){
  failed=false;$('scene-fallback').hidden=true;$('scene-loading').hidden=false;
  try{
    scene=createScene($('scene-host'),{onTileSelect:selectTile,reducedMotion:preferences.reducedMotion,onError:sceneFailed});
    render();$('scene-loading').hidden=true;
  }catch(error){sceneFailed(error);}
}
async function animateChanges(before){
  if(!scene||failed)return;
  const motions=[...s.armies,...s.enemies].filter(a=>before.has(a.id)&&(before.get(a.id).x!==a.x||before.get(a.id).y!==a.y));
  await Promise.all(motions.map(a=>scene.animateMove(a.id,before.get(a.id),{x:a.x,y:a.y},{duration:preferences.reducedMotion?0:380})));
}
function shouldShow(kind,sample){return sample||preferences.moments==='all'||preferences.moments==='important'&&kind==='capture';}
function finishMoment(){
  momentView?.dispose();momentView=null;
  const resolve=momentResolve;momentResolve=null;resolve?.();
}
function closeMoment(){
  // Native close handles Escape, buttons, reset and page teardown through one path.
  if($('moment-dialog').open)$('moment-dialog').close();
  finishMoment();
}
async function showMoment(kind,{sample=false,faction='enemy',title,description}={}){
  if(!shouldShow(kind,sample)||disposed)return;
  closeMenu();
  const defaults={
    battle:{title:'A clash at the crossing',description:'Banners meet, shields rise. A short battlefield moment, built from the same heroes as the map.'},
    capture:{title:'Willow Home has fallen',description:'The town remains, but another banner flies above it. This sample previews a city changing hands.'},
    learning:{title:'A lesson worth inheriting',description:'Yui studies with a mentor. A little moment for the knowledge a child will carry into adulthood.'}
  }[kind];
  $('moment-title').textContent=(sample?'Preview moment · ':'')+(title||defaults.title);
  $('moment-description').textContent=description||defaults.description;
  $('moment-completion').textContent=sample?'Sample scene · no campaign effects':'The result is already resolved. You can skip the animation.';
  $('skip-moment').textContent='Skip animation';
  $('vignette-host').replaceChildren();
  $('moment-dialog').showModal();
  const completion=new Promise(resolve=>{momentResolve=resolve;});
  try{
    momentView=createVignette($('vignette-host'),{kind,faction,reducedMotion:preferences.reducedMotion,
      onComplete:reason=>{if(!$('moment-dialog').open)return;$('moment-completion').textContent=reason==='error'?'Animation unavailable. You can continue safely.':sample?'Sample complete · no campaign effects':'Moment complete. Return to the realm when ready.';$('skip-moment').textContent='Continue';},
      onError:()=>{$('moment-completion').textContent='Animation unavailable. You can continue safely.';}
    });
  }catch{$('moment-completion').textContent='This animation could not start. You can continue safely.';$('skip-moment').textContent='Continue';}
  await completion;
}
async function runAction(){
  const plan=info();if(busy||failed||!plan||s.campaign.ended)return;
  busy=true;render();
  const owners=ownerCopies();let battle=null;
  try{
    for(const step of plan.path){
      const before=positionCopies();
      if(!E.act(s,step.x,step.y))break;
      if(s.lastBattle)battle=clone(s.lastBattle);
      await animateChanges(before);scene?.setState(s);
      const afterPlayer=positionCopies();E.npc(s);
      if(!battle&&s.lastNpc.some(a=>a.type==='attack')&&s.lastBattle)battle={...clone(s.lastBattle),npc:true,summary:s.log.find(e=>e.type==='battle')?.text};
      await animateChanges(afterPlayer);scene?.setState(s);
      if(failed||disposed||s.campaign.ended||E.activeArmy(s)?.hp<=0||E.activeArmy(s)?.x!==step.x||E.activeArmy(s)?.y!==step.y)break;
      if(s.lastNpc.some(a=>a.type==='attack')){status('The journey stops as an enemy engages your army.');break;}
    }
    selected=null;render();status(s.last||'Order complete.');
    const captured=captureChange(owners);
    if(captured)await showMoment('capture',{faction:captured.faction,title:captured.faction==='you'?`${captured.city} joins your realm`:`${captured.city} has been taken`,description:captured.faction==='you'?'Your banner now flies over this settlement.':'An opposing banner flies over the town. Your dynasty can still fight to reclaim it.'});
    else if(battle)await showMoment('battle',{faction:'you',title:battle.npc?'Rivals take their turn':battle.outcome==='victory'?'The opposing banner falls':'A clash in the valley',description:battle.summary||`${battle.attacker} faces ${battle.defender}: ${battle.dealt} damage dealt, ${battle.received} strength lost in the exchange. Rivals then take their response.`});
  }catch(error){status('The order stopped. You can reset the preview and try again.');}
  finally{busy=false;render();}
}
function showEvent(){
  if(!s.event)return;
  const ev=s.event;
  $('event-title').textContent=ev.title;$('event-description').textContent=ev.text;
  $('event-choices').innerHTML=ev.choices.map(c=>`<button class="event-choice" data-event-choice="${esc(c.id)}"><strong>${esc(c.label)}</strong><span>${esc(c.detail)}</span></button>`).join('');
  if(!$('event-dialog').open)$('event-dialog').showModal();
}
async function resolveEvent(id){
  if(busy||!s.event)return;
  const event=clone(s.event);
  if(!E.resolveEvent(s,id)){status('That choice needs more resources. Choose another option.');return;}
  $('event-dialog').close();render();status(s.last);
  if(event.id==='childhood'){
    busy=true;render();
    try{const child=E.person(s,event.target);await showMoment('learning',{title:`${child?.name||'A child'} finds a calling`,description:`${event.choices.find(c=>c.id===id)?.label}. ${event.choices.find(c=>c.id===id)?.detail}`});}finally{busy=false;render();}
  }
}
async function endYear(){
  if(busy||failed||s.campaign.ended)return;
  if(s.event){showEvent();return;}
  busy=true;render();const owners=ownerCopies(),before=positionCopies(),oldLogs=new Set(s.log);
  try{
    if(!E.endYear(s)){status(s.last);return;}
    await animateChanges(before);selected=null;render();status(s.campaign.ended?`${s.campaign.reason} Reset the preview to explore again.`:`Year ${s.year}. Everyone ages one year, and action points refresh. ${s.last}`);
    const c=captureChange(owners);
    if(c)await showMoment('capture',{faction:c.faction,title:c.faction==='you'?`${c.city} joins your realm`:`${c.city} has been taken`,description:'The map now reflects the town’s new banner.'});
    else {const battle=s.log.find(entry=>entry.type==='battle'&&!oldLogs.has(entry));if(battle)await showMoment('battle',{title:'Rivals take their turn',description:battle.text});}
  }finally{busy=false;render();}
  if(s.event&&!s.campaign.ended&&!failed)showEvent();
}
async function rest(){
  if(busy||failed)return;
  if(!E.restArmy(s)){status('Rest near a friendly town with 2 AP and an army or hero needing recovery.');return;}
  busy=true;render();try{
    const before=positionCopies(),owners=ownerCopies();E.npc(s);await animateChanges(before);render();status(s.last);
    const captured=captureChange(owners);
    if(captured)await showMoment('capture',{faction:captured.faction,title:`${captured.city} changes hands`,description:'The map now reflects the town’s new banner.'});
    else if(s.lastNpc.some(a=>a.type==='attack'))await showMoment('battle',{title:'Rivals take their turn',description:s.log.find(e=>e.type==='battle')?.text});
  }finally{busy=false;render();}
}
function resetPreview(){
  if(busy)return;
  closeMenu();closeMoment();if($('event-dialog').open)$('event-dialog').close();
  s=previewState();selected=null;
  scene?.dispose();scene=null;startScene();status('A fresh preview. Your campaign and collection are unchanged.');render();
}
function changeMotion(){
  preferences.reducedMotion=$('reduced-motion').checked;savePreferences();
  scene?.dispose();scene=null;startScene();status(preferences.reducedMotion?'Reduced motion enabled. Movement is immediate and moments use still tableaux.':'Animated movement and event moments enabled.');
}

$('moment-preference').value=preferences.moments;$('reduced-motion').checked=preferences.reducedMotion;
$('confirm-action').addEventListener('click',runAction);
$('rest-action').addEventListener('click',rest);$('end-year-action').addEventListener('click',endYear);
$('inspect-tile').addEventListener('click',()=>{closeMenu();selectTile(Number($('tile-x').value)-1,Number($('tile-y').value)-1);});
for(const id of ['tile-x','tile-y'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();closeMenu();selectTile(Number($('tile-x').value)-1,Number($('tile-y').value)-1);}});
$('open-menu').addEventListener('click',()=>{if(!busy)$('menu-dialog').showModal();});
for(const button of document.querySelectorAll('[data-close-menu]'))button.addEventListener('click',closeMenu);
$('reset-preview').addEventListener('click',resetPreview);
$('moment-preference').addEventListener('change',()=>{preferences.moments=$('moment-preference').value;savePreferences();});
$('reduced-motion').addEventListener('change',changeMotion);
for(const button of document.querySelectorAll('[data-moment]'))button.addEventListener('click',async()=>{if(busy||failed)return;busy=true;render();try{await showMoment(button.dataset.moment,{sample:true});}finally{busy=false;render();}});
$('skip-moment').addEventListener('click',()=>{momentView?.skip();closeMoment();});
$('close-moment').addEventListener('click',closeMoment);
$('moment-dialog').addEventListener('close',finishMoment);
$('close-event').addEventListener('click',()=>$('event-dialog').close());
$('event-choices').addEventListener('click',e=>{const b=e.target.closest('[data-event-choice]');if(b)resolveEvent(b.dataset.eventChoice);});
$('rotate-left').addEventListener('click',()=>scene?.rotate(-Math.PI/6));$('rotate-right').addEventListener('click',()=>scene?.rotate(Math.PI/6));
$('zoom-in').addEventListener('click',()=>scene?.zoom(.12));$('zoom-out').addEventListener('click',()=>scene?.zoom(-.12));$('reset-camera').addEventListener('click',()=>scene?.resetView());
window.__banner3d=Object.freeze({getState:()=>clone(s),getDiagnostics:()=>({busy,ready:!!scene&&!failed,failed,scene:scene?.getDiagnostics()||null,vignette:momentView?.getDiagnostics()||null})});
window.addEventListener('pagehide',()=>{disposed=true;closeMoment();scene?.dispose();});
startScene();status(s.last);
