import {TROOPS,TROOP_NAMES,planBattle,describeResult,matchup} from './battle-plan.mjs';
import {cue,setMood} from './sound.mjs';

const ROUND_CUES={bow:['arrows','thud'],horse:['charge','clash'],spear:['advance','clash']};
const SPEED_KEY='banner-season-battle-speed-v1';
export const TROOP_ICONS=Object.freeze({
  spear:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 16 8M14 4l6 0 0 6-6 0z"/></svg>',
  bow:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3c13 3 13 15 0 18M7 3v18M3 12h17m-4-4 4 4-4 4"/></svg>',
  horse:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21c0-6 3-7 3-10l-5 2-2-3 7-6 1-2 2 2c5 1 7 6 7 17z"/></svg>'
});

/** The troop advantage that matters most, in one line. */
export function matchupLine(yours,theirs){
  const best=yours&&theirs?matchup(yours,theirs):null;
  return best?`<p class="matchup-line" data-good="${best.good}">${best.text}</p>`:'';
}
/** Both sides' troops, for the attack sheet's numbers. */
export function matchupMarkup(yours,theirs){
  if(!yours||!theirs)return '';
  const line=(name,troops)=>{const sum=TROOPS.reduce((n,k)=>n+(troops[k]||0),0)||1;return `<span class="matchup-side"><b>${name}</b>${TROOPS.map(k=>`<span class="matchup-troop" title="${TROOP_NAMES[k]}">${TROOP_ICONS[k]}<span class="matchup-name">${TROOP_NAMES[k]} </span>${Math.round((troops[k]||0)/sum*100)}%</span>`).join('')}</span>`;};
  return `<div class="matchup">${line('You',yours)}${line('Them',theirs)}</div>`;
}

