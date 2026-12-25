import {BUILDINGS,PLOT_SIZE,HALL,buildingKind,tileLevel} from './town-rules.mjs';
import {cue,setMood} from './sound.mjs';
import {burst} from './celebrate.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NATURE={pond:'Pond',trees:'Woodland'};
const NEAR={house:['house','houses'],garden:['garden','gardens'],field:['rice field','rice fields'],pond:['pond','ponds'],trees:['woodland','woodlands']};
const nearText=y=>y.neighbours?`${y.neighbours} ${NEAR[y.near][y.neighbours===1?0:1]} next door`:'';
/** Short tile label and full sentence for what a town would gain or a building gives. */
export function gainText(gain){
  const parts=[];
  if(gain.gold)parts.push(`+${gain.gold} gold a year`);
  if(gain.healing)parts.push(`+${gain.healing} healing a year`);
  if(gain.defense)parts.push(`+${gain.defense} defence`);
  if(gain.garrison)parts.push(`+${gain.garrison} garrison a year`);
  if(gain.climateShield)parts.push('protects from drought and winter');
  return parts.join(', ')||'Nothing on its own here';
}
const badge=gain=>gain.gold?`+${gain.gold}`:gain.healing?`✚${gain.healing}`:gain.defense?`⚑${gain.defense}`:'0';

/**
 * Full-screen town. The host supplies reads and orders; this module keeps only
 * what is selected. One set of tile buttons serves touch, keyboard and the 2D plot.
 */
