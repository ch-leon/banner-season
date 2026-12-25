import {checkpointRoleTime,bindRoleTime,validateRoleTime,beginRoleYear} from './action-time.mjs';
import {initializeAdultInitiatives,refreshAdultInitiatives,adultInitiativeStep,adultInitiativesHaveTime,validateAdultInitiatives,stopAdultInitiative,remainingRoleActions} from './adult-initiative.mjs';
export {initiativeView,manageInitiative} from './adult-initiative.mjs';
import {withExplorationTurn} from './exploration-authority.mjs';
import {ensureAppointments, appointmentFor, appointmentForPerson, governorTownReserved, appointmentActor, refreshGovernorActions, appointGovernor, appointDefender, appointExplorer, appointCampaign, reviseAppointment, endAppointment, appointmentStep} from './appointments.mjs';
export * from './appointments.mjs';
import {syncCharacterMessages, initializeCharacterKnowledge, ensureCharacterKnowledge, startKnowledge, ensureKnowledge, validateKnowledgeState, knowledgeView, beginObservation, endObservation, observe, witnessKnowledge, deliverReports, processAccounts, directionEstimate, personLocation, remotePerson, locallyKnown, characterKnowledgeView, observeExplorationEvidence, recordObservationEvidence} from './knowledge.mjs';
export * from './knowledge.mjs';
const autonomous = new WeakSet();
import {
  clamp, rnd, uid, note, person, ruler, living, distance, activeArmy,
  atCity, tile, isBlocked, ownedCities, canPlay, normalizePerson
} from './core.mjs';
import { initFamily, yearFamily, ensureSuccession, resolveDeath, keepHeir } from './family.mjs';
import {battleDeathRisk, ruthless} from './mortality.mjs';
import {openBattle} from './battle-record.mjs';
export {takeBattles} from './battle-record.mjs';
export * from './mortality.mjs';
import {activeIllness, validIllness, planIllnessCare} from './illness.mjs';
import {validPoliticalThreat} from './political-threat.mjs';
export {activePoliticalThreat, politicalThreatOutlook, politicalThreatRisk} from './political-threat.mjs';
import {ensureGrief} from './grief.mjs';
import {isCore,systemOn} from './rules.mjs';
export * from './rules.mjs';
import {settleValley,giftStrike,giftIncome,giftHealing,giftGarrison,reinforceCost,bannerCost,bannerUpkeep,siegeDamage,houseTarget,isHouse,yearValley,advanceRace,validateValley,VALLEY} from './valley.mjs';
export * from './valley.mjs';
import {ensureDungeons,yearDungeons,relicStrike,relicHealing,relicIncome,underground} from './dungeon.mjs';
export * from './dungeon.mjs';
import {ensureMissions,yearMissions,arriveMissions} from './missions.mjs';
export * from './missions.mjs';
export {activeIllness, illnessDeathRisk, illnessOutlook} from './illness.mjs';
import { initCampaign, yearCampaign, checkObjective, ensureStewardship, invalidateStewardship, validateAchievement, visitExplorationLandmark, enterExplorationRuin, explorationRuinChoice, explorationForecast } from './campaign.mjs';
import {reconcileCards, ensureLegacy, cardModifiers, recordCardEvent, applyCardYear} from './cards.mjs';
import {ensureRealm, applyRealmYear, realmTownEffects, realmYearEffects} from './realm.mjs';
import {ensureStories, yearStories} from './stories.mjs';
import {ensurePersonalGoals,evaluatePersonalGoals} from './personal-goals.mjs';
import {ensureNotices,recordNotices} from './notices.mjs';
export * from './notices.mjs';
export * from './personal-goals.mjs';
export * from './realm.mjs';
export * from './stories.mjs';
export * from './cards.mjs';
export * from './family.mjs';
export * from './campaign.mjs';
export { ruler, person, activeArmy, ownedCities, distance } from './core.mjs';

export const SIZE = 11;
export const MAP_SIZES = Object.freeze([SIZE, 17]);
const mapSize = s => s.mapSize || SIZE;
const mapCoordinate = (s, n) => Math.round(n * (mapSize(s) - 1) / (SIZE - 1));
const NEIGHBOURS = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({x, y}))).filter(p => p.x || p.y);
const MIXES = {
  balanced: {spear: 34, bow: 33, horse: 33},
  spear: {spear: 70, bow: 15, horse: 15},
  bow: {spear: 15, bow: 70, horse: 15},
  horse: {spear: 15, bow: 15, horse: 70}
};
const key = p => `${p.x},${p.y}`;
const selectedArmyId = s => knowledgeView(s).selectedArmy;
const armyById = (s, id = selectedArmyId(s)) => s.armies.find(a => a.id === id);
const settingsDefaults = {scenario:'valley', difficulty:'standard', ambition:'legacy', actions:8, lifespan:72, fog:true,mapSize:SIZE,mortality:'ruthless',rules:'classic'};
const enemyAt = (s,x,y) => s.enemies.find(e => e.hp > 0 && e.x === x && e.y === y);
const ownedAt = (s,x,y,except) => s.armies.find(a => a.id !== except && a.hp > 0 && a.x === x && a.y === y);
const nearHome = (s,a) => ownedCities(s).find(c => distance(c,a) <= 1);
const safeTile = (s,p,armyId) => !isBlocked(s,p.x,p.y) && !enemyAt(s,p.x,p.y) && !ownedAt(s,p.x,p.y,armyId);
const acting = (s,a) => canPlay(s) && a && (!appointmentFor(s,a.id)||autonomous.has(s)) && a.hp > 0 && person(s,a.leaderId) && !['Deceased','Rebel','Exiled'].includes(person(s,a.leaderId).role) && !(person(s,a.leaderId).awayUntil >= s.year) && !s.expedition?.party?.includes(a.leaderId);

function reveal(s,a,radius=2) {
  if(appointmentFor(s,a.id)&&!locallyKnown(s,a))return;
  const seen = new Set(s.explored || []);
  for (const t of s.map) if (distance(t,a) <= radius) seen.add(key(t));
  s.explored = [...seen];
}
function known(s,x,y) { return !s.settings.fog || autonomous.has(s) || (s.knowledge?.state?.explored||s.explored).includes(`${x},${y}`); }
function atPeace(s,faction) {
  const rival = s.rivals.find(r => r.id === faction);
  return Boolean(rival && (rival.truceUntil >= s.year || rival.allianceUntil >= s.year || rival.allied === true || rival.alliance === true));
}
function issue(s,text) { s.last = text; return false; }
function baseArmy(id, leaderId, x, y, hp=100, actions=8) {
  return {id,leaderId,x,y,hp,ap:actions,troops:{...MIXES.balanced},veteran:0,retreatAt:25};
}

function generateMap(s) {
  const size=mapSize(s),coord=n=>mapCoordinate(s,n);
  for (let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const chance = rnd(s);
    let terrain = chance < .18 ? 'forest' : chance < .26 ? 'mountain' : 'plain';
    if (s.settings.scenario === 'valley' && x === coord(5) && y !== coord(5) && y !== coord(9)) terrain = 'water';
    if (s.settings.scenario === 'highlands' && (x+y)%4===0 && chance < .65) terrain='mountain';
    if (s.settings.scenario === 'crossroads' && (y===0 || x===size-1) && chance < .75) terrain='water';
    s.map.push({x,y,terrain,road:false});
  }
  // A traversable road network joins every settlement. Rivers retain two crossings.
  const makeRoad=(x,y)=>{const t=tile(s,x,y);if(t){t.terrain='plain';t.road=true;}};
  for(let y=coord(1);y<=coord(9);y++) { makeRoad(coord(3),y); makeRoad(coord(8),y); }
  for(let x=coord(1);x<=coord(9);x++) { makeRoad(x,coord(5)); makeRoad(x,coord(9)); }
  for(const c of s.cities) {
    let x=c.x,y=c.y;makeRoad(x,y);
    const targetX=x<coord(5)?coord(3):coord(8);
    while(x!==targetX){x+=Math.sign(targetX-x);makeRoad(x,y);}
  }
  for(const a of [...s.armies,...s.enemies]) { const t=tile(s,a.x,a.y);t.terrain='plain'; }
  // Connect every isolated traversable pocket to the network, ensuring all POIs are reachable.
  const visit=()=>{const seen=new Set(),q=[{x:coord(1),y:coord(8)}];while(q.length){const p=q.shift();if(seen.has(key(p))||isBlocked(s,p.x,p.y))continue;seen.add(key(p));for(const d of NEIGHBOURS){const n={x:p.x+d.x,y:p.y+d.y};if(n.x>=0&&n.y>=0&&n.x<size&&n.y<size&&!seen.has(key(n)))q.push(n);}}return seen;};
  let connected=visit();
  for(const t of s.map) if(!isBlocked(s,t.x,t.y)&&!connected.has(key(t))){let x=t.x,y=t.y;while(x!==coord(3)){x+=Math.sign(coord(3)-x);makeRoad(x,y);}connected=visit();}
}