/** Shows a fight that has already been resolved. Resolves when the player continues. */
export function createBattleStage({getReducedMotion=()=>false}={}){
  let active=null,last=null;
  const dialog=document.createElement('dialog');
  dialog.id='battle-stage';dialog.className='battle-stage';dialog.setAttribute('aria-label','Battle');dialog.tabIndex=-1;
  const side=key=>`<section class="battle-side" data-side="${key}"><h2></h2><span class="battle-strength"></span><div class="battle-troops">${TROOPS.map(k=>`<div class="battle-troop" data-troop="${k}" title="${TROOP_NAMES[k]}">${TROOP_ICONS[k]}<span class="battle-bar"><i></i></span><span class="battle-count"></span></div>`).join('')}</div></section>`;
  dialog.innerHTML=`<div class="battle-field"></div><div class="battle-numbers" aria-hidden="true"></div>${side('enemy')}<div class="battle-middle"><div id="battle-round" class="battle-round" role="status"></div></div><div class="battle-foot"><div class="battle-controls"><button class="mute-button" data-mute aria-label="Mute sound"></button><button data-battle="speed" aria-pressed="false" aria-label="Double speed">2×</button><button data-battle="skip">Skip</button></div><section class="battle-result" hidden><h1></h1><p></p><ul class="battle-rewards"></ul><button data-battle="continue">Continue</button></section>${side('you')}</div>`;
  document.body.append(dialog);
  const $=q=>dialog.querySelector(q),field=$('.battle-field'),numbers=$('.battle-numbers'),caption=$('#battle-round'),result=$('.battle-result'),controls=$('.battle-controls'),speedButton=$('[data-battle=speed]');
  let fast=false;try{fast=localStorage.getItem(SPEED_KEY)==='2';}catch{}

  function paintSide(key,troops){
    const {start}=active.plan.sides[key],root=$(`.battle-side[data-side=${key}]`);
    root.querySelector('.battle-strength').textContent=TROOPS.reduce((n,k)=>n+troops[k],0);
    for(const k of TROOPS){
      const row=root.querySelector(`[data-troop=${k}]`);
      row.dataset.empty=String(!troops[k]);row.querySelector('i').style.transform=`scaleX(${start[k]?troops[k]/start[k]:0})`;
      row.querySelector('.battle-count').textContent=troops[k];row.setAttribute('aria-label',`${TROOP_NAMES[k]} ${troops[k]} of ${start[k]}`);
    }
  }
  function pop(key,k,amount){
    const at=active.view?.locate(key,k);if(!at)return;
    const el=document.createElement('span');el.className='battle-number';el.dataset.side=key;el.textContent=`−${amount}`;el.style.left=`${at.x}px`;el.style.top=`${at.y}px`;
    el.addEventListener('animationend',()=>el.remove());numbers.append(el);
  }
  function tick(t){
    const record=active;if(!record||record.finished)return;
    const {plan,times}=record;
    let title='';
    plan.rounds.forEach((round,i)=>{
      // A skipped fight jumps to its result, so only blows happening now are heard.
      const [begins,lands]=ROUND_CUES[round.troop];
      if(t>=times[i].start){title=round.title;if(record.begun<=i){record.begun=i+1;if(t<times[i].hit)cue(begins);}}
      if(t<times[i].hit||record.landed>i)return;
      record.landed=i+1;if(t<times[i].hit+.4)cue(lands);
      for(const key of ['you','enemy']){
        paintSide(key,round.after[key]);
        for(const k of TROOPS)if(round.hits[key].troops[k])pop(key,k,round.hits[key].troops[k]);
      }
    });
    if(caption.textContent!==title)caption.textContent=title;
  }
  function showResult(){
    const record=active;if(!record||record.finished)return;
    record.finished=true;setMood('battle',false);cue({victory:'victory',defeat:'defeat'}[record.plan.outcome]||'standoff');
    const {plan}=record,words=describeResult(plan);
    for(const key of ['you','enemy'])paintSide(key,plan.rounds.at(-1)?.after[key]||plan.sides[key].start);
    numbers.replaceChildren();caption.textContent='';controls.hidden=true;
    result.dataset.outcome=plan.outcome;result.querySelector('h1').textContent=words.title;
    result.querySelector('p').textContent=`${words.text} You lost ${words.lost}, they lost ${words.dealt}.`;
    result.querySelector('ul').replaceChildren(...[...words.gains.map(text=>[text,'gain']),...words.costs.map(text=>[text,'cost'])].map(([text,kind])=>{const li=document.createElement('li');li.className=kind;li.textContent=text;return li;}));
    result.querySelector('ul').hidden=!words.gains.length&&!words.costs.length;
    result.hidden=false;$('[data-battle=continue]').focus({preventScroll:true});
  }
  function close(){
    if(dialog.open)dialog.close();
    if(!active)return;
    const record=active;active=null;setMood('battle',false);
    if(record.view){last={...record.view.getDiagnostics(),disposed:true};record.view.dispose();}
    field.replaceChildren();numbers.replaceChildren();record.resolve();
  }
  function applySpeed(){speedButton.setAttribute('aria-pressed',String(fast));active?.view?.setSpeed(fast?2:1);}
  speedButton.addEventListener('click',()=>{fast=!fast;try{localStorage.setItem(SPEED_KEY,fast?'2':'1');}catch{}applySpeed();});
  $('[data-battle=skip]').addEventListener('click',()=>{if(active?.view)active.view.finish();showResult();});
  $('[data-battle=continue]').addEventListener('click',close);
  // Escape first jumps to the result, then closes.
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(active&&!active.finished){active.view?.finish();showResult();}else close();});
  dialog.addEventListener('close',()=>{if(!dialog.open)close();});

  async function play(battle){
    if(active)return;
    const plan=planBattle(battle);let resolve;const completion=new Promise(done=>{resolve=done;});
    const record={plan,resolve,view:null,landed:0,begun:0,finished:false,times:[]};active=record;
    for(const key of ['you','enemy']){$(`.battle-side[data-side=${key}] h2`).textContent=battle[key].name;paintSide(key,plan.sides[key].start);}
    caption.textContent='';result.hidden=true;controls.hidden=false;
    dialog.showModal();dialog.focus({preventScroll:true});setMood('battle',true);if(!getReducedMotion())cue('battle');
    try{
      const {createBattleScene,battleTimes}=await import('./battle-scene-3d.mjs');
      if(active!==record)return completion;
      record.times=battleTimes(plan);
      if(!record.finished){
        record.view=createBattleScene(field,plan,{reducedMotion:Boolean(getReducedMotion()),onTick:tick,onDone:showResult,onError:showResult});
        applySpeed();
      }
    }catch{if(active===record)showResult();}
    return completion;
  }
  return {play,close,seek:t=>active?.view?.seek(t),
    dispose(){close();dialog.remove();},
    getDiagnostics:()=>({open:dialog.open,active:Boolean(active),finished:Boolean(active?.finished),view:active?.view?.getDiagnostics()||null,last})};
}
