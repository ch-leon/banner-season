import {distance, person} from './core.mjs';

const COLLECTIONS=new Set(['people','armies','enemies','cities','heirlooms','rivals','pois','quests']);
const OMIT=new Set(['knowledge','characterKnowledge','rng','nextId','_observation']);
const LIMIT=240;
const TOWN_FACTS=['owner','guard','specialty','governorId'];
const ARMY_FACTS=['id','leaderId','x','y','hp','ap','troops','veteran','retreatAt','restedYear'];
const CHARACTER_GROUPS=['terrain','towns','people','enemies','politics','directions'];
const POLITICAL_FACTS=['id','name','relation','truceUntil','tradeUntil','allianceUntil','allied','alliance'];
const FACT_LIMITS={terrain:1600,towns:100,people:120,enemies:120,politics:100,directions:40};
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
const pick=(value,fields)=>Object.fromEntries(fields.filter(f=>Object.hasOwn(value,f)).map(f=>[f,clone(value[f])]));
const emptyCharacter=()=>Object.fromEntries(CHARACTER_GROUPS.map(group=>[group,{}]));
const coordinate=p=>`${p.x},${p.y}`;
function characterPosition(s,id){
  const p=person(s,id);if(!p)return null;
  if(!s.armies.some(a=>a.leaderId===id)&&(p.awayUntil>=s.year||p.guestOf||p.exiled||['Rebel','Exiled'].includes(p.role)))return null;
  return personLocation(s,id);
}
function characterSequence(s){return ++s.characterKnowledge.sequence;}
function recordCharacterFact(s,id,group,identity,facts,{year=s.year,seq=null,source=id,receivedYear=s.year}={}){
  const d=s.characterKnowledge,record=d.records[id]??=emptyCharacter(),old=record[group][identity];
  if(seq!==null&&old&&old.seq>seq)return;
  if(seq===null&&old&&old.year===year&&equal(old.facts,facts))return;
  if(seq!==null&&old&&old.seq===seq&&equal(old.facts,facts))return;
  record[group][identity]={facts:clone(facts),year,seq:seq??characterSequence(s),source,receivedYear};
  const entries=Object.entries(record[group]),limit=group==='terrain'?Math.min(s.map.length,FACT_LIMITS.terrain):FACT_LIMITS[group];
  if(entries.length>limit){entries.sort((a,b)=>a[1].seq-b[1].seq||a[0].localeCompare(b[0]));for(const [key] of entries.slice(0,entries.length-limit))delete record[group][key];}
}
/** Additive migration: no live observations or political refresh happen here. */
export function initializeCharacterKnowledge(s,{newCampaign=false}={}){
  if(s.characterKnowledge===undefined){
    s.characterKnowledge={version:1,sequence:0,records:{},messages:[],lastDispatchYear:0};
    // An additive import may still contain immutable modern dispatches even if
    // its optional character records were omitted. Preserve their causal clock
    // before accepting receipt; the payload itself is not learned until arrival.
    const orders=[...(s.appointments?.orders||[]),...Object.values(s.knowledge?.state?.appointments?.orders||{})];
    for(const order of orders)for(const group of ['terrain','towns','politics'])for(const memory of Object.values(order.intelligence?.[group]||{}))if(Number.isSafeInteger(memory?.seq)&&memory.seq>=0)s.characterKnowledge.sequence=Math.max(s.characterKnowledge.sequence,memory.seq);
    for(const p of s.people)s.characterKnowledge.records[p.id]=emptyCharacter();
    // Preserve already persisted sender memories when continuing the first slice.
    for(const [id,towns] of Object.entries(s.knowledge?.senders||{}))if(person(s,id))for(const [cityId,memory] of Object.entries(towns)){
      s.characterKnowledge.sequence=Math.max(s.characterKnowledge.sequence,memory.seq);
      recordCharacterFact(s,id,'towns',cityId,{id:cityId,...memory.facts},{year:memory.year,seq:memory.seq,source:id,receivedYear:memory.year});
    }
    if(!newCampaign)seedLegacyCharacterRecords(s);
  }
  if(!newCampaign)return s.characterKnowledge;
  // Explicit creation is the only place initial disclosed geography/politics are
  // seeded from the creation state. Reload uses the records above verbatim.
  const ruler=s.ruler,disclosed=new Set(s.settings?.fog===false?s.map.map(coordinate):s.explored||[]);
  for(const t of s.map)if(disclosed.has(coordinate(t)))recordCharacterFact(s,ruler,'terrain',coordinate(t),pick(t,['x','y','terrain','road']));
  for(const c of s.cities)if(c.owner==='you'||disclosed.has(coordinate(c)))recordCharacterFact(s,ruler,'towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]));
  for(const r of s.rivals||[])recordCharacterFact(s,ruler,'politics',r.id,pick(r,POLITICAL_FACTS));
  for(const p of s.people)observeCharacterKnowledge(s,p.id);
  const origin=characterPosition(s,ruler);
  for(const p of s.people)if(p.id!==ruler&&origin&&characterPosition(s,p.id)&&distance(origin,characterPosition(s,p.id))<=2)receiveCharacterDispatch(s,p.id,captureCharacterDispatch(s,ruler));
  return s.characterKnowledge;
}
function seedLegacyCharacterRecords(s){
  const cached=s.knowledge?.state;if(!cached)return;
  const map=new Map((cached.map||[]).map(t=>[coordinate(t),t]));
  const year=Math.min(s.year,Math.max(1,cached.year||1));
  const baseline={year,seq:0,source:s.ruler,receivedYear:s.year};
  const disclosed=new Set(cached.settings?.fog===false?[...map.keys()]:cached.explored||[]);
  for(const key of disclosed)if(map.has(key))recordCharacterFact(s,s.ruler,'terrain',key,pick(map.get(key),['x','y','terrain','road']),baseline);
  for(const c of Object.values(cached.cities||{}))if(c.owner==='you'||disclosed.has(coordinate(c))){
    recordCharacterFact(s,s.ruler,'towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]),{...baseline,year:s.knowledge.observed?.[`cities:${c.id}`]?.year??year});
  }
  for(const r of Object.values(cached.rivals||{}))recordCharacterFact(s,s.ruler,'politics',r.id,pick(r,POLITICAL_FACTS),{...baseline,year:s.knowledge.observed?.[`rivals:${r.id}`]?.year??year});
  for(const a of s.appointments?.items||[])if(person(s,a.personId)){
    const sent={...baseline,year:Math.max(1,Math.min(s.year,a.createdYear||year))};
    for(const key of a.known||[])if(map.has(key))recordCharacterFact(s,a.personId,'terrain',key,pick(map.get(key),['x','y','terrain','road']),sent);
    for(const t of a.towns||[])recordCharacterFact(s,a.personId,'towns',t.id,{id:t.id,owner:t.owner},sent);
  }
}
/** Local physical evidence only. Court politics require an explicit acknowledgement. */
export function observeCharacterKnowledge(s,id,{politics=false}={}){
  if(!person(s,id))return false;
  initializeCharacterKnowledge(s);const observer=person(s,id),location=characterPosition(s,id);
  if(observer.role==='Deceased'||!location)return false;
  const record=s.characterKnowledge.records[id]??=emptyCharacter();
  for(const t of s.map)if(distance(location,t)<=2)recordCharacterFact(s,id,'terrain',coordinate(t),pick(t,['x','y','terrain','road']));
  for(const c of s.cities)if(distance(location,c)<=2)recordCharacterFact(s,id,'towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]));
  for(const group of ['people','enemies']){
    const actual=new Map(s[group].map(item=>[item.id,item]));
    for(const item of s[group]){
      const at=group==='people'?characterPosition(s,item.id):item;
      if(!at||distance(location,at)>2)continue;
      const facts=group==='people'?{...pick(item,['id','name','age','role','injury','stress']),x:at.x,y:at.y,present:true}:{...pick(item,['id','name','faction','x','y','hp']),present:true};
      recordCharacterFact(s,id,group,item.id,facts);
    }
    for(const [identity,memory] of Object.entries(record[group])){
      if(memory.facts.present===false||distance(location,memory.facts)>2)continue;
      const current=actual.get(identity),at=current&&(group==='people'?characterPosition(s,identity):current);
      if(!at||distance(location,at)>2)recordCharacterFact(s,id,group,identity,{...memory.facts,present:false});
    }
  }
  if(politics&&id===s.ruler)refreshRulerPolitics(s,{allowCreationState:!s.knowledge});
  return true;
}
function refreshRulerPolitics(s,{allowCreationState=false}={}){
  const known=s.knowledge?.state?.rivals;
  const rivals=known?Object.values(known):allowCreationState?s.rivals:[];
  for(const r of rivals||[]){
    const stamp=s.knowledge?.observed?.[`rivals:${r.id}`];
    recordCharacterFact(s,s.ruler,'politics',r.id,pick(r,POLITICAL_FACTS),{year:stamp?.year??s.year,source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler});
  }
  // The already received ruler projection is also the source of shared town
  // facts, including an older campaign's explicit knowledge starting snapshot.
  for(const c of Object.values(s.knowledge?.state?.cities||{})){
    const stamp=s.knowledge.observed?.[`cities:${c.id}`];
    recordCharacterFact(s,s.ruler,'towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]),{year:stamp?.year??s.year,source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler});
  }
}
/** Pure clones; unknown data is empty, never filled from current world truth. */
export function characterKnowledgeView(s,id){
  const record=s.characterKnowledge?.records?.[id]||emptyCharacter(),out={observed:{}};
  for(const group of CHARACTER_GROUPS){
    out[group==='politics'?'rivals':group]=Object.values(record[group]).filter(m=>group!=='enemies'||m.facts.present!==false).map(m=>clone(m.facts));
    out.observed[group]=Object.fromEntries(Object.entries(record[group]).map(([identity,{year,seq,source,receivedYear}])=>[identity,{year,seq,source,receivedYear}]));
  }
  return out;
}
export function captureCharacterDispatch(s,source){
  initializeCharacterKnowledge(s);if(!person(s,source))throw new Error('Unknown dispatch source.');
  if(source===s.ruler)refreshRulerPolitics(s);
  const record=s.characterKnowledge.records[source]||emptyCharacter();
  return {version:1,source,dispatchYear:s.year,...Object.fromEntries(['terrain','towns','politics'].map(group=>[group,clone(record[group])]))};
}
function receiveCharacterDispatch(s,id,payload){
  validateCharacterDispatch(s,payload);if(!person(s,id))throw new Error('Unknown dispatch recipient.');
  for(const group of ['terrain','towns','politics'])for(const [identity,memory] of Object.entries(payload[group]))recordCharacterFact(s,id,group,identity,memory.facts,{...memory,receivedYear:s.year});
}
/** Call only when the actual courier has delivered this immutable sent order. */
export function receiveCharacterDirection(s,id,order){
  initializeCharacterKnowledge(s);
  if(!person(s,id)||order.status!=='delivered'||order.arrivalYear>s.year)throw new Error('Direction has not arrived.');
  const fields=['id','appointmentId','kind','source','eventYear','dispatchYear','arrivalYear','direction','recallTarget'];
  const facts=pick(order,fields);
  validateCharacterFact(s,'directions',order.id,{facts,year:order.eventYear,seq:s.characterKnowledge.sequence,source:order.source,receivedYear:s.year});
  if(order.intelligence)receiveCharacterDispatch(s,id,order.intelligence);
  recordCharacterFact(s,id,'directions',order.id,facts,{year:order.eventYear,source:order.source});
}
/** One immutable annual political courier per recipient; local conversation is immediate. */
export function syncCharacterMessages(s,{dispatch=false}={}){
  initializeCharacterKnowledge(s);refreshRulerPolitics(s);
  const d=s.characterKnowledge;
  for(const p of s.people)observeCharacterKnowledge(s,p.id);
  for(const message of d.messages.filter(m=>m.arrivalYear<=s.year))receiveCharacterDispatch(s,message.recipient,message.payload);
  d.messages=d.messages.filter(m=>m.arrivalYear>s.year);
  const origin=characterPosition(s,s.ruler),rulerRecord=d.records[s.ruler]||emptyCharacter();
  for(const p of s.people){
    if(p.id===s.ruler||['Deceased','Rebel','Exiled'].includes(p.role))continue;
    const location=characterPosition(s,p.id);
    if(location&&origin&&distance(location,origin)<=2){
      const payload={version:1,source:s.ruler,dispatchYear:s.year,terrain:{},towns:{},politics:clone(rulerRecord.politics)};
      receiveCharacterDispatch(s,p.id,payload);continue;
    }
    if(!dispatch||d.lastDispatchYear===s.year||d.messages.some(m=>m.recipient===p.id))continue;
    const politics=Object.fromEntries(Object.entries(rulerRecord.politics).filter(([key,m])=>!equal(d.records[p.id]?.politics[key]?.facts,m.facts)));
    if(!Object.keys(politics).length)continue;
    const seq=characterSequence(s),delay=delayAt(s,location,p.id);
    d.messages.push({id:`intelligence-${seq}`,recipient:p.id,source:s.ruler,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+delay,payload:{version:1,source:s.ruler,dispatchYear:s.year,terrain:{},towns:{},politics:clone(politics)}});
  }
  if(dispatch)d.lastDispatchYear=s.year;
}
function validateCharacterFact(s,group,identity,memory,ceiling=s.year){
  const fail=()=>{throw new Error('Saved character knowledge or dispatch is invalid.');};
  const d=s.characterKnowledge,integer=(x,min=0,max=10000)=>Number.isInteger(x)&&x>=min&&x<=max;
  const fields=(value,allowed,required=[])=>obj(value)&&Object.keys(value).every(key=>allowed.includes(key))&&required.every(key=>Object.hasOwn(value,key));
  if(!fields(memory,['facts','year','seq','source','receivedYear'],['facts','year','seq','source','receivedYear'])||!integer(memory.year,1,ceiling)||!Number.isSafeInteger(memory.seq)||memory.seq<0||d&&memory.seq>d.sequence||!person(s,memory.source)||!integer(memory.receivedYear,memory.year,s.year)||!obj(memory.facts))fail();
  const f=memory.facts,text=x=>typeof x==='string'&&x.length>0&&x.length<=300,position=()=>integer(f.x,0,s.mapSize-1)&&integer(f.y,0,s.mapSize-1);
  const owner=x=>['you','neutral','bandits',...s.rivals.map(r=>r.id),...s.people.map(p=>`rebel-${p.id}`)].includes(x);
  if(group==='terrain'){
    if(!fields(f,['x','y','terrain','road'],['x','y','terrain','road'])||!position()||identity!==coordinate(f)||!['plain','forest','mountain','water'].includes(f.terrain)||typeof f.road!=='boolean')fail();
  }else if(group==='towns'){
    if(!fields(f,['id','name','x','y',...TOWN_FACTS],['id','owner'])||f.id!==identity||!s.cities.some(c=>c.id===identity)||!owner(f.owner)||f.name!==undefined&&!text(f.name)||(f.x!==undefined||f.y!==undefined)&&!position()||f.guard!==undefined&&(!Number.isFinite(f.guard)||f.guard<0||f.guard>1000000)||f.specialty!==undefined&&!['balanced','fortress','trade','training'].includes(f.specialty)||f.governorId!==undefined&&f.governorId!==null&&!person(s,f.governorId))fail();
  }else if(group==='people'){
    if(!fields(f,['id','name','age','role','injury','stress','x','y','present'],['id','name','age','role','x','y','present'])||f.id!==identity||!person(s,identity)||!text(f.name)||!text(f.role)||!integer(f.age,0,10000)||!position()||typeof f.present!=='boolean'||f.injury!==undefined&&!integer(f.injury,0,100)||f.stress!==undefined&&(!Number.isFinite(f.stress)||f.stress<0||f.stress>100))fail();
  }else if(group==='enemies'){
    if(!fields(f,['id','name','faction','x','y','hp','present'],['id','x','y','hp','present'])||f.id!==identity||!text(identity)||!position()||typeof f.present!=='boolean'||!Number.isFinite(f.hp)||f.hp<0||f.hp>100||f.name!==undefined&&!text(f.name)||f.faction!==undefined&&!text(f.faction))fail();
  }else if(group==='politics'){
    if(!fields(f,POLITICAL_FACTS,['id','name'])||f.id!==identity||!s.rivals.some(r=>r.id===identity)||!text(f.name)||f.relation!==undefined&&(!Number.isFinite(f.relation)||Math.abs(f.relation)>100))fail();
    for(const field of ['truceUntil','tradeUntil','allianceUntil'])if(f[field]!==undefined&&!integer(f[field],0,10020))fail();
    for(const field of ['allied','alliance'])if(f[field]!==undefined&&typeof f[field]!=='boolean')fail();
  }else if(group==='directions'){
    if(!fields(f,['id','appointmentId','kind','source','eventYear','dispatchYear','arrivalYear','direction','recallTarget'],['id','appointmentId','kind','source','eventYear','dispatchYear','arrivalYear','direction'])||f.id!==identity||!text(identity)||!text(f.appointmentId)||!['appoint','revise','remove','recall'].includes(f.kind)||!person(s,f.source)||!integer(f.eventYear,1,memory.year)||!integer(f.dispatchYear,f.eventYear,s.year)||!integer(f.arrivalYear,f.dispatchYear,Math.min(s.year,f.dispatchYear+2))||memory.receivedYear<f.arrivalYear||!fields(f.direction,['priority','risk','budget','cityId'],['priority','risk','budget','cityId'])||!['town','people'].includes(f.direction.priority)||!['cautious','balanced','bold'].includes(f.direction.risk)||!integer(f.direction.budget,0,1000000)||!s.cities.some(c=>c.id===f.direction.cityId))fail();
    if(f.kind==='recall'?!fields(f.recallTarget,['x','y'],['x','y'])||!integer(f.recallTarget.x,0,s.mapSize-1)||!integer(f.recallTarget.y,0,s.mapSize-1):f.recallTarget!==undefined)fail();
  }else fail();
}
export function validateCharacterDispatch(s,payload){
  const fail=()=>{throw new Error('Saved character knowledge or dispatch is invalid.');};
  if(!obj(payload)||Object.keys(payload).some(k=>!['version','source','dispatchYear','terrain','towns','politics'].includes(k))||payload.version!==1||!person(s,payload.source)||!Number.isInteger(payload.dispatchYear)||payload.dispatchYear<1||payload.dispatchYear>s.year||!safeJSON(payload))fail();
  for(const group of ['terrain','towns','politics']){
    if(!obj(payload[group])||Object.keys(payload[group]).length>FACT_LIMITS[group])fail();
    for(const [identity,memory] of Object.entries(payload[group])){validateCharacterFact(s,group,identity,memory,payload.dispatchYear);if(memory.receivedYear>payload.dispatchYear)fail();}
  }
  return true;
}
export function ensureCharacterKnowledge(s,{validate=false}={}){
  initializeCharacterKnowledge(s);if(!validate)return;
  const d=s.characterKnowledge,fail=()=>{throw new Error('Saved character knowledge or dispatch is invalid.');};
  if(!obj(d)||Object.keys(d).some(k=>!['version','sequence','records','messages','lastDispatchYear'].includes(k))||d.version!==1||!Number.isSafeInteger(d.sequence)||d.sequence<0||!obj(d.records)||Object.keys(d.records).length>s.people.length||!Array.isArray(d.messages)||d.messages.length>s.people.length||!Number.isInteger(d.lastDispatchYear)||d.lastDispatchYear<0||d.lastDispatchYear>s.year||!safeJSON(d))fail();
  for(const [id,record] of Object.entries(d.records)){
    if(!person(s,id)||!obj(record)||Object.keys(record).length!==CHARACTER_GROUPS.length||Object.keys(record).some(g=>!CHARACTER_GROUPS.includes(g)))fail();
    for(const group of CHARACTER_GROUPS){
      if(!obj(record[group])||Object.keys(record[group]).length>FACT_LIMITS[group]||group==='terrain'&&Object.keys(record[group]).length>s.map.length)fail();
      for(const [identity,memory] of Object.entries(record[group]))validateCharacterFact(s,group,identity,memory);
    }
  }
  const recipients=new Set(),ids=new Set();
  for(const m of d.messages){
    if(!obj(m)||Object.keys(m).some(k=>!['id','recipient','source','eventYear','dispatchYear','arrivalYear','payload'].includes(k))||typeof m.id!=='string'||m.id.length>100||ids.has(m.id)||!person(s,m.recipient)||recipients.has(m.recipient)||!person(s,m.source)||!Number.isInteger(m.eventYear)||m.eventYear<1||!Number.isInteger(m.dispatchYear)||m.eventYear>m.dispatchYear||m.dispatchYear>s.year||!Number.isInteger(m.arrivalYear)||m.arrivalYear<m.dispatchYear||m.arrivalYear>m.dispatchYear+2||m.payload?.source!==m.source||m.payload?.dispatchYear!==m.dispatchYear)fail();
    validateCharacterDispatch(s,m.payload);recipients.add(m.recipient);ids.add(m.id);
  }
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
    if(s.characterKnowledge)refreshRulerPolitics(s);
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
export function directionEstimate(s,personId,{urgent=false}={}){
  const view=knowledgeView(s),location=personLocation(view,personId),ruler=view.armies.find(a=>a.leaderId===s.ruler);
  const delay=urgent?0:ruler&&location&&distance(ruler,location)<=2?0:person(view,personId)?.injury>=2?2:1;
  return {arrivalYear:s.year+delay,delay,cost:urgent?10:0,...(urgent?{urgent:true}:{})};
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