// Opening aids are part of a campaign, so an older save never gains them.
function normalizeOpening(settings) {
  settings.autoHeir=settings.autoHeir===true;settings.guided=settings.guided===true;settings.freshMap=settings.freshMap===true;
  settings.graceYears=Math.round(clamp(Number(settings.graceYears)||0,0,10));
}
const holdsPeace=(s,e)=>s.year<=(s.settings.graceYears||0)&&!e.provoked;
// Towns keep their roles and stay within reach of the road network.
function scatterTowns(s) {
  const pick=(low,high)=>low+Math.floor(rnd(s)*(high-low+1));
  const places={mossfield:[pick(2,4),pick(2,4)],rivergate:[pick(5,6),pick(4,6)],'cedar-keep':[pick(8,9),pick(1,2)]};
  for(const c of s.cities)if(places[c.id])[c.x,c.y]=places[c.id].map(n=>mapCoordinate(s,n));
}

export function fresh(options={}) {
  const settings={...settingsDefaults,...options};
  normalizeOpening(settings);
  if(!['core','classic'].includes(settings.rules))settings.rules='classic';
  if(!['ruthless','legacy'].includes(settings.mortality))settings.mortality='ruthless';
  if(!['valley','highlands','crossroads'].includes(settings.scenario))settings.scenario='valley';
  if(!['gentle','standard','hard'].includes(settings.difficulty))settings.difficulty='standard';
  if(!['legacy','unify','prosper','stewardship'].includes(settings.ambition))settings.ambition='legacy';
  settings.actions=Math.round(clamp(Number(settings.actions)||8,4,12));
  settings.lifespan=Math.round(clamp(Number(settings.lifespan)||72,60,90));
  settings.fog=Boolean(settings.fog);
  settings.mapSize=MAP_SIZES.includes(Number(settings.mapSize))?Number(settings.mapSize):SIZE;
  const s={
    version:2,year:1,generation:1,gold:60,court:3,ruler:'hana',heir:null,nextId:10,lastBirth:-4,
    rng: Number.isFinite(options.seed)? options.seed >>> 0 : {valley:614923,highlands:938127,crossroads:384729}[settings.scenario],
    settings,mapSize:settings.mapSize,map:[],explored:[],selectedArmy:'willow',
    armies:[baseArmy('willow','hana',1,8,100,settings.actions)],
    enemies:[{id:'cedar-banner',faction:'cedar',name:'Cedar vanguard',x:9,y:3,hp:settings.difficulty==='hard'?95:75,ap:settings.actions,troops:{...MIXES.horse},veteran:0},
      {id:'hill-raiders',faction:'bandits',name:'Hill raiders',x:7,y:7,hp:settings.difficulty==='gentle'?35:45,ap:settings.actions,troops:{...MIXES.bow},veteran:0}],
    cities:[
      {id:'willow-home',x:1,y:9,name:'Willow Home',owner:'you',guard:35,specialty:'balanced',governorId:null,history:['Founded by Hana before Year 1.'],founder:'hana'},
      {id:'mossfield',x:3,y:3,name:'Mossfield',owner:'neutral',guard:24,specialty:'balanced',governorId:null,history:[],founder:'villagers'},
      {id:'rivergate',x:5,y:5,name:'Rivergate',owner:'neutral',guard:30,specialty:'balanced',governorId:null,history:[],founder:'villagers'},
      {id:'cedar-keep',x:9,y:1,name:'Cedar Keep',owner:'cedar',guard:45,specialty:'fortress',governorId:null,history:['Seat of House Cedar.'],founder:'cedar'}
    ],people:[],rivals:[],pois:[],expedition:null,quests:[],log:[],last:'',lastBattle:null,lastNpc:[],yearReport:[],event:null,
    heirlooms:[],traditions:{valor:0,care:0,craft:0},memorials:[],milestones:[],campaign:{won:false,ended:false,continued:false,reason:''}
  };
  if(s.mapSize!==SIZE)for(const place of [...s.armies,...s.enemies,...s.cities]){place.x=mapCoordinate(s,place.x);place.y=mapCoordinate(s,place.y);}
  if(settings.freshMap)scatterTowns(s);
  if(isCore(s))settleValley(s,coord=>mapCoordinate(s,coord),MIXES);
  generateMap(s);initFamily(s);initCampaign(s);ensureLegacy(s);ensureRealm(s);ensureStories(s);ensurePersonalGoals(s);ensureStewardship(s);ensureNotices(s);ensureAppointments(s);ensureDungeons(s);ensureMissions(s);
  for(const p of s.pois){const t=tile(s,p.x,p.y);if(t&&isBlocked(s,p.x,p.y)){t.terrain='plain';t.road=false;}}
  if(!s.settings.fog)s.explored=s.map.map(key);else reveal(s,s.armies[0],3);
  for(const c of ownedCities(s))reveal(s,c,2);
  // A guided opening shows its first goal and the road that leads there.
  if(settings.guided&&settings.fog){const goal=s.cities.find(c=>c.id==='mossfield');reveal(s,goal,2);for(const t of s.map)if(t.road&&t.x===mapCoordinate(s,3)&&t.y>=goal.y)reveal(s,t,1);}
  note(s,'Hana raises the Willow banner. Explore the valley, prepare an heir, and build a realm that outlives its ruler.','milestone');
  if(settings.autoHeir)keepHeir(s);
  else if(ruthless(s))note(s,'Ruthless mortality: defeat kills commanders; critical battle wounds can kill. Name an available adult successor before risking the ruler.','warning');
  ensureGrief(s);initializeCharacterKnowledge(s,{newCampaign:true});
  return s;
}

export function terrain(s,x,y) { return tile(s,x,y)?.terrain || 'water'; }
export function tileCost(s,x,y,armyId=selectedArmyId(s)) { const t=tile(s,x,y),leaderId=armyById(s,armyId)?.leaderId||null;return t?.terrain==='forest'&&!t.road?Math.max(1,2-cardModifiers(s,leaderId).forestDiscount):1; }
function hostileTarget(s,x,y) {
  const e=enemyAt(s,x,y);if(e)return {enemy:e,peace:atPeace(s,e.faction)};
  const c=atCity(s,x,y);if(c&&c.owner!=='you')return {city:c,peace:atPeace(s,c.owner)};
  return null;
}
export function actionCost(s,x,y,armyId=selectedArmyId(s)) { const target=hostileTarget(s,x,y);return target?target.city&&isCore(s)?VALLEY.assaultCost:2:tileCost(s,x,y,armyId); }
export function legal(s,x,y,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);
  return Boolean(acting(s,a)&&Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<mapSize(s)&&y<mapSize(s)&&distance(a,{x,y})===1&&!isBlocked(s,x,y)&&!ownedAt(s,x,y,a.id)&&!hostileTarget(s,x,y)?.peace&&a.ap>=actionCost(s,x,y,armyId)&&!(s.expedition?.armyId===a.id));
}

function search(s,a,target=null,limit=Infinity,forEnemy=false) {
  const queue=[{x:a.x,y:a.y,cost:0}],best=new Map([[key(a),0]]),prev=new Map();
  while(queue.length){queue.sort((a,b)=>a.cost-b.cost);const p=queue.shift();if(p.cost!==best.get(key(p)))continue;
    if(target&&p.x===target.x&&p.y===target.y)break;
    for(const d of NEIGHBOURS){const n={x:p.x+d.x,y:p.y+d.y};if(n.x<0||n.y<0||n.x>=mapSize(s)||n.y>=mapSize(s)||isBlocked(s,n.x,n.y))continue;
      const isTarget=target&&n.x===target.x&&n.y===target.y;
      if(forEnemy){if(s.enemies.some(e=>e.id!==a.id&&e.hp>0&&e.x===n.x&&e.y===n.y))continue;if(ownedAt(s,n.x,n.y)&&!isTarget)continue;}
      else {if(ownedAt(s,n.x,n.y,a.id))continue;if(!known(s,n.x,n.y)&&distance(a,n)>1)continue;if(hostileTarget(s,n.x,n.y)&&!isTarget)continue;if(hostileTarget(s,n.x,n.y)?.peace)continue;}
      const step=forEnemy?tileCost(s,n.x,n.y,null):actionCost(s,n.x,n.y,a.id);const cost=p.cost+step;
      if(cost>limit||cost>=(best.get(key(n))??Infinity))continue;
      best.set(key(n),cost);prev.set(key(n),{x:p.x,y:p.y,step});queue.push({...n,cost});
    }
  }
  if(!target)return {best,prev};
  if(!best.has(key(target)))return [];
  const path=[];let p={...target};while(key(p)!==key(a)){const parent=prev.get(key(p));if(!parent)return [];path.unshift({...p,cost:parent.step});p={x:parent.x,y:parent.y};}
  return path;
}
export function pathTo(s,x,y,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);if(!acting(s,a)||isBlocked(s,x,y)||ownedAt(s,x,y,a.id)||(!known(s,x,y)&&distance(a,{x,y})>1))return [];
  if(hostileTarget(s,x,y)&&distance(a,{x,y})>1)return [];
  return search(s,a,{x,y},a.ap);
}
export function reachable(s,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);if(!acting(s,a)||s.expedition?.armyId===a.id)return [];
  const {best}=search(s,a,null,a.ap);const out=[];
  for(const [k,cost]of best){if(!cost)continue;const [x,y]=k.split(',').map(Number);out.push({x,y,cost});}
  for(const d of NEIGHBOURS){const x=a.x+d.x,y=a.y+d.y;if(legal(s,x,y,a.id)&&hostileTarget(s,x,y))out.push({x,y,cost:actionCost(s,x,y,a.id)});}
  return out;
}

