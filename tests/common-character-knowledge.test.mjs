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
