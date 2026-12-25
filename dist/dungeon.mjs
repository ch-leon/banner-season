// Dungeons under the two ruins. Core games only; classic games keep the old
// expedition. An army goes down in one visit: five chambers, a choice of door
// before each, and a guardian in the last. Numbers live here.
import {clamp,distance,note,person,uid} from './core.mjs';
import {combatNumbers} from './engine.mjs';
import {openBattle} from './battle-record.mjs';
import {cardModifiers,recordCardEvent} from './cards.mjs';
import {recordPersonalExpedition} from './personal-goals.mjs';
import {completeQuest} from './campaign.mjs';
import {isCore} from './rules.mjs';

export const DUNGEON=Object.freeze({
  chambers:5, enterCost:2, chamberCost:1,
  floor:10,          // strength at which a banner is driven out
  keep:.5,           // share of the gold a driven-out banner still carries
  closedYears:3, clearedYears:5,
  guards:{base:46,perChamber:6,perTier:9,spread:.3},
  guardian:{base:108,perTier:14,spread:.15},
  trap:{chance:40,low:8,high:18},
  spring:22,
  healers:{price:30,heal:30}, // hired at the door, used once below
  gold:{guards:[8,3],chest:[6,2],guardian:20}, // first chamber, then more for each one deeper
  hoard:60, lesson:2, strike:3, healing:8, harvest:2
});
const MIX=Object.freeze({spear:{spear:70,bow:15,horse:15},bow:{spear:15,bow:70,horse:15},horse:{spear:15,bow:15,horse:70}});
const TROOPS=['horse','spear','bow'];
export const GUARDIANS=Object.freeze({spear:'The Stone Captain',bow:'The Pale Archer',horse:'The Drowned Rider'});
const GUARDS=Object.freeze({spear:'Stone spears',bow:'Bone archers',horse:'Grave riders'});
/** Relics serve the whole realm for the rest of the campaign. */
export const RELICS=Object.freeze([
  {id:'dawn-standard',name:'Dawn Standard',icon:'⚑',description:`All your armies strike ${DUNGEON.strike} harder.`},
  {id:'harvest-idol',name:'Harvest Idol',icon:'❦',description:`Each of your towns earns ${DUNGEON.harvest} more gold a year.`},
  {id:'moon-bell',name:'Moon Bell',icon:'◒',description:`Your armies recover ${DUNGEON.healing} more strength a year.`}
].map(Object.freeze));
const HOARD=Object.freeze({id:'hoard',name:'The hoard',icon:'◈',description:`Take ${DUNGEON.hoard} gold.`});
const LESSONS=Object.freeze({id:'lessons',name:'War scrolls',icon:'✎',description:`Your heir gains ${DUNGEON.lesson} leadership and ${DUNGEON.lesson} martial.`});
const DRILL=Object.freeze({id:'drill',name:'Old drills',icon:'✦',description:'This army gains the experience of 3 victories.'});

// Each layout and roll is a function of the ruin's own seed, so reloading
// cannot change it and the campaign's dice are never touched.
const roll=(seed,...parts)=>{let n=seed>>>0;for(const p of parts)n=Math.imul(n^(p+0x9e37)>>>0,2654435761)>>>0,n=(n^n>>>15)>>>0,n=Math.imul(n,2246822519)>>>0,n=(n^n>>>13)>>>0;return n/4294967296;};
const nextSeed=seed=>Math.max(1,Math.floor(roll(seed,77)*4294967295));
const isRuin=p=>p.type==='ruin';
const running=s=>s.expedition?.dungeon?s.expedition:null;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