function mix(unit) { const t=unit.troops||MIXES.balanced,total=Object.values(t).reduce((a,b)=>a+b,0)||100;return {spear:(t.spear||0)/total,bow:(t.bow||0)/total,horse:(t.horse||0)/total}; }
function advantage(a,b) { const u=mix(a),v=mix(b);return u.spear*v.horse+u.horse*v.bow+u.bow*v.spear-u.spear*v.bow-u.horse*v.spear-u.bow*v.horse; }
function attributes(s,a) { const p=person(s,a.leaderId);return p?{martial:p.attrs?.martial||1,leadership:p.attrs?.leadership||1,injury:p.injury||0}:{martial:3,leadership:3,injury:0}; }
function defense(s,a,city=null) { const loyal=Boolean(a.leaderId&&s.armies.some(unit=>unit.id===a.id&&unit.leaderId===a.leaderId)&&!['Deceased','Rebel','Exiled'].includes(person(s,a.leaderId)?.role)&&!person(s,a.leaderId)?.exiled);return (terrain(s,a.x,a.y)==='forest'?4:0)+(city?4:0)+(city?.specialty==='fortress'?8:0)+(loyal&&city?.owner==='you'?realmTownEffects(s,city.id).defense:0); }
export function combatNumbers(s,attacker,defender,city=null) {
  const aa=attributes(s,attacker),da=attributes(s,defender);
  const training=ownedCities(s).some(c=>c.specialty==='training'&&distance(c,attacker)<=1)&&Boolean(attacker.leaderId)?2:0;
  const aScale=.55+.45*clamp(attacker.hp)/100,dScale=.55+.45*clamp(defender.hp)/100;
  const counter=advantage(attacker,defender);
  const am=cardModifiers(s,attacker.leaderId||null),dm=cardModifiers(s,defender.leaderId||null);
  const taught=attacker.leaderId&&s.armies.some(a=>a.id===attacker.id)?giftStrike(s,mix(attacker))+relicStrike(s):0;
  const dealt=Math.max(1,am.attack-dm.damageReduction-(terrain(s,defender.x,defender.y)==='forest'?dm.forestDefense:0)+Math.max(6,Math.round((23+aa.martial*2+aa.leadership*.6+(attacker.veteran||0)*1.5+training+taught-aa.injury*2)*aScale*(1+counter*.45)-defense(s,defender,city))));
  const received=defender.hp<=dealt?0:Math.max(1,dm.attack-am.damageReduction-(terrain(s,attacker.x,attacker.y)==='forest'?am.forestDefense:0)+Math.max(4,Math.round((14+da.martial*1.5+da.leadership*.3-da.injury)*dScale*(1-counter*.3)-defense(s,attacker,atCity(s,attacker.x,attacker.y)))));
  return {dealt:Math.min(defender.hp,dealt),received:Math.min(attacker.hp,received)};
}
export function preview(s,x,y,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);if(!acting(s,a)||s.expedition?.armyId===a.id)return null;
  const path=pathTo(s,x,y,armyId);if(!path.length)return null;
  const target=hostileTarget(s,x,y),cost=path.reduce((n,p)=>n+p.cost,0);
  if(target){if(target.peace)return null;const defender=target.enemy||{x,y,hp:target.city.guard,troops:MIXES.balanced};const n=combatNumbers(s,a,defender,target.city||atCity(s,x,y));const deathRisk=battleDeathRisk(s,a,n.received);const takes=Boolean(target.city)&&n.dealt>=defender.hp;return {kind:'attack',cost,holds:defender.hp-n.dealt,takes,leaves:takes?garrisonLeft(s,a.hp-n.received):0,garrison:target.city?0:atCity(s,x,y)?.owner==='you'?0:atCity(s,x,y)?.guard||0,title:`Attack ${target.enemy?.name||target.city.name}`,detail:`Deal ${n.dealt}; lose ${n.received} strength. ${terrain(s,x,y)==='forest'?'Forest protects the defender. ':''}${target.city?.specialty==='fortress'?'Fortified walls reduce damage. ':''}${n.dealt>=defender.hp?'This attack defeats the defenders.':'Defenders survive; another attack may be needed.'}${ruthless(s)?` Commander death risk in this exchange: ${deathRisk}%. Rivals may attack afterward.`:''}`,deathRisk,...n,path};}
  const poi=s.pois.find(p=>p.x===x&&p.y===y&&!p.done);
  return {kind:poi?'visit':'move',cost,title:poi?`Travel to ${poi.name}`:`Travel ${path.length} tile${path.length===1?'':'s'}`,detail:`${cost} action point${cost===1?'':'s'}. Rivals respond after each step.${poi?' Inspect the location once nearby.':''}`,path};
}

function registerBattle(s,a,d,n,name,city=null,enemyAttacking=false) {
  const deathRisk=battleDeathRisk(s,a,n.received);
  const hero=person(s,a.leaderId);
  // A commander acting under appointment reports later, so their fights are not shown.
  const battle=openBattle(s,{attacker:enemyAttacking?'enemy':'you',terrain:terrain(s,d.x,d.y),city:city||atCity(s,d.x,d.y),visible:!appointmentFor(s,a.id)&&(!enemyAttacking||locallyKnown(s,a)),
    you:{unit:a,name:hero?`${hero.name}’s banner`:'Your army',commanderId:a.leaderId},enemy:{unit:d,name}});
  // Striking first ends that banner's opening peace.
  if(!enemyAttacking&&s.settings.graceYears&&s.enemies.includes(d))d.provoked=true;
  a.hp=Math.max(0,a.hp-n.received);d.hp=Math.max(0,d.hp-n.dealt);
  battle.you.after=a.hp;battle.enemy.after=d.hp;
  if(hero){hero.stress=clamp(hero.stress+(n.received?8:3));if(a.hp<=25&&n.received)hero.injury=Math.max(hero.injury||0,2);}
  s.lastBattle={x:d.x,y:d.y,attacker:enemyAttacking?name:hero?.name||'Willow army',defender:enemyAttacking?hero?.name||'Willow army':name,dealt:n.dealt,received:n.received,outcome:d.hp<=0?'victory':a.hp<=0?'defeat':'clash'};
  note(s,`${hero?.name||'Your army'} clashes with ${name}: deals ${n.dealt}, loses ${n.received} strength.${d.hp<=0?' The opposing banner falls.':''}`,'battle');
  if(d.hp<=0){recordCardEvent(s,'veteran');a.veteran=(a.veteran||0)+1;s.traditions.valor++;if(hero){hero.deeds??=[];hero.deeds.push(`Defeated ${name} in Year ${s.year}`);if(a.veteran===3&&!hero.quirks.includes('Battle-tested'))hero.quirks.push('Battle-tested');}}
  if(hero&&deathRisk&&(deathRisk===100||rnd(s)*100<deathRisk)){
    const fallen=s.ruler;battle.fallen=hero.name;
    resolveDeath(s,hero.id,'battle');
    if(isCore(s)&&fallen===hero.id&&s.ruler!==fallen)withdrawHeir(s);
    return battle;
  }
  if(hero&&ruthless(s)&&hero.injury>=2&&n.received)note(s,`${hero.name} has serious wounds. Rest or seek care before the next year to reduce the risk of death.`, 'warning');
  if(a.hp<=a.retreatAt&&n.received){const from={x:a.x,y:a.y};retreat(s,a);battle.retreated=a.x!==from.x||a.y!==from.y;}
  return battle;
}
/** A ruler's death ends the fighting for the year, so one lost battle cannot
 * take the whole family. The heir gathers the survivors at a friendly town. */
function withdrawHeir(s) {
  const a=s.armies.find(a=>a.leaderId===s.ruler);
  if(a)regroup(s,a);
  for(const e of s.enemies)e.ap=0;
}
function retreat(s,a) {
  const homes=appointmentFor(s,a.id)&&s.characterKnowledge?characterKnowledgeView(s,a.leaderId).towns.filter(c=>c.owner==='you'):ownedCities(s);
  const home=homes.sort((c,d)=>distance(c,a)-distance(d,a))[0];
  const candidates=NEIGHBOURS.map(d=>({x:a.x+d.x,y:a.y+d.y})).filter(p=>safeTile(s,p,a.id));
  candidates.sort((p,q)=>(home?distance(p,home)-distance(q,home):0));
  if(a.hp<=0){a.ap=0;note(s,`${person(s,a.leaderId)?.name||'The commander'} is wounded; the army must regroup next year.`,'injury');return;}
  if(candidates.length){a.x=candidates[0].x;a.y=candidates[0].y;a.ap=Math.max(0,a.ap-1);reveal(s,a);note(s,`${person(s,a.leaderId)?.name||'The army'} retreats at ${a.retreatAt}% strength to preserve the survivors.`,'battle');}
}
/** Strength a banner leaves behind to hold a town it takes. */
function garrisonLeft(s,hp) {return isCore(s)?Math.min(VALLEY.garrisonLeft,Math.floor(hp/2)):0;}
function capture(s,a,c) {
  if(c.owner==='you')return;
  const former=c.owner;c.owner='you';c.guard=25;c.governorId=null;s.gold+=15;
  c.history.push(`Captured by ${person(s,a.leaderId)?.name||'Willow'} in Year ${s.year} from ${former}.`);
  const hero=person(s,a.leaderId);if(hero){hero.deeds.push(`Captor of ${c.name}`);hero.attrs.leadership=Math.min(12,hero.attrs.leadership+1);}
  if(isCore(s))a.hp=Math.max(1,a.hp-garrisonLeft(s,a.hp));
  reveal(s,c,2);note(s,`${c.name} joins your realm. Its banner changes; +15 gold.`,'capture');recordCardEvent(s,'capture',{cityId:c.id});checkObjective(s);
}
export function act(s,x,y,armyId=selectedArmyId(s)) {
  return observe(s,()=>{if(!legal(s,x,y,armyId))return false;initializeAdultInitiatives(s);return actInternal(s,x,y,armyId);},{remote:false});
}
function actInternal(s,x,y,armyId=selectedArmyId(s)) {
  if(!legal(s,x,y,armyId))return false;
  const a=armyById(s,armyId),target=hostileTarget(s,x,y);a.ap-=actionCost(s,x,y,armyId);
  if(target){const d=target.enemy||{x,y,hp:target.city.guard,troops:{...MIXES.balanced}};const n=combatNumbers(s,a,d,target.city||atCity(s,x,y));const battle=registerBattle(s,a,d,n,target.enemy?.name||`${target.city.name} defenders`,target.city);
    if(target.city)target.city.guard=d.hp;
    if(!canPlay(s)||person(s,a.leaderId)?.role==='Deceased')return true;
    if(d.hp<=0){s.enemies=s.enemies.filter(e=>e.hp>0);if(a.hp>0){const city=atCity(s,x,y);if(target.city||!city||city.owner==='you'||city.guard<=0){a.x=x;a.y=y;if(city&&city.owner!=='you'){const gold=s.gold;capture(s,a,city);battle.captured='you';battle.gold=s.gold-gold;}}else note(s,`The field army is defeated. ${city.name} still has a garrison; attack again to capture it.`,'battle');}}
  }else{a.x=x;a.y=y;s.lastBattle=null;note(s,`${person(s,a.leaderId)?.name||'Your army'} travels through ${tile(s,x,y).road?'the road':terrain(s,x,y)}.`,'travel');}
  reveal(s,a);arriveMissions(s,a);return true;
}

