import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as A from '../dist/appointments.mjs';
import {yearFamily} from '../dist/family.mjs';
import {remainingRoleActions} from '../dist/action-time.mjs';
const copy=structuredClone,ren=s=>E.person(s,'ren'),local=(s,fn)=>E.observe(s,fn,{remote:false});
const valid=s=>{const before=copy(s);const loaded=E.migrate(s);assert.deepEqual(s,before);return loaded;};
const states=['pending','active','holding','recall-pending','recalling','ended'];
// State edges use public direction/delivery actions. Resentment and advance
// warning in these tests are declared thresholds, not earned political play.
function governor(actions,state,{heir=false}={}){
 const s=E.fresh({fog:false,actions,seed:614923});E.startKnowledge(s);
 if(heir)assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);
 assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:20}),true);
 const a=s.appointments.items[0];
 if(state!=='pending')assert.equal(E.scheduleStep(s),true);
 if(['holding','recall-pending','recalling','ended'].includes(state)){
  assert.equal(local(s,()=>A.endAppointment(s,a.id,state!=='holding')),true);
  if(state!=='recall-pending')assert.equal(local(s,()=>A.applyAppointmentOrder(s,s.appointments.orders.at(-1))),true);
  if(state==='ended')assert.equal(E.scheduleStep(s,{wait:false}),true);
 }
 assert.equal(a.status,state==='recall-pending'?'active':state);valid(s);return {s,a};
}
for(const actions of [4,8,12])for(const state of states)for(const transition of ['exile','death'])test(`${actions} AP ${state} governor ${transition} closes authority before autosave`,()=>{
 const {s,a}=governor(actions,state);local(s,()=>ren(s).resentment=80);valid(s);
 const before=copy(a),gold=s.gold,remaining=remainingRoleActions(s,ren(s)),pending=copy(s.appointments.orders.filter(o=>o.status==='pending'));
 const position={x:a.actor.x,y:a.actor.y};
 assert.equal(transition==='exile'?local(s,()=>E.resolveClaim(s,'ren','exile')):E.resolveDeath(s,'ren','battle'),true);
 assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(a.spent,before.spent+before.funds);assert.equal(a.budget,a.spent);
 assert.deepEqual({x:a.actor.x,y:a.actor.y},position);assert.equal(s.cities.some(c=>c.governorId==='ren'),false);assert.equal(s.actionTime.ren.pool,null);
 assert.equal(remainingRoleActions(s,ren(s)),remaining);assert.equal(s.gold,gold);assert.deepEqual(s.appointments.orders.filter(o=>o.status==='pending'),pending);
 let loaded=valid(valid(s));const frozen=copy(loaded);
 assert.equal(transition==='exile'?E.resolveClaim(loaded,'ren','exile'):E.resolveDeath(loaded,'ren','battle'),false);assert.deepEqual(loaded,frozen);
 // A queued courier learns the terminal state at delivery; it cannot revive it.
 for(const order of loaded.appointments.orders.filter(o=>o.status==='pending')){assert.equal(A.applyAppointmentOrder(loaded,order),true);assert.equal(A.applyAppointmentOrder(loaded,order),false);}
 assert.equal(loaded.appointments.items[0].status,'ended');valid(loaded);
});
for(const state of states)for(const forced of [false,true])test(`${state} governor ${forced?'fatal':'voluntary'} accession refunds authority without regenerating time`,()=>{
 const {s,a}=governor(8,state,{heir:true}),remaining=remainingRoleActions(s,ren(s)),gold=s.gold,funds=a.funds;
 assert.equal(forced?E.resolveDeath(s,'hana','battle'):local(s,()=>E.succeed(s)),true);
 assert.equal(s.ruler,'ren');assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(s.gold,gold+funds);assert.equal(s.appointments.orders.some(o=>o.appointmentId===a.id&&o.status==='pending'),false);
 assert.ok(s.armies.find(a=>a.leaderId==='ren').ap<=remaining);valid(valid(s));
});
test('pending central increase returns once on receipt after exile; carried funds stay lost',()=>{
 const {s,a}=governor(8,'active');local(s,()=>ren(s).resentment=80);
 assert.equal(local(s,()=>A.reviseAppointment(s,a.id,{budget:40})),true);const o=s.appointments.orders.at(-1),gold=s.gold,reserve=o.reserved,carried=a.funds,spent=a.spent;
 assert.ok(reserve>0);assert.equal(local(s,()=>E.resolveClaim(s,'ren','exile')),true);
 assert.equal(a.spent,spent+carried);assert.equal(s.gold,gold);assert.equal(o.status,'pending');assert.equal(o.reserved,reserve);valid(s);
 assert.equal(local(s,()=>A.applyAppointmentOrder(s,o)),true);assert.equal(s.gold,gold+reserve);assert.equal(o.status,'cancelled');assert.equal(o.reserved,0);const before=copy(s);assert.equal(A.applyAppointmentOrder(s,o),false);assert.deepEqual(s,before);valid(valid(s));
});
for(const kind of ['defend','explore','campaign'])for(const transition of ['exile','death'])test(`${kind} commander ${transition} immediately ends exclusive army responsibility`,()=>{
 const s=E.fresh({fog:false,actions:8,seed:614923});E.startKnowledge(s);assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);
 const issue=kind==='defend'?()=>E.issueDefence(s,'ren','willow-home',{budget:10}):kind==='explore'?()=>E.issueExploration(s,'ren','willow-home',{budget:10,objective:{x:1,y:8,radius:2}}):()=>E.issueCampaign(s,'ren','cedar-keep',{budget:10});
 assert.equal(issue(),true);const a=s.appointments.items[0];local(s,()=>ren(s).resentment=80);valid(s);
 assert.equal(transition==='exile'?local(s,()=>E.resolveClaim(s,'ren','exile')):E.resolveDeath(s,'ren','battle'),true);assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(a.spent,10);assert.equal(s.armies.some(a=>a.leaderId==='ren'),false);valid(valid(s));
});

