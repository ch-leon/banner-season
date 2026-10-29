import {distance, person} from './core.mjs';

const COLLECTIONS=new Set(['people','armies','enemies','cities','heirlooms','rivals','pois','quests']);
const OMIT=new Set(['knowledge','rng','nextId','_observation']);
const LIMIT=240;
const TOWN_FACTS=['owner','guard','specialty','governorId'];
const ARMY_FACTS=['id','leaderId','x','y','hp','ap','troops','veteran','retreatAt','restedYear'];
const stacks=new WeakMap();
const clone=x=>structuredClone(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=p=>JSON.stringify(p);
const pathPrefix=(a,b)=>a.length<=b.length&&a.every((v,i)=>v===b[i]);
function world(s){
  const out={};
  for(const [k,v] of Object.entries(s))if(!OMIT.has(k)&&!k.startsWith('_'))out[k]=COLLECTIONS.has(k)?Object.fromEntries(v.map(x=>[x.id,clone(x)])):clone(v);
  if(out.appointments)for(const k of ['items','orders'])out.appointments[k]=Object.fromEntries(out.appointments[k].map(x=>[x.id,x]));
  return out;
}
function unpack(data){const out=clone(data);for(const k of COLLECTIONS)if(obj(out[k]))out[k]=Object.values(out[k]);if(out.appointments)for(const k of ['items','orders'])out.appointments[k]=Object.values(out.appointments[k]);return out;}
function diff(a,b,path=[],out=[]){
  if(equal(a,b))return out;
  if(obj(a)&&obj(b))for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],[...path,k],out);
  else out.push({path,present:b!==undefined,...(b!==undefined?{value:clone(b)}:{})});
  return out;
}
function put(data,p){
  let target=data;
  for(const part of p.path.slice(0,-1)){if(!obj(target[part]))target[part]={};target=target[part];}
  if(p.present)target[p.path.at(-1)]=clone(p.value);else delete target[p.path.at(-1)];
}
function apply(k,p,seq){
  if(p.path.length===1&&p.path[0]==='gold'&&Number.isFinite(p.delta)){k.state.gold+=p.delta;return;}
  // A late message must never replace a later eyewitness account, including a parent object.
  if(k.stamps.some(x=>x.seq>seq&&(pathPrefix(x.path,p.path)||pathPrefix(p.path,x.path))))return;
  if(p.path.length===1&&p.path[0]==='log')return;
  put(k.state,p);
  k.stamps=k.stamps.filter(x=>!pathPrefix(p.path,x.path));
  const existing=k.stamps.find(x=>equal(x.path,p.path));if(existing)existing.seq=seq;else k.stamps.push({path:p.path,seq});
}
function appendLog(k,entries){
  for(const entry of [...entries].reverse())if(!k.state.log.some(x=>equal(x,entry)))k.state.log.unshift(clone(entry));
  k.state.log=k.state.log.slice(0,2000);
}
function newLog(before,after){
  const first=before?.[0],index=first?after.findIndex(x=>equal(x,first)):-1;
  return index<0?after.slice(0,24):after.slice(0,index);
}
export function personLocation(s,id){
  const p=person(s,id);if(p?.role==='Deceased'&&p.deathLocation)return p.deathLocation;
  const army=s.armies.find(a=>a.leaderId===id);if(army)return army;
  const office=s.cities.find(c=>c.governorId===id);if(office)return office;
  const assignment=s.appointments?.items.find(a=>a.personId===id&&a.status!=='ended');
  if(assignment)return s.cities.find(c=>c.id===assignment.cityId);
  return s.armies.find(a=>a.leaderId===s.ruler)||s.cities.find(c=>c.owner==='you');
}
export function locallyKnown(s,location){
  const ruler=s.armies.find(a=>a.leaderId===s.ruler);
  return !s.knowledge||Boolean(ruler&&location&&distance(ruler,location)<=2);
}
export function remotePerson(s,id){return Boolean(s.knowledge&&id!==s.ruler&&!locallyKnown(s,personLocation(s,id)));}
export function startKnowledge(s){
  if(s.knowledge)return;
  s.knowledge={version:1,sequence:0,state:world(s),stamps:[],reports:[],requests:[],observed:{}};
  for(const group of ['people','armies','enemies','cities'])for(const item of s[group])s.knowledge.observed[`${group}:${item.id}`]={year:s.year,source:'Household record',seq:0};
}
export function knowledgeView(s){
  if(!s.knowledge?.state)return s;
  const out=unpack(s.knowledge.state);
  // Calendar, sent directions and selected UI context are the ruler's own information.
  out.year=s.year;out.court=s.court;out.selectedArmy=s.knowledge.selection??s.selectedArmy;if(!out.armies.some(a=>a.id===out.selectedArmy))out.selectedArmy=out.armies.find(a=>a.leaderId===out.ruler)?.id||null;out.rng=s.rng;out.nextId=s.nextId;
  out.knowledge={version:1,observed:clone(s.knowledge.observed),reports:reportsView(s)};
  // Notices are generated exclusively from this projection, never from world truth.
  out.notices=clone(s.notices||[]);out.lastBattle=null;out.lastNpc=[];
  return out;
}
function mark(k,p,year,source,seq){
  if(COLLECTIONS.has(p.path[0])&&p.path.length>1){const id=`${p.path[0]}:${p.path[1]}`,old=k.observed[id];if(!old||old.seq<=seq)k.observed[id]={year,source,seq};}
}
function delayAt(s,location,source){
  // Severe wounds or a lost post disrupt the ordinary courier for one extra year.
  const p=person(s,source),post=location&&s.cities.find(c=>c.x===location.x&&c.y===location.y);
  return p?.injury>=2||post&&post.owner!=='you'&&post.owner!=='neutral'?2:1;
}
function queueReport(s,patches,entries,source,text,location,{urgent=false,force=false}={}){
  const k=s.knowledge;if(!patches.length&&!entries.length&&!force)return;
  if(k.reports.length>=LIMIT){const i=k.reports.findIndex(r=>r.received);if(i>=0)k.reports.splice(i,1);else throw new Error('Too many undelivered reports. Advance the year to receive the dispatches.');}
  const seq=++k.sequence,delay=urgent?0:delayAt(s,location,source);
  k.reports.push({id:`report-${seq}`,seq,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+delay,source,text:String(text||'Routine account of local conditions.').slice(0,1000),patches,entries,received:false});
}
// Paid accounts can repeat a commander's dated observations, not inspect a distant
// destination. Keep only visible town facts: arriving later does not disclose its
// entire capture history. Older saves begin with no additional remembered facts.
function rememberSenderTowns(s){
  const k=s.knowledge;if(!k)return;
  for(const a of s.appointments?.items||[]){
    const army=s.armies.find(x=>x.id===a.armyId&&x.leaderId===a.personId);
    if(!army||army.hp<=0||a.status==='ended')continue;
    k.senders??={};const towns=k.senders[a.personId]??={};
    for(const city of s.cities){
      if(distance(army,city)>2)continue;
      const facts=Object.fromEntries(TOWN_FACTS.filter(f=>Object.hasOwn(city,f)).map(f=>[f,clone(city[f])])),old=towns[city.id];
      if(!old||old.year!==s.year||!equal(old.facts,facts))towns[city.id]={facts,year:s.year,seq:++k.sequence};
    }
  }
}
function reconcileSentDirection(k,order,seq){
  // Revisions/removal/recall reject any actual pending direction. Reappointment
  // has different preconditions and supplies no such delivery acknowledgement.
  if(order.kind==='appoint')return;
  const d=k.state.appointments,a=d?.items[order.appointmentId];if(!a)return;
  const earlier=Object.values(d.orders).filter(o=>o.id!==order.id&&o.appointmentId===a.id&&o.status==='pending'&&o.arrivalYear<=order.dispatchYear);
  if(!earlier.length)return;
  // Sending another direction succeeds only once the previous one has arrived.
  // Infer that fact from the sent ledger, without copying remote actions or costs.
  const set=(path,value)=>apply(k,{path,present:true,value},seq);
  for(const old of earlier){
    set(['appointments','orders',old.id,'status'],'delivered');set(['appointments','orders',old.id,'reserved'],0);
    if(['appoint','revise'].includes(old.kind))for(const field of ['priority','risk','cityId'])set(['appointments','items',a.id,field],old.direction[field]);
    set(['appointments','items',a.id,'status'],old.kind==='remove'?'holding':old.kind==='recall'?'recalling':'active');
    if(old.kind==='recall')set(['appointments','items',a.id,'recallTarget'],old.recallTarget);
  }
  const authority=order.budgetAtDispatch??earlier.at(-1).direction.budget;
  set(['appointments','items',a.id,'budget'],Math.max(a.spent,authority));
  set(['appointments','items',a.id,'funds'],Math.max(0,authority-a.spent));
}
function settle(s,t,text){
  rememberSenderTowns(s);
  const after=world(s),patches=diff(t.before,after).filter(p=>!['log','notices','year','court','selectedArmy','lastBattle','lastNpc'].includes(p.path[0]));
  const entries=newLog(t.before.log,after.log),k=s.knowledge;
  for(const p of patches)if(p.path.length===1&&p.path[0]==='gold')p.delta=after.gold-t.before.gold;
  if(!patches.length&&!entries.length){t.before=after;return;}
  if(t.remote){if(t.report)queueReport(s,patches.filter(p=>!['lastBattle','lastNpc'].includes(p.path[0])),entries,t.source,text||entries[0]?.text,t.location);}
  else {
    const seq=++k.sequence;
    for(const p of patches){apply(k,p,seq);mark(k,p,s.year,t.source,seq);}
    for(const p of patches)if(p.path.length===3&&p.path[0]==='appointments'&&p.path[1]==='orders'&&p.present&&p.value.status==='pending'&&!t.before.appointments?.orders[p.path[2]])reconcileSentDirection(k,p.value,seq);
    appendLog(k,entries);
  }
  t.before=after;
}
/** Transactions nest: child effects are excluded from their parent's later diff. */
export function beginObservation(s,{source=s.ruler,location=personLocation(s,source),remote=null,report=true}={}){
  if(!s.knowledge?.state)return null;
  const stack=stacks.get(s)||[];if(stack.length)settle(s,stack.at(-1));
  rememberSenderTowns(s);
  const token={before:world(s),source,location:location?{x:location.x,y:location.y}:null,remote:remote??!locallyKnown(s,location),report};
  stack.push(token);stacks.set(s,stack);return token;
}
export function endObservation(s,token,text=''){
  if(!token||!s.knowledge)return;
  const stack=stacks.get(s)||[];if(stack.at(-1)!==token)throw new Error('Observation transaction order is invalid.');
  settle(s,token,text);stack.pop();if(stack.length)stack.at(-1).before=world(s);
}
export function observe(s,fn,options={}){const t=beginObservation(s,options);try{return fn();}finally{endObservation(s,t);}}
export function witnessKnowledge(s){
  if(!s.knowledge)return;
  const k=s.knowledge,seq=++k.sequence;
  for(const group of ['people','armies','cities','enemies']){
    const actual=Object.fromEntries(s[group].map(x=>[x.id,x]));
    for(const id of new Set([...Object.keys(k.state[group]),...Object.keys(actual)])){
      const item=actual[id],known=k.state[group][id];
      const location=group==='people'?personLocation(s,id):item;
      if(!locallyKnown(s,location)&&!(group!=='people'&&locallyKnown(s,known)))continue;
      const p={path:[group,id],present:Boolean(item),...(item?{value:item}:{})};apply(k,p,seq);mark(k,p,s.year,'Eyewitness',seq);
    }
  }
}
export function deliverReports(s){
  if(!s.knowledge)return;
  for(const r of s.knowledge.reports.filter(r=>!r.received&&r.arrivalYear<=s.year).sort((a,b)=>a.seq-b.seq)){
    for(const p of r.patches){const seq=p.observedSeq??r.seq;apply(s.knowledge,p,seq);mark(s.knowledge,p,p.observedYear??r.eventYear,r.source,seq);}
    appendLog(s.knowledge,r.entries.map(e=>({...e,arrivalYear:r.arrivalYear,source:r.source,text:`[Report arrived Year ${r.arrivalYear}; event Year ${r.eventYear}] ${e.text}`})));
    appendLog(s.knowledge,[{year:s.year,type:'report',text:`Report from ${person(s,r.source)?.name||r.source}: event Year ${r.eventYear}, dispatched Year ${r.dispatchYear}, arrived Year ${r.arrivalYear}. ${r.text}`}]);
    r.received=true;
  }
  witnessKnowledge(s);
}
export function reportsView(s){if(s.knowledge&&!s.knowledge.state)return clone(s.knowledge.reports||[]);return (s.knowledge?.reports||[]).filter(r=>r.received).map(({id,eventYear,dispatchYear,arrivalYear,source,text})=>({id,eventYear,dispatchYear,arrivalYear,source,text})).reverse();}
export function knowledgeLabel(s,group,id){
  const o=s.knowledge?.observed?.[`${group}:${id}`];
  return o?`${o.source==='Eyewitness'?'Observed':'Last reported'} Year ${o.year} · ${o.source==='Eyewitness'?'eyewitness':person(s,o.source)?.name||o.source} · ${o.year<s.year?'may have changed':'dated account'}`:'';
}
export function directionEstimate(s,personId){
  const view=knowledgeView(s),location=personLocation(view,personId),ruler=view.armies.find(a=>a.leaderId===s.ruler);
  const delay=ruler&&location&&distance(ruler,location)<=2?0:person(view,personId)?.injury>=2?2:1;
  return {arrivalYear:s.year+delay,delay,cost:0};
}
export function requestAccount(s,id,urgent=false){
  const a=s.appointments?.items.find(a=>a.id===id),cost=urgent?10:5;
  if(!s.knowledge||s.campaign.ended||!a||s.gold<cost||s.knowledge.requests.some(r=>r.appointmentId===id)||s.knowledge.requests.length>=100)return false;
  return observe(s,()=>{s.gold-=cost;s.knowledge.requests.push({appointmentId:id,eventYear:s.year,source:s.ruler,urgent:Boolean(urgent)});return true;},{remote:false});
}
export function processAccounts(s){
  if(!s.knowledge)return;
  rememberSenderTowns(s);
  for(const r of s.knowledge.requests){
    const a=s.appointments?.items.find(a=>a.id===r.appointmentId);if(!a)continue;
    const army=s.armies.find(x=>x.id===a.armyId),p=person(s,a.personId),city=s.cities.find(x=>x.id===a.cityId),patches=[];
    patches.push({path:['people',a.personId],present:Boolean(p),...(p?{value:clone(p)}:{})});
    // The commander can report their own command's current condition. Select its
    // fields explicitly so unrelated nested world/history data cannot hitch a ride.
    if(army){for(const field of ARMY_FACTS)if(Object.hasOwn(army,field))patches.push({path:['armies',a.armyId,field],present:true,value:clone(field==='troops'?Object.fromEntries(['spear','bow','horse'].map(t=>[t,army.troops[t]])):army[field])});}
    else patches.push({path:['armies',a.armyId],present:false});
    const memory=s.knowledge.senders?.[a.personId]?.[a.cityId];
    if(memory)for(const [field,value] of Object.entries(memory.facts))patches.push({path:['cities',a.cityId,field],present:true,value:clone(value),observedSeq:memory.seq,observedYear:memory.year});
    patches.push({path:['appointments','items',a.id],present:true,value:clone(a)});
    queueReport(s,patches,[],a.personId,`${p?.name||'The post'} reports ${army?`${army.hp} strength at ${army.x+1}, ${army.y+1}`:'no surviving command'}. ${a.history.at(-1)?.reason||'Awaiting orders.'}`,army||city,{urgent:r.urgent,force:true});
  }
  s.knowledge.requests=[];deliverReports(s);
}
function safeJSON(x,depth=0){
  if(depth>35)return false;
  if(x===null||typeof x==='boolean'||typeof x==='string'&&x.length<=20000||typeof x==='number'&&Number.isFinite(x))return true;
  if(Array.isArray(x))return x.length<=5000&&x.every(y=>safeJSON(y,depth+1));
  return obj(x)&&Object.keys(x).length<=5000&&Object.entries(x).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k)&&safeJSON(v,depth+1));
}
export function ensureKnowledge(s,{validate=false}={}){
  if(s.knowledge===undefined)return;
  const k=s.knowledge,fail=()=>{throw new Error('Saved reports or ruler knowledge are invalid.');};
  if(!obj(k)||k.version!==1||!Number.isSafeInteger(k.sequence)||k.sequence<0||!obj(k.state)||!Array.isArray(k.reports)||k.reports.length>LIMIT||!Array.isArray(k.stamps)||k.stamps.length>20000||!Array.isArray(k.requests)||k.requests.length>100||!obj(k.observed)||!safeJSON(k))fail();
  if(!validate)return;
  if(k.state.knowledge||!obj(k.state.people)||!k.state.people[s.ruler]||!Array.isArray(k.state.log)||!Number.isFinite(k.state.gold)||k.state.gold<0)fail();
  for(const group of COLLECTIONS)if(!obj(k.state[group]))fail();
  const path=p=>Array.isArray(p)&&p.length>0&&p.length<30&&p.every(x=>typeof x==='string'&&x.length>0&&x.length<300&&!['__proto__','prototype','constructor','knowledge'].includes(x))&&!OMIT.has(p[0])&&Object.hasOwn(k.state,p[0]);
  const date=n=>Number.isInteger(n)&&n>=1&&n<=s.year;
  const ids=new Set();
  for(const r of k.reports){
    if(!obj(r)||typeof r.id!=='string'||ids.has(r.id)||!Number.isSafeInteger(r.seq)||r.seq<1||r.seq>k.sequence||!date(r.eventYear)||!date(r.dispatchYear)||r.eventYear>r.dispatchYear||!Number.isInteger(r.arrivalYear)||r.arrivalYear<r.dispatchYear||r.arrivalYear>r.dispatchYear+2||typeof r.source!=='string'||typeof r.text!=='string'||r.text.length>1000||typeof r.received!=='boolean'||r.received&&r.arrivalYear>s.year||!Array.isArray(r.patches)||r.patches.length>2000||!Array.isArray(r.entries)||r.entries.some(e=>!obj(e)||typeof e.text!=='string'||!date(e.year)))fail();
    for(const p of r.patches)if(!obj(p)||!path(p.path)||typeof p.present!=='boolean'||p.present&&!Object.hasOwn(p,'value')||p.delta!==undefined&&(!Number.isFinite(p.delta)||p.path.length!==1||p.path[0]!=='gold'||Math.abs(p.delta)>1000000000)||(p.observedSeq!==undefined||p.observedYear!==undefined)&&(!Number.isSafeInteger(p.observedSeq)||p.observedSeq<0||p.observedSeq>r.seq||!date(p.observedYear)||p.observedYear>r.eventYear||p.path.length!==3||p.path[0]!=='cities'||!TOWN_FACTS.includes(p.path[2])))fail();ids.add(r.id);
  }
  if(k.senders!==undefined){
    if(!obj(k.senders)||Object.keys(k.senders).length>s.people.length)fail();
    for(const [id,towns] of Object.entries(k.senders)){
      if(!person(s,id)||!obj(towns)||Object.keys(towns).length>s.cities.length)fail();
      for(const [cityId,memory] of Object.entries(towns)){
        if(!s.cities.some(c=>c.id===cityId)||!obj(memory)||Object.keys(memory).some(f=>!['facts','year','seq'].includes(f))||!date(memory.year)||!Number.isSafeInteger(memory.seq)||memory.seq<0||memory.seq>k.sequence||!obj(memory.facts)||!Object.keys(memory.facts).length||Object.keys(memory.facts).some(f=>!TOWN_FACTS.includes(f)))fail();
        const f=memory.facts;
        if(f.owner!==undefined&&!['you','neutral','bandits',...s.rivals.map(r=>r.id),...s.people.map(p=>`rebel-${p.id}`)].includes(f.owner)||f.guard!==undefined&&(!Number.isFinite(f.guard)||f.guard<0)||f.specialty!==undefined&&!['balanced','fortress','trade','training'].includes(f.specialty)||f.governorId!==undefined&&f.governorId!==null&&!person(s,f.governorId))fail();
      }
    }
  }
  for(const x of k.stamps)if(!obj(x)||!path(x.path)||!Number.isSafeInteger(x.seq)||x.seq<0||x.seq>k.sequence)fail();
  for(const x of Object.values(k.observed))if(!obj(x)||!date(x.year)||typeof x.source!=='string'||!Number.isSafeInteger(x.seq)||x.seq<0||x.seq>k.sequence)fail();
  for(const r of k.requests)if(!obj(r)||!s.appointments?.items.some(a=>a.id===r.appointmentId)||!date(r.eventYear)||!person(s,r.source)||typeof r.urgent!=='boolean')fail();
}

export function validateKnowledgeState(s,validate){
  if(!s.knowledge)return;
  const cached=unpack(s.knowledge.state);cached.year=s.year;cached.rng=s.rng;cached.nextId=s.nextId;
  for(const a of [...cached.armies,...cached.enemies])if(!Number.isFinite(a.hp)||a.hp<0||a.hp>100||!Number.isFinite(a.ap)||a.ap<0||a.ap>s.settings.actions)throw new Error('Saved reported army condition is invalid.');
  validate(cached);
}