/** One blow against a town's walls, recorded so it can be watched. */
function siegeWalls(s,e,c,loss,shown=true) {
  const siege=shown?openBattle(s,{attacker:'enemy',terrain:terrain(s,c.x,c.y),city:c,visible:locallyKnown(s,c),you:{unit:{id:c.id,hp:c.guard,troops:MIXES.balanced},name:`${c.name} garrison`},enemy:{unit:e,name:e.name}}):null;
  c.guard=Math.max(0,c.guard-Math.max(1,siegeDamage(s)-realmTownEffects(s,c.id).defense));e.hp=Math.max(1,e.hp-loss);
  if(siege){siege.you.after=c.guard;siege.enemy.after=e.hp;}
  return siege;
}
function enemyCapture(s,e) {
  const c=atCity(s,e.x,e.y),village=isCore(s)&&c?.owner==='neutral';if(!c||c.owner!=='you'&&!village||ownedAt(s,e.x,e.y))return;
  if(c.guard>0){
    const siege=siegeWalls(s,e,c,8,!village);if(c.guard<=0&&siege)siege.captured='enemy';
    if(c.guard>0){if(!village)note(s,`${e.name} besieges ${c.name}; ${c.guard} garrison remains.`,'battle');return;}
  }
  const governor=person(s,c.governorId),appointment=governor&&appointmentForPerson(s,governor.id);
  c.owner=e.faction;c.guard=25;
  if(governor&&appointment?.kind==='govern'&&distance(appointment.actor,c)===0){
    if(ruthless(s))resolveDeath(s,governor.id,'battle');
    else{governor.injury=Math.max(governor.injury,2);governor.stress=clamp(governor.stress+20);governor.role='Child';}
  }else if(governor?.role==='Governor')governor.role='Child';
  c.governorId=null;
  c.history.push(`Captured by ${e.name} in Year ${s.year}.`);note(s,`${e.name} captures ${c.name}.${governor&&appointment?.kind==='govern'?(governor.role==='Deceased'?` ${governor.name} dies defending the town.`:` ${governor.name} survives wounded at the captured town.`):''}`,'capture');invalidateStewardship(s);
}
function enemyObservation(s,e){
  const governor=s.appointments?.items.find(a=>a.kind==='govern'&&a.status!=='ended'&&!['Deceased','Rebel','Exiled'].includes(person(s,a.personId)?.role)&&personLocation(s,a.personId)&&distance(personLocation(s,a.personId),e)<=2);
  const reporter=s.armies.find(a=>a.hp>0&&distance(a,e)<=2)||(governor?{leaderId:governor.personId}:null)||s.cities.find(c=>c.owner==='you'&&distance(c,e)<=2);
  return {source:reporter?.leaderId||reporter?.name||'Unobserved rival',location:e,report:Boolean(reporter)};
}
/** In core games your own standing walls shelter a banner inside them. */
function shelter(s,a) { const c=atCity(s,a.x,a.y);return c?.owner==='you'&&c.guard>0?c:null; }
function assaultWalls(s,e,c) {
  siegeWalls(s,e,c,VALLEY.wallsStrike);
  note(s,c.guard?`${e.name} attacks the walls of ${c.name}; ${c.guard} garrison remains.`:`${e.name} breaks the walls of ${c.name}. Your banner there is exposed.`,'battle');
}
export function npc(s) {
  if(!canPlay(s))return [];
  const actions=[],initialRuler=s.ruler,initialGeneration=s.generation;
  for(const e of [...s.enemies]){
    if(!canPlay(s)||s.ruler!==initialRuler||s.generation!==initialGeneration)break;
    const observation=beginObservation(s,enemyObservation(s,e));
    try{
    if(e.hp<=0||e.ap<=0)continue;
    // In core games a house at peace with you still races you for the villages.
    const peace=atPeace(s,e.faction),house=isCore(s)&&isHouse(s,e.faction);
    if(holdsPeace(s,e)||peace&&!house){e.ap=0;continue;}
    const walled=peace||!isCore(s)?null:s.armies.map(a=>a.hp>0&&distance(a,e)===1&&shelter(s,a)).find(Boolean);
    const adjacent=peace?null:s.armies.filter(a=>a.hp>0&&distance(a,e)===1&&!underground(s,a)&&!(isCore(s)&&shelter(s,a))).sort((a,b)=>a.hp-b.hp)[0];
    if(adjacent&&isCore(s)){
      if(e.struckYear!==s.year){e.struckYear=s.year;e.strikes=0;}
      if(e.strikes>=VALLEY.rivalStrikes){e.ap=0;continue;}
      if(e.ap>=2)e.strikes++;
    }
    if(adjacent&&e.ap>=2){e.ap-=2;const hit=combatNumbers(s,e,adjacent,atCity(s,adjacent.x,adjacent.y));const playerNumbers={dealt:hit.received,received:hit.dealt};registerBattle(s,adjacent,e,playerNumbers,e.name,null,true);actions.push({type:'attack',id:e.id,name:e.name,x:e.x,y:e.y,text:`${e.name} attacks ${person(s,adjacent.leaderId)?.name||'your army'}.`});continue;}
    if(walled&&e.ap>=2){
      if(e.siegedYear===s.year){e.ap=0;continue;}
      e.ap-=2;e.siegedYear=s.year;assaultWalls(s,e,walled);actions.push({type:'siege',id:e.id,name:e.name,x:e.x,y:e.y,text:`${e.name} besieges ${walled.name}.`});continue;
    }
    const here=atCity(s,e.x,e.y);
    const siege=here&&!ownedAt(s,e.x,e.y)&&(here.owner==='you'&&!peace||house&&here.owner==='neutral');
    // One assault a year leaves time to answer a siege.
    if(siege&&isCore(s)&&e.siegedYear===s.year){e.ap=0;continue;}
    if(siege&&e.ap>=2){e.ap-=2;e.siegedYear=s.year;enemyCapture(s,e);if(here.owner==='neutral')continue;actions.push({type:'siege',id:e.id,name:e.name,x:e.x,y:e.y,text:`${e.name} besieges ${here.name}.`});continue;}
    const live=s.armies.filter(a=>a.hp>0);const nearest=live.sort((a,b)=>distance(a,e)-distance(b,e))[0];
    const rival=s.rivals.find(r=>r.id===e.faction),trait=rival?.ruler?.trait;
    const homeland=s.cities.filter(c=>c.owner===e.faction).sort((a,b)=>distance(a,e)-distance(b,e))[0];
    const lostHomeland=s.cities.filter(c=>c.founder===e.faction&&c.owner!==e.faction).sort((a,b)=>distance(a,e)-distance(b,e))[0];
    const aggression=(s.settings.difficulty==='gentle'?3:5)+(trait==='Ambitious'?1:0);
    let target=nearest&&distance(nearest,e)<=aggression?nearest:ownedCities(s).sort((a,b)=>distance(a,e)-distance(b,e))[0];
    if(trait==='Thoughtful') {
      // A diplomatic ruler keeps the vanguard close to home unless a threat approaches.
      target=nearest&&distance(nearest,e)<=3?nearest:homeland;
      if(target===homeland&&homeland&&distance(e,homeland)<=1)target=null;
    } else if(trait==='Steadfast') {
      // A defensive successor prioritises ancestral land, rather than fresh conquests.
      target=lostHomeland||(nearest&&homeland&&distance(nearest,homeland)<=4?nearest:homeland);
      if(target===homeland&&homeland&&distance(e,homeland)<=1)target=null;
    }
    if(house)target=houseTarget(s,e,{peace,trait,homes:s.cities.filter(c=>c.owner===e.faction),nearest});
    if(!house&&e.faction==='cedar'&&s.settings.difficulty==='gentle'&&nearest&&distance(nearest,e)>4&&!lostHomeland){e.ap=0;continue;}
    if(!target){e.ap=0;continue;}
    const route=search(s,e,target,Infinity,true);const p=route[0];
    if(!p||p.cost>e.ap||ownedAt(s,p.x,p.y)){e.ap=0;continue;}
    e.ap-=p.cost;e.x=p.x;e.y=p.y;
    if(known(s,e.x,e.y))actions.push({type:'move',id:e.id,name:e.name,x:e.x,y:e.y,text:`${e.name} moves to ${e.x+1}, ${e.y+1}.`});
    }finally{s.enemies=s.enemies.filter(e=>e.hp>0);endObservation(s,observation);}
  }
  s.enemies=s.enemies.filter(e=>e.hp>0);s.lastNpc=actions.filter(a=>locallyKnown(s,a));
  witnessKnowledge(s);
  return s.lastNpc;
}

