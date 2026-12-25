import {TROOP_ICONS,matchupMarkup} from './battle-stage.mjs';
import {BEATS,TROOP_NAMES} from './battle-plan.mjs';
import {DUNGEON,dungeonInfo,ruinView,RELICS} from './dungeon.mjs';
import {missionInfo,missionsView} from './missions.mjs';
import {isCore} from './rules.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const known=(s,p)=>!s.settings.fog||s.explored.includes(`${p.x},${p.y}`);
const counter=troop=>TROOP_NAMES[Object.keys(BEATS).find(k=>BEATS[k]===troop)];

/** The mission waiting on this tile, if the player can see it. */
export const missionAt=(s,tile)=>tile&&known(s,tile)?missionsView(s).find(m=>!m.travelling&&m.x===tile.x&&m.y===tile.y)||null:null;

/** Sheet for a ruin or mission tile: words, and the one order it offers.
 * `routed` leaves out advice to march there when the route is already shown. */
export function adventureSheet(s,tile,army,routed=false){
  if(!tile||!isCore(s)||!known(s,tile))return null;
  const mission=missionAt(s,tile);
  if(mission){
    const info=missionInfo(s,mission.id,army?.id),{fight}=info;
    return {html:`<strong>${esc(mission.title)}</strong><p>${esc(mission.text)}</p>${mission.troops?matchupMarkup(army?.troops,mission.troops):''}<p class="adventure-line"><b>${esc(mission.reward)}</b></p><p class="fine">${esc(mission.deadline)}${fight?.won?`. You would lose ${fight.lost} strength`:''}.</p>${info.allowed||routed&&info.far?'':`<p class="fine">${esc(info.reason)}</p>`}`,
      label:`${info.label} · ${info.cost} AP`,action:'doMission',id:mission.id,...info};
  }
  const poi=s.pois.find(p=>p.type==='ruin'&&p.x===tile.x&&p.y===tile.y),ruin=ruinView(s,poi);if(!ruin)return null;
  if(!ruin.open)return {html:`<strong>${esc(poi.name)}</strong><p>The way down has fallen in. It opens again in year ${ruin.opens}.</p>`,closed:true};
  const info=dungeonInfo(s,poi.id,army?.id);
  return {html:`<strong>${esc(poi.name)}${ruin.tier>1?` · level ${ruin.tier}`:''}</strong><p>A dungeon of ${DUNGEON.chambers} chambers. Leave whenever you like, or beat the guardian for its treasure.</p><p class="adventure-line">${TROOP_ICONS[ruin.troop]}<span>${esc(ruin.guardian)} leads ${TROOP_NAMES[ruin.troop].toLowerCase()}. ${counter(ruin.troop)} beat them.</span></p>${info.allowed?info.chambers<DUNGEON.chambers?`<p class="fine">You have the actions for ${info.chambers} chamber${info.chambers===1?'':'s'} this year.</p>`:'':routed&&info.far?'':`<p class="fine">${esc(info.reason)}</p>`}`,
    label:`Go down · ${DUNGEON.enterCost} AP`,action:'enterDungeon',id:poi.id,...info,extra:{label:`With healers · ${DUNGEON.healers.price} gold`,arg:'healers',allowed:info.allowed&&s.gold>=DUNGEON.healers.price,reason:`Heals ${DUNGEON.healers.heal} strength once, below ground.`}};
}
/** What is open and what has been won, for the journal. */
export function adventureJournal(s,button){
  if(!isCore(s))return '';
  const missions=missionsView(s),relics=RELICS.filter(r=>s.relics?.includes(r.id));
  return `${missions.map(m=>`<article class="quest-card" data-mission="${esc(m.id)}"><div class="eyebrow">MISSION · ${esc(m.deadline.toUpperCase())}</div><h3>${esc(m.title)}</h3><p>${esc(m.text)} ${esc(m.reward)}.</p>${button('Show on map','showPlace',`${m.x},${m.y}`)}</article>`).join('')}${relics.map(r=>`<article class="quest-card"><div class="eyebrow">RELIC</div><h3>${esc(r.name)}</h3><p>${esc(r.description)}</p></article>`).join('')}`;
}
