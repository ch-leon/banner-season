// The race for the valley in core games: eight towns that each teach the realm
// something, and rival houses that grow, march and can win. Numbers live here.
import {clamp,distance,isBlocked,note,rnd,uid} from './core.mjs';
import {isCore} from './rules.mjs';

const gift=(id,name,detail)=>Object.freeze({id,name,detail});
/** Held by you, a town's gift serves the whole realm. Lost with the town. */
export const TOWN_GIFTS=Object.freeze({
  mossfield:gift('bows','Fletchers','Your bows strike harder.'),
  rivergate:gift('tolls','River tolls','4 extra gold every year.'),
  fernhollow:gift('healers','Healers','Your armies recover 8 more strength every year.'),
  stonewick:gift('masons','Masons','Your towns hold 15 more garrison and rebuild it faster.'),
  pinewatch:gift('horses','Horse herds','Your cavalry strikes harder.'),
  'cedar-keep':gift('spears','Armoury','Your spears strike harder.'),
  reedmere:gift('stores','Storehouses','Reinforcing an army costs 5 less gold.')
});
export const VALLEY=Object.freeze({
  townsToWin:6,      // of eight, for you or for a rival house
  warnAt:4,          // a rival holding this many starts the warning
  warnYears:2,       // shortest gap between the warning and a rival win
  legacyTowns:4,     // towns the three-generations goal also asks for
  giftStrike:9,      // extra damage from an army made only of the taught troops
  tolls:4, healing:8, garrison:15, garrisonRepair:4, storesDiscount:5,
  reedPeace:6,       // the year House Reed's opening peace ends
  alarmAt:4,         // holding this many towns turns every house against you
  alarmMuster:2,     // years between new banners for an alarmed house
  truceStep:20,      // each treaty makes the next one dearer
  maxBanners:{gentle:3,standard:5,hard:5},
  garrisonLeft:25,   // strength an army leaves behind to hold a captured town
  walls:{rivergate:70,fernhollow:90,stonewick:105,pinewatch:105,'cedar-keep':130,reedmere:130},
  siege:{gentle:17,standard:23,hard:27},
  rivalStrikes:2,    // attacks one rival banner makes on your armies each year
  wallsStrike:14,    // strength a banner loses storming walls your army holds
  musterEvery:{gentle:5,standard:3,hard:2},
  bannerStrength:{gentle:45,standard:75,hard:85},
  villageCap:100, holdCap:130, wallRepair:8,
  assaultCost:3,     // action points to attack a town
  bannerCost:40, bannerUpkeep:6
});
const byDifficulty=(s,table)=>table[s.settings.difficulty]??table.standard;

// Ranges on the standard 11 x 11 map. Every town sits on the road network.
const SITES=[
  ['fernhollow','Fernhollow','neutral','balanced',[4,6],[9,10]],
  ['stonewick','Stonewick','neutral','balanced',[8,10],[5,6]],
  ['pinewatch','Pinewatch','cedar','balanced',[5,6],[0,2]],
  ['reedmere','Reedmere','reed','fortress',[9,10],[9,10]]
];
/** Adds the towns and banners that only core games have. Call before the map
 * is generated: roads are laid to every town. */
export function settleValley(s,coord,mix){
  const taken=()=>[...s.cities,...s.armies,...s.enemies];
  for(const [id,name,owner,specialty,xs,ys] of SITES){
    const spots=[];
    for(let x=xs[0];x<=xs[1];x++)for(let y=ys[0];y<=ys[1];y++){const p={x:coord(x),y:coord(y)};if(taken().every(t=>distance(t,p)>=(s.cities.includes(t)?2:1)))spots.push(p);}
    const p=spots[Math.floor(rnd(s)*spots.length)]||nearestOpen(s,{x:coord(xs[0]),y:coord(ys[0])},taken());
    s.cities.push({id,x:p.x,y:p.y,name,owner,guard:VALLEY.walls[id],specialty,governorId:null,history:owner==='neutral'?[]:[`Held by House ${owner==='cedar'?'Cedar':'Reed'} before Year 1.`],founder:owner==='neutral'?'villagers':owner});
  }
  for(const c of s.cities)c.guard=VALLEY.walls[c.id]??c.guard;
  const reed=s.cities.find(c=>c.id==='reedmere'),post=nearestOpen(s,reed,taken());
  s.enemies.push({id:'reed-banner',faction:'reed',name:'Reed wardens',x:post.x,y:post.y,hp:byDifficulty(s,VALLEY.bannerStrength),ap:s.settings.actions,troops:{...mix.spear},veteran:0});
}
function nearestOpen(s,from,taken){
  const size=s.mapSize,spots=[];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(taken.every(t=>t.x!==x||t.y!==y))spots.push({x,y});
  return spots.sort((a,b)=>distance(a,from)-distance(b,from)||a.y-b.y||a.x-b.x)[0];
}

