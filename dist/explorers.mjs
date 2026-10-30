import {activeIllness} from './illness.mjs';
import {distance, person} from './core.mjs';
import {characterKnowledgeView, observeCharacterKnowledge} from './knowledge.mjs';

const key=p=>`${p.x},${p.y}`;
const STEPS=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))).filter(p=>p.x||p.y);
export function validExplorationObjective(s,o) {
  return Boolean(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===3&&Object.keys(o).every(k=>['x','y','radius'].includes(k))&&Number.isInteger(o.x)&&Number.isInteger(o.y)&&o.radius===2&&(s.map||[]).some(t=>t.x===o.x&&t.y===o.y));
}
/** Geometry only: terrain and ownership are never read to choose target coordinates. */
export function explorationArea(s,objective) {
  return (s.map||[]).filter(t=>distance(t,objective)<=objective.radius).map(key);
}
export function explorationDepthLimit(s,a) {
  const p=person(s,a.personId),base={cautious:1,balanced:2,bold:4}[a.risk];
  const skill=((p?.attrs?.martial||0)+(p?.attrs?.leadership||0))/2;
  return Math.max(1,base-(p?.trait==='Thoughtful'?1:0)-(skill<3?1:0));
}
function observe(s,a,army) {
  if(s.characterKnowledge) {
    observeCharacterKnowledge(s,a.personId);
    const known=characterKnowledgeView(s,a.personId);
    a.known=known.terrain.map(key);a.towns=known.towns.map(c=>({id:c.id,owner:c.owner}));
    return {...known,places:known.places||[]};
  }
  const seen=new Set(a.known);
  for(const t of s.map||[])if(distance(t,army)<=2)seen.add(key(t));
  a.known=[...seen];
  for(const c of s.cities||[])if(distance(c,army)<=2){const old=a.towns.find(t=>t.id===c.id);if(old)old.owner=c.owner;else a.towns.push({id:c.id,owner:c.owner});}
  return {terrain:(s.map||[]).filter(t=>seen.has(key(t))),towns:a.towns.map(t=>({...s.cities.find(c=>c.id===t.id),owner:t.owner})),enemies:(s.enemies||[]).filter(e=>e.hp>0&&distance(e,army)<=2),rivals:s.rivals||[],places:(s.pois||[]).filter(p=>distance(p,army)<=2)};
}
function peaceful(s,e,known) {
  const r=known.rivals.find(r=>r.id===e.faction);
  return Boolean(r&&(r.truceUntil>=s.year||r.allianceUntil>=s.year||r.allied===true||r.alliance===true));
}
function passable(s,army,p,known,enemies) {
  const terrain=known.terrain.find(t=>key(t)===key(p));
  if(!terrain||['water','mountain'].includes(terrain.terrain)||enemies.some(e=>key(e)===key(p)))return false;
  const town=known.towns.find(c=>c.x===p.x&&c.y===p.y);
  if(town&&town.owner!=='you')return false;
  return !(s.armies||[]).some(b=>b.id!==army.id&&b.hp>0&&distance(b,army)<=2&&key(b)===key(p));
}
const stepCost=t=>t?.terrain==='forest'&&!t.road?2:1;
function reachable(s,army,known,enemies) {
  const q=[{x:army.x,y:army.y,cost:0,first:null}],best=new Map([[key(army),q[0]]]);
  while(q.length) {
    q.sort((x,y)=>x.cost-y.cost||key(x).localeCompare(key(y)));
    const p=q.shift();if(best.get(key(p))!==p)continue;
    for(const d of STEPS) {
      const n={x:p.x+d.x,y:p.y+d.y};if(!passable(s,army,n,known,enemies))continue;
      const cost=p.cost+stepCost(known.terrain.find(t=>key(t)===key(n)));
      if(cost>=(best.get(key(n))?.cost??Infinity))continue;
      const entry={...n,cost,first:p.first||n};best.set(key(n),entry);q.push(entry);
    }
  }
  return [...best.values()];
}
function nearestRoute(paths,target,adjacent=false) {
  return paths.filter(p=>distance(p,target)<=(adjacent?1:0)).sort((x,y)=>x.cost-y.cost||key(x).localeCompare(key(y)))[0];
}
function judgement(p,a,army,enemy) {
  const skill=((p.attrs?.martial||3)+(p.attrs?.leadership||3))/2;
  let tolerance={cautious:.7,balanced:.95,bold:1.2}[a.risk]+(skill-3)*.035;
  if(p.trait==='Thoughtful')tolerance-=.15;if(p.trait==='Spirited')tolerance+=.15;
  return {safe:enemy.hp<=army.hp*tolerance,skill};
}

