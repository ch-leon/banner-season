import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {renderMap} from '../dist/map-view.mjs';

const copy=s=>structuredClone(s);
const town=s=>s.cities.find(c=>c.id==='cedar-keep');
const banner=s=>s.armies.find(a=>a.leaderId==='ren');
const ruler=s=>s.armies.find(a=>a.leaderId===s.ruler);
const appointment=s=>s.appointments.items[0];
const reportedTown=s=>E.knowledgeView(s).cities.find(c=>c.id==='cedar-keep');
const account=s=>s.knowledge.reports.findLast(r=>r.source==='ren'&&r.entries.length===0&&r.text.includes('strength at'));

function travelling(){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;town(s).owner='you';
  for(const t of s.map){t.terrain='plain';t.road=true;}
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);banner(s).hp=100;s.selectedArmy='willow';
  assert.equal(E.issueDefence(s,'ren','cedar-keep',{budget:0}),true);
  for(let i=0;i<4;i++)assert.equal(E.scheduleStep(s),true);
  assert.ok(E.distance(banner(s),town(s))>3);
  assert.ok(E.distance(ruler(s),town(s))>2);
  return s;
}
function capture(s,{owner='bandits',history='Unseen capture at Cedar Keep',report=true}={}){
  E.observe(s,()=>{town(s).owner=owner;town(s).guard=17;town(s).history.push(history);s.log.unshift({year:s.year,type:'capture',text:history});},{source:'Distant Cedar watch',location:town(s),report});
}
function relocate(s,unit,x,y){
  E.observe(s,()=>{unit.x=x;unit.y=y;},{source:unit.leaderId,location:unit,remote:unit.leaderId!==s.ruler});
}

test('urgent travelling account cannot reveal an unseen target capture or its history',()=>{
  const s=travelling(),before=copy(reportedTown(s));capture(s);
  const captureReport=s.knowledge.reports.at(-1);assert.equal(captureReport.arrivalYear,s.year+2);
  const gold=s.gold;assert.equal(E.requestAccount(s,appointment(s).id,true),true);assert.equal(s.gold,gold-10);
  assert.deepEqual(reportedTown(s),before,'Requesting the account supplies no intelligence.');
  assert.equal(E.scheduleStep(s),true);assert.equal(E.distance(banner(s),town(s)),4);
  const r=account(s);assert.ok(r.received);assert.deepEqual([r.eventYear,r.dispatchYear,r.arrivalYear],[1,1,1]);
  assert.equal(captureReport.received,false);assert.deepEqual(reportedTown(s),before);
  assert.equal(E.knowledgeView(s).armies.find(a=>a.id===banner(s).id).hp,banner(s).hp);
  assert.ok(!r.patches.some(p=>p.path[0]==='cities'&&p.path[1]===town(s).id));
  assert.ok(!JSON.stringify(E.knowledgeView(s)).includes('Unseen capture'));
  assert.ok(!E.campaignSummary(E.knowledgeView(s)).includes('Unseen capture'));
  assert.ok(!renderMap(E.knowledgeView(s)).includes('Unseen capture'));
});