// Selection is a received UI record, not proof that an army still exists.
function rememberArmySelection(s,id) { s.selectedArmy=id;if(s.knowledge)s.knowledge.selection=id;return true; }
export function selectArmy(s,id) {
  if(!knowledgeView(s).armies.some(a=>a.id===id))return false;
  return rememberArmySelection(s,id);
}
export function recruitArmy(s,personId,cityId) {
  const p=person(s,personId),c=s.cities.find(c=>c.id===cityId);
  if(!canPlay(s)||!p||p.age<18||!['Child','Commander'].includes(p.role)||s.armies.some(a=>a.leaderId===p.id)||remotePerson(s,p.id)||appointmentForPerson(s,p.id)||p.awayUntil>=s.year||s.expedition?.party?.includes(p.id)||!c||c.owner!=='you'||!personLocation(s,p.id)||distance(personLocation(s,p.id),c)>1||s.gold<bannerCost(s)||s.court<1)return false;
  const spots=[{x:c.x,y:c.y},...NEIGHBOURS.map(d=>({x:c.x+d.x,y:c.y+d.y}))].filter(t=>safeTile(s,t));if(!spots.length)return false;
  const remaining=remainingRoleActions(s,p);checkpointRoleTime(s,p);stopAdultInitiative(s,p);s.gold-=bannerCost(s);s.court--;p.role='Commander';const a=baseArmy(uid(s,'army'),p.id,spots[0].x,spots[0].y,70,remaining);s.armies.push(a);bindRoleTime(s,p,'army',a.id,a);rememberArmySelection(s,a.id);reveal(s,a);p.deeds.push(`Raised an army at ${c.name} in Year ${s.year}`);note(s,`${p.name} takes command of a new banner at ${c.name}.`,'family');return true;
}
export function reinforce(s,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);if(!acting(s,a)||!nearHome(s,a)||a.hp>=100||a.ap<2||s.gold<reinforceCost(s)||s.expedition?.armyId===a.id)return false;
  s.gold-=reinforceCost(s);a.ap-=2;a.hp=Math.min(100,a.hp+35);note(s,`${person(s,a.leaderId).name} reinforces the army to ${a.hp} strength.`,'army');return true;
}
export function setTroops(s,armyId,type) {
  const a=armyById(s,armyId);if(!acting(s,a)||!nearHome(s,a)||!MIXES[type]||s.gold<8||s.expedition?.armyId===a.id)return false;
  if(JSON.stringify(a.troops)===JSON.stringify(MIXES[type]))return false;
  s.gold-=8;a.troops={...MIXES[type]};note(s,`${person(s,a.leaderId).name} equips a ${type==='balanced'?'balanced':type+'-focused'} army. Spears counter cavalry; cavalry counter bows; bows counter spears.`,'army');return true;
}
export function setRetreat(s,armyId,threshold) {
  const a=armyById(s,armyId);if(!acting(s,a)||![0,25,40].includes(Number(threshold)))return false;a.retreatAt=Number(threshold);note(s,`The army will ${a.retreatAt?'retreat below '+a.retreatAt+' strength':'stand its ground'}.`,'army');return true;
}
export function specialize(s,cityId,specialty) {
  const c=s.cities.find(c=>c.id===cityId);if(!canPlay(s)||!c||c.owner!=='you'||governorTownReserved(s,cityId)||!['balanced','fortress','trade','training'].includes(specialty)||c.specialty===specialty||s.gold<25||s.court<1)return false;
  s.gold-=25;s.court--;c.specialty=specialty;if(specialty==='fortress')c.guard=Math.max(c.guard,50);s.traditions.craft++;c.history.push(`Became a ${specialty} town in Year ${s.year}.`);note(s,`${c.name} becomes a ${specialty==='balanced'?'balanced settlement':specialty+' town'}.`,'town');return true;
}
export function scout(s,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId);if(!acting(s,a)||a.ap<2||s.expedition?.armyId===a.id)return false;
  if(s.map.every(t=>distance(t,a)>4||known(s,t.x,t.y)))return false;a.ap-=2;reveal(s,a,4);note(s,`${person(s,a.leaderId).name} scouts the surrounding country, revealing four tiles in every direction.`,'scout');return true;
}
export function restArmy(s,armyId=selectedArmyId(s)) {
  const a=armyById(s,armyId),p=a&&person(s,a.leaderId);if(!acting(s,a)||!nearHome(s,a)||a.ap<2||a.restedYear===s.year||s.expedition?.armyId===a.id||a.hp>=100&&!p.stress&&!p.injury&&!activeIllness(p))return false;
  if (activeIllness(p) && !autonomous.has(s) && remotePerson(s,p.id)) return false;
  a.ap-=2;a.restedYear=s.year;a.hp=Math.min(100,a.hp+12);p.stress=clamp(p.stress-15);p.injury=Math.max(0,p.injury-1);s.traditions.care++;if(activeIllness(p))planIllnessCare(s,p,'rest');note(s,`${p.name} rests near a friendly town: strength recovers, stress and injuries ease.`,'recovery');return true;
}

function regroup(s,a) {
  const homes=ownedCities(s).sort((c,d)=>distance(c,a)-distance(d,a));
  for(const home of homes){const spots=[home,...NEIGHBOURS.map(d=>({x:home.x+d.x,y:home.y+d.y}))].filter(p=>safeTile(s,p,a.id));if(spots.length){a.x=spots[0].x;a.y=spots[0].y;a.hp=50;reveal(s,a);note(s,`${person(s,a.leaderId)?.name||'Your commander'} regroups at ${home.name} with 50 strength.`,'recovery');return true;}}
  return false;
}
export function endYear(s) {
  return observe(s,()=>endYearInternal(s),{remote:false});
}
function endYearInternal(s) {
  if(!canPlay(s))return false;
  if(s.expedition)return issue(s,'Return from the expedition before ending the year.');
  if(s.event)return issue(s,'Resolve the household event before ending the year.');
  initializeAdultInitiatives(s);
  const noticeBefore=structuredClone(s),startingYear=s.year;
  const startingRuler=s.ruler,startingGeneration=s.generation;
  for(let i=0;i<24&&(adultInitiativesHaveTime(s)||s.enemies.some(e=>e.ap>0)||s.appointments?.items.some(a=>a.status!=='ended'&&appointmentActor(s,a)?.ap>0));i++){scheduleStep(s,{wait:false});if(s.ruler!==startingRuler||s.generation!==startingGeneration)break;}
  if(s.ruler!==startingRuler||s.generation!==startingGeneration){recordNotices(s,noticeBefore);return true;}
  if(!canPlay(s)){recordNotices(s,noticeBefore);s.yearReport=s.log.filter(e=>e.year===s.year).slice(0,24).map(e=>e.text);return true;}
  s.year++;s.lastBattle=null;s.court=3;
  if(s.settings.autoHeir)keepHeir(s);
  yearFamily(s);
  if(s.ruler!==startingRuler||s.generation!==startingGeneration||s.campaign.ended){deliverReports(s);recordNotices(s,noticeBefore);return true;}
  refreshAdultInitiatives(s);
  // A lost or retired commander must never strand an army behind an invalid leader.
  s.armies=s.armies.filter(a=>{const p=person(s,a.leaderId);return p&&!['Deceased','Rebel','Exiled'].includes(p.role);});
  if(!s.armies.some(a=>a.id===s.selectedArmy))s.selectedArmy=s.armies[0]?.id||null;
  if(!s.campaign.ended){
    if(s.settings.autoHeir)keepHeir(s);
    if(s.settings.graceYears&&s.year===s.settings.graceYears+1)note(s,'The quiet years are over. Rival banners are on the move.','warning');
    applyRealmYear(s);
    for(const a of s.armies){const observation=beginObservation(s,{source:a.leaderId,location:a});if(a.hp<=0)regroup(s,a);else a.hp=Math.min(100,a.hp+(nearHome(s,a)?20:8)+(ownedCities(s).some(c=>c.specialty==='training'&&distance(c,a)<=1)?5:0)+Math.max(0,...ownedCities(s).filter(c=>distance(c,a)<=1).map(c=>realmTownEffects(s,c.id).healing))+realmYearEffects(s).healing+giftHealing(s)+relicHealing(s));beginRoleYear(s,person(s,a.leaderId));a.ap=remainingRoleActions(s,person(s,a.leaderId));bindRoleTime(s,person(s,a.leaderId),'army',a.id,a);reveal(s,a);endObservation(s,observation,'Annual strength and movement account.');}
    for(const a of s.appointments?.items||[])if(a.kind==='govern'&&a.status!=='ended'){const observation=beginObservation(s,{source:a.personId,location:personLocation(s,a.personId)});refreshGovernorActions(s,a);endObservation(s,observation,'Annual personal movement and administration account.');}
    let income=0;for(const c of ownedCities(s)){const observation=beginObservation(s,{source:c.name,location:c});const amount=Math.max(0,8+(c.specialty==='trade'?6:0)+realmYearEffects(s,c.id).income+relicIncome(s));s.gold+=amount;income+=amount;recordCardEvent(s,'income',{amount});endObservation(s,observation,`Annual account from ${c.name}.`);}
    if(giftIncome(s)){s.gold+=giftIncome(s);income+=giftIncome(s);}
    s.gold=Math.max(0,s.gold-bannerUpkeep(s));
    const masons=giftGarrison(s);
    for(const c of ownedCities(s)){const observation=beginObservation(s,{source:c.name,location:c});const effects=realmYearEffects(s,c.id);c.guard=Math.min((c.specialty==='fortress'?60:40)+effects.guardCap+masons.cap,c.guard+8+effects.garrison+masons.repair);endObservation(s,observation,`Garrison account from ${c.name}.`);}
    for(const e of s.enemies){const observation=beginObservation(s,enemyObservation(s,e));e.ap=s.settings.actions;e.hp=Math.min(100,e.hp+(s.settings.difficulty==='hard'?10:5));endObservation(s,observation);}
    yearValley(s,MIXES);yearDungeons(s);yearMissions(s);
    const conqueror=advanceRace(s);
    if(conqueror){s.campaign.ended=true;s.campaign.defeated=true;s.campaign.reason=`${conqueror.name} holds ${conqueror.towns} of the ${s.cities.length} towns. The valley is theirs.`;note(s,s.campaign.reason,'ending');}
    else if(!s.armies.some(a=>a.hp>0)&&!ownedCities(s).length){s.campaign.ended=true;s.campaign.defeated=true;s.campaign.reason='Your armies are scattered and no friendly town remains. The realm has fallen.';note(s,s.campaign.reason,'ending');}
    else if(!s.armies.length&&ownedCities(s).length&&ruler(s)?.role!=='Deceased'){const home=ownedCities(s)[0],a=baseArmy(uid(s,'army'),s.ruler,home.x,home.y,50,s.settings.actions);s.armies.push(a);s.selectedArmy=a.id;}
    if(!s.campaign.ended){applyCardYear(s);yearCampaign(s);if(!s.campaign.ended)yearStories(s);}
    if(!s.campaign.ended)note(s,`Year ${s.year} begins. Everyone ages one year; armies refresh. ${s.knowledge?'Remote accounts arrive by courier.':`Town income: ${income} gold.`}`,'year');
  }
  deliverReports(s);syncCharacterMessages(s,{dispatch:true});checkObjective(s);evaluatePersonalGoals(s);recordNotices(s,noticeBefore);
  s.yearReport=knowledgeView(s).log.filter(e=>e.year===s.year||e.year===startingYear&&['battle','capture','injury'].includes(e.type)).slice(0,24).map(e=>e.text);
  return true;
}

