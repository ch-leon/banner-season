import {activeIllness} from './illness.mjs';
import {distance, person} from './core.mjs';
import {characterKnowledgeView, observeCharacterKnowledge} from './knowledge.mjs';

const key=p=>`${p.x},${p.y}`;
const label=value=>String(value??'').slice(0,120);
const STEPS=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))).filter(p=>p.x||p.y);
const stepCost=t=>t?.terrain==='forest'&&!t.road?2:1;
function observe(s,a,army){
  if(s.characterKnowledge){
    observeCharacterKnowledge(s,a.personId);
    const known=characterKnowledgeView(s,a.personId);
    a.known=known.terrain.map(key);a.towns=known.towns.map(c=>({id:c.id,owner:c.owner}));
    return known;
  }
  // Pre-character compatibility knows only its recorded town allegiance and the
  // ground physically visible now. Far mutable town facts are never filled in.
  const seen=new Set(a.known);
  for(const t of s.map||[])if(distance(t,army)<=2)seen.add(key(t));
  a.known=[...seen];
  for(const c of s.cities||[])if(distance(c,army)<=2){const old=a.towns.find(t=>t.id===c.id);if(old)old.owner=c.owner;else a.towns.push({id:c.id,owner:c.owner});}
  return {terrain:(s.map||[]).filter(t=>distance(t,army)<=2),towns:a.towns.map(t=>{
    const c=(s.cities||[]).find(c=>c.id===t.id);
    return {id:t.id,name:t.id,x:c?.x,y:c?.y,owner:t.owner,...(c&&distance(c,army)<=2?{guard:c.guard,specialty:c.specialty}: {})};
  }),enemies:(s.enemies||[]).filter(e=>e.hp>0&&distance(e,army)<=2),rivals:[]};
}
function peaceful(s,faction,known){
  const rival=known.rivals.find(r=>r.id===faction);
  return Boolean(rival&&(rival.truceUntil>=s.year||rival.allianceUntil>=s.year||rival.allied===true||rival.alliance===true));
}
function passable(s,army,p,known,enemies){
  const t=known.terrain.find(t=>key(t)===key(p));
  if(!t||['water','mountain'].includes(t.terrain)||enemies.some(e=>key(e)===key(p)))return false;
  const town=known.towns.find(c=>key(c)===key(p));
  if(town&&town.owner!=='you')return false;
  return !(s.armies||[]).some(b=>b.id!==army.id&&b.hp>0&&distance(b,army)<=2&&key(b)===key(p));
}
function reachable(s,army,known,enemies){
  const start={x:army.x,y:army.y,cost:0,first:null},best=new Map([[key(start),start]]),q=[start];
  while(q.length){
    q.sort((a,b)=>a.cost-b.cost||key(a).localeCompare(key(b)));
    const p=q.shift();if(best.get(key(p))!==p)continue;
    for(const d of STEPS){
      const n={x:p.x+d.x,y:p.y+d.y};if(!passable(s,army,n,known,enemies))continue;
      const cost=p.cost+stepCost(known.terrain.find(t=>key(t)===key(n)));
      if(cost>=(best.get(key(n))?.cost??Infinity))continue;
      const entry={...n,cost,first:p.first||n};best.set(key(n),entry);q.push(entry);
    }
  }
  return [...best.values()];
}
const nearRoute=(paths,target)=>paths.filter(p=>distance(p,target)<=1).sort((a,b)=>a.cost-b.cost||key(a).localeCompare(key(b)))[0];
function judgement(p,a,army,strength){
  const skill=((p.attrs?.martial??3)+(p.attrs?.leadership??3))/2;
  let tolerance={cautious:.75,balanced:1,bold:1.3}[a.risk]+(skill-3)*.035-(a.priority==='preserve'?.2:0);
  if(p.trait==='Thoughtful')tolerance-=.15;if(p.trait==='Spirited')tolerance+=.15;if(p.trait==='Steadfast'&&a.priority==='advance')tolerance+=.1;
  const minimum={cautious:70,balanced:50,bold:30}[a.risk]+(a.priority==='preserve'?15:0);
  return {skill,tolerance,minimum,safe:strength<=army.hp*tolerance&&army.hp>=minimum};
}

