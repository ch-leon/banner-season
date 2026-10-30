import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as K from '../dist/knowledge.mjs';

const copy=structuredClone;
const town=(s,id='mossfield')=>s.cities.find(c=>c.id===id);
const rival=s=>s.rivals.find(r=>r.id==='cedar');
const view=(s,id='ren')=>K.characterKnowledgeView(s,id);
function fixture(){
  const s=E.fresh({fog:true,seed:614923});s.enemies=[];
  E.person(s,'ren').role='Governor';town(s).governorId='ren';
  delete s.characterKnowledge;K.initializeCharacterKnowledge(s,{newCampaign:true});
  return s;
}
function moveGovernor(s,cityId){town(s).governorId=null;town(s,cityId).governorId='ren';}
function acknowledgePolitics(s,truce){
  if(s.knowledge)E.observe(s,()=>{rival(s).truceUntil=truce;},{remote:false});
  else{rival(s).truceUntil=truce;K.observeCharacterKnowledge(s,s.ruler,{politics:true});}
}
function direction(s,id='received-direction',intelligence=undefined){
  return {id,appointmentId:'recorded-task',kind:'revise',source:s.ruler,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year,status:'delivered',direction:{priority:'town',risk:'balanced',budget:30,cityId:'mossfield'},...(intelligence?{intelligence}:{})};
}

test('a character without an appointment remembers only local physical changes in paired worlds',()=>{
  const s=fixture();assert.equal(s.appointments.items.length,0);
  const other=copy(s),baseline=copy(view(s));
  town(other,'cedar-keep').owner='bandits';town(other,'cedar-keep').history.push('Unseen distant capture');
  const tile=other.map.find(t=>t.x===10&&t.y===0);tile.terrain='water';
  other.enemies.push({id:'unseen',name:'Unknown force',faction:'bandits',x:10,y:0,hp:93,ap:0,troops:{spear:34,bow:33,horse:33}});
  E.person(other,'aki').injury=2;rival(other).truceUntil=7;
  K.observeCharacterKnowledge(s,'ren');K.observeCharacterKnowledge(other,'ren');
  assert.deepEqual(view(other),view(s));assert.deepEqual(view(s),baseline);
  assert.equal(view(other).rivals.length,0);assert.ok(!JSON.stringify(view(other)).includes('Unseen distant capture'));
  town(s).owner='bandits';town(s).guard=17;town(s).history.push('Earlier secret history');
  K.observeCharacterKnowledge(s,'ren');
  const remembered=view(s).towns.find(t=>t.id==='mossfield');
  assert.equal(remembered.owner,'bandits');assert.equal(remembered.guard,17);assert.equal(remembered.history,undefined);
  assert.doesNotThrow(()=>E.migrate(s));
});

test('travel preserves dated town and terrain memory and reload never reconstructs hidden changes',()=>{
  const s=fixture();town(s).owner='bandits';K.observeCharacterKnowledge(s,'ren');
  const memory=copy(s.characterKnowledge.records.ren.towns.mossfield);
  moveGovernor(s,'cedar-keep');s.year=2;K.observeCharacterKnowledge(s,'ren');
  town(s).owner='you';town(s).guard=1;s.map.find(t=>t.x===3&&t.y===3).terrain='forest';
  const before=copy(s.characterKnowledge),loaded=E.migrate(copy(s));
  assert.deepEqual(loaded.characterKnowledge,before);
  const remembered=view(loaded).towns.find(t=>t.id==='mossfield');
  assert.equal(remembered.owner,'bandits');assert.deepEqual(loaded.characterKnowledge.records.ren.towns.mossfield,memory);
  assert.equal(view(loaded).terrain.find(t=>t.x===3&&t.y===3).terrain,'plain');
  K.observeCharacterKnowledge(loaded,'ren');assert.equal(view(loaded).towns.find(t=>t.id==='mossfield').owner,'bandits');
  assert.deepEqual(E.migrate(copy(loaded)).characterKnowledge,loaded.characterKnowledge);
});

test('ordinary unassigned relatives observe locally during the common schedule without spending actions',()=>{
  const s=fixture(),beforeAP=copy(s.armies.map(a=>a.ap)),beforeCourt=s.court;
  s.enemies.push({id:'court-patrol',name:'Court patrol',faction:'bandits',x:2,y:8,hp:44,ap:0,troops:{spear:34,bow:33,horse:33}});
  K.syncCharacterMessages(s);
  assert.ok(view(s,'aki').enemies.some(e=>e.id==='court-patrol'));
  assert.ok(!view(s).enemies.some(e=>e.id==='court-patrol'));
  assert.equal(s.court,beforeCourt);assert.deepEqual(s.armies.map(a=>a.ap),beforeAP);
  const snapshot=copy(s.characterKnowledge);const read=view(s,'aki');read.enemies[0].hp=1;read.terrain.length=0;
  assert.deepEqual(s.characterKnowledge,snapshot);assert.deepEqual(view(s,'unknown').rivals,[]);
});

test('seeing an empty last sighting removes a force without revealing where it went',()=>{
  const s=fixture();s.enemies.push({id:'seen',name:'Seen patrol',faction:'cedar',x:4,y:3,hp:66,ap:0,troops:{spear:34,bow:33,horse:33}});
  K.observeCharacterKnowledge(s,'ren');assert.equal(view(s).enemies[0].hp,66);
  const other=copy(s);s.enemies[0].x=10;s.enemies[0].y=0;other.enemies[0].x=9;other.enemies[0].y=10;
  K.observeCharacterKnowledge(s,'ren');K.observeCharacterKnowledge(other,'ren');
  assert.deepEqual(view(other),view(s));assert.equal(view(s).enemies.length,0);
  assert.equal(s.characterKnowledge.records.ren.enemies.seen.facts.present,false);
  assert.deepEqual([s.characterKnowledge.records.ren.enemies.seen.facts.x,s.characterKnowledge.records.ren.enemies.seen.facts.y],[4,3]);
});