export function migrate(old) { return migrateState(old,false); }
function migrateState(old,knowledgeProjection) {
  if(!old||typeof old!=='object')throw new Error('This file does not contain a saved game.');
  if(old.version===2){
    const s=structuredClone(old);
    const collections=['people','armies','enemies','cities','map','log','explored','rivals','pois','quests','heirlooms','memorials','milestones','yearReport'];
    for(const k of collections)if(!Array.isArray(s[k]))throw new Error(`Saved game is missing ${k}.`);
    for(const k of ['year','generation','gold','court','nextId','rng','lastBirth'])if(!Number.isFinite(s[k]))throw new Error(`Saved game has invalid ${k}.`);
    if(s.people.length>1000||s.log.length>5000||s.year>10000||s.gold>1000000000||!s.people.length||!s.people.some(p=>p.id===s.ruler)||!Number.isInteger(s.year)||s.year<1||s.generation<1||s.gold<0||!MAP_SIZES.includes(s.mapSize)||s.map.length!==s.mapSize*s.mapSize)throw new Error('Saved game has invalid dynasty or map data.');
    if(!s.settings||!s.campaign||!s.traditions)throw new Error('Saved game settings are missing.');
    for(const k of ['valor','care','craft'])if(!Number.isFinite(s.traditions[k])||s.traditions[k]<0)throw new Error('Saved traditions are invalid.');
    for(const k of ['won','ended','continued'])if(typeof s.campaign[k]!=='boolean')throw new Error('Saved campaign outcome is invalid.');
    if(!['valley','highlands','crossroads'].includes(s.settings.scenario)||!['gentle','standard','hard'].includes(s.settings.difficulty)||!['legacy','unify','prosper','stewardship'].includes(s.settings.ambition))throw new Error('Saved campaign settings are invalid.');
    if(s.settings.mortality!==undefined&&!['ruthless','legacy'].includes(s.settings.mortality))throw new Error('Saved mortality rules are invalid.');
    if(s.campaign.defeated!==undefined&&typeof s.campaign.defeated!=='boolean')throw new Error('Saved mortality outcome is invalid.');
    if(s.settings.mapSize!==undefined&&s.settings.mapSize!==s.mapSize)throw new Error('Saved map size settings are inconsistent.');
    if(s.settings.rules!==undefined&&!['core','classic'].includes(s.settings.rules))throw new Error('Saved game rules are invalid.');
    s.settings={...settingsDefaults,...s.settings,mortality:s.settings.mortality??'legacy',mapSize:s.mapSize};s.settings.actions=Math.round(clamp(Number(s.settings.actions)||8,4,12));s.settings.lifespan=Math.round(clamp(Number(s.settings.lifespan)||72,60,90));normalizeOpening(s.settings);
    const positions=new Set();for(const t of s.map){if(!Number.isInteger(t.x)||!Number.isInteger(t.y)||t.x<0||t.x>=s.mapSize||t.y<0||t.y>=s.mapSize||positions.has(key(t))||!['plain','forest','mountain','water'].includes(t.terrain))throw new Error('Saved map tiles are invalid.');positions.add(key(t));t.road=Boolean(t.road);}
    if(s.explored.some(k=>!positions.has(k)))throw new Error('Saved exploration data is invalid.');
    const peopleIds=new Set();for(const p of s.people){if(typeof p.id!=='string'||peopleIds.has(p.id)||typeof p.name!=='string'||!Number.isFinite(p.age)||p.age<0||p.age>10000||!p.attrs)throw new Error('Saved character data is invalid.');peopleIds.add(p.id);for(const name of ['leadership','martial','stewardship','diplomacy'])if(!Number.isFinite(p.attrs[name])||p.attrs[name]<0||p.attrs[name]>100)throw new Error('Saved character attributes are invalid.');normalizePerson(p);for(const field of ['resentment','stress','injury'])if(!Number.isFinite(p[field])||p[field]<0||p[field]>100)throw new Error('Saved character condition is invalid.');}
    for (const p of s.people) {
      if(!validPoliticalThreat(p.politicalThreat,s.year,s.mapSize)||p.politicalThreat&&(!peopleIds.has(p.politicalThreat.sourceId)||p.politicalThreat.sourceId===p.id)||p.politicalThreat?.stage==='fatal'&&(p.role!=='Deceased'||p.deathCause!=='politics'||p.diedYear!==p.politicalThreat.changedYear)||p.deathCause==='politics'&&p.politicalThreat?.stage!=='fatal')throw new Error('Saved political threat is invalid.');
      if(!validIllness(p.illness,s.year)||p.illness?.stage==='fatal'&&(p.role!=='Deceased'||p.deathCause!=='illness')||p.deathCause==='illness'&&p.illness?.stage!=='fatal')throw new Error('Saved illness record is invalid.');
    }
    if(s.heir&&!peopleIds.has(s.heir))throw new Error('Saved heir is missing.');
    for(const p of s.people){
      if(p.deathLocation!==undefined&&(!p.deathLocation||!positions.has(key(p.deathLocation))||p.role!=='Deceased'))throw new Error('Saved death location is invalid.');
      if(p.diedYear!==undefined&&(p.role!=='Deceased'||!Number.isInteger(p.diedYear)||p.diedYear<1||p.diedYear>s.year))throw new Error('Saved death year is invalid.');
      if(p.deathCause!==undefined&&(!['battle','expedition','wounds','age','illness','politics'].includes(p.deathCause)||p.role!=='Deceased'||!Number.isInteger(p.diedYear)||p.diedYear<1||p.diedYear>s.year))throw new Error('Saved death record is invalid.');
    }
    if(s.campaign.defeated&&!s.campaign.ended)throw new Error('Saved defeat outcome is invalid.');
    validateAchievement(s);
    if(s.people.find(p=>p.id===s.ruler)?.role==='Deceased'){if(!s.campaign.ended)throw new Error('Saved campaign has no living ruler.');s.campaign.defeated=true;}
    const ids=new Set();for(const a of [...s.armies,...s.enemies]){if(typeof a.id!=='string'||ids.has(a.id)||!Number.isInteger(a.x)||!Number.isInteger(a.y)||a.x<0||a.x>=s.mapSize||a.y<0||a.y>=s.mapSize||!Number.isFinite(a.hp)||!Number.isFinite(a.ap))throw new Error('Saved army data is invalid.');ids.add(a.id);a.hp=clamp(a.hp);a.ap=clamp(a.ap,0,s.settings.actions);a.troops??={...MIXES.balanced};for(const t of ['spear','bow','horse'])if(!Number.isFinite(a.troops[t])||a.troops[t]<0)throw new Error('Saved army composition is invalid.');}
    for(const a of s.armies)if(!peopleIds.has(a.leaderId)||['Deceased','Rebel','Exiled'].includes(person(s,a.leaderId)?.role))throw new Error('Saved army commander is missing.');
    for(const c of s.cities)if(typeof c.id!=='string'||!positions.has(key(c))||typeof c.name!=='string'||!Number.isFinite(c.guard)||!Array.isArray(c.history)||c.governorId&&(!peopleIds.has(c.governorId)||['Deceased','Rebel','Exiled'].includes(person(s,c.governorId)?.role)))throw new Error('Saved settlement data is invalid.');
    for(const p of s.pois)if(typeof p.id!=='string'||!positions.has(key(p)))throw new Error('Saved location data is invalid.');
    for(const e of s.log)if(typeof e.text!=='string'||!Number.isFinite(e.year))throw new Error('Saved chronicle data is invalid.');
    for(const r of s.rivals)if(typeof r.id!=='string'||typeof r.name!=='string'||!r.ruler||!r.heir||typeof r.ruler.name!=='string'||!Number.isFinite(r.ruler.age)||!Number.isFinite(r.heir.age)||!Number.isFinite(r.relation)||!Number.isFinite(r.truceUntil))throw new Error('Saved rival dynasty is invalid.');
    for(const r of s.rivals)if(r.allianceUntil!==undefined&&(!Number.isInteger(r.allianceUntil)||r.allianceUntil<0||r.allianceUntil>10020)||['allied','alliance'].some(field=>r[field]!==undefined&&typeof r[field]!=='boolean'))throw new Error('Saved alliance record is invalid.');
    validateValley(s);ensureDungeons(s,{validate:true});ensureMissions(s,{validate:true});
    for(const q of s.quests)if(typeof q.id!=='string'||typeof q.title!=='string'||!Number.isFinite(q.reward))throw new Error('Saved quest is invalid.');
    for(const item of s.heirlooms)if(typeof item.id!=='string'||typeof item.name!=='string'||!Array.isArray(item.history)||!Number.isFinite(item.bonus))throw new Error('Saved heirloom is invalid.');
    if(s.event&&(!Array.isArray(s.event.choices)||s.event.choices.some(c=>typeof c.id!=='string'||typeof c.label!=='string'||typeof c.detail!=='string')||typeof s.event.id!=='string'||typeof s.event.title!=='string'))throw new Error('Saved event is invalid.');
    if(s.expedition&&(!ids.has(s.expedition.armyId)||!Array.isArray(s.expedition.party)||s.expedition.party.some(id=>!peopleIds.has(id)||['Deceased','Rebel','Exiled'].includes(person(s,id)?.role))))throw new Error('Saved expedition is invalid.');
    // Reported contexts can overlap causally while receipt is incomplete. Actual
    // expeditions cannot own the same army or ruin, even through imported saves.
    if(!knowledgeProjection){
      const contexts=[s.expedition,...(s.appointments?.items||[]).map(a=>a.expedition)].filter(Boolean);
      const parties=contexts.flatMap(ex=>ex.party||[]);
      if(new Set(contexts.map(ex=>ex.armyId)).size!==contexts.length||new Set(contexts.map(ex=>ex.poiId)).size!==contexts.length||new Set(parties).size!==parties.length)throw new Error('Saved expeditions share an army, party member or ruin.');
    }
    s.court=Math.round(clamp(s.court,0,3));s.lastNpc=[];s.lastBattle=null;ensureLegacy(s);ensureRealm(s);ensureStories(s);ensurePersonalGoals(s,{validate:true});ensureStewardship(s,{validate:true});ensureSuccession(s,{validate:true});ensureNotices(s,{validate:true});ensureAppointments(s,{validate:true,knowledgeProjection});validateAdultInitiatives(s,{knowledgeProjection});if(!knowledgeProjection)validateRoleTime(s);if(!knowledgeProjection)ensureGrief(s);ensureKnowledge(s,{validate:true});ensureCharacterKnowledge(s,{validate:true,knowledgeProjection});validateKnowledgeState(s,cached=>migrateState(cached,true));invalidateStewardship(s);
    return s;
  }
  if(old.version!==1||!Array.isArray(old.people)||!old.army)throw new Error('Unsupported save version.');
  const s=fresh({fog:false,mortality:'legacy'});s.year=Math.max(1,Number(old.year)||1);s.generation=Math.max(1,Number(old.generation)||1);s.gold=Math.max(0,Number(old.gold)||0);s.ruler=old.ruler||'hana';s.heir=old.heir||null;s.lastBirth=Number(old.lastBirth)||-4;s.nextId=Math.max(10,Number(old.nextId)||10);
  s.people=old.people.map(p=>{const q={...p,attrs:{leadership:p.skill||3,martial:p.skill||3,stewardship:3,diplomacy:3},spouse:null,stress:0,injury:0,quirks:[],deeds:[],bonds:{},grievances:[],education:'leadership',ambition:p.trait==='Ambitious'?'Rule a town':'Serve the realm',promise:null};normalizePerson(q);return q;});
  if(!s.people.some(p=>p.id===s.ruler))throw new Error('The legacy save has no ruler.');
  s.armies[0].leaderId=s.ruler;s.armies[0].hp=clamp(Number(old.army.hp)||50);s.armies[0].ap=clamp(Number(old.army.ap)||0,0,s.settings.actions);
  s.log=(old.log||[]).map(e=>({year:e.year,text:e.text,type:'legacy'})).slice(0,70);note(s,'The household continues on a larger map. Family history, ages, heir and treasury have been preserved.','milestone');delete s.characterKnowledge;delete s.grief;delete s.legacy;delete s.realm;delete s.stories;delete s.personalGoals;ensureLegacy(s);ensureRealm(s);ensureStories(s);ensurePersonalGoals(s);ensureStewardship(s);ensureSuccession(s);ensureNotices(s);ensureGrief(s);ensureCharacterKnowledge(s);return s;
}

