// Bounded adult activity. Decisions receive personal evidence, never the world.
// The kernel owns eligibility, collision checks and all actual character effects.
import {distance} from './core.mjs';

const ATTRIBUTES = ['leadership', 'martial', 'stewardship', 'diplomacy'];
const FIELDS = ['version','status','actor','home','activity','targetId','attribute','practice','experience','budget','spent','funds','proposal','lastVisitYear','history'];
const ACTIONS = ['practice','lesson','travel','visit','proposal','wait','recall','arrive','pause','resume','grant','refund'];
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const fields = (x, keys) => object(x) && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));
const integer = (n,min,max) => Number.isInteger(n) && n>=min && n<=max;
const text = x => typeof x==='string' && x.length>0 && x.length<=500;
const position = (p,size=17) => object(p) && integer(p.x,0,size-1) && integer(p.y,0,size-1);
const exactPosition = (p,size) => fields(p,['x','y']) && position(p,size);
const copy = structuredClone;
const identity = (ids,id) => ids===undefined || (ids instanceof Set ? ids.has(id) : ids.includes(id));
const same = (a,b) => a.x===b.x && a.y===b.y;
const loyal = p => p && !['Deceased','Rebel','Exiled'].includes(p.role) && !p.exiled && p.present!==false;
const unchanged = () => ({changed:false,skill:null,bond:null,deed:null,proposal:null,arrived:false});
const maxMoney = 1000000000;

export function createInitiative(year,location,{attribute='leadership'}={}) {
  if(!integer(year,1,10000)||!position(location)||!ATTRIBUTES.includes(attribute))return null;
  return {version:1,status:'active',actor:{x:location.x,y:location.y,ap:4,year},home:{x:location.x,y:location.y},activity:'study',targetId:null,attribute,practice:0,experience:0,budget:0,spent:0,funds:0,proposal:null,lastVisitYear:null,history:[]};
}

/** Schema only. Identity membership is optional for legacy isolated callers. */
export function validInitiative(r,year,{mapSize=17,peopleIds,townIds,personId}={}) {
  if(r===undefined)return true;
  const keys=[...FIELDS,...(r?.tutoring===undefined?[]:['tutoring']),...(r&&Object.hasOwn(r,'tutorId')?['tutorId']:[])];
  if(!integer(year,1,10000)||!integer(mapSize,1,1000)||!fields(r,keys)||r.version!==1
    || !['active','paused','ended'].includes(r.status)||!fields(r.actor,['x','y','ap','year'])
    || !position(r.actor,mapSize)||!integer(r.actor.ap,0,4)||!integer(r.actor.year,1,year)
    || !exactPosition(r.home,mapSize)||!['study','visit','return'].includes(r.activity)
    || !(r.targetId===null||text(r.targetId)&&r.targetId!==personId&&identity(peopleIds,r.targetId))
    || (r.activity==='visit')!==(r.targetId!==null)||!ATTRIBUTES.includes(r.attribute)
    || !integer(r.practice,0,3)||!integer(r.experience,0,4)
    || ![r.budget,r.spent,r.funds].every(n=>integer(n,0,maxMoney))||r.budget!==r.spent+r.funds||r.status==='ended'&&r.funds!==0
    || !(r.lastVisitYear===null||integer(r.lastVisitYear,1,r.actor.year))
    || !Array.isArray(r.history)||r.history.length>20)return false;
  if(r.tutoring!==undefined&&(!fields(r.tutoring,['pupilId','priority','startedYear','status'])||!text(r.tutoring.pupilId)||r.tutoring.pupilId===personId||!identity(peopleIds,r.tutoring.pupilId)||!['lessons','bonds'].includes(r.tutoring.priority)||!integer(r.tutoring.startedYear,1,r.actor.year)||!['active','ended'].includes(r.tutoring.status)))return false;
  if(Object.hasOwn(r,'tutorId')&&r.tutorId!==null&&(!text(r.tutorId)||r.tutorId===personId||!identity(peopleIds,r.tutorId)))return false;
  if(r.proposal!==null&&(!fields(r.proposal,['kind','year','townId','status'])||r.proposal.kind!=='govern'
    || !integer(r.proposal.year,1,r.actor.year)||!text(r.proposal.townId)||!identity(townIds,r.proposal.townId)
    || !['pending','declined','accepted'].includes(r.proposal.status)))return false;
  let previous=0;const annualAP=new Map();
  for(const row of r.history){
    if(!fields(row,['year','action','reason','result','ap','cost'])||!integer(row.year,1,r.actor.year)||row.year<previous
      || !ACTIONS.includes(row.action)||!text(row.reason)||!text(row.result)||!integer(row.ap,0,4)||!integer(row.cost,0,maxMoney))return false;
    if(['practice','lesson'].includes(row.action)&&row.ap!==2||row.action==='lesson'&&row.cost!==5
      || row.action!=='lesson'&&!['grant','refund'].includes(row.action)&&row.cost!==0
      || row.action==='practice'&&row.cost!==0||row.action==='travel'&&![1,2].includes(row.ap)
      || ['visit','proposal','wait'].includes(row.action)&&row.ap!==1
      || ['recall','arrive','pause','resume','grant','refund'].includes(row.action)&&row.ap!==0)return false;
    previous=row.year;annualAP.set(row.year,(annualAP.get(row.year)||0)+row.ap);
    if(annualAP.get(row.year)>4)return false;
  }
  return (annualAP.get(r.actor.year)||0)+r.actor.ap<=4;
}