/** Gives ruins their dungeon. Safe on saves from before dungeons existed. */
export function ensureDungeons(s,{validate=false}={}){
  if(!isCore(s))return;
  s.relics??=[];
  s.pois.filter(isRuin).forEach((p,i)=>{
    p.dungeon??={tier:1,seed:Math.max(1,Math.floor(roll(s.rng,i,p.x,p.y)*4294967295))};
    if(p.done)p.dungeon.opens??=s.year+2;
  });
  if(!validate)return;
  const ok=Array.isArray(s.relics)&&new Set(s.relics).size===s.relics.length&&s.relics.every(id=>RELICS.some(r=>r.id===id))
    &&s.pois.filter(isRuin).every(({dungeon:d})=>d&&integer(d.tier,1,1000)&&integer(d.seed,1,4294967295)&&(d.opens===undefined||integer(d.opens,1,20000))&&(d.camp===undefined||typeof d.camp?.armyId==='string'&&[d.camp.x,d.camp.y,d.camp.year].every(Number.isInteger)));
  const ex=running(s),d=ex?.dungeon;
  const fine=!ex||s.pois.some(p=>p.id===ex.poiId&&isRuin(p))&&s.armies.some(a=>a.id===ex.armyId)&&integer(ex.depth,0,DUNGEON.chambers)&&Number.isFinite(ex.loot)&&ex.loot>=0&&integer(d.seed,1,4294967295)&&integer(d.tier,1,1000)&&[d.treasure,d.healers].every(v=>v===undefined||typeof v==='boolean');
  if(!ok||!fine)throw new Error('Saved dungeon is invalid.');
}

// Four of these pairs come up in each visit, in any order.
const PAIRS=[['guards','chest'],['guards','spring'],['armoury','chest'],['guards','armoury'],['guards','guards']];
function doorsFor({seed,tier},chamber){
  if(chamber===DUNGEON.chambers)return [guardianDoor({seed,tier})];
  const order=PAIRS.map((pair,i)=>({pair,at:roll(seed,1,i)})).sort((a,b)=>a.at-b.at),pair=[...order[chamber-1].pair];
  if(roll(seed,2,chamber)<.5)pair.reverse();
  const first=Math.floor(roll(seed,3,chamber)*3);
  return pair.map((kind,i)=>{
    const door={id:i,kind,chamber,gold:0};
    if(kind==='guards'){
      const {base,perChamber,perTier,spread}=DUNGEON.guards,mid=base+perChamber*chamber+perTier*(tier-1);
      return {...door,troop:TROOPS[(first+i)%3],low:Math.round(mid*(1-spread)),high:Math.round(mid*(1+spread)),gold:step(DUNGEON.gold.guards,chamber)+3*(tier-1)};
    }
    return kind==='chest'?{...door,gold:step(DUNGEON.gold.chest,chamber)+3*(tier-1)}:door;
  });
}
const step=([first,more],chamber)=>first+more*(chamber-1);
function guardianDoor({seed,tier}){
  const {base,perTier,spread}=DUNGEON.guardian,mid=base+perTier*(tier-1);
  return {id:0,kind:'guardian',chamber:DUNGEON.chambers,troop:TROOPS[Math.floor(roll(seed,4)*3)],low:Math.round(mid*(1-spread)),high:Math.round(mid*(1+spread)),gold:DUNGEON.gold.guardian+3*(tier-1)};
}

/** Fights to the end on paper. The numbers are the same as on the map. */
export function fightToEnd(s,army,{hp,troops,x=army.x,y=army.y}){
  const you={...army},foe={x,y,hp,troops};
  for(let i=0;i<30&&foe.hp>0&&you.hp>DUNGEON.floor;i++){
    const n=combatNumbers(s,you,foe);
    foe.hp-=n.dealt;you.hp-=n.received;
  }
  const won=foe.hp<=0&&you.hp>=DUNGEON.floor;
  return {won,left:won?you.hp:Math.min(army.hp,DUNGEON.floor),foe:Math.max(0,foe.hp),lost:army.hp-(won?you.hp:Math.min(army.hp,DUNGEON.floor))};
}
const trapChance=s=>Math.max(5,DUNGEON.trap.chance-cardModifiers(s,s.ruler).expeditionRisk);
/** What a door may cost, from every strength its guards could have. */
function forecast(s,army,door){
  if(door.troop){
    const runs=[];for(let hp=door.low;hp<=door.high;hp++)runs.push(fightToEnd(s,army,{hp,troops:MIX[door.troop]}));
    const lost=runs.map(r=>r.lost);
    return {low:Math.min(...lost),high:Math.max(...lost),driven:Math.round(runs.filter(r=>!r.won).length/runs.length*100)};
  }
  if(door.kind==='chest'){
    const {low,high}=DUNGEON.trap,trap=trapChance(s),span=high-low+1,fatal=Math.max(0,Math.min(span,high-(army.hp-DUNGEON.floor)));
    return {low,high,trap,driven:Math.round(trap*fatal/span)};
  }
  return {low:0,high:0,driven:0};
}

