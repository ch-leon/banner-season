import {TROOP_ICONS} from './battle-stage.mjs';
import {cue} from './sound.mjs';
import {TROOPS,BEATS,TROOP_NAMES} from './battle-plan.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICONS={chest:'▣',spring:'≈',armoury:'⚒'};
const TITLES={chest:'A chest',spring:'A spring',armoury:'An armoury'};
const span=({low,high})=>low===high?String(low):`${low}–${high}`;

/** Which side's mix wins overall: above zero is yours. An even army has no edge. */
function edge(yours,theirs){
  const ratio=t=>{const sum=TROOPS.reduce((n,k)=>n+(t[k]||0),0)||1;return k=>(t[k]||0)/sum;},you=ratio(yours),them=ratio(theirs);
  return TROOPS.reduce((n,k)=>n+you(k)*them(BEATS[k])-them(k)*you(BEATS[k]),0);
}
/** Words for one door: what it gives, then what it may cost. */
export function doorWords(door,troops){
  if(door.troop){
    const best=edge(troops,door.troops);
    return {title:door.name,gain:`+${door.gold} gold`,cost:door.high?`Lose ${span(door)} strength`:'No losses',match:Math.abs(best)>.05?{good:best>0,text:best>0?'Your troops beat theirs':'Their troops beat yours'}:null};
  }
  if(door.kind==='chest')return {title:TITLES.chest,gain:`+${door.gold} gold`,cost:`${door.trap}% trap: lose ${span(door)}`};
  if(door.kind==='spring')return {title:TITLES.spring,gain:door.heal?`+${door.heal} strength`:'Already at full strength',cost:'No danger'};
  return {title:TITLES.armoury,gain:'+1 experience',cost:'No danger'};
}

/**
 * Full-screen dungeon. The host supplies the view and the orders; an order
 * resolves after any battle has been watched, with what happened or false.
 */