for(const state of states)test(`${state} governor rebellion immediately closes its old authority and preserves the physical origin`,()=>{
 const {s,a}=governor(8,state);local(s,()=>Object.assign(ren(s),{resentment:100,warned:true,warningYear:0}));valid(s);
 const original=copy(a.actor),origin=copy(E.personLocation(s,'ren')),funds=a.funds,spent=a.spent;
 // A declared already-warned threshold drives the ordinary annual family rule.
 s.rng=10000;yearFamily(s);assert.equal(ren(s).role,'Rebel');assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(a.spent,spent+funds);assert.equal(s.actionTime.ren.pool,null);
 const rebel=s.enemies.find(e=>e.leaderId==='ren');assert.ok(rebel);assert.ok(E.distance(rebel,origin)<=1);assert.deepEqual({x:a.actor.x,y:a.actor.y},{x:original.x,y:original.y});valid(valid(s));
});
test('unseen governor death settles actual authority while the ruler retains the dated office until receipt',()=>{
 const {s,a}=governor(12,'active');local(s,()=>{for(const t of s.map){t.terrain='plain';t.road=true;}s.enemies=[];});
 for(const t of E.pathTo(s,9,2,'willow'))assert.equal(E.act(s,t.x,t.y,'willow'),true);
 assert.equal(E.remotePerson(s,'ren'),true);const known=E.knowledgeView(s),origin=copy(a.actor),gold=s.gold;
 assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(s.gold,gold);assert.deepEqual(a.actor,origin);
 const after=E.knowledgeView(s);assert.deepEqual(after.people,known.people);assert.deepEqual(after.appointments,known.appointments);assert.deepEqual(after.cities,known.cities);assert.equal(after.gold,known.gold);
 let loaded=valid(valid(s));const reports=loaded.knowledge.reports.filter(r=>!r.received);assert.ok(reports.length);const sealed=copy(reports);
 loaded.year=Math.max(...reports.map(r=>r.arrivalYear));E.deliverReports(loaded);assert.equal(E.person(E.knowledgeView(loaded),'ren').role,'Deceased');assert.equal(E.knowledgeView(loaded).appointments.items[0].status,'ended');
 for(const r of sealed)assert.deepEqual(loaded.knowledge.reports.find(x=>x.id===r.id).patches,r.patches);valid(loaded);
});