const held=(s,owner)=>s.cities.filter(c=>c.owner===owner);
export const isHouse=(s,faction)=>(s.rivals||[]).some(r=>r.id===faction);
/** True while you hold the town that teaches this gift. */
export function hasGift(s,id){return isCore(s)&&s.cities.some(c=>c.owner==='you'&&TOWN_GIFTS[c.id]?.id===id);}
export const townGift=(s,cityId)=>isCore(s)?TOWN_GIFTS[cityId]||null:null;
/** Extra damage for your armies from what your towns teach. */
export function giftStrike(s,share){
  if(!isCore(s))return 0;
  return ['bow','horse','spear'].reduce((n,type)=>n+(hasGift(s,type+'s')?share[type]*VALLEY.giftStrike:0),0);
}
export const reinforceCost=s=>15-(hasGift(s,'stores')?VALLEY.storesDiscount:0);
export const bannerCost=s=>isCore(s)?VALLEY.bannerCost:25;
/** Yearly pay for every banner after the ruler's own. */
export const bannerUpkeep=s=>isCore(s)?VALLEY.bannerUpkeep*Math.max(0,s.armies.length-1):0;
export const giftIncome=s=>hasGift(s,'tolls')?VALLEY.tolls:0;
export const giftHealing=s=>hasGift(s,'healers')?VALLEY.healing:0;
export const giftGarrison=s=>hasGift(s,'masons')?{cap:VALLEY.garrison,repair:VALLEY.garrisonRepair}:{cap:0,repair:0};
/** What a treaty costs on top of its usual price. Peace buys time, not a win. */
export const treatyPremium=(s,rival)=>isCore(s)?VALLEY.truceStep*(rival.treaties||0):0;
export const signTreaty=(s,rival)=>{if(isCore(s))rival.treaties=(rival.treaties||0)+1;};
export const siegeDamage=s=>isCore(s)?byDifficulty(s,VALLEY.siege):20;

/** Set at the turn of a year, so taking a town never brings an instant reply. */
export const isAlarmed=s=>isCore(s)&&Number.isInteger(s.campaign.alarmYear);
function raiseAlarm(s){
  const enough=held(s,'you').length>=VALLEY.alarmAt;
  if(!enough){delete s.campaign.alarmYear;return;}
  if(isAlarmed(s))return;
  s.campaign.alarmYear=s.year;
  note(s,`You hold ${held(s,'you').length} towns, and the other houses are alarmed. They will raise banners faster and march on your realm. A truce still holds them back.`,'warning');
}

/** Where a house banner in a core game marches next, or null to hold. */
export function houseTarget(s,e,{peace,trait,homes,nearest}){
  const enemyNear=!peace&&nearest?distance(nearest,e):Infinity,home=[...homes].sort((a,b)=>distance(a,e)-distance(b,e))[0]||null;
  const holdHome=()=>home&&distance(home,e)>1?home:null;
  // A battered banner goes home to recover instead of fighting to the last.
  if(e.hp<30&&home)return holdHome();
  if(enemyNear<=2&&e.hp>=nearest.hp*.7)return nearest;
  if(!peace&&homes.some(c=>distance(c,nearest||{x:99,y:99})<=2)&&enemyNear<=5)return nearest;
  if(trait==='Thoughtful'&&(peace||!isAlarmed(s)))return holdHome();
  const lost=s.cities.filter(c=>c.founder===e.faction&&c.owner!==e.faction&&(c.owner!=='you'||!peace));
  const open=trait==='Steadfast'&&(peace||!isAlarmed(s))?lost:s.cities.filter(c=>c.owner==='neutral'||c.owner==='you'&&!peace);
  const crowd=c=>s.enemies.some(o=>o!==e&&o.faction===e.faction&&o.hp>0&&distance(o,c)<=1)?4:0;
  // Only one banner fits on a town, so waiting for a taken one would stall for good.
  const free=c=>!s.enemies.some(o=>o!==e&&o.hp>0&&distance(o,c)===0);
  return open.filter(free).sort((a,b)=>distance(a,e)+crowd(a)-distance(b,e)-crowd(b)||a.id.localeCompare(b.id))[0]||holdHome();
}

