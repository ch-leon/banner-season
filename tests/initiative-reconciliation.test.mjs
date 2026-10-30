import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {yearFamily} from '../dist/family.mjs';
import {remainingRoleActions} from '../dist/action-time.mjs';
const copy=structuredClone,p=s=>E.person(s,'ren'),local=(s,fn)=>E.observe(s,fn,{remote:false});
const valid=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);return loaded;};
function fresh(actions=8){const s=E.fresh({fog:false,actions,seed:614923});s.enemies=[];E.startKnowledge(s);return s;}
function resolve(s){if(s.event)assert.equal(local(s,()=>E.resolveEvent(s,s.event.choices[0].id)),true);}
function warn(s,year=s.year){local(s,()=>Object.assign(p(s),{resentment:100,warned:true,warningYear:year}));valid(s);}
function opening(actions){const s=fresh(actions);assert.equal(local(s,()=>E.choosePersonalGoal(s,'ren','study')),true);assert.equal(E.manageInitiative(s,'ren','fund20'),true);assert.equal(E.scheduleStep(s),true);assert.equal(E.scheduleStep(s),true);return s;}
function annualRebellion(actions){const s=opening(actions);warn(s);assert.equal(E.endYear(s),true);resolve(s);assert.equal(p(s).role,'Rebel');assert.equal(p(s).initiative.status,'ended');valid(s);return s;}
function assertProgress(r,before){for(const key of ['home','activity','targetId','attribute','practice','experience','budget','spent','funds','proposal','lastVisitYear'])assert.deepEqual(r[key],before[key],key);assert.deepEqual(r.history.slice(0,-1),before.history);assert.equal(r.history.at(-1).action,'resume');}

// Unrelated opening NPCs are removed to isolate lifecycle accounting.
// Resentment/advance warnings are declared thresholds, never earned politics.
for(const actions of [4,8,12])for(const waits of [0,1])test(`${actions} AP paid pardon after ${waits} rebel turns restores the existing dated activity with shared time`,()=>{
 const s=annualRebellion(actions);for(let i=0;i<waits;i++)assert.equal(E.scheduleStep(s),true);const banner=copy(s.enemies.find(e=>e.leaderId==='ren')),before=copy(p(s)),goals=copy(s.personalGoals),gold=s.gold,court=s.court;
 assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assert.equal(p(s).role,'Child');assert.equal(p(s).initiative.status,'active');assertProgress(p(s).initiative,before.initiative);assert.deepEqual(p(s).attrs,before.attrs);assert.deepEqual(s.personalGoals,goals);assert.equal(s.gold,gold-20);assert.equal(s.court,court-1);
 assert.deepEqual({x:p(s).initiative.actor.x,y:p(s).initiative.actor.y},{x:banner.x,y:banner.y});assert.equal(p(s).initiative.actor.ap,Math.min(4,banner.ap));assert.equal(s.actionTime.ren.spent,actions-banner.ap);
 let loaded=valid(valid(s));const frozen=copy(loaded);assert.equal(E.resolveClaim(loaded,'ren','pardon'),false);assert.equal(E.manageInitiative(loaded,'ren','resume'),false);assert.deepEqual(loaded,frozen);
 if(p(loaded).initiative.actor.ap>=2){assert.equal(E.scheduleStep(loaded),true);assert.equal(p(loaded).initiative.actor.ap,frozen.people.find(p=>p.id==='ren').initiative.actor.ap-2);valid(loaded);}
});
for(const actions of [4,8,12])for(const studyTurns of [0,1,2])test(`${actions} AP same-year reconciliation never refills ${studyTurns} prior study turns`,()=>{
 const s=fresh(actions);assert.equal(E.manageInitiative(s,'ren','fund20'),true);for(let i=0;i<studyTurns;i++)assert.equal(E.scheduleStep(s),true);const remaining=remainingRoleActions(s,p(s)),personal=p(s).initiative.actor.ap;
 warn(s,0);yearFamily(s);assert.equal(p(s).role,'Rebel');const progress=copy(p(s).initiative),gold=s.gold;
 assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assertProgress(p(s).initiative,progress);assert.equal(p(s).initiative.actor.ap,personal);assert.equal(remainingRoleActions(s,p(s)),remaining);assert.equal(s.gold,gold-20);valid(valid(s));
});
for(const actions of [4,8,12])test(`${actions} AP repeated same-year rebellion adds rebel spending without repeating personal rewards or money`,()=>{
 const s=fresh(actions);assert.equal(E.manageInitiative(s,'ren','fund10'),true);E.scheduleStep(s);warn(s,0);yearFamily(s);E.scheduleStep(s);assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);
 const first=copy(p(s).initiative),spent=s.actionTime.ren.spent;assert.equal(spent,4);assert.equal(first.actor.ap,Math.min(2,actions-4));
 // Two court decisions were used; a second actual pardon consumes the third.
 warn(s,0);yearFamily(s);assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assert.equal(s.actionTime.ren.spent,spent);assert.equal(p(s).initiative.actor.ap,first.actor.ap);assert.equal(p(s).initiative.spent,first.spent);assert.equal(p(s).initiative.experience,first.experience);valid(valid(s));
});

