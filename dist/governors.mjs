import {beginRoleYear,remainingRoleActions,bindRoleTime} from './action-time.mjs';
import {activeIllness, planIllnessCare} from './illness.mjs';
import {clamp, distance, person} from './core.mjs';
import {BUILDINGS} from './realm.mjs';
import {characterKnowledgeView, observeCharacterKnowledge} from './knowledge.mjs';

// A governor starts a town off, then leaves its layout to the household.
const GOVERNOR_PROJECTS=2;
const key=p=>`${p.x},${p.y}`;
const NEIGHBOURS=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))).filter(p=>p.x||p.y);

/** A calendar boundary is the only source of new personal action points. */
export function refreshGovernorActions(s,a) {
  if(a?.kind!=='govern'||!a.actor||a.actor.year>=s.year)return false;
  const p=person(s,a.personId);beginRoleYear(s,p);a.actor.ap=remainingRoleActions(s,p);a.actor.year=s.year;bindRoleTime(s,p,'governor',a.id,a.actor);return true;
}

export function clearGovernorOffice(s,a) {
  for(const c of s.cities||[])if(c.governorId===a.personId)c.governorId=null;
  const p=person(s,a.personId);
  if(p?.role==='Governor')p.role='Child';
  if(p?.initiative&&a.actor){const r=p.initiative;r.actor={x:a.actor.x,y:a.actor.y,year:s.year,ap:Math.min(r.actor.year===s.year?r.actor.ap:4,a.actor.ap,4)};}
}

function politicsAtPeace(s,e,known) {
  const r=(known?.rivals||s.rivals||[]).find(r=>r.id===e.faction);
  return Boolean(r&&(r.truceUntil>=s.year||r.allianceUntil>=s.year||r.allied===true||r.alliance===true));
}
function localView(s,a) {
  if(s.characterKnowledge) {
    observeCharacterKnowledge(s,a.personId);
    const known=characterKnowledgeView(s,a.personId);
    a.known=known.terrain.map(key);a.towns=known.towns.map(c=>({id:c.id,owner:c.owner}));
    return known;
  }
  const seen=new Set(a.known);
  for(const t of s.map||[])if(distance(t,a.actor)<=2)seen.add(key(t));
  a.known=[...seen];
  for(const c of s.cities||[])if(distance(c,a.actor)<=2){const old=a.towns.find(t=>t.id===c.id);if(old)old.owner=c.owner;else a.towns.push({id:c.id,owner:c.owner});}
  return {terrain:(s.map||[]).filter(t=>seen.has(key(t))),towns:a.towns.map(t=>({...s.cities.find(c=>c.id===t.id),owner:t.owner})),enemies:(s.enemies||[]).filter(e=>distance(e,a.actor)<=2&&e.hp>0),rivals:s.rivals||[]};
}
function occupied(s,a,p,enemies) {
  return enemies.some(e=>e.hp>0&&key(e)===key(p))||(s.armies||[]).some(b=>b.hp>0&&distance(b,a.actor)<=2&&key(b)===key(p));
}
function allowed(s,a,p,known,enemies) {
  const t=known.terrain.find(t=>key(t)===key(p));
  if(!t||['mountain','water'].includes(t.terrain)||occupied(s,a,p,enemies))return false;
  const c=known.towns.find(c=>c.x===p.x&&c.y===p.y);
  return !c||c.owner==='you';
}
const moveCost=t=>t?.terrain==='forest'&&!t.road?2:1;
function route(s,a,target,known,enemies,adjacent=false) {
  if(!target)return null;
  const actor=a.actor,q=[{x:actor.x,y:actor.y,cost:0}],best=new Map([[key(actor),0]]),prev=new Map(),points=new Map([[key(actor),actor]]);
  let reached=null;
  while(q.length) {
    q.sort((x,y)=>x.cost-y.cost||key(x).localeCompare(key(y)));
    const p=q.shift();if(p.cost!==best.get(key(p)))continue;
    if(distance(p,target)<=(adjacent?1:0)){reached=p;break;}
    for(const d of NEIGHBOURS) {
      const n={x:p.x+d.x,y:p.y+d.y},k=key(n);
      if(!allowed(s,a,n,known,enemies))continue;
      const cost=p.cost+moveCost(known.terrain.find(t=>key(t)===k));
      if(cost>=(best.get(k)??Infinity))continue;
      best.set(k,cost);prev.set(k,key(p));points.set(k,n);q.push({...n,cost});
    }
  }
  if(!reached)return null;
  let k=key(reached);while(prev.has(k)&&prev.get(k)!==key(actor))k=prev.get(k);
  return k===key(actor)?null:points.get(k);
}
/** Only attempt legality reads current world terrain/ownership/collisions. */
function move(s,a,next) {
  const actor=a.actor,t=(s.map||[]).find(t=>key(t)===key(next));
  const c=(s.cities||[]).find(c=>key(c)===key(next)),cost=moveCost(t);
  if(distance(actor,next)!==1||!t||['mountain','water'].includes(t.terrain)||actor.ap<cost||c&&c.owner!=='you'||occupied(s,a,next,s.enemies||[]))return false;
  for(const town of s.cities||[])if(town.governorId===a.personId&&town.x===actor.x&&town.y===actor.y)town.governorId=null;
  actor.x=next.x;actor.y=next.y;actor.ap-=cost;return true;
}
function friendlyTowns(a,known) {
  return known.towns.filter(c=>c.owner==='you'&&Number.isInteger(c.x)&&Number.isInteger(c.y)).sort((x,y)=>distance(x,a.actor)-distance(y,a.actor)||x.id.localeCompare(y.id));
}
function stewardship(p){return Math.max(0,p.attrs?.stewardship||0);}
function strengthJudgement(p,a,guard,enemy) {
  let tolerance={cautious:.7,balanced:1,bold:1.4}[a.risk];
  if(p.trait==='Thoughtful')tolerance-=.15;
  if(p.trait==='Steadfast')tolerance+=.2;
  if(p.trait==='Spirited')tolerance+=.1;
  const leadership=p.attrs?.leadership||0,martial=p.attrs?.martial||0;
  const strength=guard+leadership*2+martial;
  const dangerous=enemy.hp>strength*tolerance||(a.priority==='people'&&enemy.hp>guard);
  return {dangerous,strength,leadership,martial,tolerance};
}
function buildOrder(p,a) {
  if(a.priority==='people')return p.trait==='Thoughtful'?['infirmary','granary','watchpost','market']:['granary','infirmary','watchpost','market'];
  if(p.trait==='Ambitious')return ['market','watchpost','granary','infirmary'];
  return ['watchpost','granary','market','infirmary'];
}