test('sightings of nonpolitical enemy factions survive reload before and after the force is defeated',()=>{
  const s=E.fresh({fog:false});
  s.enemies=[{id:'local-raiders',name:'Local raiders',faction:'raiders',x:2,y:8,hp:20,ap:0,troops:{spear:34,bow:33,horse:33}}];
  K.syncCharacterMessages(s);
  assert.equal(view(s,s.ruler).enemies.find(e=>e.id==='local-raiders').faction,'raiders');
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);
  for(const state of [s,loaded]){
    state.enemies=[];K.syncCharacterMessages(state);
    const memory=state.characterKnowledge.records[state.ruler].enemies['local-raiders'];
    assert.equal(memory.facts.faction,'raiders');assert.equal(memory.facts.present,false);
    assert.ok(!view(state,state.ruler).enemies.some(e=>e.id==='local-raiders'));
    assert.deepEqual(E.migrate(copy(state)).characterKnowledge,state.characterKnowledge);
  }
  assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);
  for(const faction of ['', 'x'.repeat(301), null, {}, 42]){
    const bad=copy(s);bad.characterKnowledge.records[bad.ruler].enemies['local-raiders'].facts.faction=faction;
    assert.throws(()=>E.migrate(bad));
  }
  const badTown=copy(s);badTown.characterKnowledge.records[badTown.ruler].towns['willow-home'].facts.owner='raiders';
  assert.throws(()=>E.migrate(badTown),'Town ownership retains its separate registered-owner contract.');
});

test('dispatches read received ruler facts and remain immutable while actual politics changes',()=>{
  const s=fixture();E.startKnowledge(s);const first=K.captureCharacterDispatch(s,s.ruler);
  rival(s).truceUntil=9;town(s,'cedar-keep').owner='bandits';
  assert.deepEqual(K.captureCharacterDispatch(s,s.ruler),first,'Unobserved actual changes cannot enter dispatches.');
  acknowledgePolitics(s,6);const sent=K.captureCharacterDispatch(s,s.ruler),saved=copy(sent);
  assert.equal(sent.politics.cedar.facts.truceUntil,6);rival(s).truceUntil=0;
  assert.deepEqual(sent,saved);assert.equal(view(s).rivals.length,0);
  const order=direction(s,'received',sent);K.receiveCharacterDirection(s,'ren',order);
  assert.equal(view(s).rivals.find(r=>r.id==='cedar').truceUntil,6);
  assert.ok(view(s).directions.some(d=>d.id==='received'));
  assert.deepEqual(E.migrate(copy(s)).characterKnowledge,s.characterKnowledge);
});

test('automatic political couriers are dated, bounded, persisted and delivered only when due',()=>{
  const s=fixture();acknowledgePolitics(s,5);K.syncCharacterMessages(s,{dispatch:true});
  const first=copy(s.characterKnowledge.messages.find(m=>m.recipient==='ren'));
  assert.ok(first);assert.deepEqual([first.eventYear,first.dispatchYear,first.arrivalYear],[1,1,2]);
  assert.equal(view(s).rivals.length,0);acknowledgePolitics(s,9);
  for(let i=0;i<10;i++)K.syncCharacterMessages(s,{dispatch:true});
  assert.deepEqual(s.characterKnowledge.messages.find(m=>m.recipient==='ren'),first);
  const loaded=E.migrate(copy(s));s.year=2;loaded.year=2;
  K.syncCharacterMessages(s);K.syncCharacterMessages(loaded);
  assert.equal(view(s).rivals.find(r=>r.id==='cedar').truceUntil,5,'Arrival contains dispatch facts, not the later truce.');
  const observation=view(s).observed.politics.cedar;
  assert.deepEqual([observation.year,observation.receivedYear],[1,2]);
  assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);
  K.syncCharacterMessages(s,{dispatch:true});assert.equal(s.characterKnowledge.messages.filter(m=>m.recipient==='ren').length,1);
  assert.equal(s.characterKnowledge.messages.find(m=>m.recipient==='ren').payload.politics.cedar.facts.truceUntil,9);
});

test('a delayed political courier cannot override a newer urgent direction or a local received account',()=>{
  const s=fixture();acknowledgePolitics(s,5);K.syncCharacterMessages(s,{dispatch:true});
  acknowledgePolitics(s,9);K.receiveCharacterDirection(s,'ren',direction(s,'urgent',K.captureCharacterDispatch(s,s.ruler)));
  const newer=copy(s.characterKnowledge.records.ren.politics.cedar);
  s.year=2;K.syncCharacterMessages(s);
  assert.equal(view(s).rivals.find(r=>r.id==='cedar').truceUntil,9);
  assert.deepEqual(s.characterKnowledge.records.ren.politics.cedar,newer);
  const local=fixture();acknowledgePolitics(local,7);moveGovernor(local,'willow-home');K.syncCharacterMessages(local);
  assert.equal(view(local).rivals.find(r=>r.id==='cedar').truceUntil,7);
  assert.equal(view(local).observed.politics.cedar.receivedYear,1);
});

test('serious wounds delay a general political courier two years and repeated checks do not replace it',()=>{
  const s=fixture();E.person(s,'ren').injury=2;acknowledgePolitics(s,8);K.syncCharacterMessages(s,{dispatch:true});
  const message=copy(s.characterKnowledge.messages.find(m=>m.recipient==='ren'));assert.equal(message.arrivalYear,3);
  const loaded=E.migrate(copy(s));
  for(const state of [s,loaded]){state.year=2;K.syncCharacterMessages(state,{dispatch:true});assert.equal(view(state).rivals.length,0);state.year=3;K.syncCharacterMessages(state);}
  assert.equal(view(s).rivals.find(r=>r.id==='cedar').truceUntil,8);assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);
});