/** A direction spends court/escrow, never time. Delivery is handled by the schedule. */
export function issueDefence(s,personId,cityId,options={}){
  if(!systemOn(s,'appointments'))return false;
  if(s.campaign.ended||s.court<1)return false;
  const before=structuredClone(s);
  startKnowledge(s);
  const result=observe(s,()=>{
    const estimate=directionEstimate(s,personId,{urgent:options.urgent===true});
    if(!appointDefender(s,personId,cityId,{...options,...estimate,source:s.ruler}))return false;
    s.court--;note(s,`Defence direction sent to ${person(s,personId)?.name}. Arrival Year ${estimate.arrivalYear}; ${options.budget??30} gold reserved. Their steps are their own.`,'appointment');return true;
  },{remote:false});
  if(!result&&!before.knowledge)delete s.knowledge;
  return result;
}
export function issueGovernor(s,personId,cityId,options={}){
  if(!systemOn(s,'appointments'))return false;
  if(!canPlay(s)||s.court<1)return false;
  const hadKnowledge=Boolean(s.knowledge);startKnowledge(s);
  const result=observe(s,()=>{
    const estimate=directionEstimate(s,personId,{urgent:options.urgent===true});
    if(!appointGovernor(s,personId,cityId,{...options,...estimate,source:s.ruler}))return false;
    s.court--;note(s,`Governor direction sent to ${person(s,personId)?.name}. Arrival Year ${estimate.arrivalYear}; ${options.budget??30} gold reserved. The governor travels personally and manages the existing town.`,'appointment');return true;
  },{remote:false});
  if(!result&&!hadKnowledge)delete s.knowledge;return result;
}
export function issueCampaign(s,personId,cityId,options={}){
  if(!systemOn(s,'appointments'))return false;
  if(!canPlay(s)||s.court<1)return false;
  const hadKnowledge=Boolean(s.knowledge);startKnowledge(s);
  const result=observe(s,()=>{
    const estimate=directionEstimate(s,personId,{urgent:options.urgent===true});
    if(!appointCampaign(s,personId,cityId,{...options,...estimate,source:s.ruler}))return false;
    const command=appointmentForPerson(s,personId);
    s.court--;note(s,`Campaign direction sent to ${person(s,personId)?.name}: the named settlement is the sole military objective. Arrival Year ${estimate.arrivalYear}; lifetime authority ${command.budget} gold, ${command.funds} newly reserved, ${estimate.cost} courier gold. Outcome and costs reach the ruler by dated account.`,'appointment');return true;
  },{remote:false});
  if(!result&&!hadKnowledge)delete s.knowledge;return result;
}
export function issueExploration(s,personId,cityId,options={}){
  if(!systemOn(s,'appointments'))return false;
  if(!canPlay(s)||s.court<1)return false;
  const hadKnowledge=Boolean(s.knowledge);startKnowledge(s);
  const result=observe(s,()=>{
    const estimate=directionEstimate(s,personId,{urgent:options.urgent===true});
    if(!appointExplorer(s,personId,cityId,{...options,...estimate,source:s.ruler}))return false;
    s.court--;note(s,`Exploration direction sent to ${person(s,personId)?.name}: survey the area centred ${options.objective.x+1}, ${options.objective.y+1}. Arrival Year ${estimate.arrivalYear}; ${options.budget??30} gold reserved. New discoveries reach the ruler by dated account.`,'appointment');return true;
  },{remote:false});
  if(!result&&!hadKnowledge)delete s.knowledge;return result;
}
function sealExploration(s,a,centre=null,radius=2){
  const army=s.armies.find(unit=>unit.id===a.armyId&&unit.leaderId===a.personId);
  if(!army)return false;
  const evidence=observeExplorationEvidence(s,a.personId,centre||army,radius);if(!evidence)return false;
  const indices=new Map(s.map.map((tile,index)=>[key(tile),String(index)])),patches=[];
  for(const t of evidence.terrain)for(const field of ['terrain','road'])patches.push({path:['map',indices.get(key(t)),field],present:true,value:t[field]});
  for(const poi of evidence.places)patches.push({path:['pois',poi.id],present:true,value:poi});
  s.explored=[...new Set([...s.explored,...evidence.terrain.map(key)])];
  recordObservationEvidence(s,patches);return true;
}
function surveyExploration(s,a){
  const army=s.armies.find(unit=>unit.id===a.armyId&&unit.leaderId===a.personId);
  if(a.kind!=='explore'||a.status!=='active'||!army||army.ap<2||a.funds<5)return false;
  if(!withExplorationTurn(s,()=>sealExploration(s,a)))return false;
  army.ap-=2;note(s,`${person(s,a.personId)?.name} surveys the local terrain around ${army.x+1}, ${army.y+1}; the chart is sealed for the ruler.`,'discovery');return true;
}
export function reviseDefence(s,id,options={}){
  const a=s.appointments?.items.find(a=>a.id===id);if(!a||s.court<1)return false;
  return observe(s,()=>{if(!reviseAppointment(s,id,{...options,...directionEstimate(s,a.personId,{urgent:options.urgent===true}),source:s.ruler}))return false;s.court--;note(s,'Revised responsibility dispatched. The previous responsibility continues until it arrives.','appointment');return true;},{remote:false});
}
export function removeDefence(s,id,recall=false,options={}){
  const a=s.appointments?.items.find(a=>a.id===id);if(!a||s.court<1)return false;
  return observe(s,()=>{if(!endAppointment(s,id,recall,{...options,...directionEstimate(s,a.personId,{urgent:options.urgent===true}),source:s.ruler}))return false;s.court--;note(s,`${recall?'Recall':'Removal'} dispatched. The banner remains independent until it physically returns to the ruler.`,'appointment');return true;},{remote:false});
}
function governDefend(s,a,contact){
  const c=s.cities.find(c=>c.id===a.cityId),e=s.enemies.find(e=>e.id===contact.id),p=person(s,a.personId);
  if(!c||c.owner!=='you'||c.governorId!==p?.id||distance(a.actor,c)!==0||!e||e.hp<=0||atPeace(s,e.faction)||distance(e,c)>1||c.guard<=0||a.actor.ap<2)return false;
  const garrison={leaderId:p.id,x:c.x,y:c.y,hp:c.guard,troops:MIXES.balanced};
  const hit=combatNumbers(s,garrison,e,atCity(s,e.x,e.y));
  a.actor.ap-=2;c.guard=Math.max(0,c.guard-hit.received);e.hp=Math.max(0,e.hp-hit.dealt);
  note(s,`${p.name} directs ${c.name}’s garrison: ${hit.dealt} hostile strength and ${hit.received} garrison lost.`,'battle');
  if(e.hp<=0){s.enemies=s.enemies.filter(enemy=>enemy!==e);s.traditions.valor++;}
  if(c.guard<=0&&ruthless(s))resolveDeath(s,p.id,'battle');
  else if(c.guard<=0){p.injury=Math.max(p.injury,2);p.stress=clamp(p.stress+20);}
  invalidateStewardship(s);return true;
}
function autoRun(s,fn){autonomous.add(s);try{return fn();}finally{autonomous.delete(s);}}
/** One pulse; waiting costs ruler AP, response pulses spend only each actor's remaining AP. */
export function scheduleStep(s,{wait=true}={}){
  if(!canPlay(s))return false;
  const rulerArmy=s.armies.find(a=>a.leaderId===s.ruler),rulerId=s.ruler,generation=s.generation;
  if(wait&&(!rulerArmy||!acting(s,rulerArmy)||rulerArmy.ap<1||s.event||s.expedition))return false;
  initializeAdultInitiatives(s);syncCharacterMessages(s);
  const outer=beginObservation(s,{remote:false});
  try{
    if(wait){rulerArmy.ap--;note(s,'The ruler waits while appointed banners and rivals act.','travel');}
    appointmentStep(s,{
      beforeOrder:(s,o,a)=>beginObservation(s,{source:a.personId,location:personLocation(s,a.personId)}),
      afterOrder:(s,o,a,t)=>endObservation(s,t,`${o.kind} direction delivered to ${person(s,a.personId)?.name}.`),
      beforeTurn:(s,a)=>beginObservation(s,{source:a.personId,location:personLocation(s,a.personId)}),
      afterTurn:(s,a,t)=>endObservation(s,t,`${person(s,a.personId)?.name}: ${a.history.at(-1)?.reason||'Holds the post.'} ${a.history.at(-1)?.result||''}`),
      move:(s,a,x,y)=>{
        const role=appointmentFor(s,a.id)?.kind;
        if(['explore','campaign'].includes(role)&&(enemyAt(s,x,y)||atCity(s,x,y)&&atCity(s,x,y).owner!=='you'))return false;
        const ok=autoRun(s,()=>actInternal(s,x,y,a.id));
        if(ok&&role==='campaign'&&person(s,a.leaderId)?.role!=='Deceased')withExplorationTurn(s,()=>sealExploration(s,appointmentFor(s,a.id)));
        return ok;
      },
      battle:(s,a,e)=>{
        const role=appointmentFor(s,a.id)?.kind;
        if(['explore','campaign'].includes(role)&&atCity(s,e.x,e.y)&&atCity(s,e.x,e.y).owner!=='you')return false;
        const ok=autoRun(s,()=>actInternal(s,e.x,e.y,a.id));
        if(ok&&role==='campaign'&&person(s,a.leaderId)?.role!=='Deceased')withExplorationTurn(s,()=>sealExploration(s,appointmentFor(s,a.id)));
        return ok;
      },
      attackTown:(s,army,knownCity)=>{
        const a=appointmentFor(s,army.id),city=s.cities.find(c=>c.id===knownCity?.id);
        if(a?.kind!=='campaign'||a.status!=='active'||city?.id!==a.cityId||['you','neutral'].includes(city?.owner)||atPeace(s,city?.owner)||army.ap<2)return false;
        const ok=autoRun(s,()=>actInternal(s,city.x,city.y,army.id));
        if(ok&&person(s,a.personId)?.role!=='Deceased')withExplorationTurn(s,()=>sealExploration(s,a));
        return ok;
      },
      survey:(s,a)=>surveyExploration(s,a),
      discover:(s,a,poi)=>withExplorationTurn(s,()=>{if(!visitExplorationLandmark(s,a,poi.id))return false;sealExploration(s,a,poi.type==='watchtower'?poi:null,poi.type==='watchtower'?4:2);return true;}),
      enterRuin:(s,a,poi)=>withExplorationTurn(s,()=>{if(!enterExplorationRuin(s,a,poi.id))return false;sealExploration(s,a);return true;}),
      ruinChoice:(s,a,choice)=>withExplorationTurn(s,()=>{const ok=explorationRuinChoice(s,a,choice);if(ok&&person(s,a.personId)?.role!=='Deceased')sealExploration(s,a);return ok;}),
      explorationForecast:(s,a)=>explorationForecast(s,a),
      rest:(s,a)=>autoRun(s,()=>restArmy(s,a.id)),
      governDefend:(s,a,e)=>governDefend(s,a,e),
      reinforce:(s,a)=>{if(a.ap<2||a.hp>=100||!nearHome(s,a))return false;a.ap-=2;a.hp=Math.min(100,a.hp+35);return true;}
    });
    if(!canPlay(s)||s.ruler!==rulerId||s.generation!==generation)return true;
    adultInitiativeStep(s);
    if(!canPlay(s)||s.ruler!==rulerId||s.generation!==generation)return true;
    npc(s);
    if(!canPlay(s)||s.ruler!==rulerId||s.generation!==generation)return true;
    syncCharacterMessages(s);processAccounts(s);witnessKnowledge(s);checkObjective(s);
    return true;
  }finally{endObservation(s,outer);}
}

/** Unlock from received evidence, then persist that public collection without
 * copying hidden simulation counters or loadouts into the ruler projection. */
export function reconcileReceivedCards(s,profile=null){
  if(!s.knowledge?.state)return reconcileCards(s,profile);
  const known=knowledgeView(s),result=reconcileCards(known,profile);
  ensureLegacy(s,result.profile);
  s.knowledge.state.legacy=structuredClone(known.legacy);
  s.knowledge.state.log=structuredClone(known.log);
  for(const entry of [...known.log].reverse())if(entry.type==='legacy'&&!s.log.some(old=>JSON.stringify(old)===JSON.stringify(entry)))s.log.unshift(structuredClone(entry));
  return result;
}