function history(r,year,action,reason,result,ap=0,cost=0) {
  r.history.push({year,action,reason:reason.slice(0,500),result:result.slice(0,500),ap,cost});r.history=r.history.slice(-20);
}
const current = (r,year) => validInitiative(r,year) && r!==undefined && r.actor.year===year;

export function resetInitiativeYear(r,year) {
  if(!validInitiative(r,year)||!r||r.status==='ended'||year<=r.actor.year)return false;
  r.actor.year=year;r.actor.ap=4;return true;
}
export function grantInitiativeFunds(r,amount,year) {
  if(!current(r,year)||r.status==='ended'||!integer(amount,1,maxMoney)||r.budget+amount>maxMoney)return false;
  r.budget+=amount;r.funds+=amount;history(r,year,'grant','The court reserved a finite personal allowance.',`${amount} gold reserved.`,0,amount);return true;
}
export function refundInitiativeFunds(r,year) {
  if(!current(r,year)||r.funds===0)return 0;
  const amount=r.funds;r.funds=0;r.budget=r.spent;history(r,year,'refund','Unused personal authority was returned to the court.',`${amount} gold refunded.`,0,amount);return amount;
}
export function pauseInitiative(r,year) {
  if(!current(r,year)||r.status!=='active')return false;
  r.status='paused';history(r,year,'pause','Adult activity paused without moving its actor.','Remaining time and position are preserved.');return true;
}
export function resumeInitiative(r,year) {
  if(!current(r,year)||r.status!=='paused')return false;
  r.status='active';history(r,year,'resume','Adult activity resumed with its remaining annual time.','No additional time was granted.');return true;
}
export function recallInitiative(r,location,year) {
  if(!current(r,year)||r.status==='ended'||!position(location)
    || same(r.home,location)&&(r.activity==='return'||r.status==='paused'&&same(r.actor,location)))return false;
  r.home={x:location.x,y:location.y};r.targetId=null;r.activity='return';r.status=same(r.actor,r.home)?'paused':'active';
  history(r,year,'recall','A received recall specifies a physical return destination.',r.status==='paused'?'Already at the return destination; activity paused.':'A return journey is required.');return true;
}