test('legacy migration preserves the ruler cache and imports persisted memories without observing the world',()=>{
  const s=fixture();E.startKnowledge(s);delete s.characterKnowledge;
  s.knowledge.sequence=1;s.knowledge.senders={ren:{'cedar-keep':{facts:{owner:'cedar',guard:45},year:1,seq:1}}};
  const cached=copy(s.knowledge.state);town(s,'cedar-keep').owner='bandits';
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.knowledge.state,cached);
  assert.equal(view(loaded).towns.find(t=>t.id==='cedar-keep').owner,'cedar');
  assert.equal(view(loaded).terrain.length,0);assert.equal(view(loaded).rivals.length,0);
  assert.ok(view(loaded,s.ruler).terrain.length>0);assert.ok(view(loaded,s.ruler).rivals.length>0);
  assert.equal(view(loaded,'aki').people.length,0);
  const legacy=copy(s);delete legacy.knowledge;const freshLegacy=E.migrate(legacy);
  assert.equal(view(freshLegacy).towns.length,0);assert.equal(freshLegacy.knowledge,undefined);
});

test('first-slice migration keeps explicitly shared routes from cached terrain instead of changed actual tiles',()=>{
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  town(s).owner='you';assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  s.armies.find(a=>a.leaderId==='ren').hp=100;delete s.characterKnowledge;
  assert.equal(E.issueDefence(s,'ren','mossfield',{budget:30}),true);
  const oldKnown=copy(s.appointments.items[0].known),cached=copy(s.knowledge.state),other=copy(s);
  const far=other.map.find(t=>t.x===8&&t.y===2);far.terrain='water';far.road=false;
  town(other,'cedar-keep').owner='bandits';
  const loaded=E.migrate(copy(s)),changed=E.migrate(copy(other));
  assert.deepEqual(changed.characterKnowledge,loaded.characterKnowledge);
  assert.deepEqual(changed.knowledge.state,cached);
  assert.deepEqual(new Set(view(loaded).terrain.map(t=>`${t.x},${t.y}`)),new Set(oldKnown));
  assert.equal(view(changed).terrain.find(t=>t.x===8&&t.y===2).terrain,'plain');
  assert.equal(view(changed).towns.find(t=>t.id==='mossfield').owner,'you');
  assert.equal(view(changed).rivals.length,0,'Undelivered political knowledge is not fabricated for the old appointee.');
  assert.equal(E.scheduleStep(loaded),true);
  assert.notDeepEqual([loaded.armies.find(a=>a.leaderId==='ren').x,loaded.armies.find(a=>a.leaderId==='ren').y],[1,9],'The inherited known route still permits travel.');
});

test('an omitted character domain preserves dispatch clocks without learning pending intelligence on migration',()=>{
  const s=E.fresh({fog:false});s.gold=100;s.enemies=[];
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  assert.equal(E.issueDefence(s,'ren','willow-home',{budget:0}),true);
  const sent=copy(s.appointments.orders[0].intelligence);
  const requiredSequence=Math.max(...['terrain','towns','politics'].flatMap(group=>Object.values(sent[group]).map(m=>m.seq)));
  assert.ok(requiredSequence>1);delete s.characterKnowledge;
  const other=copy(s);town(other,'cedar-keep').owner='bandits';town(other,'cedar-keep').history.push('Unseen actual capture');
  other.map.find(t=>t.x===8&&t.y===0).terrain='water';
  const loaded=E.migrate(copy(s)),changed=E.migrate(copy(other));
  assert.ok(loaded.characterKnowledge.sequence>=requiredSequence);
  assert.deepEqual(changed.characterKnowledge,loaded.characterKnowledge);
  assert.equal(view(loaded).rivals.length,0,'Pending political facts have not been received.');
  assert.deepEqual(loaded.appointments.orders[0].intelligence,sent);
  assert.deepEqual(E.migrate(copy(loaded)).characterKnowledge,loaded.characterKnowledge);
  assert.equal(E.scheduleStep(loaded),true);assert.equal(E.scheduleStep(changed),true);
  assert.ok(view(loaded).directions.some(d=>d.id===loaded.appointments.orders[0].id));
  assert.equal(view(loaded).rivals.find(r=>r.id==='cedar').truceUntil,sent.politics.cedar.facts.truceUntil);
  assert.deepEqual(changed.characterKnowledge,loaded.characterKnowledge);
  assert.deepEqual(loaded.appointments.orders[0].intelligence,sent);
  assert.deepEqual(E.migrate(copy(loaded)).characterKnowledge,loaded.characterKnowledge);
  const record=loaded.characterKnowledge.records.ren.politics.cedar;
  assert.ok(loaded.characterKnowledge.sequence>=record.seq);
  const delivered=copy(loaded);delete delivered.characterKnowledge;
  const deliveredReload=E.migrate(delivered);
  assert.ok(deliveredReload.characterKnowledge.sequence>=requiredSequence);
  assert.deepEqual(deliveredReload.appointments.orders[0].intelligence,sent);
  assert.equal(E.scheduleStep(deliveredReload),true);
  assert.deepEqual(E.migrate(copy(deliveredReload)).characterKnowledge,deliveredReload.characterKnowledge);
  for(const invalidSequence of [-1,.5,Infinity,Number.MAX_SAFE_INTEGER+1]){
    const bad=copy(s);bad.appointments.orders[0].intelligence.politics.cedar.seq=invalidSequence;
    const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);
  }
  const corruptClock=copy(loaded);corruptClock.characterKnowledge.sequence=0;
  assert.throws(()=>E.migrate(corruptClock),'An existing malformed clock is rejected, never repaired from dispatches.');
});

