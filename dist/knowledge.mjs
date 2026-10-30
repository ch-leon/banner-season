import {validInitiative} from './initiatives.mjs';
import {validPoliticalThreat} from './political-threat.mjs';
import {validIllness} from './illness.mjs';
import {isExplorationTurn} from './exploration-authority.mjs';
import {clamp, distance, person} from './core.mjs';
import {ensureGrief} from './grief.mjs';

const COLLECTIONS=new Set(['people','armies','enemies','cities','heirlooms','rivals','pois','quests']);
const OMIT=new Set(['knowledge','characterKnowledge','grief','actionTime','mentoringNotices','rng','nextId','_observation']);
const LIMIT=240;
const TOWN_FACTS=['owner','guard','specialty','governorId'];
const ARMY_FACTS=['id','leaderId','x','y','hp','ap','troops','veteran','retreatAt','restedYear'];
const CHARACTER_GROUPS=['terrain','towns','people','enemies','politics','directions','places'];
const PLACE_FACTS=['id','name','type','x','y','done'];
const POLITICAL_FACTS=['id','name','relation','truceUntil','tradeUntil','allianceUntil','allied','alliance'];
const FACT_LIMITS={terrain:1600,towns:100,people:120,enemies:120,politics:100,directions:40,places:100};
const stacks=new WeakMap();
const clone=x=>structuredClone(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validAttributes=x=>obj(x)&&Object.keys(x).length===4&&['leadership','martial','stewardship','diplomacy'].every(k=>Number.isFinite(x[k])&&x[k]>=0&&x[k]<=100);
const validBonds=(s,x)=>obj(x)&&Object.entries(x).every(([id,n])=>id.length>0&&id.length<=100&&!['__proto__','constructor','prototype'].includes(id)&&Number.isFinite(n)&&n>=-100&&n<=100);
const validActivity=(s,x,year,id)=>validInitiative(x,year,{mapSize:s.mapSize,peopleIds:s.people.map(p=>p.id),townIds:s.cities.map(c=>c.id),personId:id});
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
  // A health episode is one causal fact. Never deliver an isolated new phase
  // with another observation's treatment plan or dates.
  if(path.length===3&&path[0]==='people'&&['illness','politicalThreat','initiative'].includes(path[2])){out.push({path,present:b!==undefined,...(b!==undefined?{value:clone(b)}:{})});return out;}
  if(path.length===1&&path[0]==='map'&&Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((t,i)=>coordinate(t)===coordinate(b[i])))for(let i=0;i<a.length;i++)diff(a[i],b[i],[...path,String(i)],out);
  else if(obj(a)&&obj(b))for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],[...path,k],out);
  else out.push({path,present:b!==undefined,...(b!==undefined?{value:clone(b)}:{})});
  return out;
}
function put(data,p){
  let target=data;
  for(const part of p.path.slice(0,-1)){if(!obj(target[part])&&!Array.isArray(target[part]))target[part]={};target=target[part];}
  if(p.present)target[p.path.at(-1)]=clone(p.value);else delete target[p.path.at(-1)];
}
function entityPath(path){
  if(COLLECTIONS.has(path[0])&&path.length>=2)return path.slice(0,2);
  if(path[0]==='appointments'&&['items','orders'].includes(path[1])&&path.length>=3)return path.slice(0,3);
  return null;
}
function atPath(state,path){return path.reduce((value,part)=>value?.[part],state);}
function bufferFragment(k,p,seq,{year=k.state.year,source=k.state.ruler,dispatchYear=year,receivedYear=year,reportId}={}){
  const fragments=k.fragments||[];
  if(fragments.some(old=>old.seq>=seq&&pathPrefix(old.path,p.path)))return;
  const retained=fragments.filter(old=>!(old.seq<=seq&&pathPrefix(p.path,old.path)));
  if(retained.length>=2000)throw new Error('Too many incomplete received accounts.');
  k.fragments=[...retained,{path:clone(p.path),present:p.present,...(p.present?{value:clone(p.value)}:{}),seq,year,source,dispatchYear,receivedYear,...(reportId?{reportId}:{})}];
}
function flushFragments(k,entity){
  if(!k.fragments?.length)return;
  const complete=obj(atPath(k.state,entity)),ready=[];
  k.fragments=k.fragments.filter(fragment=>{
    if(!pathPrefix(entity,fragment.path))return true;
    if(complete){ready.push(fragment);return false;}
    return !k.stamps.some(stamp=>stamp.seq>=fragment.seq&&pathPrefix(stamp.path,fragment.path));
  });
  for(const fragment of ready.sort((a,b)=>a.seq-b.seq))applyAndMark(k,fragment,fragment.seq,fragment.year,fragment.source,pick(fragment,['dispatchYear','receivedYear','reportId']));
}
function apply(k,p,seq,evidence){
  if(p.path.length===1&&p.path[0]==='gold'&&Number.isFinite(p.delta)){k.state.gold+=p.delta;return true;}
  if(p.path.length===1&&p.path[0]==='map'&&p.present&&Array.isArray(p.value)){
    for(const patch of mapScalarPatches(k,p))apply(k,patch,seq,evidence);return true;
  }
  if(p.path.length===1&&p.path[0]==='explored'&&p.present&&Array.isArray(p.value))p={...p,value:[...new Set([...k.state.explored,...p.value])]};
  // A late message must never replace a later eyewitness account, including a parent object.
  if(p.path[0]!=='explored'&&k.stamps.some(x=>x.seq>seq&&(pathPrefix(x.path,p.path)||pathPrefix(p.path,x.path))))return false;
  if(p.path.length===1&&p.path[0]==='log')return false;
  const entity=entityPath(p.path);
  if(entity&&p.path.length>entity.length&&!obj(atPath(k.state,entity))){bufferFragment(k,p,seq,evidence);return false;}
  if(p.path[0]==='appointments'&&p.path[1]==='items'&&['expedition','objective'].includes(p.path[3])&&p.path.length>4&&!obj(atPath(k.state,p.path.slice(0,4)))){bufferFragment(k,p,seq,evidence);return false;}
  if(entity&&p.path.length===entity.length&&p.present&&k.absences?.some(a=>a.group===entity[0]&&a.id===entity[1]&&a.seq>=seq&&a.x===p.value?.x&&a.y===p.value?.y))return false;
  put(k.state,p);
  k.stamps=k.stamps.filter(x=>!pathPrefix(p.path,x.path));
  const existing=k.stamps.find(x=>equal(x.path,p.path));if(existing)existing.seq=seq;else k.stamps.push({path:p.path,seq});
  if(entity&&(p.path.length===entity.length||p.path[0]==='appointments'&&p.path[1]==='items'&&p.path.length===4&&['expedition','objective'].includes(p.path[3])))flushFragments(k,entity);
  return true;
}
function mapScalarPatches(k,p){
  if(p.path.length!==1||p.path[0]!=='map'||!p.present||!Array.isArray(p.value))return [p];
  const positions=new Map(k.state.map.map((t,i)=>[coordinate(t),String(i)])),patches=[];
  for(const t of p.value){const index=positions.get(coordinate(t));if(index===undefined)continue;for(const field of ['terrain','road'])if(Object.hasOwn(t,field))patches.push({path:['map',index,field],present:true,value:t[field]});}
  return patches;
}
function coveringSequence(k,path){return Math.max(0,...k.stamps.filter(stamp=>pathPrefix(stamp.path,path)).map(stamp=>stamp.seq));}
function fieldSequences(s,group,id,facts){
  if(!s.knowledge)return undefined;
  return Object.fromEntries(Object.keys(facts).map(field=>[field,coveringSequence(s.knowledge,[group,id,field])]));
}
function priorRulerSequence(s){
  let maximum=-1;
  const read=memory=>{for(const seq of Object.values(memory.rulerSeqs||{}))if(Number.isSafeInteger(seq)&&seq>=0)maximum=Math.max(maximum,seq);};
  for(const record of Object.values(s.characterKnowledge?.records||{}))for(const group of CHARACTER_GROUPS)for(const memory of Object.values(record[group]||{}))read(memory);
  const payloads=[...(s.appointments?.orders||[]).map(o=>o.intelligence),...(s.characterKnowledge?.messages||[]).map(m=>m.payload)];
  for(const payload of payloads)if(payload)for(const group of ['terrain','towns','politics','places'])for(const memory of Object.values(payload[group]||{}))read(memory);
  return maximum;
}
function recordView(record,{includeAbsent=false}={}){
  const out={observed:{}};
  for(const group of CHARACTER_GROUPS){
    out[group==='politics'?'rivals':group]=Object.values(record[group]||{}).filter(m=>includeAbsent||group!=='enemies'||m.facts.present!==false).map(m=>clone(m.facts));
    out.observed[group]=Object.fromEntries(Object.entries(record[group]||{}).map(([identity,{year,seq,source,receivedYear,fieldEvidence}])=>[identity,{year,seq,source,receivedYear,...(fieldEvidence?{fields:clone(fieldEvidence)}:{})}]));
  }
  return out;
}
function memoriesView(memory){return memory?{heirId:memory.heirId,generation:memory.generation,year:memory.year,...recordView(memory.records,{includeAbsent:true})}:null;}
function partialView(k){
  const contacts=new Map();
  for(const fragment of k.fragments||[]){
    if(!['armies','enemies','people','cities','pois'].includes(fragment.path[0]))continue;
    const [group,id,...path]=fragment.path,identity=key([group,id]);
    const contact=contacts.get(identity)||{group,id,facts:{},observed:{}};
    put(contact.facts,{...fragment,path});
    contact.observed[path.join('.')]=pick(fragment,['year','source','seq','dispatchYear','receivedYear']);contacts.set(identity,contact);
  }
  return [...contacts.values()];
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
function recordCharacterFact(s,id,group,identity,facts,{year=s.year,seq=null,source=id,receivedYear=s.year,rulerSeqs,fieldEvidence}={}){
  const d=s.characterKnowledge,record=d.records[id]??=emptyCharacter(),old=record[group][identity];
  if(old&&(seq!==null&&old.seq>seq||old.year===year&&equal(old.facts,facts))){
    // Re-observing unchanged facts can supply newer causal evidence without
    // manufacturing a new character event or dating a received fact as current.
    const dominates=rulerSeqs&&Object.keys(old.facts).every(field=>Object.hasOwn(facts,field)&&(rulerSeqs[field]??-1)>=(old.rulerSeqs?.[field]??-1));
    let advanced=false;
    if(rulerSeqs)for(const [field,stamp] of Object.entries(rulerSeqs))if(stamp>(old.rulerSeqs?.[field]??-1)){
      old.facts[field]=clone(facts[field]);(old.rulerSeqs??={})[field]=stamp;
      old.year=Math.min(old.year,year);old.receivedYear=Math.max(old.receivedYear,receivedYear);advanced=true;
    }
    if(advanced&&dominates){old.source=source;old.year=year;}
    return;
  }
  facts=clone(facts);rulerSeqs=rulerSeqs?clone(rulerSeqs):undefined;
  if(old?.rulerSeqs)for(const [field,stamp] of Object.entries(old.rulerSeqs))if(stamp>(rulerSeqs?.[field]??-1)){
    facts[field]=clone(old.facts[field]);(rulerSeqs??={})[field]=stamp;year=Math.min(year,old.year);source=old.source;
  }
  record[group][identity]={facts,year,seq:seq??characterSequence(s),source,receivedYear,...(rulerSeqs?{rulerSeqs}:{}),...(fieldEvidence?{fieldEvidence:clone(fieldEvidence)}:{})};
  const entries=Object.entries(record[group]),limit=group==='terrain'?Math.min(s.map.length,FACT_LIMITS.terrain):FACT_LIMITS[group];
  if(entries.length>limit){entries.sort((a,b)=>a[1].seq-b[1].seq||a[0].localeCompare(b[0]));for(const [key] of entries.slice(0,entries.length-limit))delete record[group][key];}
}
/** Additive migration: no live observations or political refresh happen here. */
export function initializeCharacterKnowledge(s,{newCampaign=false}={}){
  if(s.characterKnowledge===undefined){
    s.characterKnowledge={version:1,sequence:0,records:{},messages:[],lastDispatchYear:0};
    if(Number.isSafeInteger(s.knowledge?.memories?.sequence))s.characterKnowledge.sequence=Math.max(0,s.knowledge.memories.sequence);
    // An additive import may still contain immutable modern dispatches even if
    // its optional character records were omitted. Preserve their causal clock
    // before accepting receipt; the payload itself is not learned until arrival.
    const orders=[...(s.appointments?.orders||[]),...Object.values(s.knowledge?.state?.appointments?.orders||{})];
    for(const order of orders)for(const group of ['terrain','towns','politics','places'])for(const memory of Object.values(order.intelligence?.[group]||{}))if(Number.isSafeInteger(memory?.seq)&&memory.seq>=0)s.characterKnowledge.sequence=Math.max(s.characterKnowledge.sequence,memory.seq);
    for(const p of s.people)s.characterKnowledge.records[p.id]=emptyCharacter();
    // Preserve already persisted sender memories when continuing the first slice.
    for(const [id,towns] of Object.entries(s.knowledge?.senders||{}))if(person(s,id))for(const [cityId,memory] of Object.entries(towns)){
      s.characterKnowledge.sequence=Math.max(s.characterKnowledge.sequence,memory.seq);
      recordCharacterFact(s,id,'towns',cityId,{id:cityId,...memory.facts},{year:memory.year,seq:memory.seq,source:id,receivedYear:memory.year});
    }
    if(!newCampaign)seedLegacyCharacterRecords(s);
  }
  for(const record of Object.values(s.characterKnowledge?.records||{}))if(obj(record)&&record.places===undefined)record.places={};
  if(!newCampaign)return s.characterKnowledge;
  // Explicit creation is the only place initial disclosed geography/politics are
  // seeded from the creation state. Reload uses the records above verbatim.
  const ruler=s.ruler,disclosed=new Set(s.settings?.fog===false?s.map.map(coordinate):s.explored||[]);
  for(const t of s.map)if(disclosed.has(coordinate(t)))recordCharacterFact(s,ruler,'terrain',coordinate(t),pick(t,['x','y','terrain','road']));
  for(const c of s.cities)if(c.owner==='you'||disclosed.has(coordinate(c)))recordCharacterFact(s,ruler,'towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]));
  for(const p of s.pois||[])if(disclosed.has(coordinate(p)))recordCharacterFact(s,ruler,'places',p.id,pick(p,PLACE_FACTS));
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
  for(const p of Object.values(cached.pois||{}))if(disclosed.has(coordinate(p)))recordCharacterFact(s,s.ruler,'places',p.id,pick(p,PLACE_FACTS),{...baseline,year:s.knowledge.observed?.[`pois:${p.id}`]?.year??year});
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
  const rulerSeq=s.knowledge?++s.knowledge.sequence:null;
  const evidence=facts=>rulerSeq===null?{}:{rulerSeqs:Object.fromEntries(Object.keys(facts).map(field=>[field,rulerSeq]))};
  const remember=(group,identity,facts)=>recordCharacterFact(s,id,group,identity,facts,evidence(facts));
  for(const t of s.map)if(distance(location,t)<=2)remember('terrain',coordinate(t),pick(t,['x','y','terrain','road']));
  for(const c of s.cities)if(distance(location,c)<=2)remember('towns',c.id,pick(c,['id','name','x','y',...TOWN_FACTS]));
  for(const poi of s.pois||[])if(distance(location,poi)<=2)remember('places',poi.id,pick(poi,PLACE_FACTS));
  for(const group of ['people','enemies']){
    const actual=new Map(s[group].map(item=>[item.id,item]));
    for(const item of s[group]){
      const at=group==='people'?personLocation(s,item.id):item;
      if(!at||distance(location,at)>2)continue;
      const facts=group==='people'?{...pick(item,['id','name','age','role','injury','stress','illness','politicalThreat','initiative','attrs','bonds','exiled','diedYear','deathCause','deathLocation']),x:at.x,y:at.y,present:true}:{...pick(item,['id','name','faction','x','y','hp']),present:true};
      remember(group,item.id,facts);
    }
    for(const [identity,memory] of Object.entries(record[group])){
      if(memory.facts.present===false||distance(location,memory.facts)>2)continue;
      const current=actual.get(identity),at=current&&(group==='people'?personLocation(s,identity):current);
      if(!at||distance(location,at)>2){
        const rulerSeqs=rulerSeq===null?memory.rulerSeqs:{...memory.rulerSeqs,present:rulerSeq};
        const fieldEvidence=Object.fromEntries(Object.keys(memory.facts).map(field=>[field,memoryFieldEvidence(memory,field)]));
        fieldEvidence.present={year:s.year,seq:s.characterKnowledge.sequence+1,source:id,receivedYear:s.year};
        recordCharacterFact(s,id,group,identity,{...memory.facts,present:false},{rulerSeqs,fieldEvidence});
      }
    }
  }
  if(politics&&id===s.ruler)refreshRulerPolitics(s,{allowCreationState:!s.knowledge});
  return true;
}
export function observeExplorationEvidence(s,id,centre=personLocation(s,id),radius=2){
  const at=personLocation(s,id);
  if(!isExplorationTurn(s)||!at||!centre||distance(at,centre)>1||![2,4].includes(radius)||radius===4&&!s.pois.some(p=>p.type==='watchtower'&&p.done&&distance(p,centre)===0))return null;
  initializeCharacterKnowledge(s);const terrain=s.map.filter(t=>distance(t,centre)<=radius).map(t=>pick(t,['x','y','terrain','road'])),places=s.pois.filter(p=>distance(p,at)<=2).map(p=>pick(p,PLACE_FACTS));
  const rulerSeq=s.knowledge?++s.knowledge.sequence:null;
  for(const [group,list] of [['terrain',terrain],['places',places]])for(const facts of list)recordCharacterFact(s,id,group,group==='terrain'?coordinate(facts):facts.id,facts,rulerSeq===null?{}:{rulerSeqs:Object.fromEntries(Object.keys(facts).map(field=>[field,rulerSeq]))});
  return {terrain,places};
}
function refreshRulerPolitics(s,{allowCreationState=false}={}){
  const known=s.knowledge?.state?.rivals;
  const rivals=known?Object.values(known):allowCreationState?s.rivals:[];
  for(const r of rivals||[]){
    const stamp=s.knowledge?.observed?.[`rivals:${r.id}`];
    const facts=pick(r,POLITICAL_FACTS);
    recordCharacterFact(s,s.ruler,'politics',r.id,facts,{year:stamp?.year??s.year,source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler,rulerSeqs:fieldSequences(s,'rivals',r.id,facts)});
  }
  // The already received ruler projection is also the source of shared town
  // facts, including an older campaign's explicit knowledge starting snapshot.
  for(const c of Object.values(s.knowledge?.state?.cities||{})){
    const stamp=s.knowledge.observed?.[`cities:${c.id}`];
    const facts=pick(c,['id','name','x','y',...TOWN_FACTS]);
    recordCharacterFact(s,s.ruler,'towns',c.id,facts,{year:stamp?.year??s.year,source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler,rulerSeqs:fieldSequences(s,'cities',c.id,facts)});
  }
  const knownCoordinates=new Set(s.knowledge?.state?.settings?.fog===false?(s.knowledge.state.map||[]).map(coordinate):s.knowledge?.state?.explored||[]);
  for(const [index,t] of (s.knowledge?.state?.map||[]).entries())if(knownCoordinates.has(coordinate(t))){
    const old=s.characterKnowledge.records[s.ruler]?.terrain?.[coordinate(t)],facts=pick(t,['x','y','terrain','road']),rulerSeqs=fieldSequences(s,'map',String(index),facts);
    const stamp=s.knowledge.observed?.[`map:${index}`],year=stamp?.year??Math.min(s.year,s.knowledge.state.year||s.year);
    // A personal sighting can outrank an older already-received chart.
    for(const field of Object.keys(facts))if((old?.rulerSeqs?.[field]??-1)>(rulerSeqs[field]??-1)){facts[field]=old.facts[field];rulerSeqs[field]=old.rulerSeqs[field];}
    recordCharacterFact(s,s.ruler,'terrain',coordinate(t),facts,{year,source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler,rulerSeqs});
  }
  const disclosed=new Set(s.knowledge?.state?.settings?.fog===false?(s.knowledge.state.map||[]).map(coordinate):s.knowledge?.state?.explored||[]);
  for(const poi of Object.values(s.knowledge?.state?.pois||{}))if(disclosed.has(coordinate(poi))){
    const stamp=s.knowledge.observed?.[`pois:${poi.id}`],facts=pick(poi,PLACE_FACTS);
    recordCharacterFact(s,s.ruler,'places',poi.id,facts,{year:stamp?.year??Math.min(s.year,s.knowledge.state.year||s.year),source:stamp?.source&&person(s,stamp.source)?stamp.source:s.ruler,rulerSeqs:fieldSequences(s,'pois',poi.id,facts)});
  }

}
/** Pure clones; unknown data is empty, never filled from current world truth. */
export function characterKnowledgeView(s,id){
  return recordView(s.characterKnowledge?.records?.[id]||emptyCharacter());
}
/** Pure issuer view: court receipts and personal evidence, never distant truth.
 * Refresh a private copy so eligibility and menus cannot mutate saved memories. */
export function issuerKnowledgeView(s,id=s.ruler){
  if(id!==s.ruler||!s.characterKnowledge||!s.knowledge?.state)return characterKnowledgeView(s,id);
  const own=clone(s.characterKnowledge.records[id]||emptyCharacter());
  const view={...s,characterKnowledge:{...s.characterKnowledge,records:{[id]:own}}};
  refreshRulerPolitics(view);
  return characterKnowledgeView(view,id);
}
// Identity-only notices are sufficient for grief. Never use acknowledged IDs as
// evidence: migration may suppress a historical death that this person has not
// actually learned about. No distant actual person lifecycle is consulted here.
function knownDeaths(s,id){
  const deaths=Object.fromEntries(Object.entries(s.grief?.notices?.[id]||{}).map(([deathId,n])=>[deathId,{year:n.year}]));
  // Without a knowledge extension the legacy/public world itself is disclosed.
  // A received-view object with knowledge but no private state is not that mode.
  const court=s.knowledge?.state?.people??(!s.knowledge?Object.fromEntries(s.people.map(p=>[p.id,p])):{});
  if(id===s.ruler)for(const [deathId,p] of Object.entries(court))if(p.role==='Deceased'&&!Object.hasOwn(deaths,deathId)){
    const year=p.diedYear??s.knowledge?.observed?.[`people:${deathId}`]?.year??Math.min(s.year,s.knowledge?.state?.year||s.year);
    deaths[deathId]={year};
  }
  for(const [deathId,memory] of Object.entries(s.characterKnowledge?.records?.[id]?.people||{}))if(memory.facts.role==='Deceased'&&!Object.hasOwn(deaths,deathId))deaths[deathId]={year:memory.fieldEvidence?.role?.year??memory.year};
  return deaths;
}
function learnDeaths(s,id,deaths,source=id){
  const recipient=person(s,id);if(!recipient)return;
  const g=ensureGrief(s),ack=g.acknowledged[id],unseen=[];
  for(const [deathId,n] of Object.entries(deaths)){
    if(!Object.hasOwn(g.notices[id],deathId))g.notices[id][deathId]={year:n.year,source,receivedYear:s.year};
    if(!ack.includes(deathId))unseen.push(deathId);
  }
  if(!unseen.length)return;
  const related=!['Deceased','Rebel','Exiled'].includes(recipient.role)&&!recipient.exiled?unseen.filter(deathId=>recipient.parent===deathId||recipient.spouse===deathId||(recipient.bonds?.[deathId]||0)>=30):[];
  // This is a recipient's own observed change, after the complete death/receipt
  // transaction. A remote witness does not create an extra faster court courier.
  const observation=related.length?beginObservation(s,{source:id,location:personLocation(s,id),remote:id===s.ruler?false:null,report:false}):null;
  try{
    if(related.length)recipient.stress=clamp(recipient.stress+related.length*12);
    ack.push(...unseen);
  }finally{endObservation(s,observation,'Grief follows personally witnessed or received news.');}
}
/** Called only after the complete death transaction has closed. */
export function witnessDeath(s,id,location=personLocation(s,id)){
  if(!location&&s.knowledge)return;
  for(const p of s.people){
    const at=characterPosition(s,p.id);if(p.role==='Deceased'||s.knowledge&&(!at||distance(at,location)>2))continue;
    observeCharacterKnowledge(s,p.id);
    learnDeaths(s,p.id,{[id]:{year:s.year}},p.id);
  }
}
function learnCourtDeaths(s){
  if(!s.knowledge?.state)return;
  const deaths=knownDeaths(s,s.ruler),origin=characterPosition(s,s.ruler);
  for(const p of s.people){
    if(p.role==='Deceased')continue;
    const at=characterPosition(s,p.id);
    if(p.id===s.ruler||at&&origin&&distance(at,origin)<=2)learnDeaths(s,p.id,deaths,s.ruler);
  }
}
export function captureCharacterDispatch(s,source){
  initializeCharacterKnowledge(s);if(!person(s,source))throw new Error('Unknown dispatch source.');
  if(source===s.ruler)refreshRulerPolitics(s);
  const record=s.characterKnowledge.records[source]||emptyCharacter();
  return {version:1,source,dispatchYear:s.year,...Object.fromEntries(['terrain','towns','politics','places'].map(group=>[group,clone(record[group]||{})])),deaths:knownDeaths(s,source)};
}
function receiveCharacterDispatch(s,id,payload){
  validateCharacterDispatch(s,payload);if(!person(s,id))throw new Error('Unknown dispatch recipient.');
  for(const group of ['terrain','towns','politics','places'])for(const [identity,memory] of Object.entries(payload[group]||{}))recordCharacterFact(s,id,group,identity,memory.facts,{...memory,receivedYear:s.year});
  learnDeaths(s,id,payload.deaths||{},payload.source);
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
  for(const p of s.people){observeCharacterKnowledge(s,p.id);learnDeaths(s,p.id,knownDeaths(s,p.id));}
  learnCourtDeaths(s);
  for(const message of d.messages.filter(m=>m.arrivalYear<=s.year))receiveCharacterDispatch(s,message.recipient,message.payload);
  d.messages=d.messages.filter(m=>m.arrivalYear>s.year);
  const origin=characterPosition(s,s.ruler),rulerRecord=d.records[s.ruler]||emptyCharacter();
  for(const p of s.people){
    if(p.id===s.ruler||['Deceased','Rebel','Exiled'].includes(p.role))continue;
    const location=characterPosition(s,p.id);
    if(location&&origin&&distance(location,origin)<=2){
      const payload={version:1,source:s.ruler,dispatchYear:s.year,terrain:{},towns:{},politics:clone(rulerRecord.politics),deaths:knownDeaths(s,s.ruler)};
      receiveCharacterDispatch(s,p.id,payload);continue;
    }
    if(!dispatch||d.lastDispatchYear===s.year||d.messages.some(m=>m.recipient===p.id))continue;
    const politics=Object.fromEntries(Object.entries(rulerRecord.politics).filter(([key,m])=>!equal(d.records[p.id]?.politics[key]?.facts,m.facts)));
    const deaths=Object.fromEntries(Object.entries(knownDeaths(s,s.ruler)).filter(([id])=>!Object.hasOwn(s.grief?.notices?.[p.id]||{},id)));
    if(!Object.keys(politics).length&&!Object.keys(deaths).length)continue;
    const seq=characterSequence(s),delay=ordinaryReportDelay(s,location,p.id);
    d.messages.push({id:`intelligence-${seq}`,recipient:p.id,source:s.ruler,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+delay,payload:{version:1,source:s.ruler,dispatchYear:s.year,terrain:{},towns:{},politics:clone(politics),deaths}});
  }
  if(dispatch)d.lastDispatchYear=s.year;
}
function validateCharacterFact(s,group,identity,memory,ceiling=s.year,{sequenceCeiling=s.characterKnowledge?.sequence,rulerCeiling=s.knowledge?.sequence}={}){
  const fail=()=>{throw new Error('Saved character knowledge or dispatch is invalid.');};
  const integer=(x,min=0,max=10000)=>Number.isInteger(x)&&x>=min&&x<=max;
  const fields=(value,allowed,required=[])=>obj(value)&&Object.keys(value).every(key=>allowed.includes(key))&&required.every(key=>Object.hasOwn(value,key));
  if(!fields(memory,['facts','year','seq','source','receivedYear','rulerSeqs','fieldEvidence'],['facts','year','seq','source','receivedYear'])||!integer(memory.year,1,ceiling)||!Number.isSafeInteger(memory.seq)||memory.seq<0||sequenceCeiling!==undefined&&memory.seq>sequenceCeiling||!person(s,memory.source)||!integer(memory.receivedYear,memory.year,s.year)||!obj(memory.facts))fail();
  if(memory.rulerSeqs!==undefined){
    if(!obj(memory.rulerSeqs)||Object.keys(memory.rulerSeqs).length>Object.keys(memory.facts).length)fail();
    for(const [field,seq] of Object.entries(memory.rulerSeqs))if(!Object.hasOwn(memory.facts,field)||memory.facts[field]!==null&&typeof memory.facts[field]==='object'&&!(group==='people'&&(field==='illness'&&validIllness(memory.facts[field],ceiling)||field==='politicalThreat'&&validPoliticalThreat(memory.facts[field],ceiling,s.mapSize)||field==='deathLocation'||field==='initiative'&&validActivity(s,memory.facts[field],ceiling,identity)||field==='attrs'&&validAttributes(memory.facts[field])||field==='bonds'&&validBonds(s,memory.facts[field])))||!Number.isSafeInteger(seq)||seq<0||rulerCeiling!==undefined&&seq>rulerCeiling)fail();
  }
  if(memory.fieldEvidence!==undefined){
    if(!obj(memory.fieldEvidence)||Object.keys(memory.fieldEvidence).length>Object.keys(memory.facts).length)fail();
    for(const [field,evidence] of Object.entries(memory.fieldEvidence))if(!Object.hasOwn(memory.facts,field)||!fields(evidence,['year','seq','source','receivedYear'],['year','seq','source','receivedYear'])||!integer(evidence.year,1,ceiling)||!Number.isSafeInteger(evidence.seq)||evidence.seq<0||sequenceCeiling!==undefined&&evidence.seq>sequenceCeiling||!person(s,evidence.source)||!integer(evidence.receivedYear,evidence.year,ceiling))fail();
  }
  const f=memory.facts,text=x=>typeof x==='string'&&x.length>0&&x.length<=300,position=()=>integer(f.x,0,s.mapSize-1)&&integer(f.y,0,s.mapSize-1);
  // A later partial death account can coexist with an older nonterminal
  // episode. Its dated historical warning does not claim current survival.
  const olderEpisode=field=>memory.fieldEvidence?.[field]?.year!==undefined
    &&memoryFieldEvidence(memory,field).year<memoryFieldEvidence(memory,'deathCause').year;
  const owner=x=>['you','neutral','bandits',...s.rivals.map(r=>r.id),...s.people.map(p=>`rebel-${p.id}`)].includes(x);
  if(group==='terrain'){
    if(!fields(f,['x','y','terrain','road'],['x','y','terrain','road'])||!position()||identity!==coordinate(f)||!['plain','forest','mountain','water'].includes(f.terrain)||typeof f.road!=='boolean')fail();
  }else if(group==='towns'){
    if(!fields(f,['id','name','x','y',...TOWN_FACTS],['id','owner'])||f.id!==identity||!s.cities.some(c=>c.id===identity)||!owner(f.owner)||f.name!==undefined&&!text(f.name)||(f.x!==undefined||f.y!==undefined)&&!position()||f.guard!==undefined&&(!Number.isFinite(f.guard)||f.guard<0||f.guard>1000000)||f.specialty!==undefined&&!['balanced','fortress','trade','training'].includes(f.specialty)||f.governorId!==undefined&&f.governorId!==null&&!person(s,f.governorId))fail();
  }else if(group==='people'){
    if(!fields(f,['id','name','age','role','injury','stress','illness','politicalThreat','initiative','attrs','bonds','exiled','diedYear','deathCause','deathLocation','x','y','present'],['id','name','age','role','x','y','present'])||f.id!==identity||!person(s,identity)||!text(f.name)||!text(f.role)||!integer(f.age,0,10000)||!position()||typeof f.present!=='boolean'||f.injury!==undefined&&!integer(f.injury,0,100)||f.stress!==undefined&&(!Number.isFinite(f.stress)||f.stress<0||f.stress>100)||!validIllness(f.illness,memory.fieldEvidence?.illness?.year??memory.year))fail();
    if(!validActivity(s,f.initiative,memory.fieldEvidence?.initiative?.year??memory.year,identity)||f.attrs!==undefined&&!validAttributes(f.attrs)||f.bonds!==undefined&&!validBonds(s,f.bonds))fail();
    if(f.exiled!==undefined&&typeof f.exiled!=='boolean'||f.diedYear!==undefined&&(f.role!=='Deceased'||!integer(f.diedYear,1,memory.fieldEvidence?.diedYear?.year??memory.year))||f.deathCause!==undefined&&(f.role!=='Deceased'||!['battle','expedition','wounds','age','illness','politics'].includes(f.deathCause))||f.deathLocation!==undefined&&(f.role!=='Deceased'||!fields(f.deathLocation,['x','y'],['x','y'])||!integer(f.deathLocation.x,0,s.mapSize-1)||!integer(f.deathLocation.y,0,s.mapSize-1)))fail();
    if(!validPoliticalThreat(f.politicalThreat,memory.fieldEvidence?.politicalThreat?.year??memory.year,s.mapSize)||f.politicalThreat&&(!person(s,f.politicalThreat.sourceId)||f.politicalThreat.sourceId===identity)||f.politicalThreat?.stage==='fatal'&&(f.role!=='Deceased'||f.deathCause!==undefined&&f.deathCause!=='politics'||f.diedYear!==undefined&&f.diedYear!==f.politicalThreat.changedYear||f.illness?.stage==='fatal')||f.deathCause==='politics'&&f.politicalThreat!==undefined&&f.politicalThreat.stage!=='fatal'&&!olderEpisode('politicalThreat'))fail();
    if(f.illness?.stage==='fatal'&&(f.role!=='Deceased'||f.deathCause!==undefined&&f.deathCause!=='illness')||f.deathCause==='illness'&&f.illness!==undefined&&f.illness.stage!=='fatal'&&!olderEpisode('illness'))fail();
  }else if(group==='enemies'){
    if(!fields(f,['id','name','faction','x','y','hp','present'],['id','x','y','hp','present'])||f.id!==identity||!text(identity)||!position()||typeof f.present!=='boolean'||!Number.isFinite(f.hp)||f.hp<0||f.hp>100||f.name!==undefined&&!text(f.name)||f.faction!==undefined&&!text(f.faction))fail();
  }else if(group==='places'){
    if(!fields(f,PLACE_FACTS,PLACE_FACTS)||f.id!==identity||!s.pois.some(p=>p.id===identity)||!text(f.name)||!['shrine','watchtower','ruin','caravan'].includes(f.type)||!position()||typeof f.done!=='boolean')fail();
  }else if(group==='politics'){
    if(!fields(f,POLITICAL_FACTS,['id','name'])||f.id!==identity||!s.rivals.some(r=>r.id===identity)||!text(f.name)||f.relation!==undefined&&(!Number.isFinite(f.relation)||Math.abs(f.relation)>100))fail();
    for(const field of ['truceUntil','tradeUntil','allianceUntil'])if(f[field]!==undefined&&!integer(f[field],0,10020))fail();
    for(const field of ['allied','alliance'])if(f[field]!==undefined&&typeof f[field]!=='boolean')fail();
  }else if(group==='directions'){
    if(!fields(f,['id','appointmentId','kind','source','eventYear','dispatchYear','arrivalYear','direction','recallTarget'],['id','appointmentId','kind','source','eventYear','dispatchYear','arrivalYear','direction'])||f.id!==identity||!text(identity)||!text(f.appointmentId)||!['appoint','revise','remove','recall'].includes(f.kind)||!person(s,f.source)||!integer(f.eventYear,1,memory.year)||!integer(f.dispatchYear,f.eventYear,s.year)||!integer(f.arrivalYear,f.dispatchYear,Math.min(s.year,f.dispatchYear+2))||memory.receivedYear<f.arrivalYear||!fields(f.direction,['priority','risk','budget','cityId','objective'],['priority','risk','budget','cityId'])||!(f.direction.objective?['survey','discoveries']:['town','people','advance','preserve']).includes(f.direction.priority)||!['cautious','balanced','bold'].includes(f.direction.risk)||!integer(f.direction.budget,0,1000000)||!s.cities.some(c=>c.id===f.direction.cityId))fail();
    if(f.direction.objective!==undefined&&(!fields(f.direction.objective,['x','y','radius'],['x','y','radius'])||!integer(f.direction.objective.x,0,s.mapSize-1)||!integer(f.direction.objective.y,0,s.mapSize-1)||f.direction.objective.radius!==2))fail();
    if(f.kind==='recall'?!fields(f.recallTarget,['x','y'],['x','y'])||!integer(f.recallTarget.x,0,s.mapSize-1)||!integer(f.recallTarget.y,0,s.mapSize-1):f.recallTarget!==undefined)fail();
  }else fail();
}
export function validateCharacterDispatch(s,payload,{knowledgeProjection=false}={}){
  const fail=()=>{throw new Error('Saved character knowledge or dispatch is invalid.');};
  if(!obj(payload)||Object.keys(payload).some(k=>!['version','source','dispatchYear','terrain','towns','politics','places','deaths'].includes(k))||payload.version!==1||!person(s,payload.source)||!Number.isInteger(payload.dispatchYear)||payload.dispatchYear<1||payload.dispatchYear>s.year||!safeJSON(payload))fail();
  if(payload.deaths!==undefined){
    if(!obj(payload.deaths)||Object.keys(payload.deaths).length>s.people.length)fail();
    for(const [id,n] of Object.entries(payload.deaths))if(!person(s,id)||!knowledgeProjection&&person(s,id).role!=='Deceased'||!obj(n)||Object.keys(n).length!==1||!Number.isInteger(n.year)||n.year<1||n.year>payload.dispatchYear)fail();
  }
  for(const group of ['terrain','towns','politics','places']){
    if(group==='places'&&payload[group]===undefined)continue;
    if(!obj(payload[group])||Object.keys(payload[group]).length>FACT_LIMITS[group])fail();
    for(const [identity,memory] of Object.entries(payload[group])){validateCharacterFact(s,group,identity,memory,payload.dispatchYear);if(memory.receivedYear>payload.dispatchYear)fail();}
  }
  return true;
}
export function ensureCharacterKnowledge(s,{validate=false,knowledgeProjection=false}={}){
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
    validateCharacterDispatch(s,m.payload,{knowledgeProjection});recipients.add(m.recipient);ids.add(m.id);
  }
}

export function personLocation(s,id){
  const p=person(s,id);if(!p)return null;
  if(p.role==='Deceased')return p.deathLocation||null;
  const army=s.armies.find(a=>a.leaderId===id);if(army)return army;
  const rebel=(s.enemies||[]).find(e=>e.leaderId===id||e.faction===`rebel-${id}`);if(rebel)return rebel;
  // Losing an office or a friendly command does not return an absent person to
  // court. A rebel's banner supplies physical evidence; exile/absence without a
  // surviving located command supplies no current location.
  if(p.exiled||p.awayUntil>=s.year||p.guestOf||['Rebel','Exiled'].includes(p.role))return null;
  // A role appointment does not move a court member. Only the received view
  // needs this extra guard when a previously located banner left visible ground;
  // the actual world above already resolves its physical command directly.
  if(!s.knowledge?.state&&s.knowledge?.unlocatedPeople?.includes(id))return null;
  const governor=s.appointments?.items.find(a=>a.personId===id&&a.kind==='govern'&&a.status!=='ended');
  if(governor?.actor)return governor.actor;
  const office=s.cities.find(c=>c.governorId===id);if(office)return office;
  const assignment=s.appointments?.items.find(a=>a.personId===id&&a.status!=='ended');
  if(assignment)return s.cities.find(c=>c.id===assignment.cityId);
  // A returning ruler may remember a person whose army identity was never
  // reported. Use that dated sighting in the received view, never create a unit
  // or infer physical court presence merely from an unassigned role label.
  if(!s.knowledge?.state&&s.knowledge?.rememberedLocations?.[id])return s.knowledge.rememberedLocations[id];
  if(p.initiative?.actor)return p.initiative.actor;
  return s.armies.find(a=>a.leaderId===s.ruler)||s.cities.find(c=>c.owner==='you');
}
export function locallyKnown(s,location){
  const ruler=s.armies.find(a=>a.leaderId===s.ruler);
  return !s.knowledge||Boolean(ruler&&location&&distance(ruler,location)<=2);
}
export function remotePerson(s,id){return Boolean(s.knowledge&&id!==s.ruler&&!locallyKnown(s,personLocation(s,id)));}
export function startKnowledge(s){
  if(s.knowledge)return;
  // A deliberately restarted projection establishes a new baseline after any
  // surviving old anchors; those memories cannot outrank its starting record.
  const sequence=priorRulerSequence(s)+1;
  if(!Number.isSafeInteger(sequence))throw new Error('Saved knowledge clock is exhausted.');
  s.knowledge={version:1,sequence,state:world(s),stamps:[...COLLECTIONS,'map'].map(group=>({path:[group],seq:sequence})),reports:[],requests:[],observed:{}};
  for(const group of ['people','armies','enemies','cities'])for(const item of s[group])s.knowledge.observed[`${group}:${item.id}`]={year:s.year,source:'Household record',seq:sequence};
}
export function knowledgeView(s){
  if(!s.knowledge?.state)return s;
  const out=unpack(s.knowledge.state);
  // A visible empty place disproves that position, not the entity's existence.
  // Keep the complete dated base in court records for later causal updates.
  for(const group of ['armies','enemies'])out[group]=out[group].filter(unit=>!s.knowledge.absences?.some(a=>a.group===group&&a.id===unit.id&&a.x===unit.x&&a.y===unit.y&&a.seq>=Math.max(coveringSequence(s.knowledge,[group,unit.id,'x']),coveringSequence(s.knowledge,[group,unit.id,'y']))));
  const unlocatedPeople=[...new Set(['armies','enemies'].flatMap(group=>Object.values(s.knowledge.state[group]).filter(unit=>!out[group].some(visible=>visible.id===unit.id)).map(unit=>unit.leaderId)).filter(id=>typeof id==='string'))];
  const rememberedLocations={};
  for(const [id,memory] of Object.entries(s.knowledge.memories?.records?.people||{})){
    const p=out.people.find(p=>p.id===id),f=memory.facts,seen=s.knowledge.observed[`people:${id}`];
    if(!p||p.role!==f.role||['Deceased','Rebel','Exiled'].includes(p.role)||p.exiled||seen?.source==='Eyewitness'&&seen.seq>(memory.rulerSeqs?.role??-1))continue;
    if(f.present===false){unlocatedPeople.push(id);continue;}
    const x=memoryFieldEvidence(memory,'x'),y=memoryFieldEvidence(memory,'y'),role=memoryFieldEvidence(memory,'role');
    if(x.year<role.year||y.year<role.year){unlocatedPeople.push(id);continue;}
    rememberedLocations[id]={x:f.x,y:f.y,year:Math.min(x.year,y.year),source:x.source};
  }
  for(const a of out.appointments?.items||[])if(a.kind==='govern'&&a.status!=='ended'&&s.knowledge.absences?.some(absence=>absence.group==='governors'&&absence.id===a.id&&absence.x===a.actor.x&&absence.y===a.actor.y&&absence.seq>=Math.max(coveringSequence(s.knowledge,['appointments','items',a.id,'actor','x']),coveringSequence(s.knowledge,['appointments','items',a.id,'actor','y']))))unlocatedPeople.push(a.personId);
  // Calendar, sent directions and selected UI context are the ruler's own information.
  out.year=s.year;out.court=s.court;out.selectedArmy=s.knowledge.selection??out.selectedArmy;if(!out.armies.some(a=>a.id===out.selectedArmy))out.selectedArmy=out.armies.find(a=>a.leaderId===out.ruler)?.id||null;out.rng=s.rng;out.nextId=s.nextId;
  out.knowledge={version:1,observed:clone(s.knowledge.observed),reports:reportsView(s),...(unlocatedPeople.length?{unlocatedPeople:[...new Set(unlocatedPeople)]}:{}),...(Object.keys(rememberedLocations).length?{rememberedLocations}:{}),...(s.knowledge.fragments?.length?{partial:partialView(s.knowledge)}:{}),...(s.knowledge.absences?.length?{absences:clone(s.knowledge.absences)}:{}),...(s.knowledge.memories?{memories:memoriesView(s.knowledge.memories)}:{})};
  // Notices are generated exclusively from this projection, never from world truth.
  out.notices=clone(s.notices||[]);out.lastBattle=null;out.lastNpc=[];
  return out;
}
/** Transfer only persisted evidence. Unknown contacts remain partial memories,
 * never synthetic simulation armies or incomplete death/office mutations. */
function memoryFieldEvidence(memory,field){
  return clone(memory.fieldEvidence?.[field]||pick(memory,['year','seq','source','receivedYear']));
}
function incomingMemoryWins(old,incoming,field){
  if(!Object.hasOwn(old.facts,field))return true;
  const before=old.rulerSeqs?.[field],after=incoming.rulerSeqs?.[field];
  if(before!==undefined&&after!==undefined)return after>before;
  // Independent character counters cannot break a legacy same-year tie.
  return memoryFieldEvidence(incoming,field).year>memoryFieldEvidence(old,field).year;
}
function accumulateCourtMemories(previous,personal){
  const records=previous?clone(previous):emptyCharacter();
  for(const group of CHARACTER_GROUPS){
    for(const [id,incoming] of Object.entries(personal[group]||{})){
      const old=records[group][id];if(!old){records[group][id]=clone(incoming);continue;}
      const incomingFields=new Set(Object.keys(incoming.facts).filter(field=>incomingMemoryWins(old,incoming,field)));
      if(['people','enemies'].includes(group)){
        // Absence describes one sighting position. It must not erase a newer
        // position learned elsewhere, or move an old absence to a new place.
        const locationWins=incomingMemoryWins(old,incoming,'x')&&incomingMemoryWins(old,incoming,'y');
        if(locationWins){incomingFields.add('x');incomingFields.add('y');incomingFields.add('present');}
        else{incomingFields.delete('x');incomingFields.delete('y');if(old.facts.x!==incoming.facts.x||old.facts.y!==incoming.facts.y)incomingFields.delete('present');}
      }
      if(!incomingFields.size)continue;
      const allFields=new Set([...Object.keys(old.facts),...Object.keys(incoming.facts)]);
      if([...allFields].every(field=>incomingFields.has(field))){records[group][id]=clone(incoming);continue;}
      const mixed=clone(old);mixed.fieldEvidence=Object.fromEntries(Object.keys(old.facts).map(field=>[field,memoryFieldEvidence(old,field)]));
      for(const field of incomingFields){
        mixed.facts[field]=clone(incoming.facts[field]);mixed.fieldEvidence[field]=memoryFieldEvidence(incoming,field);
        if(incoming.rulerSeqs?.[field]!==undefined)(mixed.rulerSeqs??={})[field]=incoming.rulerSeqs[field];
        else if(mixed.rulerSeqs)delete mixed.rulerSeqs[field];
      }
      mixed.seq=Math.max(old.seq,incoming.seq);
      mixed.year=Math.min(...Object.values(mixed.fieldEvidence).map(e=>e.year));
      mixed.receivedYear=Math.max(...Object.values(mixed.fieldEvidence).map(e=>e.receivedYear));
      records[group][id]=mixed;
    }
    const entries=Object.entries(records[group]);
    if(entries.length>FACT_LIMITS[group]){
      entries.sort((a,b)=>b[1].seq-a[1].seq||a[0].localeCompare(b[0]));
      records[group]=Object.fromEntries(entries.slice(0,FACT_LIMITS[group]));
    }
  }
  return records;
}
export function inheritRulerKnowledge(s,heirId=s.ruler){
  const k=s.knowledge,record=s.characterKnowledge?.records?.[heirId]||emptyCharacter();
  if(!k?.state||heirId!==s.ruler)return false;
  if(k.memories?.heirId===heirId&&k.memories.generation===s.generation)return false;
  const personal=accumulateCourtMemories(k.memories?.records,record),sequence=Math.max(s.characterKnowledge?.sequence||0,k.memories?.sequence||0);
  const stack=stacks.get(s)||[];if(stack.length)settle(s,stack.at(-1));
  const planned=clone(k);
  planned.memories={version:1,heirId,generation:s.generation,year:s.year,sequence,records:personal};
  const pending=planned.reports.filter(r=>!r.received),mapPositions=new Map(planned.state.map.map((t,i)=>[coordinate(t),String(i)]));
  const prepareMerge=(memory,field,path,value,{terminal=false}={})=>{
    const evidence=memoryFieldEvidence(memory,field);let seq=memory.rulerSeqs?.[field];
    if(seq===undefined){
      const known=planned.observed[`${path[0]}:${path[1]}`],year=known?.year??planned.state.year;
      // A legacy witnessed death is terminal evidence, even when an ordinary
      // courier from that same year is still pending. Living same-year ties
      // without a shared causal clock remain unknown instead of guessed.
      if(terminal?evidence.year<year:evidence.year<=year||pending.some(r=>r.patches.some(p=>evidence.year<=(p.observedYear??r.eventYear)&&mapScalarPatches(planned,p).some(p=>pathPrefix(p.path,path)||pathPrefix(path,p.path)))))return null;
      seq=++planned.sequence;
    }
    if(planned.stamps.some(stamp=>stamp.seq>seq&&(pathPrefix(stamp.path,path)||pathPrefix(path,stamp.path))))return null;
    return {memory,field,path,value,seq,evidence};
  };
  const commitMerge=proposal=>{
    if(!proposal)return null;
    const {memory,field,path,value,seq,evidence}=proposal;
    if(!applyAndMark(planned,{path,present:true,value},seq,evidence.year,evidence.source))return null;
    // Anchor the acknowledged copy, retaining its original field evidence.
    // Future accessions can compare this fact with later court observations.
    if(Object.hasOwn(memory.facts,field))(memory.rulerSeqs??={})[field]=seq;
    return {...evidence,seq};
  };
  const merge=(...args)=>commitMerge(prepareMerge(...args));
  const coherentLifecycle=p=>validIllness(p.illness,s.year)&&validPoliticalThreat(p.politicalThreat,s.year,s.mapSize)
    &&(p.politicalThreat?.stage!=='fatal'||p.role==='Deceased'&&p.deathCause==='politics'&&p.diedYear===p.politicalThreat.changedYear)
    &&(p.deathCause!=='politics'||p.politicalThreat?.stage==='fatal')
    &&(p.diedYear===undefined||p.role==='Deceased'&&Number.isInteger(p.diedYear)&&p.diedYear>=1&&p.diedYear<=s.year)
    &&(p.deathCause===undefined||p.role==='Deceased'&&['battle','expedition','wounds','age','illness','politics'].includes(p.deathCause)&&Number.isInteger(p.diedYear))
    &&(p.illness?.stage!=='fatal'||p.role==='Deceased'&&p.deathCause==='illness')
    &&(p.deathCause!=='illness'||p.illness?.stage==='fatal');
  for(const [id,memory] of Object.entries(personal.terrain)){
    const index=mapPositions.get(id);if(index===undefined)continue;
    for(const field of ['terrain','road'])if(Object.hasOwn(memory.facts,field))merge(memory,field,['map',index,field],memory.facts[field]);
  }
  apply(planned,{path:['explored'],present:true,value:Object.keys(personal.terrain).filter(key=>mapPositions.has(key))},planned.sequence);
  for(const [id,memory] of Object.entries(personal.towns))if(planned.state.cities[id])for(const field of ['name',...TOWN_FACTS]){
    if(!Object.hasOwn(memory.facts,field))continue;
    const value=memory.facts[field];
    if(field==='governorId'&&value!==null&&(!planned.state.people[value]||['Deceased','Rebel','Exiled'].includes(planned.state.people[value].role)))continue;
    merge(memory,field,['cities',id,field],value);
  }
  for(const [id,memory] of Object.entries(personal.enemies))if(planned.state.enemies[id]&&memory.facts.present!==false)for(const field of ['name','faction','x','y','hp'])if(Object.hasOwn(memory.facts,field))merge(memory,field,['enemies',id,field],memory.facts[field]);
  for(const [id,memory] of Object.entries(personal.people)){
    const known=planned.state.people[id],facts=memory.facts;
    if(!known||known.role==='Deceased'&&facts.role!=='Deceased')continue;
    // Accession itself establishes the new ruler's living role. Other people's
    // observed lifecycle remains knowledge even after leaving the sighting site.
    const role=id===heirId?null:merge(memory,'role',['people',id,'role'],facts.role,{terminal:facts.role==='Deceased'});
    if(role&&(['Deceased','Rebel','Exiled'].includes(known.role)||facts.exiled===true)){
      const seq=++planned.sequence,stamp=(path,value,present=true)=>applyAndMark(planned,{path,present,...(present?{value}:{})},seq,role.year,role.source);
      const armyIds=new Set(Object.values(planned.state.armies).filter(army=>army.leaderId===id).map(army=>army.id));
      for(const armyId of armyIds)stamp(['armies',armyId],undefined,false);
      for(const city of Object.values(planned.state.cities))if(city.governorId===id)stamp(['cities',city.id,'governorId'],null);
      for(const a of Object.values(planned.state.appointments?.items||{}))if(a.personId===id&&a.status!=='ended'){
        stamp(['appointments','items',a.id,'status'],'ended');
        if(a.expedition){stamp(['appointments','items',a.id,'expedition'],null);if(a.expeditionReturn!==undefined)stamp(['appointments','items',a.id,'expeditionReturn'],undefined,false);}
      }
      if(planned.state.expedition?.party?.includes(id)||planned.state.expedition&&armyIds.has(planned.state.expedition.armyId))stamp(['expedition'],null);
      if(known.role==='Deceased'&&planned.state.heir===id)stamp(['heir'],null);
    }
    if(role&&(known.role!=='Rebel'||facts.exiled===true)){
      const seq=++planned.sequence;
      for(const enemy of Object.values(planned.state.enemies))if(enemy.leaderId===id||enemy.faction===`rebel-${id}`)applyAndMark(planned,{path:['enemies',enemy.id],present:false},seq,role.year,role.source);
    }
    if(known.role!==facts.role&&id!==heirId)continue;
    for(const field of ['name','age','injury','stress','exiled','initiative','attrs','bonds'])if(Object.hasOwn(facts,field))merge(memory,field,['people',id,field],facts[field]);
    // Partial memories admit independently dated lifecycle facts. A complete
    // simulation person has stricter coupled requirements: cause needs a death
    // year, and fatal health needs an illness cause. Plan this group privately,
    // retaining unsupported facts in memory instead of inventing dependencies.
    const lifecycle=[];
    for(const field of ['illness','politicalThreat','diedYear','deathCause']){
      if(!Object.hasOwn(facts,field)||!['illness','politicalThreat'].includes(field)&&known.role!=='Deceased'||['illness','politicalThreat'].includes(field)&&facts[field]?.stage==='fatal'&&known.role!=='Deceased')continue;
      const proposal=prepareMerge(memory,field,['people',id,field],facts[field]);
      if(proposal)lifecycle.push(proposal);
    }
    if(known.role==='Deceased'){
      if(Object.hasOwn(facts,'deathLocation'))merge(memory,'deathLocation',['people',id,'deathLocation'],facts.deathLocation);
      // A sealed fatal episode entails its cause and resolution year, using
      // that episode's existing causal sequence rather than a new observation
      // that could overwrite a later court account. Explicit dated facts keep
      // their own evidence; a refused explicit update is never inferred anew.
      const fatal=lifecycle.find(p=>['illness','politicalThreat'].includes(p.field)&&p.value?.stage==='fatal');
      if(fatal)for(const [field,value] of [['deathCause',fatal.field==='illness'?'illness':'politics'],['diedYear',fatal.value.changedYear]])if(!Object.hasOwn(facts,field)){
        const path=['people',id,field];
        if(!planned.stamps.some(stamp=>stamp.seq>fatal.seq&&(pathPrefix(stamp.path,path)||pathPrefix(path,stamp.path))))lifecycle.push({...fatal,field,path,value});
      }
    }
    let selected=[];
    for(let mask=1;mask<2**lifecycle.length;mask++){
      const subset=lifecycle.filter((_,i)=>mask&(1<<i));if(subset.length<=selected.length)continue;
      const candidate={...known};for(const proposal of subset)candidate[proposal.field]=proposal.value;
      if(coherentLifecycle(candidate))selected=subset;
    }
    for(const proposal of selected)commitMerge(proposal);
  }
  for(const [id,memory] of Object.entries(personal.places||{}))if(planned.state.pois[id])for(const field of PLACE_FACTS.filter(f=>f!=='id'))if(Object.hasOwn(memory.facts,field))merge(memory,field,['pois',id,field],memory.facts[field]);
  for(const [id,memory] of Object.entries(personal.politics))if(planned.state.rivals[id])for(const field of POLITICAL_FACTS.filter(f=>f!=='id'))if(Object.hasOwn(memory.facts,field))merge(memory,field,['rivals',id,field],memory.facts[field]);
  // Lifecycle and dependent known-command cleanup commit together. Nothing is
  // reconstructed from the actual distant person, army, office or settlement.
  ensureKnowledge({...s,knowledge:planned},{validate:true});
  Object.assign(k,planned);return true;
}
function applyAndMark(k,p,seq,year,source,receipt={}){
  if(p.path.length===1&&p.path[0]==='map'&&p.present&&Array.isArray(p.value)){
    let changed=false;for(const patch of mapScalarPatches(k,p))changed=applyAndMark(k,patch,seq,year,source,receipt)||changed;return changed;
  }
  if(p.path[0]!=='explored'&&k.stamps.some(x=>x.seq>seq&&(pathPrefix(x.path,p.path)||pathPrefix(p.path,x.path))))return false;
  if(!apply(k,p,seq,{year,source,...receipt}))return false;mark(k,p,year,source,seq,receipt);return true;
}
function mark(k,p,year,source,seq,receipt={}){
  if(p.path[0]==='appointments'&&p.path[1]==='items'&&p.path.length>=3){const id=`appointments:${p.path[2]}`,old=k.observed[id];if(!old||old.seq<=seq)k.observed[id]={year,source,seq,...receipt};}
  if((COLLECTIONS.has(p.path[0])||p.path[0]==='map')&&p.path.length>1){const id=`${p.path[0]}:${p.path[1]}`,old=k.observed[id];if(!old||old.seq<=seq)k.observed[id]={year,source,seq,...receipt};}
}
export function ordinaryReportDelay(s,location,source){
  // Severe wounds or a lost post disrupt the ordinary courier for one extra year.
  const p=person(s,source),post=location&&s.cities.find(c=>c.x===location.x&&c.y===location.y);
  return p?.injury>=2||post&&post.owner!=='you'&&post.owner!=='neutral'?2:1;
}
function queueReport(s,patches,entries,source,text,location,{urgent=false,force=false}={}){
  const k=s.knowledge;if(!patches.length&&!entries.length&&!force)return;
  if(k.reports.length>=LIMIT){const i=k.reports.findIndex(r=>r.received);if(i>=0)k.reports.splice(i,1);else throw new Error('Too many undelivered reports. Advance the year to receive the dispatches.');}
  const seq=++k.sequence,delay=urgent?0:ordinaryReportDelay(s,location,source);
  k.reports.push({id:`report-${seq}`,seq,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+delay,source,text:String(text||'Routine account of local conditions.').slice(0,1000),patches,entries,received:false});
}
// Paid accounts can repeat a commander's dated observations, not inspect a distant
// destination. Keep only visible town facts: arriving later does not disclose its
// entire capture history. Older saves begin with no additional remembered facts.
function rememberSenderTowns(s){
  const k=s.knowledge;if(!k)return;
  for(const a of s.appointments?.items||[]){
    const army=a.kind==='govern'?personLocation(s,a.personId):s.armies.find(x=>x.id===a.armyId&&x.leaderId===a.personId);
    if(!army||army.hp!==undefined&&army.hp<=0||a.status==='ended'||['Deceased','Rebel','Exiled'].includes(person(s,a.personId)?.role))continue;
    k.senders??={};const towns=k.senders[a.personId]??={};
    for(const city of s.cities){
      if(distance(army,city)>2)continue;
      const facts=Object.fromEntries(TOWN_FACTS.filter(f=>Object.hasOwn(city,f)).map(f=>[f,clone(city[f])])),old=towns[city.id];
      if(!old||old.year!==s.year||!equal(old.facts,facts))towns[city.id]={facts,year:s.year,seq:++k.sequence};
    }
  }
}
const AUTHORITY_FIELDS=['budget','spent','funds'];
const authorityMoney=value=>Number.isInteger(value)&&value>=0&&value<=1000000;
// Older saves contain minimal diffs. Two same-event balance facts uniquely imply
// the third; newly generated balance reports always seal the complete triplet.
function completeAuthorityPatches(patches){
  const out=[...patches],groups=new Map();
  for(const patch of patches)if(patch.path[0]==='appointments'&&patch.path[1]==='items'&&patch.path.length===4&&AUTHORITY_FIELDS.includes(patch.path[3])){
    if(!patch.present||!authorityMoney(patch.value))throw new Error('Invalid reported spending authority.');
    const fields=groups.get(patch.path[2])||{};fields[patch.path[3]]=patch.value;groups.set(patch.path[2],fields);
  }
  for(const [id,fields] of groups){
    const has=field=>Object.hasOwn(fields,field);
    if(has('budget')&&has('spent')&&fields.spent>fields.budget||has('budget')&&has('funds')&&fields.funds>fields.budget||has('spent')&&has('funds')&&fields.spent+fields.funds>1000000)throw new Error('Invalid reported spending authority.');
    if(has('budget')&&has('spent')&&has('funds')){if(fields.budget!==fields.spent+fields.funds)throw new Error('Invalid reported spending authority.');continue;}
    if(Object.keys(fields).length===1){if(has('funds'))throw new Error('A wallet report needs its matching authority or spending fact.');continue;}
    const field=AUTHORITY_FIELDS.find(field=>!has(field)),value=field==='budget'?fields.spent+fields.funds:field==='spent'?fields.budget-fields.funds:fields.budget-fields.spent;
    out.push({path:['appointments','items',id,field],present:true,value});
  }
  return out;
}
function sealAuthorityPatches(state,patches){
  const ids=new Set(patches.filter(p=>p.path[0]==='appointments'&&p.path[1]==='items'&&p.path.length===4&&AUTHORITY_FIELDS.includes(p.path[3])).map(p=>p.path[2]));
  for(const id of ids){const item=state.appointments?.items[id];if(!item)continue;for(const field of AUTHORITY_FIELDS)if(!patches.some(p=>equal(p.path,['appointments','items',id,field])))patches.push({path:['appointments','items',id,field],present:true,value:item[field]});}
}
function normalizeKnownAuthority(k,patches){
  const ids=new Set(patches.filter(p=>p.path[0]==='appointments'&&p.path[1]==='items').map(p=>p.path[2]));
  for(const id of ids){
    const item=k.state.appointments?.items[id];if(!obj(item)||!authorityMoney(item.budget)||!authorityMoney(item.spent))continue;
    // A known cut cannot undo known consumption. Preserve the authority stamp:
    // a later-arriving grant may be older than a more recent spending account.
    item.budget=Math.max(item.budget,item.spent);
    const path=['appointments','items',id],seq=Math.max(...AUTHORITY_FIELDS.map(field=>coveringSequence(k,[...path,field])));
    item.funds=item.budget-item.spent;apply(k,{path:[...path,'funds'],present:true,value:item.funds},seq);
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
    if(['appoint','revise'].includes(old.kind))for(const field of ['priority','risk','cityId',...(old.direction.objective?['objective']:[])])set(['appointments','items',a.id,field],old.direction[field]);
    set(['appointments','items',a.id,'status'],old.kind==='remove'?'holding':old.kind==='recall'?'recalling':'active');
    if(old.kind==='recall')set(['appointments','items',a.id,'recallTarget'],old.recallTarget);
  }
  const authority=order.budgetAtDispatch??earlier.at(-1).direction.budget;
  set(['appointments','items',a.id,'budget'],Math.max(a.spent,authority));
  normalizeKnownAuthority(k,[{path:['appointments','items',a.id,'budget']}]);
}
export function recordObservationEvidence(s,patches){
  const token=stacks.get(s)?.at(-1);if(!token||!Array.isArray(patches))return false;
  if((token.evidence?.length||0)+patches.length>2000)throw new Error('Too much observation evidence.');
  token.evidence=[...(token.evidence||[]),...clone(patches)];return true;
}
function settle(s,t,text){
  rememberSenderTowns(s);
  const after=world(s),patches=diff(t.before,after).filter(p=>!['log','notices','year','court','selectedArmy','lastBattle','lastNpc'].includes(p.path[0]));
  sealAuthorityPatches(after,patches);
  patches.push(...(t.evidence||[]));t.evidence=[];
  const entries=newLog(t.before.log,after.log),k=s.knowledge;
  for(const p of patches)if(p.path.length===1&&p.path[0]==='gold')p.delta=after.gold-t.before.gold;
  if(!patches.length&&!entries.length){t.before=after;return;}
  if(t.remote){if(t.report)queueReport(s,patches.filter(p=>!['lastBattle','lastNpc'].includes(p.path[0])),entries,t.source,text||entries[0]?.text,t.location);}
  else {
    const seq=++k.sequence;
    for(const p of patches)applyAndMark(k,p,seq,s.year,t.source);
    for(const p of patches)if(p.path.length===3&&p.path[0]==='appointments'&&p.path[1]==='orders'&&p.present&&p.value.status==='pending'&&!t.before.appointments?.orders[p.path[2]])reconcileSentDirection(k,p.value,seq);
    normalizeKnownAuthority(k,patches);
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
  for(const group of ['people','armies','cities','enemies','pois']){
    const actual=Object.fromEntries(s[group].map(x=>[x.id,x]));
    for(const id of new Set([...Object.keys(k.state[group]),...Object.keys(actual)])){
      const item=actual[id],known=k.state[group][id];
      const location=group==='people'?personLocation(s,id):item;
      if(!locallyKnown(s,location)){
        if(['armies','enemies'].includes(group)&&locallyKnown(s,known)){
          // Empty ground refutes only this dated position. Keep the complete
          // last-known contact privately for later scalar reports and existing
          // appointment dependencies; the received view hides its refuted
          // position. Never stamp global deletion or copy unseen coordinates.
          k.absences=(k.absences||[]).filter(a=>a.group!==group||a.id!==id||a.x!==known.x||a.y!==known.y);
          k.absences.push({group,id,x:known.x,y:known.y,seq,year:s.year,source:'Eyewitness'});
          if(k.absences.length>2000){
            k.absences.sort((a,b)=>(a.year<s.year-2?0:1)-(b.year<s.year-2?0:1)||a.seq-b.seq);
            k.absences.splice(0,k.absences.length-2000);
          }
        }
        continue;
      }
      const p={path:[group,id],present:Boolean(item),...(item?{value:item}:{})};apply(k,p,seq);mark(k,p,s.year,'Eyewitness',seq);
      if(group==='people'&&item){
        // An observed change of allegiance/death ends this person's compatible
        // commands/offices. Remove that stale identity, without copying distant
        // replacement commanders or town ownership from the world.
        const witness=patch=>{apply(k,patch,seq);mark(k,patch,s.year,'Eyewitness',seq);};
        if(['Deceased','Rebel','Exiled'].includes(item.role)||item.exiled){
          for(const army of Object.values(k.state.armies))if(army.leaderId===id)witness({path:['armies',army.id],present:false});
          for(const city of Object.values(k.state.cities))if(city.governorId===id)witness({path:['cities',city.id,'governorId'],present:true,value:null});
        }
        if(item.role!=='Rebel'||item.exiled)for(const enemy of Object.values(k.state.enemies))if(enemy.leaderId===id||enemy.faction===`rebel-${id}`)witness({path:['enemies',enemy.id],present:false});
      }
    }
  }
  const localTiles=s.map.map((tile,index)=>({tile,index})).filter(({tile})=>locallyKnown(s,tile));
  for(const {tile,index} of localTiles)for(const field of ['terrain','road']){const patch={path:['map',String(index),field],present:true,value:tile[field]};apply(k,patch,seq);mark(k,patch,s.year,'Eyewitness',seq);}
  if(localTiles.length){const keys=localTiles.map(({tile})=>coordinate(tile));s.explored=[...new Set([...s.explored,...keys])];apply(k,{path:['explored'],present:true,value:keys},seq);}
  for(const a of s.appointments?.items||[]){
    if(!['govern','explore','campaign'].includes(a.kind))continue;
    const known=k.state.appointments?.items?.[a.id];
    if(locallyKnown(s,personLocation(s,a.personId))){
      const patch={path:['appointments','items',a.id],present:true,value:clone(a)};
      apply(k,patch,seq);k.observed[`appointments:${a.id}`]={year:s.year,source:'Eyewitness',seq};
    }else if(a.kind==='govern'&&known?.kind==='govern'&&locallyKnown(s,known.actor)){
      k.absences=(k.absences||[]).filter(old=>old.group!=='governors'||old.id!==a.id||old.x!==known.actor.x||old.y!==known.actor.y);
      k.absences.push({group:'governors',id:a.id,x:known.actor.x,y:known.actor.y,seq,year:s.year,source:'Eyewitness'});
      if(k.absences.length>2000)k.absences.splice(0,k.absences.length-2000);
    }
  }
  learnCourtDeaths(s);
}
export function deliverReports(s){
  if(!s.knowledge)return;
  for(const r of s.knowledge.reports.filter(r=>!r.received&&r.arrivalYear<=s.year).sort((a,b)=>a.seq-b.seq)){
    // Related identity, command and force changes are one causal transaction.
    // A capacity/error boundary cannot leave half a report in the saved cache.
    const planned=clone(s.knowledge);
    const patches=completeAuthorityPatches(r.patches);
    for(const p of patches)applyAndMark(planned,p,p.observedSeq??r.seq,p.observedYear??r.eventYear,r.source,{dispatchYear:r.dispatchYear,receivedYear:r.arrivalYear,reportId:r.id});
    normalizeKnownAuthority(planned,patches);
    appendLog(planned,r.entries.map(e=>({...e,arrivalYear:r.arrivalYear,source:r.source,text:`[Report arrived Year ${r.arrivalYear}; event Year ${r.eventYear}] ${e.text}`})));
    appendLog(planned,[{year:s.year,type:'report',text:`Report from ${planned.state.people[r.source]?.name||r.source}: event Year ${r.eventYear}, dispatched Year ${r.dispatchYear}, arrived Year ${r.arrivalYear}. ${r.text}`}]);
    planned.reports.find(report=>report.id===r.id).received=true;
    Object.assign(s.knowledge,planned);
    s.explored=[...new Set([...s.explored,...planned.state.explored])];
  }
  witnessKnowledge(s);
}
export function reportsView(s){if(s.knowledge&&!s.knowledge.state)return clone(s.knowledge.reports||[]);return (s.knowledge?.reports||[]).filter(r=>r.received).map(({id,eventYear,dispatchYear,arrivalYear,source,text})=>({id,eventYear,dispatchYear,arrivalYear,source,text})).reverse();}
export function knowledgeLabel(s,group,id){
  const o=s.knowledge?.observed?.[`${group}:${id}`];
  const source=s.knowledge?.state?s.knowledge.state.people[o?.source]?.name||o?.source:person(s,o?.source)?.name||o?.source;
  return o?`${o.source==='Eyewitness'?'Observed':'Last reported'} Year ${o.year} · ${o.source==='Eyewitness'?'eyewitness':source}${o.receivedYear?` · received Year ${o.receivedYear}`:''} · ${o.year<s.year?'may have changed':'dated account'}`:'';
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
function explorationAccountPatches(s,id){
  const record=s.characterKnowledge?.records?.[id],patches=[];if(!record)return patches;
  const indices=new Map(s.map.map((t,i)=>[coordinate(t),String(i)]));
  const evidence=(memory,field)=>memory.rulerSeqs?.[field]===undefined?null:({observedSeq:memory.rulerSeqs[field],observedYear:memory.fieldEvidence?.[field]?.year??memory.year});
  for(const [key,memory] of Object.entries(record.terrain)){
    const index=indices.get(key);if(index===undefined)continue;
    for(const field of ['terrain','road']){const dated=evidence(memory,field);if(dated)patches.push({path:['map',index,field],present:true,value:clone(memory.facts[field]),...dated});}
  }
  for(const [identity,memory] of Object.entries(record.places||{})){
    const times=Object.keys(memory.facts).map(field=>evidence(memory,field)).filter(Boolean);
    if(!times.length)continue;
    if(times.length===Object.keys(memory.facts).length)patches.push({path:['pois',identity],present:true,value:clone(memory.facts),observedSeq:Math.min(...times.map(t=>t.observedSeq)),observedYear:Math.min(...times.map(t=>t.observedYear))});
    for(const [field,value] of Object.entries(memory.facts)){const dated=evidence(memory,field);if(dated)patches.push({path:['pois',identity,field],present:true,value:clone(value),...dated});}
  }
  patches.push({path:['explored'],present:true,value:Object.keys(record.terrain)});return patches;
}
export function processAccounts(s){
  if(!s.knowledge)return;
  rememberSenderTowns(s);
  for(const r of s.knowledge.requests){
    const a=s.appointments?.items.find(a=>a.id===r.appointmentId);if(!a)continue;
    const army=s.armies.find(x=>x.id===a.armyId),p=person(s,a.personId),city=s.cities.find(x=>x.id===a.cityId),patches=[];
    if(!p||['Deceased','Rebel','Exiled'].includes(p.role)||p.exiled)continue;
    const directions=s.characterKnowledge?.records?.[a.personId]?.directions||{};
    for(const order of s.appointments.orders)if(order.appointmentId===a.id&&order.status==='delivered'&&Object.hasOwn(directions,order.id)&&s.knowledge.state.appointments?.orders[order.id])for(const field of ['status','receivedYear','reserved'])if(Object.hasOwn(order,field))patches.push({path:['appointments','orders',order.id,field],present:true,value:clone(order[field])});
    patches.push({path:['people',a.personId],present:Boolean(p),...(p?{value:clone(p)}:{})});
    // The commander can report their own command's current condition. Select its
    // fields explicitly so unrelated nested world/history data cannot hitch a ride.
    if(army){for(const field of ARMY_FACTS)if(Object.hasOwn(army,field))patches.push({path:['armies',a.armyId,field],present:true,value:clone(field==='troops'?Object.fromEntries(['spear','bow','horse'].map(t=>[t,army.troops[t]])):army[field])});}
    else if(a.kind!=='govern')patches.push({path:['armies',a.armyId],present:false});
    const memory=s.knowledge.senders?.[a.personId]?.[a.cityId];
    if(memory)for(const [field,value] of Object.entries(memory.facts))patches.push({path:['cities',a.cityId,field],present:true,value:clone(value),observedSeq:memory.seq,observedYear:memory.year});
    if(['explore','campaign'].includes(a.kind))patches.push(...explorationAccountPatches(s,a.personId));
    patches.push({path:['appointments','items',a.id],present:true,value:clone(a)});
    queueReport(s,patches,[],a.personId,`${p?.name||'The post'} reports ${a.kind==='govern'?`${a.actor.ap} personal actions at ${a.actor.x+1}, ${a.actor.y+1}`:army?`${army.hp} strength at ${army.x+1}, ${army.y+1}`:'no surviving command'}. ${a.history.at(-1)?.reason||'Awaiting orders.'}`,a.kind==='govern'?a.actor:army||city,{urgent:r.urgent,force:true});
  }
  s.knowledge.requests=[];deliverReports(s);
}
function safeJSON(x,depth=0){
  if(depth>35)return false;
  if(x===null||typeof x==='boolean'||typeof x==='string'&&x.length<=20000||typeof x==='number'&&Number.isFinite(x))return true;
  if(Array.isArray(x))return x.length<=5000&&x.every(y=>safeJSON(y,depth+1));
  return obj(x)&&Object.keys(x).length<=5000&&Object.entries(x).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k)&&safeJSON(v,depth+1));
}
const containsPrivateActionTime=x=>x!==null&&typeof x==='object'&&(Object.hasOwn(x,'actionTime')||Object.hasOwn(x,'mentoringNotices')||Object.values(x).some(containsPrivateActionTime));
export function ensureKnowledge(s,{validate=false}={}){
  if(s.knowledge===undefined)return;
  if(obj(s.knowledge?.memories?.records)&&s.knowledge.memories.records.places===undefined)s.knowledge.memories.records.places={};
  const k=s.knowledge,fail=()=>{throw new Error('Saved reports or ruler knowledge are invalid.');};
  if(!obj(k)||k.version!==1||!Number.isSafeInteger(k.sequence)||k.sequence<0||!obj(k.state)||!Array.isArray(k.reports)||k.reports.length>LIMIT||!Array.isArray(k.stamps)||k.stamps.length>20000||!Array.isArray(k.requests)||k.requests.length>100||!obj(k.observed)||!safeJSON(k))fail();
  if(!validate)return;
  if(containsPrivateActionTime(k)||k.state.knowledge||Object.hasOwn(k.state,'grief')||!obj(k.state.people)||!k.state.people[s.ruler]||!Array.isArray(k.state.log)||!Number.isFinite(k.state.gold)||k.state.gold<0)fail();
  for(const group of COLLECTIONS)if(!obj(k.state[group]))fail();
  if(k.memories!==undefined){
    const m=k.memories;
    if(!obj(m)||Object.keys(m).some(key=>!['version','heirId','generation','year','sequence','records'].includes(key))||m.version!==1||!person(s,m.heirId)||!Number.isInteger(m.generation)||m.generation<1||m.generation>s.generation||!Number.isInteger(m.year)||m.year<1||m.year>s.year||!Number.isSafeInteger(m.sequence)||m.sequence<0||s.characterKnowledge&&m.sequence>s.characterKnowledge.sequence||!obj(m.records)||Object.keys(m.records).length!==CHARACTER_GROUPS.length||Object.keys(m.records).some(group=>!CHARACTER_GROUPS.includes(group)))fail();
    for(const group of CHARACTER_GROUPS){
      if(!obj(m.records[group])||Object.keys(m.records[group]).length>FACT_LIMITS[group])fail();
      for(const [id,memory] of Object.entries(m.records[group])){validateCharacterFact(s,group,id,memory,m.year,{sequenceCeiling:m.sequence,rulerCeiling:k.sequence});if(memory.receivedYear>m.year)fail();}
    }
  }
  const path=p=>Array.isArray(p)&&p.length>0&&p.length<30&&p.every(x=>typeof x==='string'&&x.length>0&&x.length<300&&!['__proto__','prototype','constructor','knowledge'].includes(x))&&!OMIT.has(p[0])&&Object.hasOwn(k.state,p[0]);
  const date=n=>Number.isInteger(n)&&n>=1&&n<=s.year;
  if(k.fragments!==undefined){
    if(!Array.isArray(k.fragments)||k.fragments.length>2000)fail();
    const paths=new Set();
    for(const fragment of k.fragments){
      if(!obj(fragment)||Object.keys(fragment).some(field=>!['path','present','value','seq','year','source','dispatchYear','receivedYear','reportId'].includes(field))||!path(fragment.path)||!entityPath(fragment.path)||fragment.path.length<=entityPath(fragment.path).length||typeof fragment.present!=='boolean'||fragment.present&&!Object.hasOwn(fragment,'value')||!Number.isSafeInteger(fragment.seq)||fragment.seq<0||fragment.seq>k.sequence||!date(fragment.year)||typeof fragment.source!=='string'||!fragment.source.length||fragment.source.length>1000||paths.has(key(fragment.path)))fail();
      if((fragment.dispatchYear!==undefined||fragment.receivedYear!==undefined)&&(!date(fragment.dispatchYear)||!date(fragment.receivedYear)||fragment.dispatchYear<fragment.year||fragment.receivedYear<fragment.dispatchYear)||fragment.reportId!==undefined&&(typeof fragment.reportId!=='string'||!fragment.reportId.length||fragment.reportId.length>100))fail();
      validateReportValue(s,fragment,fragment.year);paths.add(key(fragment.path));
    }
  }
  if(k.absences!==undefined){
    if(!Array.isArray(k.absences)||k.absences.length>2000)fail();
    const places=new Set();
    for(const absence of k.absences){
      if(!obj(absence)||Object.keys(absence).some(field=>!['group','id','x','y','seq','year','source'].includes(field))||!['armies','enemies','governors'].includes(absence.group)||typeof absence.id!=='string'||!absence.id.length||absence.id.length>300||!Number.isInteger(absence.x)||!Number.isInteger(absence.y)||absence.x<0||absence.y<0||absence.x>=s.mapSize||absence.y>=s.mapSize||!Number.isSafeInteger(absence.seq)||absence.seq<0||absence.seq>k.sequence||!date(absence.year)||absence.source!=='Eyewitness')fail();
      const place=key([absence.group,absence.id,String(absence.x),String(absence.y)]);if(places.has(place))fail();places.add(place);
    }
  }
  const ids=new Set();
  for(const r of k.reports){
    if(!obj(r)||typeof r.id!=='string'||ids.has(r.id)||!Number.isSafeInteger(r.seq)||r.seq<1||r.seq>k.sequence||!date(r.eventYear)||!date(r.dispatchYear)||r.eventYear>r.dispatchYear||!Number.isInteger(r.arrivalYear)||r.arrivalYear<r.dispatchYear||r.arrivalYear>r.dispatchYear+2||typeof r.source!=='string'||typeof r.text!=='string'||r.text.length>1000||typeof r.received!=='boolean'||r.received&&r.arrivalYear>s.year||!Array.isArray(r.patches)||r.patches.length>2000||!Array.isArray(r.entries)||r.entries.some(e=>!obj(e)||typeof e.text!=='string'||!date(e.year)))fail();
    for(const p of r.patches)if(!obj(p)||!path(p.path)||typeof p.present!=='boolean'||p.present&&!Object.hasOwn(p,'value')||p.delta!==undefined&&(!Number.isFinite(p.delta)||p.path.length!==1||p.path[0]!=='gold'||Math.abs(p.delta)>1000000000)||(p.observedSeq!==undefined||p.observedYear!==undefined)&&(!Number.isSafeInteger(p.observedSeq)||p.observedSeq<0||p.observedSeq>r.seq||!date(p.observedYear)||p.observedYear>r.eventYear||!(p.path.length===3&&p.path[0]==='cities'&&TOWN_FACTS.includes(p.path[2])||p.path.length===3&&p.path[0]==='map'&&['terrain','road'].includes(p.path[2])||p.path[0]==='pois'&&(p.path.length===2||p.path.length===3&&PLACE_FACTS.includes(p.path[2])))))fail();for(const p of r.patches)if(p.path[0]==='map'){
      const map=k.state.map;if(!Array.isArray(map))fail();
      if(p.path.length===1){
        const coordinates=new Set(map.map(coordinate)),seen=new Set();
        if(!p.present||!Array.isArray(p.value)||p.value.length!==map.length)fail();
        for(const t of p.value){if(!obj(t)||!Number.isInteger(t.x)||!Number.isInteger(t.y)||!coordinates.has(coordinate(t))||seen.has(coordinate(t))||!['plain','forest','mountain','water'].includes(t.terrain)||t.road!==undefined&&typeof t.road!=='boolean')fail();seen.add(coordinate(t));}
      }else if(p.path.length!==3||!p.present||!/^(0|[1-9][0-9]*)$/.test(p.path[1])||!map[Number(p.path[1])]||!['terrain','road'].includes(p.path[2])||(p.path[2]==='terrain'?!['plain','forest','mountain','water'].includes(p.value):typeof p.value!=='boolean'))fail();
    }
    ids.add(r.id);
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
  for(const x of Object.values(k.observed))if(!obj(x)||!date(x.year)||typeof x.source!=='string'||!Number.isSafeInteger(x.seq)||x.seq<0||x.seq>k.sequence||(x.dispatchYear!==undefined||x.receivedYear!==undefined)&&(!date(x.dispatchYear)||!date(x.receivedYear)||x.dispatchYear<x.year||x.receivedYear<x.dispatchYear)||x.reportId!==undefined&&(typeof x.reportId!=='string'||!x.reportId.length||x.reportId.length>100))fail();
  for(const r of k.requests)if(!obj(r)||!s.appointments?.items.some(a=>a.id===r.appointmentId)||!date(r.eventYear)||!person(s,r.source)||typeof r.urgent!=='boolean')fail();
}

export function validateKnowledgeState(s,validate){
  if(!s.knowledge)return;
  const check=state=>{
    const cached=unpack(state);cached.year=s.year;cached.rng=s.rng;cached.nextId=s.nextId;
    for(const a of [...cached.armies,...cached.enemies])if(!a||!Number.isFinite(a.hp)||a.hp<0||a.hp>100||!Number.isFinite(a.ap)||a.ap<0||a.ap>s.settings.actions)throw new Error('Saved reported army condition is invalid.');
    validate(cached);
  };
  check(s.knowledge.state);
  // Validate immutable values even when a newer stamp suppresses them. Then
  // replay pending transactions exactly as delivery would, on a private copy.
  // This preserves legitimate stale reports about subsequently removed armies,
  // while rejecting payloads that could poison the persisted projection.
  const planned=clone(s.knowledge);
  for(const report of [...s.knowledge.reports].sort((a,b)=>a.arrivalYear-b.arrivalYear||a.seq-b.seq)){
    try{
      const patches=completeAuthorityPatches(report.patches);
      for(const p of patches)validateReportValue(s,p,p.observedYear??report.eventYear);
      if(report.received)continue;
      for(const p of patches)applyAndMark(planned,p,p.observedSeq??report.seq,p.observedYear??report.eventYear,report.source,{dispatchYear:report.dispatchYear,receivedYear:report.arrivalYear,reportId:report.id});
      normalizeKnownAuthority(planned,patches);
      check(planned.state);
    }catch{throw new Error('Saved report payload would produce invalid ruler knowledge.');}
  }
}

// Reports use the same shapes as the persisted campaign, including nullable
// optional fields. Looking up a missing entity's shape in its collection is
// schema inspection only: no live value is copied into ruler knowledge.
function validateReportValue(s,p,ceiling=s.year){
  const required={people:['id','name','age','role','trait','attrs','resentment','stress','injury','grievances','quirks','deeds','bonds'],armies:['id','leaderId','x','y','hp','ap','troops'],enemies:['id','x','y','hp','ap','troops'],cities:['id','x','y','name','owner','guard','history'],rivals:['id','name','ruler','heir','relation','truceUntil'],pois:['id','x','y'],quests:['id','title','description','reward'],heirlooms:['id','name','history','bonus']};
  const rootRequired=['version','year','generation','gold','court','ruler','nextId','lastBirth','rng','settings','mapSize','map','explored',...COLLECTIONS,'log','campaign','traditions','memorials','milestones','yearReport'];
  const structures={campaign:['won','ended','continued'],settings:['scenario','difficulty','ambition','actions','lifespan','fog','mapSize','mortality'],traditions:['valor','care','craft']};
  const nullable=path=>path[0]==='appointments'&&path[1]==='items'&&path.length===4&&path[3]==='armyId'&&s.appointments?.items.find(a=>a.id===path[2])?.kind==='govern'||path[0]==='appointments'&&path[1]==='items'&&path.length===4&&path[3]==='expedition'||path.length===1&&['heir','event','expedition','selectedArmy','lastBattle'].includes(path[0])||path[0]==='people'&&path.length===3&&['parent','spouse','promise','warningYear'].includes(path[2])||path[0]==='cities'&&path.length===3&&path[2]==='governorId'||path[0]==='realm'&&['edict','activeEdict','project'].includes(path.at(-1))||path[0]==='stories'&&path.at(-1)==='active';
  const requiredAt=path=>{
    if(path[0]==='appointments'&&path[1]==='items'){
      if(path.length===3)return ['id','armyId','personId','kind','createdYear','history','priority','risk','budget','cityId','funds','spent','status','updatedYear','known','towns'];
      if(path.length===4)return {actor:['x','y','ap','year'],objective:['x','y','radius'],expedition:['poiId','armyId','party','depth','loot','risk','findings']}[path[3]]||[];
    }
    return path.length===0?rootRequired:path.length===1?structures[path[0]]||[]:path.length===2&&COLLECTIONS.has(path[0])?required[path[0]]||[]:path.length===3&&path[0]==='people'&&path[2]==='attrs'?['leadership','martial','stewardship','diplomacy']:path.length===3&&['armies','enemies'].includes(path[0])&&path[2]==='troops'?['spear','bow','horse']:path.length===3&&path[0]==='rivals'&&['ruler','heir'].includes(path[2])?['name','age']:[];
  };
  const fail=()=>{throw new Error('Invalid report value.');};
  if(p.path[0]==='appointments'&&p.path[1]==='items'&&(['expedition','objective'].includes(p.path[3])&&p.path.length>5||['surveyed','completedYear','expeditionReturn','known','towns','history'].includes(p.path[3])&&p.path.length>4))fail();
  if(p.path[0]==='people'&&['illness','politicalThreat','initiative'].includes(p.path[2])&&p.path.length!==3)fail();
  if(['log','notices','grief','year','court','selectedArmy','lastBattle','lastNpc'].includes(p.path[0]))fail();
  let template=s.knowledge.state;
  for(let i=0;i<p.path.length;i++){
    if(template===null||typeof template!=='object'){if(template!==undefined&&!(template===null&&p.path[0]==='appointments'&&p.path[1]==='items'&&p.path[3]==='expedition'&&i>=4))fail();break;}
    // Ordinary array changes are sealed whole-array snapshots, never arbitrary
    // indexed writes. Only terrain has the explicitly supported scalar form.
    if(Array.isArray(template)&&p.path[0]!=='map')fail();
    const part=p.path[i];
    template=Object.hasOwn(template,part)?template[part]:i===1&&COLLECTIONS.has(p.path[0])?Object.values(template)[0]??s[p.path[0]][0]:undefined;
  }
  const shape=(value,model,path)=>{
    if(value===null&&nullable(path))return;
    if(value===null&&(requiredAt(path.slice(0,-1)).includes(path.at(-1))||model!==undefined&&model!==null))fail();
    if(model!==undefined&&model!==null){
      if(Array.isArray(model)!==Array.isArray(value)||typeof value!==typeof model)fail();
    }
    if(path[0]==='people'&&path.length===3&&['illness','politicalThreat','initiative'].includes(path[2])){if(value===undefined||(path[2]==='initiative'?!validActivity(s,value,ceiling,path[1]):path[2]==='illness'?!validIllness(value,ceiling):!validPoliticalThreat(value,ceiling,s.mapSize)||!person(s,value?.sourceId)||value?.sourceId===path[1]))fail();return;}
    const group=path[0],field=path[2],last=path.at(-1),number=(min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
    if(group==='appointments'&&path[1]==='orders'&&path.length===4){
      if(path[3]==='status'&&!['pending','delivered','cancelled'].includes(value)||path[3]==='reserved'&&!authorityMoney(value)||path[3]==='receivedYear'&&(!Number.isInteger(value)||!number(1,s.year)))fail();
    }
    if(group==='appointments'&&path[1]==='items'){
      if(path.length===4&&path[3]==='kind'&&!['defend','govern','explore','campaign'].includes(value))fail();
      if(path.length===4&&path[3]==='priority'&&!['town','people','survey','discoveries','advance','preserve'].includes(value))fail();
      if(path.length===4&&path[3]==='risk'&&!['cautious','balanced','bold'].includes(value))fail();
      if(path.length===4&&path[3]==='cityId'&&!s.cities.some(c=>c.id===value))fail();
      if(path.length===4&&AUTHORITY_FIELDS.includes(path[3])&&!authorityMoney(value))fail();
      if(path.length===3&&obj(value)&&(!AUTHORITY_FIELDS.every(field=>authorityMoney(value[field]))||value.budget!==value.spent+value.funds||value.kind==='govern'&&!obj(value.actor)||value.kind==='explore'&&(!obj(value.objective)||!Array.isArray(value.surveyed)||!Object.hasOwn(value,'expedition'))))fail();
      if(path.length===5&&path[3]==='objective'&&(!['x','y','radius'].includes(last)||!Number.isInteger(value)||last==='radius'&&value!==2||last!=='radius'&&!number(0,s.mapSize-1)))fail();
      if(path.length===4&&path[3]==='objective'&&(!obj(value)||Object.keys(value).some(k=>!['x','y','radius'].includes(k))))fail();
      if(path.length===4&&path[3]==='completedYear'&&(!Number.isInteger(value)||!number(1,s.year)))fail();
      if(path.length===4&&path[3]==='expeditionReturn'&&value!==true)fail();
      if(path.length===4&&path[3]==='surveyed'&&(!Array.isArray(value)||value.length>25||new Set(value).size!==value.length||!value.every(key=>typeof key==='string'&&s.map.some(t=>coordinate(t)===key))))fail();
      if(path.length===4&&path[3]==='expedition'&&value!==null&&(!obj(value)||Object.keys(value).some(k=>!['poiId','armyId','party','depth','loot','risk','findings'].includes(k))))fail();
      if(path.length===5&&path[3]==='expedition'){
        if(!['poiId','armyId','party','depth','loot','risk','findings'].includes(last))fail();
        if(['depth','loot','risk'].includes(last)&&(!Number.isFinite(value)||value<0||value>(last==='depth'?4:last==='risk'?100:1000000)||['depth','loot'].includes(last)&&!Number.isInteger(value)))fail();
        if(last==='party'&&(!Array.isArray(value)||value.length!==1||!value.every(id=>person(s,id))||s.appointments?.items.find(a=>a.id===path[2])&&value[0]!==s.appointments.items.find(a=>a.id===path[2]).personId))fail();
        if(last==='findings'&&(!Array.isArray(value)||value.length>100||value.some(t=>typeof t!=='string'||t.length>1000)))fail();
        if(last==='poiId'&&!s.pois.some(p=>p.id===value&&p.type==='ruin')||last==='armyId'&&(typeof value!=='string'||!value.length||s.appointments?.items.find(a=>a.id===path[2])&&value!==s.appointments.items.find(a=>a.id===path[2]).armyId))fail();
      }
    }
    if(group==='appointments'&&path[1]==='items'&&path[3]==='actor'){
      if(path.length===4&&(!obj(value)||Object.keys(value).some(k=>!['x','y','ap','year','restedYear'].includes(k))))fail();
      if(path.length===5&&(!['x','y','ap','year','restedYear'].includes(last)||!Number.isInteger(value)||!number(['year','restedYear'].includes(last)?1:0,['x','y'].includes(last)?s.mapSize-1:last==='ap'?s.settings.actions:s.year)))fail();
    }
    if(path.length===1&&group==='gold'&&!number(0,1000000000))fail();
    if(path.length===3&&group==='people'&&(['age','resentment','stress','injury'].includes(field)&&!number(0,field==='age'?10000:100)||field==='diedYear'&&(!Number.isInteger(value)||value<1||value>s.year)))fail();
    if(path.length===3&&group==='people'&&field==='warningYear'&&(!Number.isInteger(value)||!number(1,s.year)))fail();
    if(path.length===4&&group==='people'&&field==='attrs'&&(!['leadership','martial','stewardship','diplomacy'].includes(last)||!number(0,100)))fail();
    if(path.length===4&&group==='people'&&field==='bonds'&&!number(-100,100))fail();
    if(['armies','enemies'].includes(group)){
      if(path.length===3&&(['x','y'].includes(field)&&(!Number.isInteger(value)||!number(0,s.mapSize-1))||field==='hp'&&!number(0,100)||field==='ap'&&!number(0,s.settings.actions)))fail();
      if(path.length===4&&field==='troops'&&!number(0,1000000))fail();
    }
    if(group==='pois'&&path.length===3&&(['x','y'].includes(field)&&(!Number.isInteger(value)||!number(0,s.mapSize-1))||field==='done'&&typeof value!=='boolean'||field==='type'&&!['shrine','watchtower','ruin','caravan'].includes(value)||field==='name'&&(typeof value!=='string'||!value.length||value.length>300)))fail();
    if(path.length===3&&group==='cities'&&(field==='guard'&&!number(0,1000000)||field==='specialty'&&!['balanced','fortress','trade','training'].includes(value)||field==='owner'&&!['you','neutral','bandits',...s.rivals.map(r=>r.id),...s.people.map(p=>`rebel-${p.id}`)].includes(value)))fail();
    if(path.length===3&&group==='rivals'&&['allied','alliance'].includes(last)&&typeof value!=='boolean')fail();
    if(path.length===3&&group==='rivals'&&(last==='relation'&&!number(-100,100)||['truceUntil','tradeUntil','allianceUntil'].includes(last)&&(!Number.isInteger(value)||!number(0,10020))))fail();
    if(obj(value)){
      if(group==='people'&&path.length===2&&(value.politicalThreat?.stage==='fatal'&&(value.role!=='Deceased'||value.deathCause!=='politics'||value.diedYear!==value.politicalThreat.changedYear)||value.deathCause==='politics'&&value.politicalThreat?.stage!=='fatal'))fail();
      if(group==='people'&&path.length===2&&(value.illness?.stage==='fatal'&&(value.role!=='Deceased'||value.deathCause!=='illness')||value.deathCause==='illness'&&value.illness?.stage!=='fatal'))fail();
      if(requiredAt(path).some(field=>!Object.hasOwn(value,field)))fail();
      for(const [field,child] of Object.entries(value))shape(child,model?.[field],[...path,field]);
    }else if(Array.isArray(value)){
      const historyEntry=item=>typeof item==='string'||obj(item)&&['text','name','reason'].some(key=>typeof item[key]==='string');
      if(path.length===3&&group==='people'&&['deeds','grievances'].includes(field)&&!value.every(historyEntry)||path.length===3&&['cities','heirlooms'].includes(group)&&field==='history'&&!value.every(historyEntry))fail();
      if(path.length===3&&group==='people'&&field==='quirks'&&!value.every(item=>typeof item==='string'||obj(item)&&typeof item.name==='string'))fail();
      if(path.length===1&&group==='memorials'&&!value.every(item=>typeof item==='string'||obj(item)))fail();
      if(path.length===1&&group==='explored'&&!value.every(item=>typeof item==='string'&&s.map.some(tile=>coordinate(tile)===item)))fail();
    }
  };
  if(!p.present){if(requiredAt(p.path.slice(0,-1)).includes(p.path.at(-1)))fail();return;}
  shape(p.value,template,p.path);
  if(COLLECTIONS.has(p.path[0])&&(p.path.length===2&&p.value?.id!==p.path[1]||p.path.length===3&&p.path[2]==='id'&&p.value!==p.path[1]))fail();
}