/** One personal decision, called inside the appointment's common observation turn. */
export function governorStep(s,a,hooks,services) {
  const p=person(s,a.personId),actor=a.actor,known=localView(s,a);
  const perform=(...args)=>services.perform(...args);
  const city=(s.cities||[]).find(c=>c.id===a.cityId),reported=known.towns.find(c=>c.id===a.cityId);
  const atPost=city&&distance(actor,city)===0;
  const enemies=known.enemies.filter(e=>e.present!==false&&e.hp>0&&distance(e,actor)<=2).sort((x,y)=>distance(x,actor)-distance(y,actor)||x.id.localeCompare(y.id));
  const hostile=enemies.filter(e=>!politicsAtPeace(s,e,known)),threat=hostile[0];
  const homes=friendlyTowns(a,known),nearHome=homes.find(c=>distance(c,actor)<=1);
  const travel=(target,action,reason,adjacent=false)=>{
    const next=route(s,a,target,known,enemies,adjacent);
    const required=next?moveCost(known.terrain.find(t=>key(t)===key(next))):0;
    if(next&&actor.ap<required)return perform('wait','inability',`The next known terrain requires ${required} personal AP; only ${actor.ap} remain this year.`);
    return perform(action,next?'adaptation':'inability',next?reason:'No safe route through personally known terrain; a blockade or unknown ground prevents travel.',next?()=>move(s,a,next):()=>false);
  };
  const refuge=(reason,outcome='adaptation')=>{
    const choices=NEIGHBOURS.map(d=>({x:actor.x+d.x,y:actor.y+d.y})).filter(n=>allowed(s,a,n,known,enemies)&&moveCost(known.terrain.find(t=>key(t)===key(n)))<=actor.ap).sort((x,y)=>(threat?distance(y,threat)-distance(x,threat):0)||(homes[0]?distance(x,homes[0])-distance(y,homes[0]):0)||key(x).localeCompare(key(y)));
    const next=choices.find(n=>!threat||distance(n,threat)>distance(actor,threat));
    return perform(next?'retreat':'wait',outcome,next?reason:`${reason} No safe escape is currently known.`,next?()=>move(s,a,next):null);
  };
  // Recalling is personal travel toward an immutable dispatch point, never a live tracker.
  if(a.status==='recalling') {
    const ruler=(s.armies||[]).find(b=>b.leaderId===s.ruler);
    if(ruler&&distance(actor,a.recallTarget)<=1&&distance(actor,ruler)<=1) {
      clearGovernorOffice(s,a);a.status='ended';services.refund();
      return perform('end','progress','Reached the dispatched recall point and the ruler; personal authority ends.');
    }
    if(distance(actor,a.recallTarget)<=1)return perform('wait','inability','Reached the recall point, but the ruler has moved; awaits a renewed recall.');
    return travel(a.recallTarget,'travel','Travels personally toward the ruler’s location at recall dispatch.',true);
  }
  if(a.status==='holding') {
    if(threat)return refuge('Removed from office; seeks personal refuge from a locally observed attack without directing the town garrison.');
    return perform('wait','progress','Remains physically in place after removal; waits for recall without administering the town.');
  }
  if(threat) {
    const guard=atPost&&reported?.owner==='you'?reported.guard||0:0;
    const j=strengthJudgement(p,a,guard,threat),bond=p.bonds?.[s.ruler]||0;
    const refusal=p.resentment>=70&&bond<0&&a.risk==='bold'&&j.dangerous;
    const reason=`${p.trait||'Thoughtful'} governor weighs ${a.priority} priority, ${a.risk} risk, leadership ${j.leadership}, martial ${j.martial}, garrison ${guard} and hostile strength ${threat.hp}.`;
    if(refusal)return refuge(`Refuses a dangerous bold order: resentment ${p.resentment}, ruler bond ${bond}. ${reason}`,'refusal');
    if(j.dangerous||!atPost||p.injury>=2)return refuge(`Seeks refuge to preserve the governor and townspeople. ${reason}`);
    if(distance(threat,actor)<=1&&guard>0&&actor.ap>=2)return perform('defend','progress',`Directs the existing town garrison against a local attack. ${reason}`,()=>hooks.governDefend?.(s,a,threat));
    const cap=city.specialty==='fortress'?60:40;
    if(atPost&&guard<cap&&a.funds>=10&&actor.ap>=2)return perform('fortify','adaptation',`Strengthens the existing garrison before the threat closes. ${reason}`,()=>{
      if(city.owner!=='you'||city.governorId!==p.id||city.guard>=cap||actor.ap<2)return false;
      actor.ap-=2;city.guard=Math.min(cap,city.guard+8+Math.floor(stewardship(p)/2));return true;
    },10);
    return perform('wait','adaptation',`Holds behind the existing garrison; no safe funded action is available. ${reason}`);
  }
  if(activeIllness(p)||(p.injury||0)>0||(p.stress||0)>0) {
    if(nearHome&&actor.ap>=2&&actor.restedYear!==s.year)return perform('rest','adaptation',`Takes personal care at a friendly town: injury ${p.injury||0}, stress ${p.stress||0}.`,()=>{
      const actual=(s.cities||[]).find(c=>c.id===nearHome.id);
      if(actual?.owner!=='you'||distance(actual,actor)>1||actor.ap<2||actor.restedYear===s.year)return false;
      actor.ap-=2;actor.restedYear=s.year;if(activeIllness(p))planIllnessCare(s,p,'rest');p.injury=Math.max(0,(p.injury||0)-1);p.stress=clamp((p.stress||0)-15);return true;
    });
    if((activeIllness(p)||p.injury>=2)&&!nearHome)return travel(homes[0],'retreat','Seeks a personally known friendly town for serious wound care.');
  }
  if(reported?.owner!=='you') {
    if(atPost)clearGovernorOffice(s,a);
    const home=homes.find(c=>c.id!==a.cityId);
    if(home&&distance(home,actor)>0)return travel(home,'retreat','The personally observed post is lost; retreats toward a known friendly town.');
    return perform('wait','inability','The assigned post is no longer known to be friendly; no safe friendly refuge is reachable.');
  }
  if(!atPost)return travel(reported,'travel','Travels personally to the exact assigned town using remembered terrain and roads.');
  if(city.governorId&&city.governorId!==p.id) {
    clearGovernorOffice(s,a);a.status='holding';services.refund();
    return perform('wait','inability','Another governor already holds the arrived-at post; authority is returned and the traveller awaits recall.');
  }
  if(city.governorId!==p.id) return perform('arrive','progress','Physically arrives at the assigned town and takes up the governorship.',()=>{
    if(city.owner!=='you'||city.governorId&&city.governorId!==p.id)return false;
    city.governorId=p.id;p.role='Governor';actor.ap--;return true;
  });
  const town=s.realm?.towns?.[city.id],order=buildOrder(p,a);
  if(actor.ap>=2&&town&&!town.project&&town.built.length<GOVERNOR_PROJECTS) {
    const building=order.map(id=>BUILDINGS.find(b=>b.id===id)).find(b=>!town.built.includes(b.id)&&a.funds>=b.cost);
    if(building)return perform('build','progress',`Chooses ${building.name}: ${a.priority} priority and ${p.trait||'Thoughtful'} judgement favour this project; stewardship ${stewardship(p)}.`,()=>{
      if(city.owner!=='you'||city.governorId!==p.id||town.project||town.built.length>=GOVERNOR_PROJECTS||town.built.includes(building.id)||actor.ap<2)return false;
      actor.ap-=2;town.project={id:building.id,remaining:building.years,started:s.year};return true;
    },building.cost);
  }
  if(actor.ap>=2&&a.managedYear!==s.year)return perform('administer','progress',`Administers existing town affairs once this year; stewardship ${stewardship(p)} yields ${1+Math.floor(stewardship(p)/3)} gold.`,()=>{
    if(city.owner!=='you'||city.governorId!==p.id||actor.ap<2||a.managedYear===s.year)return false;
    actor.ap-=2;a.managedYear=s.year;s.gold+=1+Math.floor(stewardship(p)/3);return true;
  });
  return perform('wait','progress',`Maintains the town without another annual administration reward${a.funds<20?'; reserved funds are insufficient for a new project':''}.`);
}