/** A bounded autonomous army action. The caller supplies shared history/escrow services. */
export function explorerStep(s,a,army,hooks,services) {
  const p=person(s,a.personId),known=observe(s,a,army),perform=(...args)=>services.perform(...args);
  const enemies=known.enemies.filter(e=>e.present!==false&&e.hp>0&&distance(e,army)<=2).sort((x,y)=>distance(x,army)-distance(y,army)||x.id.localeCompare(y.id));
  const hostile=enemies.filter(e=>!peaceful(s,e,known)),threat=hostile[0];
  const paths=reachable(s,army,known,enemies);
  const homes=known.towns.filter(c=>c.owner==='you'&&Number.isInteger(c.x)&&Number.isInteger(c.y)).sort((x,y)=>distance(x,army)-distance(y,army)||x.id.localeCompare(y.id));
  const nearHome=homes.find(c=>distance(c,army)<=1);
  const travel=(path,action,reason)=>{
    const next=path?.first,cost=next?stepCost(known.terrain.find(t=>key(t)===key(next))):0;
    if(next&&army.ap<cost)return perform('wait','inability',`The next known terrain costs ${cost} AP; only ${army.ap} remain this year.`);
    return perform(action,next?'adaptation':'inability',next?reason:'No safe route through known terrain; unknown ground, a blockade or a hostile town prevents progress.',next?()=>hooks.move?.(s,army,next.x,next.y):()=>false);
  };
  const retreat=(reason,outcome='adaptation')=>{
    const choices=paths.filter(t=>distance(t,army)===1&&t.first&&(!threat||distance(t,threat)>distance(army,threat))).sort((x,y)=>(threat?distance(y,threat)-distance(x,threat):0)||(homes[0]?distance(x,homes[0])-distance(y,homes[0]):0)||x.cost-y.cost||key(x).localeCompare(key(y)));
    const next=choices.find(t=>stepCost(known.terrain.find(k=>key(k)===key(t.first)))<=army.ap);
    return perform(next?'retreat':'wait',outcome,next?reason:`${reason} No affordable safe escape is currently known.`,next?()=>hooks.move?.(s,army,next.first.x,next.first.y):null);
  };
  if(a.expedition) {
    const ex=a.expedition,forecast=hooks.explorationForecast?.(s,a)||{danger:ex.risk||0,deathRisk:0},limit=explorationDepthLimit(s,a);
    const dangerLimit={cautious:35,balanced:55,bold:80}[a.risk];
    const reasons=[];
    if(a.expeditionReturn)reasons.push('a revised direction requires a safe return');
    if(a.status!=='active')reasons.push(`${a.status} direction takes priority`);
    if(threat)reasons.push('a hostile force is personally observed outside');
    if(activeIllness(p)||(p.injury||0)>0||(p.stress||0)>=80)reasons.push(`personal condition is injury ${p.injury||0}, stress ${p.stress||0}`);
    if(a.funds<5)reasons.push('less than 5 gold remains in spending authority');
    if(army.ap<=1)reasons.push('the final action is reserved for return');
    if(ex.depth>=limit)reasons.push(`${a.risk} risk and ${p.trait||'Steadfast'} judgement limit this expedition to depth ${limit}`);
    if(forecast.danger>dangerLimit)reasons.push(`forecast danger ${forecast.danger}% exceeds the ${dangerLimit}% personal limit`);
    if(reasons.length)return perform('return','adaptation',`Returns from the ruin because ${reasons.join('; ')}.`,()=>{
      const ok=hooks.ruinChoice?.(s,a,'return')===true;
      if(ok){a.expedition=null;delete a.expeditionReturn;}return ok;
    });
    return perform('push','progress',`Explores the next chamber: ${a.risk} risk, ${p.trait||'Steadfast'} judgement, martial/leadership ${((p.attrs?.martial||0)+(p.attrs?.leadership||0))/2}, depth limit ${limit}, forecast danger ${forecast.danger}%; retains one AP to return.`,()=>hooks.ruinChoice?.(s,a,'push'));
  }
  delete a.expeditionReturn;
  if(a.status==='recalling') {
    const ruler=(s.armies||[]).find(b=>b.leaderId===s.ruler);
    if(ruler&&distance(army,a.recallTarget)<=1&&distance(army,ruler)<=1){a.status='ended';services.refund();return perform('end','progress','The explorer physically reached the recalled dispatch point and the ruler; independent command ends.');}
    if(distance(army,a.recallTarget)<=1)return perform('wait','inability','The explorer reached the recalled point, but the ruler moved; awaits renewed recall.');
    return travel(nearestRoute(paths,a.recallTarget,true),'travel','Returns along personally known routes to the ruler’s position at dispatch.');
  }
  if(threat) {
    const j=judgement(p,a,army,threat),bond=p.bonds?.[s.ruler]||0;
    const refusal=p.resentment>=70&&bond<0&&a.risk==='bold'&&!j.safe;
    const reason=`${p.trait||'Steadfast'} explorer weighs ${a.risk} risk, martial/leadership ${j.skill}, own strength ${army.hp} and local hostile strength ${threat.hp}.`;
    if(refusal)return retreat(`Refuses a dangerous bold direction: resentment ${p.resentment}, ruler bond ${bond}. ${reason}`,'refusal');
    if(!j.safe||(p.injury||0)>0||army.hp<45||a.status==='holding')return retreat(`Protects the exploring party instead of pursuing territory. ${reason}`);
    if(distance(threat,army)<=1&&army.ap>=2)return perform('defend','adaptation',`Fights only in immediate local self-defence. ${reason}`,()=>hooks.battle?.(s,army,threat));
    return perform('wait','adaptation','Watches a locally observed hostile force without pursuing or campaigning against it.');
  }
  if(activeIllness(p)||(p.injury||0)>=2||(p.stress||0)>=80) {
    if(nearHome&&army.ap>=2&&army.restedYear!==s.year)return perform('rest','adaptation',`Seeks local illness or wound care: injury ${p.injury||0}, stress ${p.stress||0}.`,()=>hooks.rest?.(s,army));
    if(!nearHome)return travel(homes.map(c=>nearestRoute(paths,c,true)).find(Boolean),'retreat','Returns toward a personally known friendly supply town for wound care.');
    return perform('wait','inability','Serious wounds need care, but no further rest action is available this year.');
  }
  if(a.status==='holding')return perform('wait','progress','Exploration is holding at its actual position; awaits new direction or physical recall.');
  if(a.completedYear!==undefined)return perform('wait','progress',`Formal objective completed in Year ${a.completedYear}; awaits revised direction, removal or recall without further spending.`);
  if(nearHome&&army.hp<70&&army.ap>=2&&a.funds>=15)return perform('reinforce','adaptation','Replaces losses near a known friendly supply town using real reserved authority.',()=>hooks.reinforce?.(s,army),15);
  if(nearHome&&army.ap>=2&&army.restedYear!==s.year&&(army.hp<100||(p.injury||0)>0||(p.stress||0)>0))return perform('rest','adaptation','Uses a quiet moment near a friendly town for actual army and personal recovery.',()=>hooks.rest?.(s,army));
  const area=explorationArea(s,a.objective),remaining=area.filter(k=>!a.surveyed.includes(k));
  if(a.priority==='discoveries') {
    const places=known.places.filter(poi=>!poi.done&&(distance(poi,a.objective)<=2||distance(army,poi)+distance(poi,a.objective)<=distance(army,a.objective)+1)).sort((x,y)=>distance(x,army)-distance(y,army)||x.id.localeCompare(y.id));
    for(const poi of places) {
      const path=nearestRoute(paths,poi,true);if(!path)continue;
      if(distance(army,poi)>1)return travel(path,'travel',`Approaches personally known ${poi.name||poi.id} en route to the exploration objective.`);
      if(a.funds<5||army.ap<2)return perform('wait','inability','A known discovery needs 5 gold of guide authority and 2 AP; resources are currently insufficient.');
      if(poi.type==='ruin') {
        if(army.ap<4)return perform('wait','inability','Entering costs 2 AP, a first chamber costs 1, and 1 AP must remain for safe return.');
        if(activeIllness(p)||(p.injury||0)>0||(p.stress||0)>=80)return perform('wait','adaptation','Declines ruin entry while wounded or under severe stress.');
        if(p.resentment>=70&&(p.bonds?.[s.ruler]||0)<0&&a.risk==='bold')return perform('wait','refusal',`Refuses optional bold ruin danger: resentment ${p.resentment}, ruler bond ${p.bonds[s.ruler]}; surveying remains possible after revised direction.`);
        return perform('enter','progress',`Enters personally known ${poi.name||poi.id} with only the commander; ${a.risk} risk permits depth ${explorationDepthLimit(s,a)} and reserves a return action.`,()=>hooks.enterRuin?.(s,a,poi),5);
      }
      return perform('discover','progress',`Visits personally known ${poi.name||poi.id}; discoveries priority authorizes a 5 gold guide and 2 AP.`,()=>hooks.discover?.(s,a,poi),5);
    }
  }
  if(!remaining.length){a.completedYear=s.year;return perform('wait','progress',`Formal survey complete: all ${area.length} objective coordinates were surveyed with paid actions. Waits at the actual position until revised direction, removal or recall.`);}
  if(a.funds<5)return perform('wait','inability','Formal surveying requires 5 gold of remaining authority; observing or travelling cannot substitute for the paid survey.');
  const coverage=p=>remaining.filter(k=>{const [x,y]=k.split(',').map(Number);return distance(p,{x,y})<=2;});
  const candidates=paths.map(p=>({...p,coverage:coverage(p).length})).sort((x,y)=>y.coverage-x.coverage||distance(x,a.objective)-distance(y,a.objective)||x.cost-y.cost||key(x).localeCompare(key(y)));
  const current=coverage(army),best=candidates[0];
  if(current.length&&current.length>=(best?.coverage||0)) {
    if(army.ap<2)return perform('wait','inability','A formal survey costs 2 AP; the remaining annual action cannot complete it.');
    return perform('survey','progress',`Formally surveys ${current.length} new objective coordinates within two tiles for 5 gold and 2 AP.`,()=>{
      if(hooks.survey?.(s,a)!==true)return false;
      a.surveyed=[...new Set([...a.surveyed,...current])];return true;
    },5);
  }
  if(best?.coverage&&best.first)return travel(best,'travel','Seeks the best personally known survey vantage within the explicit objective.');
  const terrainKeys=new Set(known.terrain.map(key));
  const frontier=paths.filter(p=>p.first&&STEPS.some(d=>!terrainKeys.has(`${p.x+d.x},${p.y+d.y}`)&&(s.map||[]).some(t=>t.x===p.x+d.x&&t.y===p.y+d.y))).sort((x,y)=>distance(x,a.objective)-distance(y,a.objective)||x.cost-y.cost||key(x).localeCompare(key(y)))[0];
  return travel(frontier,'travel','Advances to the personally known frontier toward the objective; distant unseen terrain is not a route.');
}