/** One campaign decision. All movement, battle and spending use shared services. */
export function campaignerStep(s,a,army,hooks,services){
  const p=person(s,a.personId),known=observe(s,a,army),perform=(...args)=>services.perform(...args);
  const enemies=known.enemies.filter(e=>e.present!==false&&e.hp>0&&distance(e,army)<=2).sort((x,y)=>distance(x,army)-distance(y,army)||x.id.localeCompare(y.id));
  const hostile=enemies.filter(e=>!peaceful(s,e.faction,known)),threat=hostile[0];
  const target=known.towns.find(c=>c.id===a.cityId),paths=reachable(s,army,known,enemies);
  const homes=known.towns.filter(c=>c.owner==='you'&&Number.isInteger(c.x)&&Number.isInteger(c.y)).sort((x,y)=>distance(x,army)-distance(y,army)||x.id.localeCompare(y.id)),nearHome=homes.find(c=>distance(c,army)<=1);
  const terrainKeys=new Set(known.terrain.map(key)),coordinates=new Set((s.map||[]).map(key));
  const toward=goal=>nearRoute(paths,goal)||paths.filter(t=>t.first&&STEPS.some(d=>coordinates.has(`${t.x+d.x},${t.y+d.y}`)&&!terrainKeys.has(`${t.x+d.x},${t.y+d.y}`))).sort((x,y)=>distance(x,goal)-distance(y,goal)||x.cost-y.cost||key(x).localeCompare(key(y)))[0];
  const travel=(path,kind,reason)=>{
    const next=path?.first,cost=next?stepCost(known.terrain.find(t=>key(t)===key(next))):0;
    if(next&&army.ap<cost)return perform('wait','inability',`The next known terrain costs ${cost} AP; only ${army.ap} remain this year.`);
    return perform(kind,next?'adaptation':'inability',next?reason:'No safe route through personally known terrain; unknown ground, a blockade or an intervening nonfriendly town prevents progress.',next?()=>hooks.move?.(s,army,next.x,next.y):()=>false);
  };
  const retreat=(reason,outcome='adaptation')=>{
    const choices=paths.filter(t=>distance(t,army)===1&&t.first&&(!threat||distance(t,threat)>distance(army,threat))).sort((x,y)=>(threat?distance(y,threat)-distance(x,threat):0)||(homes[0]?distance(x,homes[0])-distance(y,homes[0]):0)||x.cost-y.cost||key(x).localeCompare(key(y)));
    const next=choices.find(t=>stepCost(known.terrain.find(k=>key(k)===key(t.first)))<=army.ap);
    return perform(next?'retreat':'wait',outcome,next?reason:`${reason} No affordable safe escape is known.`,next?()=>hooks.move?.(s,army,next.first.x,next.first.y):null);
  };
  if(a.status==='recalling'){
    const ruler=(s.armies||[]).find(b=>b.leaderId===s.ruler);
    if(ruler&&distance(army,a.recallTarget)<=1&&distance(army,ruler)<=1){a.status='ended';services.refund();return perform('end','progress','The campaigning company physically reached the recalled point and ruler; independent command ends.');}
    if(distance(army,a.recallTarget)<=1)return perform('wait','inability','Reached the recalled point, but the ruler moved; awaits renewed recall.');
    return travel(toward(a.recallTarget),'travel','Follows personally known routes to the ruler’s position at recall dispatch.');
  }
  if(threat){
    const j=judgement(p,a,army,threat.hp),bond=p.bonds?.[s.ruler]||0,refusal=p.resentment>=70&&bond<0&&a.risk==='bold'&&!j.safe;
    const reason=`${label(p.trait||'Steadfast')} judgement weighs ${a.priority} priority, ${a.risk} risk, martial/leadership ${j.skill}, own strength ${army.hp} and observed hostile strength ${threat.hp}.`;
    if(refusal)return retreat(`Refuses dangerous bold orders: resentment ${p.resentment}, ruler bond ${bond}. ${reason}`,'refusal');
    if(!j.safe||(p.injury||0)>0||a.status==='holding')return retreat(`Protects the surviving company. ${reason}`);
    const enemyTown=known.towns.find(c=>key(c)===key(threat));
    if(distance(army,threat)<=1&&(!enemyTown||enemyTown.owner==='you')){
      if(army.ap<2)return perform('wait','inability','Immediate local self-defence requires 2 AP; no attack is granted by repeated direction.');
      return perform('defend','adaptation',`Responds only to the immediate locally observed field threat. ${reason}`,()=>hooks.battle?.(s,army,threat));
    }
    if(distance(army,threat)<=1&&enemyTown?.id!==a.cityId)return perform('wait','inability','A hostile force occupies an intervening nonfriendly town; campaign authority does not authorize conquering that town.');
  }
  if(activeIllness(p)||(p.injury||0)>=2||(p.stress||0)>=80){
    if(nearHome&&army.ap>=2&&army.restedYear!==s.year)return perform('rest','adaptation',`Seeks local illness or wound care for injury ${p.injury||0} and stress ${p.stress||0}.`,()=>hooks.rest?.(s,army));
    if(!nearHome)return travel(homes.map(c=>toward(c)).find(Boolean),'retreat','Withdraws toward a personally known friendly town for wound care.');
    return perform('wait','inability','Needs care, but no further rest action is available this year.');
  }
  if(a.status==='holding')return perform('wait','progress','Holds the actual position after removal; no conquest or new campaign spending is authorized.');
  if(!target)return perform('wait','inability','The named settlement has no personally received position or ownership account; awaits factual direction.');
  if(target.owner==='neutral')return perform('wait','inability','The objective is reported neutral. This campaign does not authorize a new war against neutral people.');
  if(target.owner!=='you'&&peaceful(s,target.owner,known))return perform('wait','adaptation','Honours the personally received peace or alliance affecting the named objective; awaits expiry or new direction.');
  if(nearHome&&army.hp<(a.priority==='preserve'?85:70)&&army.ap>=2&&a.funds>=15)return perform('reinforce','adaptation','Replaces losses near a personally known friendly supply town, using 15 reserved gold and 2 AP.',()=>hooks.reinforce?.(s,army),15);
  if(nearHome&&army.ap>=2&&army.restedYear!==s.year&&(army.hp<100||(p.injury||0)>0||(p.stress||0)>0))return perform('rest','adaptation','Uses actual friendly-town care before continuing the campaign.',()=>hooks.rest?.(s,army));
  if(target.owner==='you'&&distance(army,target)<=1)return perform('wait','progress',`The named objective ${label(target.name||target.id)} is personally reported friendly; holds the secured area until revised direction or recall.`);
  if(target.owner!=='you'&&distance(army,target)<=1){
    const guards=target.guard,screen=hostile.filter(e=>key(e)===key(target)).reduce((n,e)=>n+e.hp,0);
    if(!Number.isFinite(guards)||guards<0)return perform('wait','inability','No factual garrison strength has been observed for the named objective; cannot justify an assault.');
    const j=judgement(p,a,army,guards+screen),bond=p.bonds?.[s.ruler]||0;
    const reason=`Named objective ${label(target.name||target.id)}: observed garrison ${guards}${screen?` and hostile screen ${screen}`:''}, own strength ${army.hp}, ${a.priority} priority, ${a.risk} risk, ${label(p.trait||'Steadfast')} judgement and martial/leadership ${j.skill}. Unknown enemy equipment is not read from world truth.`;
    if(!j.safe||p.injury>0){
      if(p.resentment>=70&&bond<0&&a.risk==='bold')return retreat(`Refuses an unsafe assault: resentment ${p.resentment}, ruler bond ${bond}. ${reason}`,'refusal');
      if(!nearHome)return travel(homes.map(c=>toward(c)).find(Boolean),'retreat',`Seeks known friendly supplies rather than risk an unsafe assault. ${reason}`);
      return perform('wait','adaptation',`Waits for stronger forces or revised risk; will not silently exceed the personal safety judgement. ${reason}`);
    }
    if(a.funds<5||army.ap<2)return perform('wait','inability',`Assault requires 5 gold of remaining authority and 2 AP. ${reason}`);
    return perform('assault','progress',`Assaults only the named hostile objective for 5 reserved gold and 2 AP. ${reason}`,()=>hooks.attackTown?.(s,army,target),5);
  }
  const direct=nearRoute(paths,target);if(direct?.first)return travel(direct,'travel',`Travels toward the named settlement ${label(target.name||target.id)} along personally known safe routes.`);
  const frontier=toward(target);
  return travel(frontier,'travel',`Approaches the personally known frontier toward ${label(target.name||target.id)}; unknown distant terrain is not a route preview.`);
}