export function createTownScreen({getTown,getGold,placement,removal,place,remove,choose,openAffairs,onClose=()=>{},getSettings=()=>({})}){
  const root=document.createElement('dialog');root.id='town-screen';root.className='town-screen';root.setAttribute('aria-labelledby','town-name');
  root.innerHTML=`<header class="town-head"><button data-town="close" aria-label="Back to the map">‹</button><div><h2 id="town-name"></h2><p id="town-growth"></p></div><dl><div><dt>Gold</dt><dd id="town-gold"></dd></div><div><dt>Buildings earn</dt><dd id="town-income"></dd></div></dl></header>
    <div class="town-stage"><div class="town-tiles" role="group" aria-label="Town plot"></div><div class="town-pops" aria-hidden="true"></div><p class="town-toast" role="status"></p><button class="town-affairs" data-town="affairs">Town affairs</button></div>
    <section class="town-sheet"><div class="town-reward" role="group" aria-labelledby="town-reward-title" hidden></div><div class="town-detail" aria-live="polite"></div><div class="town-tray" role="group" aria-label="Buildings"></div></section>`;
  document.body.append(root);
  const $=selector=>root.querySelector(selector),stage=$('.town-stage'),tilesLayer=$('.town-tiles'),pops=$('.town-pops'),toast=$('.town-toast');
  let id=null,scene=null,pictures={},kind=null,tile=null,confirming=false,working=false,opening=0,toastTimer=0,problem='',later=false;

  const at=(town,t)=>town.buildings.find(b=>b.tile===t);
  function render(){
    const town=id&&getTown(id);if(!town){close();return;}
    $('#town-name').textContent=town.name;$('#town-gold').textContent=getGold();$('#town-income').textContent=`${town.effects.gold} a year`;
    const left=town.nextLevel?town.nextLevel.needs-town.buildings.length:0;
    $('#town-growth').textContent=town.nextLevel?`Level ${town.level} · ${left} more to level ${town.nextLevel.level}`:`Level ${town.level}`;
    renderTiles(town);renderReward(town);renderDetail(town);renderTray(town);
  }
  // A new level's pick takes the sheet until it is made or put off.
  function renderReward(town){
    const box=$('.town-reward'),{pick}=town,open=Boolean(pick)&&!later;
    box.hidden=!open;$('.town-detail').hidden=$('.town-tray').hidden=open;if(!open){box.innerHTML='';return;}
    box.innerHTML=`<h3 id="town-reward-title">Level ${pick.level} reward: pick one</h3>${problem?`<p class="is-problem">${esc(problem)}</p>`:''}<div>${pick.options.map(r=>`<button data-reward="${r.id}" ${working?'disabled':''}><span aria-hidden="true">${r.icon}</span><strong>${esc(r.name)}</strong><small>${esc(r.description)}</small></button>`).join('')}</div><button data-town="later">Decide later</button>`;
  }
  function renderTiles(town){
    const open=new Set(town.open),focus=document.activeElement?.dataset?.tile,marks=[];let html='',best=0;const gains=new Map();
    if(kind)for(const t of town.open)if(!at(town,t)){const {gain}=placement(id,kind,t);gains.set(t,gain);best=Math.max(best,gain.gold);}
    for(let y=0;y<PLOT_SIZE;y++)for(let x=0;x<PLOT_SIZE;x++){
      const t=`${x},${y}`,b=at(town,t),nature=town.nature[t],hall=x===HALL.x&&y===HALL.y,gain=gains.get(t);
      const locked=!b&&!nature&&!hall&&!open.has(t),place=`row ${y+1}, column ${x+1}`;
      const label=hall?'Town hall':b?`${buildingKind(b.kind).name}: ${gainText(b)}`:nature?NATURE[nature]:locked?`Opens at level ${tileLevel(t)}`:gain?`Free land. ${buildingKind(kind).name} here: ${gainText(gain)}`:'Free land';
      const icon=hall?'⛩':b?buildingKind(b.kind).icon:nature==='pond'?'≈':nature?'♣':'';
      html+=`<button data-tile="${t}" class="${b||hall?'is-built':nature?`is-${nature}`:locked?'is-locked':'is-free'}${t===tile?' is-selected':''}" aria-label="${esc(label)}, ${place}" ${locked||hall||nature?'aria-disabled="true"':''}><span class="tile-icon" aria-hidden="true">${icon}</span>${gain?`<b class="${gain.gold&&gain.gold===best?'is-best':''}">${badge(gain)}</b>`:locked&&kind?`<i>Lv ${tileLevel(t)}</i>`:''}</button>`;
      if(gain)marks.push({tile:t,tone:t===tile?'selected':gain.gold===best?'good':'ok'});
      else if(t===tile)marks.push({tile:t,tone:'selected'});
    }
    tilesLayer.innerHTML=html;layoutTiles();
    if(focus)tilesLayer.querySelector(`[data-tile="${focus}"]`)?.focus({preventScroll:true});
    scene?.setLand(town);scene?.setMarks(marks,kind&&tile&&gains.has(tile)?{tile,kind}:null);
  }
  function layoutTiles(){
    if(!scene)return;
    for(const button of tilesLayer.children){
      const box=scene.tileBox(button.dataset.tile),rise=button.classList.contains('is-built')?box.halfHeight*.7:0;
      button.style.cssText=`left:${box.x-box.halfWidth}px;top:${box.y-box.halfHeight-rise}px;width:${box.halfWidth*2}px;height:${box.halfHeight*2+rise}px;--rise:${rise}px;--half:${box.halfHeight}px`;
    }
  }
  function renderDetail(town){
    const box=$('.town-detail'),built=tile&&at(town,tile);let html='';
    if(built){
      const info=removal(id,tile),b=buildingKind(built.kind);
      html=`<div><strong>${esc(b.name)}</strong><p>${esc(gainText(built))}${nearText(built)?`. ${esc(nearText(built))}`:''}</p>${info.allowed?'':`<p class="is-problem">${esc(info.reason)}</p>`}</div><button data-town="remove" ${info.allowed&&!working?'':'disabled'}>${confirming?`Yes, clear it`:`Clear · +${info.refund}`}</button>`;
    }else if(kind&&tile){
      const info=placement(id,kind,tile);
      html=`<div><strong>${esc(buildingKind(kind).name)} here</strong><p>${esc(info.gain?gainText(info.gain):buildingKind(kind).description)}</p>${info.allowed?'':`<p class="is-problem">${esc(info.reason)}</p>`}</div><button class="primary" data-town="build" ${info.allowed&&!working?'':'disabled'}>Build · ${info.cost}</button>`;
    }else if(kind)html=`<div><strong>${esc(buildingKind(kind).name)}</strong><p>${esc(buildingKind(kind).description)} Tap a tile.</p></div>`;
    else html=`<div><strong>${town.buildings.length?'What next?':'An empty town'}</strong><p>Pick a building, then a tile. Good neighbours earn more.</p></div>`;
    if(town.pick&&!built&&!(kind&&tile))html+='<button class="primary" data-town="reward">Pick reward</button>';
    box.innerHTML=(problem?`<p class="is-problem">${esc(problem)}</p>`:'')+html;
  }
  function renderTray(town){
    const tray=$('.town-tray'),scroll=tray.scrollLeft,gold=getGold(),focus=document.activeElement?.dataset?.kind;
    tray.innerHTML=BUILDINGS.map(b=>{const {cost}=placement(id,b.id,null);return `<button data-kind="${b.id}" aria-pressed="${kind===b.id}" class="${gold<cost?'is-dear':''}">${pictures[b.id]?`<img src="${pictures[b.id]}" alt="">`:`<span aria-hidden="true">${b.icon}</span>`}<strong>${esc(b.name)}</strong><small>${cost} gold</small></button>`;}).join('');
    tray.scrollLeft=scroll;if(focus)tray.querySelector(`[data-kind="${focus}"]`)?.focus({preventScroll:true});
  }
  function pop(t,text,big=false){
    const button=tilesLayer.querySelector(`[data-tile="${t}"]`);if(!button||!root.open)return;
    const el=document.createElement('span');el.className=big?'is-big':'';el.innerHTML=`<i></i>${esc(text)}`;
    el.style.left=`${button.offsetLeft+button.offsetWidth/2}px`;el.style.top=`${button.offsetTop+button.offsetHeight*.3}px`;
    pops.append(el);setTimeout(()=>el.remove(),getSettings().reducedMotion?1600:1300);while(pops.children.length>14)pops.firstChild.remove();
  }
  function say(text){toast.textContent=text;toast.classList.add('is-shown');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('is-shown'),3600);}
  async function change(order,reward=null,from=null){
    if(working)return;const before=getTown(id),current=id;working=true;problem='';render();let ok=false;
    try{ok=await order();}finally{working=false;}
    if(id!==current||!root.open)return;
    const after=getTown(id);if(!ok)problem=reward?'That could not be done. Try again.':'That could not be done. Check your gold and try again.';
    cue(!ok?'no':reward?'reward':after.level>before.level?'level':after.buildings.length<before.buildings.length?'clear':'build');
    if(ok&&!reward&&after.effects.gold>before.effects.gold)cue('coins',{delay:.35});
    if(ok&&from)burst({x:from.left+from.width/2,y:from.top+from.height*.3,count:34,tone:'gold'});
    if(ok&&!reward&&after.level>before.level){const r=stage.getBoundingClientRect();burst({x:r.left+r.width/2,y:r.top+r.height*.45,count:60,tone:'festive'});}
    if(ok){
      tile=null;confirming=false;if(after.level>before.level){later=false;if(after.pick)kind=null;}render();scene?.setBuildings(after.buildings);if(!reward&&after.level>before.level)scene?.cheer();
      // Show every building that now earns more, not only the new one.
      for(const b of after.buildings){const more=b.gold-(at(before,b.tile)?.gold||0);if(more>0)pop(b.tile,`+${more}`,true);}
      if(reward)say(`${after.name} has its ${reward.name.toLowerCase()}.`);
      else if(after.level>before.level)say(`${after.name} is now level ${after.level}.${after.open.length>before.open.length?' New land is open.':''}`);
    }else render();
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button||working)return;
    if(button.dataset.kind){kind=kind===button.dataset.kind?null:button.dataset.kind;if(tile&&at(getTown(id),tile))tile=null;confirming=false;problem='';render();return;}
    if(button.dataset.reward){const reward=getTown(id).pick?.options.find(r=>r.id===button.dataset.reward);if(reward){const from=button.getBoundingClientRect();change(()=>choose(id,reward.id),reward,from);}return;}
    if(button.dataset.tile){
      const town=getTown(id),t=button.dataset.tile;confirming=false;problem='';
      if(button.getAttribute('aria-disabled')==='true'){const n=town.nature[t];cue('no');say(n==='pond'?'Rice fields beside the pond earn more.':n?'Workshops beside woodland earn more.':t===`${HALL.x},${HALL.y}`?'The town hall.':`This land opens at level ${tileLevel(t)}.`);return;}
      if(at(town,t))kind=null;
      if(town.pick)later=true;
      tile=tile===t?null:t;cue('tile');render();if(tile)scene?.tap(tile);return;
    }
    const act=button.dataset.town;
    if(act==='close')close();
    else if(act==='affairs'){const town=id;close();openAffairs(town);}
    else if(act==='later'){later=true;problem='';render();}
    else if(act==='reward'){later=false;kind=tile=null;render();}
    else if(act==='build'){const k=kind,t=tile;change(()=>place(id,k,t));}
    else if(act==='remove'){if(!confirming){confirming=true;render();}else{const t=tile;change(()=>remove(id,t));}}
  });
  root.addEventListener('cancel',event=>{event.preventDefault();if(!working)close();});
  async function open(cityId,{suggest=null}={}){
    if(!getTown(cityId))return;
    id=cityId;kind=suggest;tile=null;confirming=false;later=false;problem='';toast.classList.remove('is-shown');pops.innerHTML='';
    if(!root.open)root.showModal();setMood('town',true);root.classList.remove('has-scene');render();
    $('.town-tray [aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'center'});
    const own=++opening,settings=getSettings();if(settings.renderer==='2d')return;
    try{
      const {createTownScene}=await import('./town-scene.mjs');if(own!==opening||!root.open)return;
      dropScene();
      const drop=()=>{dropScene();root.classList.remove('has-scene');for(const b of tilesLayer.children)b.style.cssText='';};
      scene=createTownScene(stage,{reducedMotion:Boolean(settings.reducedMotion),onLayout:layoutTiles,onCoin:b=>{pop(b.tile,`+${b.gold}`);cue('coin');},onError:drop});
      root.classList.add('has-scene');pictures=Object.keys(pictures).length?pictures:scene.portraits();
      scene.setBuildings(getTown(id).buildings,{animate:false});render();
    }catch(error){console.warn('The town is shown as a flat plot.',error);dropScene();root.classList.remove('has-scene');render();}
  }
  function dropScene(){const old=scene;scene=null;old?.dispose();}
  function close(){if(!root.open)return;opening++;dropScene();root.close();setMood('town',false);const closed=id;id=null;onClose(closed);}
  return {open,close,refresh:()=>{if(root.open&&!working)render();},isOpen:()=>root.open,getDiagnostics:()=>({open:root.open,city:id,kind,tile,scene:scene?.getDiagnostics()||null})};
}