test('corrupt dates, schemas, origins, messages and oversized records reject without mutating input',()=>{
  const s=fixture();acknowledgePolitics(s,4);K.syncCharacterMessages(s,{dispatch:true});
  K.receiveCharacterDirection(s,'ren',direction(s,'received',K.captureCharacterDispatch(s,s.ruler)));
  for(const change of [
    d=>{d.sequence=-1;},d=>{d.records.ren.towns.mossfield.year=2;},
    d=>{d.records.ren.towns.mossfield.seq=d.sequence+1;},
    d=>{d.records.ren.towns.mossfield.receivedYear=0;},
    d=>{d.records.ren.towns.mossfield.source='unknown';},
    d=>{d.records.ren.towns.mossfield.facts.history=['Unseen history'];},
    d=>{d.records.ren.terrain['3,3'].facts.terrain='secret';},
    d=>{d.records.ren.politics.cedar.facts.truceUntil=Infinity;},
    d=>{d.records.ren.directions.received.facts.arrivalYear=2;},
    d=>{d.messages[0].arrivalYear=5;},d=>{d.messages.push(copy(d.messages[0]));},
    d=>{d.messages[0].payload.dispatchYear=0;},
    d=>{d.records.ren.enemies=Object.fromEntries(Array.from({length:121},(_,i)=>[`extra-${i}`,{}]));}
  ]){const bad=copy(s);change(bad.characterKnowledge);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
  assert.doesNotThrow(()=>E.migrate(copy(s)));
  const order=direction(s);order.arrivalYear=2;const before=copy(s.characterKnowledge);
  assert.throws(()=>K.receiveCharacterDirection(s,'ren',order));assert.deepEqual(s.characterKnowledge,before);
});

test('received direction history has a fixed bound without replacing newer observations',()=>{
  const s=fixture();for(let i=0;i<100;i++)K.receiveCharacterDirection(s,'ren',direction(s,`received-${i}`));
  assert.equal(view(s).directions.length,40);assert.equal(view(s).directions[0].id,'received-60');
  const before=copy(s.characterKnowledge);assert.doesNotThrow(()=>K.ensureCharacterKnowledge(s,{validate:true}));assert.deepEqual(s.characterKnowledge,before);
  assert.deepEqual(E.migrate(copy(s)).characterKnowledge,s.characterKnowledge);
});

const heirArmy=s=>s.armies.find(a=>a.leaderId==='ren');
const knownCedar=s=>E.knowledgeView(s).cities.find(c=>c.id==='cedar-keep');
function inheritanceFixture(){
  const s=E.fresh({fog:true,seed:614923});s.enemies=[];s.gold=500;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.chooseHeir(s,'ren'),true);
  E.startKnowledge(s);s.selectedArmy='willow';
  E.observe(s,()=>{heirArmy(s).x=9;heirArmy(s).y=1;},{source:'ren',location:{x:9,y:1},remote:true,report:false});
  return s;
}
function observeCedar(s,owner,{report=false}={}){
  E.observe(s,()=>{town(s,'cedar-keep').owner=owner;},{source:'ren',location:{x:9,y:1},remote:true,report});
}
function returnHeir(s){
  E.observe(s,()=>{heirArmy(s).x=1;heirArmy(s).y=7;},{source:'ren',location:{x:9,y:1},remote:true,report:false});
  K.observeCharacterKnowledge(s,'ren');s.court=1;
}

test('a physically returned successor inherits witnessed town and terrain facts rather than unseen current truth',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');
  const rememberedTile=s.map.find(t=>t.x===10&&t.y===1);rememberedTile.terrain='forest';
  K.observeCharacterKnowledge(s,'ren');const evidence=copy(s.characterKnowledge.records.ren.towns['cedar-keep']);
  assert.ok(evidence.rulerSeqs.owner>0);assert.equal(knownCedar(s).owner,'cedar');
  returnHeir(s);observeCedar(s,'cedar');rememberedTile.terrain='water';
  const changed=copy(s);town(changed,'cedar-keep').owner='neutral';town(changed,'cedar-keep').guard=1;
  changed.map.find(t=>t.x===10&&t.y===1).terrain='mountain';
  assert.equal(E.succeed(s),true);assert.equal(E.succeed(changed),true);
  assert.equal(s.ruler,'ren');assert.equal(knownCedar(s).owner,'bandits');assert.equal(knownCedar(changed).owner,'bandits');
  assert.equal(E.knowledgeView(s).map.find(t=>t.x===10&&t.y===1).terrain,'forest');
  assert.ok(E.knowledgeView(s).explored.includes('10,1'));
  assert.deepEqual(s.knowledge.memories,changed.knowledge.memories);
  const visible=E.knowledgeView(s).knowledge.memories;
  assert.deepEqual([visible.heirId,visible.year,visible.generation],['ren',1,2]);
  assert.equal(visible.towns.find(t=>t.id==='cedar-keep').owner,'bandits');
  assert.deepEqual(visible.observed.towns['cedar-keep'],{year:evidence.year,seq:evidence.seq,source:evidence.source,receivedYear:evidence.receivedYear});
  const before=copy(s);assert.equal(K.inheritRulerKnowledge(s),false);assert.deepEqual(s,before);
  visible.towns[0].owner='neutral';assert.deepEqual(s,before,'Visible memories are immutable clones.');
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
  assert.deepEqual(E.migrate(copy(changed)).knowledge.memories,s.knowledge.memories);
});