function route(r,to,known) {
  const blocked=new Set([
    ...(known.enemies||[]).filter(e=>e.hp>0&&e.present!==false),
    ...(known.towns||known.cities||[]).filter(t=>t.owner!=='you')
  ].filter(p=>position(p)).map(p=>`${p.x},${p.y}`));
  const tiles=new Map((known.terrain||known.map||[]).filter(t=>position(t)&&['plain','forest'].includes(t.terrain)&&!blocked.has(`${t.x},${t.y}`)).map(t=>[`${t.x},${t.y}`,t]));
  const start=`${r.actor.x},${r.actor.y}`,goal=`${to.x},${to.y}`,best=new Map([[start,0]]),previous=new Map(),queue=[{x:r.actor.x,y:r.actor.y,cost:0}];
  while(queue.length){
    queue.sort((a,b)=>a.cost-b.cost||a.y-b.y||a.x-b.x);const p=queue.shift(),key=`${p.x},${p.y}`;if(p.cost!==best.get(key))continue;if(key===goal)break;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;const x=p.x+dx,y=p.y+dy,k=`${x},${y}`,t=tiles.get(k);if(!t)continue;
      const step=t.terrain==='forest'&&!t.road?2:1,cost=p.cost+step;if(cost>=(best.get(k)??Infinity))continue;
      best.set(k,cost);previous.set(k,{key,x,y,step});queue.push({x,y,cost});
    }
  }
  if(!best.has(goal)||goal===start)return null;
  let step=previous.get(goal);while(step&&step.key!==start)step=previous.get(step.key);return step?{x:step.x,y:step.y,ap:step.step}:null;
}

/** Never receives s/world. selfGoal is a read-only existing lifelong-goal hook. */
export function initiativeAction(r,{year,known={},selfGoal}={}) {
  if(!current(r,year)||r.status!=='active'||r.actor.ap===0)return null;
  const self=known.self||{},goal=(typeof selfGoal==='function'?selfGoal(self.id):selfGoal)||null;
  if(self.injury>0||['exposed','ill','treated'].includes(self.illness?.stage))return null;
  const people=(known.people||[]).filter(p=>loyal(p)&&p.id!==self.id&&position(p));
  const travel=(to,activity,targetId,reason)=>{const step=route(r,to,known);return step&&step.ap<=r.actor.ap?{kind:'travel',...step,cost:0,activity,targetId,reason}:null;};
  if(r.activity==='return'){
    if(same(r.actor,r.home))return {kind:'arrive',ap:0,cost:0,reason:'The received physical return destination has been reached.'};
    return travel(r.home,'return',null,'Follow the known route to the received return destination.');
  }
  if(r.proposal===null&&(r.experience>=2||self.trait==='Ambitious'&&goal?.kind==='governor')){
    const town=(known.towns||known.cities||[]).filter(t=>t.owner==='you'&&!t.governorId&&typeof t.id==='string').sort((a,b)=>a.id.localeCompare(b.id))[0];
    if(town)return {kind:'proposal',ap:1,cost:0,townId:town.id,reason:goal?.kind==='governor'?'A lasting governorship goal motivates a request to serve a known friendly town.':'Useful experience motivates a request to serve a known friendly town.'};
  }
  if(r.lastVisitYear!==year&&(r.activity==='visit'||goal?.kind==='bond'||!goal&&self.trait==='Steadfast')){
    const wanted=r.targetId||goal?.bondId;
    const contacts=people.filter(p=>!wanted||p.id===wanted).sort((a,b)=>distance(r.actor,a)-distance(r.actor,b)||a.id.localeCompare(b.id));
    for(const contact of contacts){
      const reason=goal?.kind==='bond'?'An existing lifelong bond goal motivates an actual visit.':'A steadfast relative seeks a real household visit rather than cosmetic wandering.';
      if(same(r.actor,contact))return {kind:'visit',ap:1,cost:0,targetId:contact.id,reason};
      const action=travel(contact,'visit',contact.id,reason);if(action)return action;
    }
  }
  if(r.actor.ap<2||r.experience>=4||!(self.attrs?.[r.attribute]<12))return null;
  const lesson=r.funds>=5;
  return {kind:lesson?'lesson':'practice',ap:2,cost:lesson?5:0,attribute:r.attribute,progress:lesson?2:1,
    reason:goal?.kind==='study'?'Study advances the existing lifelong learning goal.':`${self.trait||'This relative'} chooses useful ${r.attribute} practice within remaining time and funds.`};
}