export function createDungeonScreen({getView,open:openDoor,take,leave,heal,describe,getSettings=()=>({}),onClose=()=>{}}){
  const root=document.createElement('dialog');root.id='dungeon-screen';root.className='dungeon-screen';root.setAttribute('aria-labelledby','dungeon-name');
  root.innerHTML=`<header class="dungeon-head"><div><h2 id="dungeon-name"></h2><ol class="dungeon-path" aria-hidden="true"></ol><p class="sr-only" id="dungeon-depth"></p></div><dl><div><dt>Strength</dt><dd id="dungeon-strength"></dd></div><div><dt>Actions</dt><dd id="dungeon-actions"></dd></div><div><dt>Gold found</dt><dd id="dungeon-gold"></dd></div></dl><button class="mute-button" data-mute aria-label="Mute sound"></button></header>
    <div class="dungeon-stage"><p class="dungeon-toast" role="status"></p></div><section class="dungeon-sheet"></section>`;
  document.body.append(root);
  const $=q=>root.querySelector(q),stage=$('.dungeon-stage'),sheet=$('.dungeon-sheet'),toast=$('.dungeon-toast');
  let scene=null,working=false,ending=null,opening=0;

  function render(){
    const view=getView();
    if(!view){if(ending)renderEnding();return;}
    $('#dungeon-name').textContent=view.name;$('#dungeon-strength').textContent=view.strength;$('#dungeon-actions').textContent=view.actions;$('#dungeon-gold').textContent=view.gold;
    $('#dungeon-depth').textContent=`Chamber ${Math.min(view.chambers,view.depth+1)} of ${view.chambers}`;
    $('.dungeon-path').innerHTML=Array.from({length:view.chambers},(_,i)=>`<li class="${i<view.depth?'is-done':i===view.depth?'is-here':''}${i===view.chambers-1?' is-guardian':''}"></li>`).join('');
    if(view.treasures){
      sheet.innerHTML=`<h3>The guardian is beaten. Take one:</h3><div class="dungeon-doors">${view.treasures.map(t=>`<button class="dungeon-card is-treasure" data-treasure="${t.id}" ${working?'disabled':''}><span class="dungeon-icon" aria-hidden="true">${t.icon}</span><strong>${esc(t.name)}</strong><small>${esc(t.description)}</small></button>`).join('')}</div>`;return;
    }
    const last=view.depth===view.chambers-1,spent=!view.doors.some(d=>d.allowed);
    sheet.innerHTML=`${last?'':`<p class="dungeon-below">${esc(view.guardian.name)} waits in chamber ${view.chambers} with ${TROOP_NAMES[view.guardian.troop].toLowerCase()}.</p>`}
      <div class="dungeon-doors" data-count="${view.doors.length}">${view.doors.map(door=>{
        const w=doorWords(door,view.troops);
        return `<button class="dungeon-card" data-door="${door.id}" ${working||!door.allowed?'disabled':''}><span class="dungeon-icon" aria-hidden="true">${door.troop?TROOP_ICONS[door.troop]:ICONS[door.kind]}</span><strong>${esc(w.title)}</strong><b>${esc(w.gain)}</b><small>${esc(w.cost)}</small>${w.match?`<small data-good="${w.match.good}">${w.match.text}</small>`:''}${door.driven?`<small class="is-danger">${door.driven}% driven out</small>`:''}</button>`;}).join('')}</div>
      ${spent?'<p class="dungeon-below">No actions left this year. Time to climb out.</p>':''}
      ${view.healers===null?'':`<button class="dungeon-leave" data-dungeon="heal" ${working||!view.healers?'disabled':''}>${view.healers?`Use the healers: +${view.healers} strength`:'Healers ready: you are at full strength'}</button>`}
      <button class="dungeon-leave${spent?' primary':''}" data-dungeon="leave" ${working?'disabled':''}>${view.depth?`Leave with ${view.gold} gold`:'Leave'}</button>`;
  }
  function renderEnding(){
    const {title,text,driven}=ending;
    sheet.innerHTML=`<div class="dungeon-end" data-driven="${Boolean(driven)}"><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="primary" data-dungeon="close">Back to the map</button></div>`;
    $('[data-dungeon=close]').focus({preventScroll:true});
  }
  function say(text){toast.textContent=text;toast.classList.remove('is-shown');void toast.offsetWidth;toast.classList.add('is-shown');}
  function paint(){const view=getView();if(view)scene?.setChamber({doors:view.doors,treasure:Boolean(view.treasures)});}

  async function act(order,index=null){
    if(working)return;const before=getView();working=true;toast.classList.remove('is-shown');render();
    let result=false;
    try{if(index!==null)await scene?.enter(index);result=await order();}finally{working=false;}
    if(!root.open)return;
    // A door that led to a fight has already been heard in the battle.
    cue(!result?'no':result.description?'level':result.trapped||result.driven?'thud':result.healed?'reward':result.gold?'coins':'build');
    const view=getView();
    if(!view&&result){
      if(result.driven)ending={title:'Driven out',text:`Your commander is wounded. You keep ${result.kept} gold. They camp at the ruin, safe until the year turns.`,driven:true};
      else if(result.description)ending={title:result.name,text:`${result.description} You climb out with ${before.gold+(result.id==='hoard'?result.gold:0)} gold.`};
      else{close();return;}
      scene?.setChamber({doors:[],treasure:!result.driven});render();return;
    }
    if(!view){close();return;}
    render();paint();say(result?describe(result):'That could not be done.');
    sheet.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b||working)return;
    if(b.dataset.door){const id=Number(b.dataset.door),index=getView().doors.findIndex(d=>d.id===id);act(()=>openDoor(id),index);}
    else if(b.dataset.treasure)act(()=>take(b.dataset.treasure));
    else if(b.dataset.dungeon==='heal')act(heal);
    else if(b.dataset.dungeon==='leave')act(leave);
    else if(b.dataset.dungeon==='close')close();
  });
  // Escape only closes the last card: a banner underground has to choose.
  root.addEventListener('cancel',event=>{event.preventDefault();if(ending&&!working)close();});
  async function open(){
    if(root.open||!getView())return;
    ending=null;root.showModal();render();const own=++opening,settings=getSettings();if(settings.renderer==='2d')return;
    try{
      const {createDungeonScene}=await import('./dungeon-scene.mjs');if(own!==opening||!root.open)return;
      const drop=()=>{scene?.dispose();scene=null;root.classList.remove('has-scene');};
      scene=createDungeonScene(stage,{reducedMotion:Boolean(settings.reducedMotion),onError:drop});root.classList.add('has-scene');paint();
    }catch(error){console.warn('The dungeon is shown without its picture.',error);scene?.dispose();scene=null;}
  }
  function close(){if(!root.open)return;opening++;scene?.dispose();scene=null;root.classList.remove('has-scene');ending=null;root.close();onClose();}
  return {open,close,isOpen:()=>root.open,getDiagnostics:()=>({open:root.open,working,ending:Boolean(ending),scene:scene?.getDiagnostics()||null})};
}