test('a paid estate reconciliation retains paused progress and a later local role change can resume it',()=>{
 const s=fresh(8);assert.equal(E.manageInitiative(s,'ren','fund10'),true);E.scheduleStep(s);assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);E.scheduleStep(s,{wait:false});E.scheduleStep(s,{wait:false});warn(s,0);yearFamily(s);assert.equal(p(s).role,'Rebel');const before=copy(p(s).initiative);
 assert.equal(local(s,()=>E.resolveClaim(s,'ren','grant')),true);assert.equal(p(s).role,'Governor');assert.equal(p(s).initiative.status,'paused');assert.equal(p(s).initiative.practice,before.practice);assert.equal(p(s).initiative.spent,before.spent);assert.equal(E.initiativeView(s,'ren').actions.resume.allowed,false);valid(s);
 assert.equal(E.endYear(s),true);resolve(s);assert.equal(local(s,()=>E.assignRole(s,'ren','Child')),true);const ap=p(s).initiative.actor.ap;assert.equal(E.manageInitiative(s,'ren','resume'),true);assert.equal(p(s).initiative.actor.ap,ap);valid(valid(s));
});

test('earned lifelong study reward stays claimed through rebellion and pardon',()=>{
 const s=opening(8);assert.equal(E.endYear(s),true);resolve(s);assert.equal(E.manageInitiative(s,'ren','fund20'),true);E.scheduleStep(s);E.scheduleStep(s);assert.equal(local(s,()=>E.claimPersonalGoal(s,'ren')),true);const goal=copy(s.personalGoals.goals.find(g=>g.personId==='ren')),skills=copy(p(s).attrs);
 warn(s);assert.equal(E.endYear(s),true);resolve(s);assert.equal(p(s).role,'Rebel');assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assert.deepEqual(s.personalGoals.goals.find(g=>g.personId==='ren'),goal);assert.deepEqual(p(s).attrs,skills);const before=copy(s);assert.equal(E.claimPersonalGoal(s,'ren'),false);assert.deepEqual(s,before);valid(valid(s));
});

for(const actions of [4,8,12])test(`${actions} AP previously reconciled ended save recovers only through an explicit paid resume`,()=>{
 const s=annualRebellion(actions),oldRecord=copy(p(s).initiative),oldTime=copy(s.actionTime.ren);assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);
 // Compatibility fixture for the previously generated bug: paid Child role,
 // but exactly the pre-pardon ended activity and accounting were retained.
 local(s,()=>{p(s).initiative=oldRecord;s.actionTime.ren=oldTime;});let loaded=valid(valid(s));const before=copy(loaded);for(let i=0;i<3;i++){E.initiativeView(loaded,'ren');E.knowledgeView(loaded);}assert.deepEqual(loaded,before);for(const action of ['fund10','pause','decline']){assert.equal(E.manageInitiative(loaded,'ren',action),false);assert.deepEqual(loaded,before);}
 assert.equal(E.manageInitiative(loaded,'ren','resume'),true);assert.equal(p(loaded).initiative.status,'active');assert.equal(p(loaded).initiative.actor.ap,oldRecord.actor.ap);assert.equal(loaded.gold,before.gold);assert.equal(loaded.court,before.court-1);assertProgress(p(loaded).initiative,oldRecord);valid(loaded);
 const restored=copy(loaded);assert.equal(E.manageInitiative(loaded,'ren','resume'),false);assert.deepEqual(loaded,restored);assert.equal(E.endYear(loaded),true);resolve(loaded);assert.equal(p(loaded).initiative.actor.ap,4);assert.equal(p(loaded).initiative.status,'active');valid(valid(loaded));
});
for(const state of ['deceased','exiled','ruler'])test(`truly unavailable ${state} activity cannot be restored by management`,()=>{
 const s=fresh();E.manageInitiative(s,'ren','fund10');E.scheduleStep(s);
 if(state==='deceased')assert.equal(E.resolveDeath(s,'ren','battle'),true);
 if(state==='exiled'){local(s,()=>p(s).resentment=80);assert.equal(local(s,()=>E.resolveClaim(s,'ren','exile')),true);}
 if(state==='ruler'){assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(local(s,()=>E.succeed(s)),true);}
 assert.equal(p(s).initiative.status,'ended');const before=copy(s);assert.equal(E.manageInitiative(s,'ren','resume'),false);assert.equal(E.manageInitiative(s,'ren','fund10'),false);assert.deepEqual(s,before);valid(valid(s));
});
test('a failed rebellion with no legal banner position cannot terminate eligible activity',()=>{
 const s=fresh();E.manageInitiative(s,'ren','fund10');E.scheduleStep(s);warn(s,0);local(s,()=>{for(const t of s.map)t.terrain='mountain';});const r=copy(p(s).initiative),gold=s.gold;
 yearFamily(s);assert.equal(p(s).role,'Child');assert.deepEqual(p(s).initiative,r);assert.equal(s.gold,gold);valid(valid(s));
});

test('a remote rebel cannot use pardon to gain free personal management or reveal new facts',()=>{
 const s=annualRebellion(12);local(s,()=>{for(const t of s.map){t.terrain='plain';t.road=true;}});
 const route=E.pathTo(s,8,2,'willow');assert.ok(route.length);for(const t of route)assert.equal(E.act(s,t.x,t.y,'willow'),true);assert.equal(E.remotePerson(s,'ren'),true);const before=copy(s);
 assert.equal(E.resolveClaim(s,'ren','pardon'),false);assert.equal(E.manageInitiative(s,'ren','resume'),false);assert.deepEqual(s,before);valid(valid(s));
});