for(const olderReport of [true,false])test(`same-year ${olderReport?'older':'newer'} pending reports retain their original order against inherited observations`,()=>{
  const s=inheritanceFixture();
  if(olderReport)observeCedar(s,'neutral',{report:true});
  observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  const observed=s.characterKnowledge.records.ren.towns['cedar-keep'].rulerSeqs.owner;
  if(!olderReport)observeCedar(s,'cedar',{report:true});
  const report=s.knowledge.reports.at(-1);assert.equal(report.eventYear,1);
  assert.equal(report.seq<observed,olderReport);
  returnHeir(s);assert.equal(E.succeed(s),true);assert.equal(knownCedar(s).owner,'bandits');
  const loaded=E.migrate(copy(s));
  for(const state of [s,loaded]){state.year=3;E.deliverReports(state);}
  assert.equal(knownCedar(s).owner,olderReport?'bandits':'cedar');
  assert.equal(E.knowledgeView(s).knowledge.memories.towns.find(t=>t.id==='cedar-keep').owner,'bandits');
  assert.deepEqual(loaded.knowledge,s.knowledge);assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('newer received court information wins over an older personal observation at succession',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  const old=s.characterKnowledge.records.ren.towns['cedar-keep'].rulerSeqs.owner;
  observeCedar(s,'cedar',{report:true});assert.ok(s.knowledge.reports.at(-1).seq>old);
  returnHeir(s);s.year=3;E.deliverReports(s);assert.equal(knownCedar(s).owner,'cedar');
  assert.equal(E.succeed(s),true);assert.equal(knownCedar(s).owner,'cedar');
  assert.equal(E.knowledgeView(s).knowledge.memories.towns.find(t=>t.id==='cedar-keep').owner,'bandits');
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('received aggregate town facts preserve separate owner and guard evidence ages',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  const ownerSeq=s.characterKnowledge.records.ren.towns['cedar-keep'].rulerSeqs.owner;
  E.observe(s,()=>{town(s,'cedar-keep').guard=8;},{source:'Cedar watch',location:{x:9,y:1},remote:true});
  const guardSeq=s.knowledge.reports.at(-1).seq;s.year=3;E.deliverReports(s);
  const payload=K.captureCharacterDispatch(s,'hana');
  assert.equal(payload.towns['cedar-keep'].rulerSeqs.owner,0);assert.equal(payload.towns['cedar-keep'].rulerSeqs.guard,guardSeq);
  K.receiveCharacterDirection(s,'ren',direction(s,'court-account',payload));
  const combined=s.characterKnowledge.records.ren.towns['cedar-keep'];
  assert.equal(combined.facts.owner,'bandits');assert.equal(combined.facts.guard,8);
  assert.equal(combined.rulerSeqs.owner,ownerSeq);assert.equal(combined.rulerSeqs.guard,guardSeq);
  returnHeir(s);assert.equal(E.succeed(s),true);
  assert.equal(knownCedar(s).owner,'bandits');assert.equal(knownCedar(s).guard,8);
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('legacy same-year memories remain visible while ambiguous court and pending facts retain priority',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  for(const group of Object.values(s.characterKnowledge.records.ren))for(const memory of Object.values(group))delete memory.rulerSeqs;
  returnHeir(s);assert.equal(E.succeed(s),true);
  assert.equal(knownCedar(s).owner,'cedar');assert.equal(E.knowledgeView(s).knowledge.memories.towns.find(t=>t.id==='cedar-keep').owner,'bandits');
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('legacy whole-map reports merge independent tiles without overwriting newer inherited terrain',()=>{
  const s=inheritanceFixture(),a=s.map.find(t=>t.x===9&&t.y===1),b=s.map.find(t=>t.x===0&&t.y===0);
  E.observe(s,()=>{a.terrain='forest';b.terrain='forest';},{source:'Road wardens',location:{x:9,y:1},remote:true});
  const r=s.knowledge.reports.at(-1),captured=copy(s.map);
  r.patches=[{path:['map'],present:true,value:captured}]; // Prior checkpoint's valid whole-array payload.
  a.terrain='plain';K.observeCharacterKnowledge(s,'ren');returnHeir(s);
  assert.equal(E.succeed(s),true);assert.ok(Array.isArray(s.knowledge.state.map));
  s.year=3;E.deliverReports(s);
  const map=E.knowledgeView(s).map;
  assert.equal(map.find(t=>t.x===9&&t.y===1).terrain,'plain');
  assert.equal(map.find(t=>t.x===0&&t.y===0).terrain,'forest');
  assert.ok(s.knowledge.stamps.some(stamp=>stamp.path[0]==='map'&&stamp.path.length===3));
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('unknown contacts remain partial while witnessed deaths promote only recorded lifecycle facts',()=>{
  const s=inheritanceFixture();s.court=2;
  E.observe(s,()=>{E.person(s,'aki').age=22;},{remote:false});
  assert.equal(E.observe(s,()=>E.recruitArmy(s,'aki','willow-home'),{remote:false}),true);
  const akiArmy=s.armies.find(a=>a.leaderId==='aki');
  E.observe(s,()=>{akiArmy.x=9;akiArmy.y=2;},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  s.enemies.push({id:'unknown-patrol',name:'Remote patrol',faction:'raiders',x:10,y:1,hp:44,ap:7,troops:{spear:0,bow:0,horse:100}});
  K.observeCharacterKnowledge(s,'ren');assert.equal(E.resolveDeath(s,'aki','battle'),true);K.observeCharacterKnowledge(s,'ren');
  const last=copy(s.characterKnowledge.records.ren.people.aki);assert.equal(last.facts.role,'Deceased');assert.equal(last.facts.deathCause,'battle');assert.equal(last.facts.diedYear,s.year);
  returnHeir(s);assert.equal(E.succeed(s),true);
  const known=E.knowledgeView(s),memories=known.knowledge.memories;
  assert.ok(!known.enemies.some(e=>e.id==='unknown-patrol'));
  const contact=memories.enemies.find(e=>e.id==='unknown-patrol');assert.equal(contact.hp,44);assert.equal(contact.ap,undefined);assert.equal(contact.troops,undefined);
  const dead=memories.people.find(p=>p.id==='aki');assert.equal(dead.role,'Deceased');assert.equal(dead.deathCause,last.facts.deathCause);assert.equal(dead.diedYear,last.facts.diedYear);
  const acknowledged=known.people.find(p=>p.id==='aki');assert.equal(acknowledged.role,'Deceased');assert.equal(acknowledged.deathCause,last.facts.deathCause);assert.equal(acknowledged.diedYear,last.facts.diedYear);assert.deepEqual(s.characterKnowledge.records.ren.people.aki,last);
  assert.equal(known.armies.find(a=>a.id===akiArmy.id),undefined,'The successor knows that this deceased relative can no longer command the old banner.');
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('a known enemy sighting promotes only observed fields and absence never erases newer court positions',()=>{
  const s=inheritanceFixture(),enemy={id:'known-patrol',name:'Known patrol',faction:'cedar',x:9,y:2,hp:75,ap:8,troops:{spear:0,bow:0,horse:100}};
  E.observe(s,()=>s.enemies.push(enemy),{remote:false});
  enemy.hp=44;enemy.ap=2;enemy.troops={spear:100,bow:0,horse:0};K.observeCharacterKnowledge(s,'ren');
  returnHeir(s);assert.equal(E.succeed(s),true);
  const known=E.knowledgeView(s).enemies.find(e=>e.id===enemy.id);
  assert.equal(known.hp,44);assert.equal(known.ap,8);assert.deepEqual(known.troops,{spear:0,bow:0,horse:100});
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
  const absent=inheritanceFixture();E.observe(absent,()=>absent.enemies.push(copy(enemy)),{remote:false});K.observeCharacterKnowledge(absent,'ren');
  E.observe(absent,()=>{absent.enemies[0].x=5;absent.enemies[0].y=5;},{remote:false});K.observeCharacterKnowledge(absent,'ren');
  assert.equal(absent.characterKnowledge.records.ren.enemies[enemy.id].facts.present,false);
  returnHeir(absent);assert.equal(E.succeed(absent),true);
  assert.deepEqual([E.knowledgeView(absent).enemies[0].x,E.knowledgeView(absent).enemies[0].y],[5,5]);
  assert.equal(E.knowledgeView(absent).knowledge.memories.enemies.find(e=>e.id===enemy.id).present,false);
});

test('a restarted ruler layer establishes a baseline after surviving canonical anchors',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  const old=s.characterKnowledge.records.ren.towns['cedar-keep'].rulerSeqs.owner;
  delete s.knowledge;town(s,'cedar-keep').owner='cedar';E.startKnowledge(s);
  assert.ok(s.knowledge.sequence>old);returnHeir(s);assert.equal(E.succeed(s),true);
  assert.equal(knownCedar(s).owner,'cedar');assert.equal(E.knowledgeView(s).knowledge.memories.towns.find(t=>t.id==='cedar-keep').owner,'bandits');
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('a returning heir brings known personal injuries without changing lifecycle or accepting older medical reports',()=>{
  const s=inheritanceFixture(),heir=E.person(s,'ren');
  E.observe(s,()=>{heir.injury=1;},{source:'ren',location:heirArmy(s),remote:true,report:false});
  E.observe(s,()=>{heir.injury=0;},{source:'ren',location:heirArmy(s),remote:true});
  const older=s.knowledge.reports.at(-1).seq;
  E.observe(s,()=>{heir.injury=2;},{source:'ren',location:heirArmy(s),remote:true,report:false});
  K.observeCharacterKnowledge(s,'ren');assert.ok(s.characterKnowledge.records.ren.people.ren.rulerSeqs.injury>older);
  assert.equal(E.knowledgeView(s).people.find(p=>p.id==='ren').injury,0);
  returnHeir(s);assert.equal(E.succeed(s),true);
  assert.equal(E.knowledgeView(s).people.find(p=>p.id==='ren').injury,2);assert.equal(E.knowledgeView(s).people.find(p=>p.id==='ren').role,'Ruler');
  const loaded=E.migrate(copy(s));
  for(const state of [s,loaded]){state.year=3;E.deliverReports(state);}
  assert.equal(E.knowledgeView(s).people.find(p=>p.id==='ren').injury,2);
  assert.deepEqual(loaded.knowledge,s.knowledge);assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('new evidence and immutable accession snapshots reject corrupt schema, clocks and dates',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');returnHeir(s);assert.equal(E.succeed(s),true);
  for(const change of [
    q=>{q.knowledge.memories.year=q.year+1;},q=>{q.knowledge.memories.generation=q.generation+1;},
    q=>{q.knowledge.memories.records.towns['cedar-keep'].rulerSeqs.owner=q.knowledge.sequence+1;},
    q=>{q.knowledge.memories.records.towns['cedar-keep'].rulerSeqs.owner=-1;},
    q=>{q.knowledge.memories.records.towns['cedar-keep'].rulerSeqs.history=0;},
    q=>{q.knowledge.memories.records.towns['cedar-keep'].facts.history=['Unseen'];},
    q=>{q.characterKnowledge.records.ren.towns['cedar-keep'].rulerSeqs.owner=.5;},
    q=>{q.knowledge.memories.records.enemies.extra={facts:{id:'extra',x:1,y:1,hp:44,present:true,ap:7},year:1,seq:0,source:'ren',receivedYear:1};}
  ]){const bad=copy(s);change(bad);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
  const legacy=copy(s);delete legacy.knowledge.memories;for(const record of Object.values(legacy.characterKnowledge.records))for(const group of Object.values(record))for(const memory of Object.values(group))delete memory.rulerSeqs;
  assert.doesNotThrow(()=>E.migrate(legacy));
  const missing=copy(s);delete missing.characterKnowledge;assert.doesNotThrow(()=>E.migrate(missing));
});

test('a repeated physical observation retains original canonical ordering across receipt despite an older character event counter',()=>{
  const s=inheritanceFixture();observeCedar(s,'bandits');K.observeCharacterKnowledge(s,'ren');
  const sourceSeq=s.characterKnowledge.records.ren.towns['cedar-keep'].seq;
  const court=K.captureCharacterDispatch(s,'hana');
  K.receiveCharacterDirection(s,'aki',direction(s,'court-copy',court));
  assert.equal(s.characterKnowledge.records.aki.towns['cedar-keep'].facts.owner,'cedar');
  assert.ok(s.characterKnowledge.records.aki.towns['cedar-keep'].seq>sourceSeq);
  K.observeCharacterKnowledge(s,'ren');
  assert.equal(s.characterKnowledge.records.ren.towns['cedar-keep'].seq,sourceSeq);
  const repeated=K.captureCharacterDispatch(s,'ren');
  K.receiveCharacterDirection(s,'aki',{...direction(s,'newer-physical-copy',repeated),source:'ren'});
  const received=s.characterKnowledge.records.aki.towns['cedar-keep'];
  assert.equal(received.facts.owner,'bandits');assert.equal(received.source,'ren');
  assert.equal(received.rulerSeqs.owner,repeated.towns['cedar-keep'].rulerSeqs.owner);
  assert.deepEqual(E.migrate(copy(s)).characterKnowledge,s.characterKnowledge);
});

function resolveAvailableAnnualChoice(s){
  if(!s.event)return;
  for(const choice of s.event.choices)if(E.observe(s,()=>E.resolveEvent(s,choice.id),{remote:false}))return;
  throw new Error('No annual choice is available in the controlled succession fixture.');
}
function nextAccession(s,id='aki'){
  assert.equal(E.endYear(s),true);resolveAvailableAnnualChoice(s);
  assert.equal(E.observe(s,()=>E.chooseHeir(s,id),{remote:false}),true);
  assert.equal(E.observe(s,()=>E.succeed(s),{remote:false}),true);
}
function firstPartialContactAccession(){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.person(s,'aki').age=18;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.chooseHeir(s,'ren'),true);E.startKnowledge(s);
  E.observe(s,()=>{
    heirArmy(s).x=9;heirArmy(s).y=2;
    s.enemies.push({id:'remembered-patrol',name:'Remembered remote patrol',faction:'bandits',x:9,y:2,hp:44,ap:0,troops:{spear:34,bow:33,horse:33}});
  },{source:'ren',location:{x:9,y:2},remote:true,report:false});
  K.observeCharacterKnowledge(s,'ren');
  E.observe(s,()=>{heirArmy(s).x=1;heirArmy(s).y=8;},{source:'ren',location:{x:9,y:2},remote:true,report:false});
  assert.equal(E.observe(s,()=>E.succeed(s),{remote:false}),true);
  return s;
}

test('the court retains an unknown patrol through two normal accessions and reload, including omitted character records',()=>{
  const first=firstPartialContactAccession();
  const original=copy(first.knowledge.memories.records.enemies['remembered-patrol']);
  assert.equal(original.facts.hp,44);assert.equal(original.source,'ren');
  for(const missing of [false,true]){
    const state=copy(first);if(missing)delete state.characterKnowledge;
    const s=E.migrate(state);assert.deepEqual(s.knowledge.memories.records.enemies['remembered-patrol'],original);
    nextAccession(s);assert.equal(s.ruler,'aki');assert.equal(s.generation,3);
    assert.deepEqual(s.knowledge.memories.records.enemies['remembered-patrol'],original);
    const contact=E.knowledgeView(s).knowledge.memories.enemies.find(e=>e.id==='remembered-patrol');
    assert.equal(contact.hp,44);assert.equal(contact.ap,undefined);assert.equal(contact.troops,undefined);
    assert.notEqual(s.enemies.find(e=>e.id==='remembered-patrol').hp,44,'Actual annual recovery is not copied into the archive.');
    assert.deepEqual(E.migrate(copy(s)).knowledge.memories,s.knowledge.memories);
  }
});

function conflictingSuccessors(){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;E.person(s,'aki').age=18;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.recruitArmy(s,'aki','willow-home'),true);assert.equal(E.chooseHeir(s,'ren'),true);E.startKnowledge(s);
  const aki=s.armies.find(a=>a.leaderId==='aki');
  E.observe(s,()=>{aki.x=9;aki.y=2;s.enemies.push({id:'shared-patrol',name:'Shared patrol',faction:'bandits',x:9,y:2,hp:20,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  K.observeCharacterKnowledge(s,'aki');
  E.observe(s,()=>{aki.x=1;aki.y=9;heirArmy(s).x=9;heirArmy(s).y=2;s.enemies[0].hp=44;},{source:'ren',location:{x:9,y:2},remote:true,report:false});
  K.observeCharacterKnowledge(s,'ren');returnHeir(s);assert.equal(E.succeed(s),true);
  return s;
}

test('an older successor observation cannot replace the court contact carried by the previous ruler',()=>{
  const s=conflictingSuccessors(),original=copy(s.knowledge.memories.records.enemies['shared-patrol']);
  assert.equal(s.characterKnowledge.records.aki.enemies['shared-patrol'].facts.hp,20);
  assert.ok(s.characterKnowledge.records.aki.enemies['shared-patrol'].rulerSeqs.hp<original.rulerSeqs.hp);
  nextAccession(s);assert.deepEqual(s.knowledge.memories.records.enemies['shared-patrol'],original);
  assert.deepEqual(E.migrate(copy(s)).knowledge.memories,s.knowledge.memories);
});

test('a genuinely newer successor sighting replaces the old contact with its original date and source',()=>{
  const s=conflictingSuccessors();assert.equal(E.endYear(s),true);resolveAvailableAnnualChoice(s);
  const aki=s.armies.find(a=>a.leaderId==='aki');
  E.observe(s,()=>{aki.x=9;aki.y=2;s.enemies[0].hp=33;},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  K.observeCharacterKnowledge(s,'aki');const newer=copy(s.characterKnowledge.records.aki.enemies['shared-patrol']);
  E.observe(s,()=>{aki.x=1;aki.y=9;},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  assert.equal(E.observe(s,()=>E.chooseHeir(s,'aki'),{remote:false}),true);assert.equal(E.succeed(s),true);
  assert.deepEqual(s.knowledge.memories.records.enemies['shared-patrol'],newer);
  assert.deepEqual([newer.year,newer.source,newer.facts.hp],[2,'aki',33]);
  assert.deepEqual(E.migrate(copy(s)).knowledge.memories,s.knowledge.memories);
});

function mixedAbsenceAccession(){
  const s=conflictingSuccessors(),prior=copy(s.knowledge.memories.records.enemies['shared-patrol']);
  assert.equal(E.endYear(s),true);resolveAvailableAnnualChoice(s);
  const aki=s.armies.find(a=>a.leaderId==='aki');
  E.observe(s,()=>{aki.x=9;aki.y=2;s.enemies[0].x=5;s.enemies[0].y=5;},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  K.observeCharacterKnowledge(s,'aki');
  assert.equal(s.characterKnowledge.records.aki.enemies['shared-patrol'].facts.present,false);
  E.observe(s,()=>{aki.x=1;aki.y=9;},{source:'aki',location:{x:9,y:2},remote:true,report:false});
  assert.equal(E.observe(s,()=>E.chooseHeir(s,'aki'),{remote:false}),true);assert.equal(E.succeed(s),true);
  return {s,prior};
}

test('a successor absence observation preserves the prior strength and exact per-field provenance',()=>{
  const {s,prior}=mixedAbsenceAccession(),mixed=s.knowledge.memories.records.enemies['shared-patrol'];
  assert.equal(mixed.facts.present,false);assert.equal(mixed.facts.hp,44);assert.deepEqual([mixed.facts.x,mixed.facts.y],[9,2]);
  assert.deepEqual(mixed.fieldEvidence.hp,{year:prior.year,seq:prior.seq,source:prior.source,receivedYear:prior.receivedYear});
  assert.deepEqual([mixed.fieldEvidence.present.year,mixed.fieldEvidence.present.source],[2,'aki']);
  const known=E.knowledgeView(s).knowledge.memories;
  assert.equal(known.enemies.find(e=>e.id==='shared-patrol').present,false);
  assert.deepEqual(known.observed.enemies['shared-patrol'].fields,mixed.fieldEvidence);
  assert.deepEqual(E.migrate(copy(s)).knowledge.memories,s.knowledge.memories);
  const absent=copy(s);delete absent.characterKnowledge;assert.deepEqual(E.migrate(absent).knowledge.memories,s.knowledge.memories);
  const original=copy(mixed);
  E.observe(s,()=>{E.person(s,'yui').age=18;},{remote:false});
  E.observe(s,()=>{s.enemies[0].x=9;s.enemies[0].y=0;s.enemies[0].ap=0;},{source:'aki',location:{x:9,y:0},remote:true,report:false});
  s.characterKnowledge.records.yui.enemies={};nextAccession(s,'yui');
  assert.equal(s.generation,4);assert.deepEqual(s.knowledge.memories.records.enemies['shared-patrol'],original);
  assert.deepEqual(E.migrate(copy(s)).knowledge.memories,s.knowledge.memories);
});

test('court memories retain death and coherent terrain/town evidence when a later heir has no corresponding observations',()=>{
  const s=inheritanceFixture();E.person(s,'aki').age=18;
  E.observe(s,()=>{town(s,'cedar-keep').owner='bandits';s.map.find(t=>t.x===9&&t.y===2).terrain='forest';E.person(s,'yui').role='Governor';town(s,'cedar-keep').governorId='yui';},{source:'ren',location:{x:9,y:1},remote:true,report:false});
  K.observeCharacterKnowledge(s,'ren');assert.equal(E.resolveDeath(s,'yui','battle'),true);K.observeCharacterKnowledge(s,'ren');
  returnHeir(s);assert.equal(E.succeed(s),true);
  const originals={person:copy(s.knowledge.memories.records.people.yui),town:copy(s.knowledge.memories.records.towns['cedar-keep']),terrain:copy(s.knowledge.memories.records.terrain['9,2'])};
  assert.equal(s.characterKnowledge.records.aki.people.yui.facts.role,'Child');
  for(const group of ['towns','terrain'])s.characterKnowledge.records.aki[group]={};
  const loaded=E.migrate(copy(s));nextAccession(loaded);
  assert.deepEqual(loaded.knowledge.memories.records.people.yui,originals.person);
  assert.deepEqual(loaded.knowledge.memories.records.towns['cedar-keep'],originals.town);
  assert.deepEqual(loaded.knowledge.memories.records.terrain['9,2'],originals.terrain);
  assert.equal(loaded.knowledge.memories.records.people.yui.facts.role,'Deceased');
  assert.equal(loaded.characterKnowledge.records.aki.people.yui.facts.present,false,'A later empty court position does not redate its old living-role evidence.');
  assert.equal(knownCedar(loaded).owner,'bandits');
  assert.deepEqual(E.migrate(copy(loaded)).knowledge.memories,loaded.knowledge.memories);
});

test('mixed inherited field evidence rejects invalid keys, dates, sources and counter bounds',()=>{
  const {s}=mixedAbsenceAccession();
  for(const change of [
    m=>{m.fieldEvidence.hp.year=3;},m=>{m.fieldEvidence.hp.source='unknown';},
    m=>{m.fieldEvidence.hp.seq=s.knowledge.memories.sequence+1;},m=>{m.fieldEvidence.hp.seq=-1;},
    m=>{m.fieldEvidence.hp.receivedYear=0;},m=>{m.fieldEvidence.hp.extra=true;},
    m=>{m.fieldEvidence.secret={year:1,seq:0,source:'ren',receivedYear:1};}
  ]){const bad=copy(s);change(bad.knowledge.memories.records.enemies['shared-patrol']);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
  const legacy=copy(s);delete legacy.knowledge.memories.records.enemies['shared-patrol'].fieldEvidence;
  assert.doesNotThrow(()=>E.migrate(legacy));
});