/** Yearly growth of walls and rival banners. Runs after banners refresh. */
export function yearValley(s,mix){
  if(!isCore(s))return;
  const quiet=s.year<=(s.settings.graceYears||0);
  for(const c of s.cities){
    // The first village waits for a new player through the quiet years.
    if(c.owner==='you'||quiet&&c.id==='mossfield')continue;
    c.guard=Math.max(c.guard,Math.min(c.owner==='neutral'?VALLEY.villageCap:VALLEY.holdCap,c.guard+VALLEY.wallRepair));
  }
  if(quiet)return;
  raiseAlarm(s);
  const musterGap=isAlarmed(s)?VALLEY.alarmMuster:byDifficulty(s,VALLEY.musterEvery);
  for(const r of s.rivals){
    const towns=held(s,r.id),banners=s.enemies.filter(e=>e.faction===r.id&&e.hp>0);
    for(const e of banners)e.hp=clamp(e.hp+2*towns.length);
    const room=Math.min(byDifficulty(s,VALLEY.maxBanners),towns.length+(s.settings.difficulty==='gentle'?0:1));
    if(!towns.length||banners.length>=room||s.year-(r.musteredYear||0)<musterGap)continue;
    const occupied=[...s.armies,...s.enemies];
    const seat=towns.find(c=>c.founder===r.id)||towns[0];
    const spots=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const p={x:seat.x+dx,y:seat.y+dy};if(!isBlocked(s,p.x,p.y)&&occupied.every(a=>a.x!==p.x||a.y!==p.y)&&!s.cities.some(c=>c!==seat&&c.x===p.x&&c.y===p.y))spots.push(p);}
    if(!spots.length)continue;
    r.musteredYear=s.year;
    const troops=['horse','spear','bow'][Math.floor(rnd(s)*3)],at=spots[0],house=r.name.replace(/^House /,'');
    s.enemies.push({id:uid(s,`${r.id}-banner`),faction:r.id,name:`${house} ${{horse:'riders',spear:'spears',bow:'archers'}[troops]}`,x:at.x,y:at.y,hp:clamp(byDifficulty(s,VALLEY.bannerStrength)+4*towns.length),ap:s.settings.actions,troops:{...mix[troops]},veteran:0});
    note(s,`${r.name} raises a new banner at ${seat.name}.`,'warning');
  }
}

/** The rival closest to winning, for the goal line and for warnings. */
export function valleyRace(s){
  if(!isCore(s))return null;
  const leader=s.rivals.map(r=>({id:r.id,name:r.name,towns:held(s,r.id).length})).sort((a,b)=>b.towns-a.towns)[0];
  return {yours:held(s,'you').length,total:s.cities.length,target:VALLEY.townsToWin,leader,warning:Boolean(leader&&leader.towns>=VALLEY.warnAt)};
}
/** Returns the winning house once it holds enough towns after fair warning. */
export function advanceRace(s){
  const race=valleyRace(s);if(!race)return null;
  const old=s.campaign.race,leader=race.leader;
  if(!race.warning){if(old)delete s.campaign.race;return null;}
  if(!old||old.houseId!==leader.id){
    s.campaign.race={houseId:leader.id,warnedYear:s.year};
    note(s,`${leader.name} holds ${leader.towns} of ${race.total} towns. At ${race.target} the valley is theirs. Take a town from them to break their grip.`,'warning');
    return null;
  }
  return leader.towns>=race.target&&s.year-old.warnedYear>=VALLEY.warnYears?leader:null;
}

/** Rejects damaged race records instead of guessing at them. */
export function validateValley(s){
  const year=n=>n===undefined||Number.isInteger(n)&&n>=0&&n<=s.year,race=s.campaign.race;
  const ok=s.rivals.every(r=>year(r.musteredYear)&&(r.treaties===undefined||Number.isInteger(r.treaties)&&r.treaties>=0&&r.treaties<=10000))
    &&s.enemies.every(e=>year(e.siegedYear)&&year(e.struckYear)&&(e.strikes===undefined||Number.isInteger(e.strikes)&&e.strikes>=0&&e.strikes<=100))
    &&(s.campaign.alarmYear===undefined||Number.isInteger(s.campaign.alarmYear)&&year(s.campaign.alarmYear))
    &&(race===undefined||race!==null&&typeof race==='object'&&isHouse(s,race.houseId)&&Number.isInteger(race.warnedYear)&&year(race.warnedYear));
  if(!ok)throw new Error('Saved valley race is invalid.');
}