test('ordinary account stays captured and hidden through save/reload until its actual due year',()=>{
  const s=travelling(),before=copy(reportedTown(s));capture(s);
  assert.equal(E.requestAccount(s,appointment(s).id,false),true);
  const loadedRequest=E.migrate(copy(s));assert.equal(loadedRequest.knowledge.requests.length,1);
  assert.equal(E.scheduleStep(s),true);assert.equal(E.scheduleStep(loadedRequest),true);
  assert.deepEqual(loadedRequest.knowledge,s.knowledge);
  const sent=copy(account(s));assert.equal(sent.received,false);assert.equal(sent.arrivalYear,2);
  assert.deepEqual(reportedTown(s),before);
  const loaded=E.migrate(copy(s));banner(s).hp=31;banner(loaded).hp=31;
  for(const state of [s,loaded]){state.year=2;E.deliverReports(state);}
  assert.deepEqual(loaded.knowledge,s.knowledge);assert.equal(account(s).received,true);
  assert.deepEqual(account(s).patches,sent.patches);assert.deepEqual(reportedTown(s),before);
  assert.equal(E.knowledgeView(s).armies.find(a=>a.id===banner(s).id).hp,100,'Arrival uses dispatch strength.');
  assert.ok(!E.campaignSummary(E.knowledgeView(s)).includes('Unseen capture'));
  assert.ok(E.reportsView(s).some(r=>r.source==='ren'&&r.eventYear===1&&r.dispatchYear===1&&r.arrivalYear===2));
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('a local account reports visible town facts and own strength without importing histories or extra army data',()=>{
  const s=travelling(),history=copy(reportedTown(s).history);capture(s,{report:false});
  relocate(s,banner(s),7,1);assert.equal(E.distance(banner(s),town(s)),2);
  banner(s).hp=73;banner(s).history=['Unseen army history'];banner(s).worldSecret={town:copy(town(s))};
  assert.equal(E.requestAccount(s,appointment(s).id,true),true);E.processAccounts(s);
  assert.equal(reportedTown(s).owner,'bandits');assert.equal(reportedTown(s).guard,17);
  assert.deepEqual(reportedTown(s).history,history);
  const known=E.knowledgeView(s).armies.find(a=>a.id===banner(s).id);
  assert.equal(known.hp,73);assert.deepEqual([known.x,known.y],[7,1]);
  assert.equal(known.history,undefined);assert.equal(known.worldSecret,undefined);
  assert.ok(!JSON.stringify(account(s)).includes('Unseen capture'));
  assert.ok(!JSON.stringify(account(s)).includes('Unseen army history'));
  assert.ok(!E.campaignSummary(E.knowledgeView(s)).includes('Unseen capture'));
});

function remembered(){
  const s=travelling();capture(s,{report:false});
  relocate(s,banner(s),7,1); // The commander sees the occupied town.
  relocate(s,banner(s),5,5); // Travel takes them outside observation range.
  const memory=copy(s.knowledge.senders.ren['cedar-keep']);
  s.year=2;capture(s,{owner:'cedar',history:'Later unseen recapture',report:false});
  return {s,memory};
}

test('travelled memories retain their observation date and payload across request, dispatch and arrival reloads',()=>{
  const {s,memory}=remembered();assert.equal(memory.year,1);assert.equal(memory.facts.owner,'bandits');
  assert.equal(E.requestAccount(s,appointment(s).id,false),true);
  const loaded=E.migrate(copy(s));
  for(const state of [s,loaded])E.processAccounts(state);
  assert.deepEqual(loaded.knowledge,s.knowledge);
  const sent=copy(account(s));assert.deepEqual([sent.eventYear,sent.dispatchYear,sent.arrivalYear],[2,2,3]);
  assert.ok(sent.patches.filter(p=>p.path[0]==='cities').every(p=>p.observedYear===1&&p.observedSeq===memory.seq));
  const pending=E.migrate(copy(s));
  for(const state of [s,loaded,pending]){state.year=3;E.deliverReports(state);}
  assert.equal(reportedTown(s).owner,'bandits','The account contains memory, not the live recapture.');
  assert.match(E.knowledgeLabel(s,'cities','cedar-keep'),/Last reported Year 1/);
  assert.ok(!E.campaignSummary(E.knowledgeView(s)).includes('Later unseen recapture'));
  assert.deepEqual(loaded.knowledge,s.knowledge);assert.deepEqual(pending.knowledge,s.knowledge);
  assert.deepEqual(account(s).patches,sent.patches);
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
});

test('an old remembered account cannot replace newer ruler eyewitness ownership or its date',()=>{
  const {s,memory}=remembered();
  relocate(s,ruler(s),9,2);E.witnessKnowledge(s);assert.equal(reportedTown(s).owner,'cedar');
  relocate(s,ruler(s),1,8);const newer=copy(s.knowledge.observed['cities:cedar-keep']);assert.ok(newer.seq>memory.seq);
  assert.equal(E.requestAccount(s,appointment(s).id,true),true);E.processAccounts(s);
  assert.equal(reportedTown(s).owner,'cedar');assert.deepEqual(s.knowledge.observed['cities:cedar-keep'],newer);
  assert.equal(account(s).received,true);assert.match(E.knowledgeLabel(s,'cities','cedar-keep'),/Observed Year 2/);
});

test('legacy saves without sender memories remain conservative and malformed memory metadata is rejected',()=>{
  const s=travelling();delete s.knowledge.senders;capture(s,{report:false});
  const legacy=E.migrate(copy(s));assert.equal(E.requestAccount(legacy,appointment(legacy).id,true),true);E.processAccounts(legacy);
  assert.equal(reportedTown(legacy).owner,'you');
  const {s:remembering}=remembered();assert.equal(E.requestAccount(remembering,appointment(remembering).id,false),true);E.processAccounts(remembering);
  for(const change of [
    q=>{q.knowledge.senders.ren['cedar-keep'].year=q.year+1;},
    q=>{q.knowledge.senders.ren['cedar-keep'].seq=q.knowledge.sequence+1;},
    q=>{q.knowledge.senders.ren['cedar-keep'].facts.history=['Secret history'];},
    q=>{q.knowledge.senders.ren['cedar-keep'].facts.owner='unknown-faction';},
    q=>{account(q).patches.find(p=>p.observedSeq!==undefined).observedSeq=q.knowledge.sequence+1;},
    q=>{account(q).patches.find(p=>p.observedYear!==undefined).observedYear=q.year+1;}
  ]){const bad=copy(remembering);change(bad);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
  assert.doesNotThrow(()=>E.migrate(copy(remembering)));
});

test('a newly sent revision reconciles earlier known directions without exposing unreported remote work',()=>{
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  const post=s.cities.find(c=>c.id==='mossfield');post.owner='you';
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);banner(s).hp=100;
  banner(s).x=post.x;banner(s).y=post.y;s.selectedArmy='willow';
  assert.equal(E.issueDefence(s,'ren','mossfield',{budget:30}),true);
  s.year=s.appointments.orders[0].arrivalYear;assert.equal(E.scheduleStep(s),true);
  const before=E.knowledgeView(s),actualHistory=copy(appointment(s).history);
  assert.equal(before.appointments.items[0].status,'pending');assert.ok(actualHistory.length>0);
  s.court=1;assert.equal(E.reviseDefence(s,appointment(s).id,{budget:0}),true);
  const known=E.knowledgeView(s).appointments;
  assert.equal(known.orders.filter(o=>o.status==='pending').length,1);
  assert.equal(known.orders[0].status,'delivered');assert.equal(known.orders[0].reserved,0);
  assert.equal(known.items[0].status,'active');
  assert.deepEqual(known.items[0].history,before.appointments.items[0].history,'Only the order dependency is inferred.');
  assert.notDeepEqual(known.items[0].history,actualHistory);
  assert.deepEqual(E.migrate(copy(s)).knowledge,s.knowledge);
  const malformed=copy(s);malformed.appointments.orders[0].status='pending';
  assert.throws(()=>E.migrate(malformed),'The actual world still rejects duplicate pending directions.');
});
