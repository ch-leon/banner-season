import {distance, person} from './core.mjs';

const COLLECTIONS=new Set(['people','armies','enemies','cities','heirlooms','rivals','pois','quests']);
const OMIT=new Set(['knowledge','rng','nextId','_observation']);
const LIMIT=240;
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
function settle(s,t,text){
  const after=world(s),patches=diff(t.before,after).filter(p=>!['log','notices','year','court','selectedArmy','lastBattle','lastNpc'].includes(p.path[0]));
  const entries=newLog(t.before.log,after.log),k=s.knowledge;
  for(const p of patches)if(p.path.length===1&&p.path[0]==='gold')p.delta=after.gold-t.before.gold;
  if(!patches.length&&!entries.length){t.before=after;return;}
  if(t.remote){if(t.report)queueReport(s,patches.filter(p=>!['lastBattle','lastNpc'].includes(p.path[0])),entries,t.source,text||entries[0]?.text,t.location);}
  else {
    const seq=++k.sequence;
    for(const p of patches){apply(k,p,seq);mark(k,p,s.year,t.source,seq);}
    appendLog(k,entries);
  }
  t.before=after;
}
/** Transactions nest: child effects are excluded from their parent's later diff. */
export function beginObservation(s,{source=s.ruler,location=personLocation(s,source),remote=null,report=true}={}){
  if(!s.knowledge?.state)return null;
  const stack=stacks.get(s)||[];if(stack.length)settle(s,stack.at(-1));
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
    for(const p of r.patches){apply(s.knowledge,p,r.seq);mark(s.knowledge,p,r.eventYear,r.source,r.seq);}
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
  for(const r of s.knowledge.requests){
    const a=s.appointments?.items.find(a=>a.id===r.appointmentId);if(!a)continue;
    const army=s.armies.find(x=>x.id===a.armyId),p=person(s,a.personId),city=s.cities.find(x=>x.id===a.cityId),patches=[];
    for(const [group,item,id] of [['people',p,a.personId],['armies',army,a.armyId],['cities',city,a.cityId]])patches.push({path:[group,id],present:Boolean(item),...(item?{value:clone(item)}:{})});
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
    for(const p of r.patches)if(!obj(p)||!path(p.path)||typeof p.present!=='boolean'||p.present&&!Object.hasOwn(p,'value')||p.delta!==undefined&&(!Number.isFinite(p.delta)||p.path.length!==1||p.path[0]!=='gold'||Math.abs(p.delta)>1000000000))fail();ids.add(r.id);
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