const deny=reason=>({allowed:false,reason});
export function dungeonInfo(s,poiId,armyId=s.selectedArmy){
  const poi=s.pois.find(p=>p.id===poiId),a=s.armies.find(a=>a.id===armyId),leader=person(s,a?.leaderId);
  if(!isCore(s)||!poi||!isRuin(poi)||s.campaign.ended)return deny('There is no dungeon here.');
  if(s.expedition)return deny('A banner is already underground.');
  if(poi.done)return deny(`Closed until year ${poi.dungeon.opens}.`);
  if(!a||a.hp<=0||!leader||['Deceased','Rebel','Exiled'].includes(leader.role)||leader.awayUntil>=s.year)return deny('Choose an army first.');
  if(distance(a,poi)>1)return {...deny('March beside it first.'),far:true};
  if(a.hp<=DUNGEON.floor*2)return deny('This army is too weak to go down.');
  if(a.ap<DUNGEON.enterCost+DUNGEON.chamberCost)return deny(`Needs ${DUNGEON.enterCost+DUNGEON.chamberCost} actions.`);
  return {allowed:true,reason:'',chambers:Math.min(DUNGEON.chambers,Math.floor((a.ap-DUNGEON.enterCost)/DUNGEON.chamberCost))};
}
/** What anyone can see from the map: who waits below, and when it reopens. */
export function ruinView(s,poi){
  if(!isCore(s)||!poi?.dungeon)return null;
  const g=guardianDoor(poi.dungeon);
  return {tier:poi.dungeon.tier,open:!poi.done,opens:poi.dungeon.opens??null,guardian:GUARDIANS[g.troop],troop:g.troop,troops:MIX[g.troop]};
}
export function enterDungeon(s,poiId,armyId=s.selectedArmy,{healers=false}={}){
  if(!dungeonInfo(s,poiId,armyId).allowed||healers&&s.gold<DUNGEON.healers.price)return false;
  const a=s.armies.find(a=>a.id===armyId),poi=s.pois.find(p=>p.id===poiId);
  a.ap-=DUNGEON.enterCost;if(healers)s.gold-=DUNGEON.healers.price;
  s.expedition={poiId,armyId:a.id,party:[a.leaderId],depth:0,loot:0,risk:0,findings:[],dungeon:{seed:poi.dungeon.seed,tier:poi.dungeon.tier,...(healers?{healers:true}:{})}};
  note(s,`${person(s,a.leaderId).name} leads the banner down into ${poi.name}.`,'expedition');
  return true;
}
function treasures(s,ex){
  const index=s.pois.filter(isRuin).findIndex(p=>p.id===ex.poiId),left=[...RELICS.slice(index),...RELICS.slice(0,index)].filter(r=>!s.relics.includes(r.id));
  return [left[0]||DRILL,s.heir&&ex.dungeon.tier%2===1?LESSONS:HOARD];
}
export function dungeonView(s){
  const ex=running(s);if(!ex)return null;
  const a=s.armies.find(a=>a.id===ex.armyId),leader=person(s,a.leaderId),poi=s.pois.find(p=>p.id===ex.poiId),d=ex.dungeon,cleared=ex.depth>=DUNGEON.chambers;
  const guardian=guardianDoor(d);
  return {name:poi.name,tier:d.tier,depth:ex.depth,chambers:DUNGEON.chambers,gold:ex.loot,strength:a.hp,actions:a.ap,leader:leader.name,troops:a.troops,
    guardian:{name:GUARDIANS[guardian.troop],troop:guardian.troop},healers:d.healers?Math.min(DUNGEON.healers.heal,100-a.hp):null,treasures:d.treasure?treasures(s,ex):null,
    doors:cleared?[]:doorsFor(d,ex.depth+1).map(door=>({...door,name:door.kind==='guardian'?GUARDIANS[door.troop]:door.kind==='guards'?GUARDS[door.troop]:null,troops:door.troop?MIX[door.troop]:null,heal:door.kind==='spring'?Math.min(DUNGEON.spring,100-a.hp):0,...forecast(s,a,door),allowed:a.ap>=DUNGEON.chamberCost}))};
}
/** Goes through a door. Returns what happened behind it, or false. */
export function openDoor(s,id){
  const ex=running(s),a=ex&&s.armies.find(a=>a.id===ex.armyId);
  if(!ex||s.campaign.ended||ex.depth>=DUNGEON.chambers||a.ap<DUNGEON.chamberCost)return false;
  const door=doorsFor(ex.dungeon,ex.depth+1).find(d=>d.id===id);if(!door)return false;
  const poi=s.pois.find(p=>p.id===ex.poiId),leader=person(s,a.leaderId),{seed}=ex.dungeon,before=a.hp;
  a.ap-=DUNGEON.chamberCost;
  const result={kind:door.kind,troop:door.troop||null,gold:door.gold,lost:0,healed:0,trapped:false,driven:false};
  if(door.troop){
    const hp=door.low+Math.floor(roll(seed,5,door.chamber,id)*(door.high-door.low+1)),fight=fightToEnd(s,a,{hp,troops:MIX[door.troop]});
    const name=door.kind==='guardian'?GUARDIANS[door.troop]:GUARDS[door.troop];
    const battle=openBattle(s,{attacker:'you',terrain:'ruin',you:{unit:a,name:`${leader.name}’s banner`,commanderId:a.leaderId},enemy:{unit:{id:door.kind==='guardian'?'guardian':null,hp,troops:MIX[door.troop]},name}});
    a.hp=fight.left;battle.you.after=a.hp;battle.enemy.after=fight.foe;
    if(fight.won){battle.gold=door.gold;a.veteran=(a.veteran||0)+1;}else{battle.retreated=true;result.driven=true;}
  }else if(door.kind==='chest'){
    const {low,high}=DUNGEON.trap;
    if(roll(seed,6,door.chamber,id)*100<trapChance(s)){
      result.trapped=true;a.hp-=low+Math.floor(roll(seed,7,door.chamber,id)*(high-low+1));
      if(a.hp<DUNGEON.floor){a.hp=DUNGEON.floor;result.driven=true;}
    }
  }else if(door.kind==='spring'){a.hp=clamp(a.hp+DUNGEON.spring);result.healed=a.hp-before;}
  else a.veteran=(a.veteran||0)+1;
  result.lost=Math.max(0,before-a.hp);leader.stress=clamp(leader.stress+4);
  if(result.driven){
    result.gold=0;result.kept=Math.floor(ex.loot*DUNGEON.keep);s.gold+=result.kept;leader.injury=Math.max(leader.injury||0,2);
    note(s,`${leader.name} is driven out of ${poi.name}, wounded, with ${result.kept} gold. Camped at the ruin, they are safe until the year turns.`,'expedition');
    finish(s,ex,poi);return result;
  }
  ex.loot+=door.gold;ex.depth++;
  if(door.kind==='guardian'){ex.dungeon.treasure=true;s.traditions.valor++;leader.deeds.push(`Beat ${GUARDIANS[door.troop]} under ${poi.name} in year ${s.year}`);}
  note(s,`Chamber ${ex.depth} of ${poi.name}: ${describe(result)}`,'expedition');
  return result;
}
/** The hired healers work once, between chambers. */
export function useHealers(s){
  const ex=running(s),a=ex&&s.armies.find(a=>a.id===ex.armyId);if(!ex?.dungeon.healers||ex.dungeon.treasure||a.hp>=100)return false;
  const before=a.hp;delete ex.dungeon.healers;a.hp=clamp(a.hp+DUNGEON.healers.heal);return {kind:'healers',healed:a.hp-before};
}
/** One short line for what a chamber did. */
export function describe(r){
  if(r.driven)return `Driven out. You keep ${r.kept} gold.`;
  if(r.kind==='healers')return `The healers do their work. +${r.healed} strength.`;
  if(r.troop)return `${r.kind==='guardian'?'The guardian falls':'The way is clear'}. +${r.gold} gold${r.lost?`, −${r.lost} strength`:''}.`;
  if(r.kind==='chest')return r.trapped?`A trap! −${r.lost} strength, +${r.gold} gold.`:`+${r.gold} gold, and no trap.`;
  return r.kind==='spring'?`Clear water. +${r.healed} strength.`:'Old weapons to train with. +1 experience.';
}
export function takeTreasure(s,id){
  const ex=running(s);if(!ex?.dungeon.treasure)return false;
  const pick=treasures(s,ex).find(t=>t.id===id);if(!pick)return false;
  const a=s.armies.find(a=>a.id===ex.armyId),leader=person(s,a.leaderId),poi=s.pois.find(p=>p.id===ex.poiId);
  if(id==='hoard')ex.loot+=DUNGEON.hoard;
  else if(id==='drill')a.veteran=(a.veteran||0)+3;
  else if(id==='lessons'){const heir=person(s,s.heir);for(const k of ['leadership','martial'])heir.attrs[k]=clamp(heir.attrs[k]+DUNGEON.lesson,1,12);heir.deeds.push(`Studied the scrolls of ${poi.name}`);}
  else{
    s.relics.push(id);const bonus=leader.attrs.leadership<12?1:0;
    s.heirlooms.push({id:uid(s,'relic'),name:pick.name,holderId:leader.id,bonus:1,appliedBonus:bonus,history:[`Recovered from ${poi.name} by ${leader.name}, year ${s.year}`]});
    leader.attrs.leadership=clamp(leader.attrs.leadership+1,1,12);
  }
  note(s,`${leader.name} brings ${pick.name} out of ${poi.name}. ${pick.description}`,'milestone');
  completeQuest(s,'relic');
  delete ex.dungeon.treasure;leave(s,ex,poi);return pick;
}
export function leaveDungeon(s){
  const ex=running(s);if(!ex||ex.dungeon.treasure)return false;
  leave(s,ex,s.pois.find(p=>p.id===ex.poiId));return true;
}
function leave(s,ex,poi){
  s.gold+=ex.loot;note(s,`The banner climbs out of ${poi.name} with ${ex.loot} gold.`,'expedition');finish(s,ex,poi);
}
function finish(s,ex,poi){
  // Looking in from the first stair does not wake the ruin.
  if(ex.depth>0||ex.party.some(id=>person(s,id)?.injury>=2)){
    const cleared=ex.depth>=DUNGEON.chambers;
    poi.done=true;poi.dungeon={tier:poi.dungeon.tier+(cleared?1:0),seed:nextSeed(ex.dungeon.seed),opens:s.year+(cleared?DUNGEON.clearedYears:DUNGEON.closedYears)};
    const a=s.armies.find(a=>a.id===ex.armyId);if(a)poi.dungeon.camp={armyId:a.id,x:a.x,y:a.y,year:s.year};
    if(ex.depth>0)recordCardEvent(s,'expedition',{poiId:poi.id});
    if(ex.depth>=2)recordPersonalExpedition(s,{partyIds:[...ex.party],poiId:poi.id,depth:Math.min(4,ex.depth)});
  }
  s.expedition=null;
}
/** Reopens ruins whose years have passed. */
export function yearDungeons(s){
  if(!isCore(s))return;
  for(const p of s.pois.filter(isRuin)){
    if(!p.done)continue;
    p.dungeon.opens??=s.year+2;if(p.dungeon.opens>s.year)continue;
    p.done=false;delete p.dungeon.opens;delete p.dungeon.camp;note(s,`${p.name} is open again. ${GUARDIANS[guardianDoor(p.dungeon).troop]} waits below.`,'discovery');
  }
}
const relic=(s,id)=>isCore(s)&&Boolean(s.relics?.includes(id));
export const relicStrike=s=>relic(s,'dawn-standard')?DUNGEON.strike:0;
export const relicHealing=s=>relic(s,'moon-bell')?DUNGEON.healing:0;
export const relicIncome=s=>relic(s,'harvest-idol')?DUNGEON.harvest:0;
/** Rivals cannot reach a banner below ground, or one that climbed out this
 * year and has not moved from the ruin since. */
export const underground=(s,army)=>running(s)?.armyId===army.id||sheltered(s,army);
export const sheltered=(s,army)=>isCore(s)&&s.pois.some(({dungeon:d})=>d?.camp&&d.camp.armyId===army.id&&d.camp.year===s.year&&d.camp.x===army.x&&d.camp.y===army.y);