/** Kernel must first approve actual eligibility, traversal, presence and effects. */
export function applyInitiativeAction(r,a,year) {
  if(!current(r,year)||r.status!=='active'||!object(a)||!integer(a.ap,0,4)||a.ap>r.actor.ap||!integer(a.cost,0,maxMoney)||a.cost>r.funds||!text(a.reason))return unchanged();
  const out=unchanged();let result;
  if(['practice','lesson'].includes(a.kind)){
    if(a.ap!==2||a.attribute!==r.attribute||r.experience>=4||a.progress!==(a.kind==='lesson'?2:1)||a.cost!==(a.kind==='lesson'?5:0))return out;
    r.practice+=a.progress;
    if(r.practice>=4){r.practice-=4;r.experience++;out.skill={attribute:r.attribute,amount:1};out.deed=`Earned ${r.attribute} experience through adult practice in Year ${year}`;}
    result=out.skill?`${r.attribute} improved by one through recorded practice.`:`Practice progress ${r.practice}/4.`;
  }else if(a.kind==='travel'){
    if(!position(a)||distance(r.actor,a)!==1||![1,2].includes(a.ap)||a.cost!==0||!['visit','return'].includes(a.activity)
      || a.activity==='visit'&&!text(a.targetId)||a.activity==='return'&&a.targetId!==null)return out;
    r.actor.x=a.x;r.actor.y=a.y;r.activity=a.activity;r.targetId=a.targetId;result=`Travelled to (${a.x}, ${a.y}).`;
    if(a.activity==='return'&&same(r.actor,r.home)){r.activity='study';r.targetId=null;out.arrived=true;result+=' Physical return completed; ordinary activity can continue with remaining time.';}
  }else if(a.kind==='visit'){
    if(a.ap!==1||a.cost!==0||!text(a.targetId)||r.lastVisitYear===year)return out;
    r.lastVisitYear=year;r.activity=same(r.actor,r.home)?'study':'return';r.targetId=null;out.bond={personId:a.targetId,amount:5};out.deed=`Visited ${a.targetId} in person in Year ${year}`;result=`A physical visit strengthened the bond with ${a.targetId} by five.`;
    if(r.attribute==='diplomacy'&&r.experience<4){
      r.practice++;if(r.practice===4){r.practice=0;r.experience++;out.skill={attribute:'diplomacy',amount:1};result+=' Recorded social practice improved diplomacy by one.';}
    }
  }else if(a.kind==='proposal'){
    if(a.ap!==1||a.cost!==0||r.proposal!==null||!text(a.townId))return out;
    r.proposal={kind:'govern',year,townId:a.townId,status:'pending'};out.proposal=copy(r.proposal);result=`Asked to govern ${a.townId}; this request grants no authority.`;
  }else if(a.kind==='wait'){
    if(a.ap!==1||a.cost!==0)return out;
    result='One action point passed without movement, spending or a reward.';
  }else if(a.kind==='arrive'){
    if(a.ap!==0||a.cost!==0||r.activity!=='return'||!same(r.actor,r.home))return out;
    r.activity='study';r.targetId=null;out.arrived=true;result='Physical return completed; ordinary activity can continue with remaining time.';
  }else return out;
  r.actor.ap-=a.ap;r.funds-=a.cost;r.spent+=a.cost;
  history(r,year,a.kind,a.reason,result,a.ap,a.cost);
  out.changed=true;return out;
}

/** Failed real travel spends its attempted time, preserves position and returns. */
export function rejectInitiativeAction(r,a,year,reason) {
  if(!current(r,year)||r.status!=='active'||!object(a)||a.kind!=='travel'||![1,2].includes(a.ap)
    || a.ap>r.actor.ap||a.cost!==0||!position(a)||distance(r.actor,a)!==1||!text(reason))return unchanged();
  r.actor.ap-=a.ap;r.targetId=null;r.activity='return';
  const arrived=same(r.actor,r.home);if(arrived)r.status='paused';
  history(r,year,'travel',a.reason&&text(a.reason)?a.reason:'Attempt a route justified by received terrain.',`Unable to travel: ${reason}`.slice(0,500),a.ap,0);
  return {...unchanged(),changed:true,arrived};
}
