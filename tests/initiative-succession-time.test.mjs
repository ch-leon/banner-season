import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {illnessFixture,resolveIllnessEvent} from './illness-fixtures.mjs';
const copy=structuredClone,p=(s,id='ren')=>E.person(s,id),army=(s,id=s.ruler)=>s.armies.find(a=>a.leaderId===id),local=(s,f)=>E.observe(s,f,{remote:false});
function opening(actions){const s=E.fresh({actions,seed:614923});E.startKnowledge(s);assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);return s;}
function inherit(s,forced){assert.equal(forced?E.resolveDeath(s,'hana','battle'):E.succeed(s),true);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);}
function roundtrip(s,expected){assert.equal(army(s).ap,expected);assert.equal(army(E.knowledgeView(s)).ap,expected);const loaded=E.migrate(s);assert.equal(army(loaded).ap,expected);assert.equal(army(E.knowledgeView(loaded)).ap,expected);return loaded;}

// Untouched opening, public heir selection and real waits: no injected AP,
// resources, terrain, characters or positions. Forced cases declare only death.
for(const actions of [4,8,12])for(const waits of [0,1,2])for(const forced of [false,true])test(`${forced?'forced':'voluntary'} succession shares ${actions} annual actions after ${waits} ordinary waits`,()=>{
 const s=opening(actions);for(let i=0;i<waits;i++)assert.equal(E.scheduleStep(s),true);
 assert.equal(army(s).ap,actions-waits);assert.equal(p(s).initiative?.actor.ap??4,4-waits*2);
 inherit(s,forced);const expected=actions-waits*2,loaded=roundtrip(s,expected),before=copy(loaded);
 assert.equal(E.succeed(loaded),false);assert.equal(forced?E.resolveDeath(loaded,'hana','battle'):E.chooseHeir(loaded,'hana'),false);assert.deepEqual(loaded,before);
 if(expected===0){assert.deepEqual(E.reachable(loaded),[]);assert.equal(E.act(loaded,2,8),false);assert.equal(E.scheduleStep(loaded),false);assert.deepEqual(loaded,before);}
 else{const a=army(loaded),target=loaded.map.find(t=>E.legal(loaded,t.x,t.y,a.id));assert.ok(target);const cost=E.actionCost(loaded,target.x,target.y,a.id);assert.equal(E.act(loaded,target.x,target.y,a.id),true);assert.equal(a.ap,expected-cost);assert.equal(army(E.migrate(loaded)).ap,expected-cost);}
});

for(const forced of [false,true])for(const retainOldArmy of [false,true])test(`${forced?'forced':'voluntary'} accession retains existing heir army expenditure ${retainOldArmy?'with':'without'} a predecessor banner`,()=>{
 const s=opening(8);assert.equal(E.scheduleStep(s),true);assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);const heirArmy=army(s,'ren');assert.equal(heirArmy.ap,6);
 const target=s.map.find(t=>E.legal(s,t.x,t.y,heirArmy.id)&&E.distance(t,army(s,'hana'))<=1);assert.ok(target);assert.equal(E.act(s,target.x,target.y,heirArmy.id),true);const expected=heirArmy.ap;
 // Declared missing-predecessor-banner fixture covers the no-transfer branch.
 if(!retainOldArmy){
  local(s,()=>{s.armies=s.armies.filter(a=>a.leaderId!=='hana');});
  // Existing presence policy requires a located ruler court; do not invent a
  // succession or replenish the heir's banner when that court is absent.
  assert.equal(E.successionReadiness(s).ready,false);const before=copy(s);
  if(forced){assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(s.campaign.ended,true);assert.equal(s.ruler,'hana');}else{assert.equal(E.succeed(s),false);assert.deepEqual(s,before);}
  assert.equal(army(s,'ren').ap,expected);assert.equal(army(E.migrate(s),'ren').ap,expected);return;
 }
 inherit(s,forced);const loaded=roundtrip(s,expected);assert.equal(army(loaded).id,heirArmy.id);assert.equal(loaded.armies.length,1);assert.equal(p(loaded).initiative.status,'ended');
});

for(const forced of [false,true])test(`${forced?'forced':'voluntary'} governor accession preserves its consumed role time before ending the office`,()=>{
 const s=opening(4);assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);for(let i=0;i<3;i++)assert.equal(E.scheduleStep(s,{wait:false}),true);
 const task=s.appointments.items[0],expected=task.actor.ap;assert.ok(expected<4);assert.equal(army(s).ap,4);assert.equal(p(s).initiative,undefined,'governor has no invented personal pool');
 inherit(s,forced);roundtrip(s,expected);assert.equal(task.status,'ended');assert.equal(task.actor.ap,expected);
});

test('annual fatal succession captures current-year authority before terminal cleanup changes an old activity date',()=>{
 const s=illnessFixture({stage:'ill'});resolveIllnessEvent(s);assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(E.scheduleStep(s),true);assert.equal(E.scheduleStep(s),true);const beforeYear=s.year,remaining=army(s).ap;assert.equal(p(s).initiative.actor.ap,0);assert.equal(p(s).initiative.actor.year,beforeYear);
 s.rng=1;assert.equal(E.endYear(s),true);assert.equal(s.year,beforeYear+1);assert.equal(s.ruler,'ren');assert.equal(p(s,'hana').deathCause,'illness');roundtrip(s,remaining);assert.equal(p(s).initiative.status,'ended');
});

test('succession revokes unused personal funds once without restoring the consumed time',()=>{
 const s=opening(8);assert.equal(E.manageInitiative(s,'ren','fund20'),true);assert.equal(E.scheduleStep(s),true);const gold=s.gold,refund=p(s).initiative.funds;inherit(s,false);roundtrip(s,6);assert.equal(s.gold,gold+refund);assert.equal(p(s).initiative.funds,0);assert.equal(p(s).initiative.spent,5);const before=copy(s);assert.equal(E.succeed(s),false);assert.deepEqual(s,before);
});


// Declared adult Aki isolates ordinary replacement from designated accession.
// Recruitment, governor dispatch/removal/recall use their real public costs.
for(const state of ['pending','holding','returned'])test(`ordinary replacement respects ${state} governor responsibility and remaining time`,()=>{
 const s=E.fresh({actions:4,seed:614923});p(s,'aki').age=18;E.startKnowledge(s);
 assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);
 assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0}),true);const task=s.appointments.items[0];
 if(state!=='pending'){
  assert.equal(E.scheduleStep(s,{wait:false}),true);assert.equal(task.status,'active');
  assert.equal(E.removeDefence(s,task.id,state==='returned'),true);assert.equal(E.scheduleStep(s,{wait:false}),true);
  assert.equal(task.status,state==='returned'?'ended':'holding');
 }
 assert.doesNotThrow(()=>E.migrate(s));const ap=task.actor.ap;
 assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(s.ruler,'hana');assert.equal(s.campaign.ended,false);
 if(state==='returned'){
  assert.equal(p(s,'aki').role,'Commander');assert.equal(p(s,'aki').initiative.actor.ap,0);assert.equal(army(s,'aki').ap,0);assert.equal(task.actor.ap,ap);
 }else{
  assert.equal(army(s,'aki'),undefined);assert.equal(p(s,'aki').role,'Child');assert.equal(task.status,state);assert.equal(task.actor.ap,ap);
 }
 const loaded=E.migrate(s);assert.equal(Boolean(army(loaded,'aki')),state==='returned');const before=copy(loaded);assert.equal(E.resolveDeath(loaded,'ren','battle'),false);assert.deepEqual(loaded,before);
});
