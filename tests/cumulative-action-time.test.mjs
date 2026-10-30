import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {roleTime,remainingRoleActions} from '../dist/action-time.mjs';
const copy=structuredClone,p=s=>E.person(s,'ren'),army=(s,id='ren')=>s.armies.find(a=>a.leaderId===id);
function fresh(actions){const s=E.fresh({actions,seed:614923});E.startKnowledge(s);return s;}
function returnFromOffice(s){
 assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);assert.equal(E.scheduleStep(s),true);
 const task=s.appointments.items.find(a=>a.personId==='ren');assert.equal(E.removeDefence(s,task.id,true),true);assert.equal(E.scheduleStep(s),true);
 assert.equal(task.status,'ended');return task;
}
function conserved(s,spent){assert.equal(roleTime(s,p(s)).spent,spent);assert.equal(remainingRoleActions(s,p(s)),s.settings.actions-spent);assert.doesNotThrow(()=>E.migrate(s));}
for(const actions of [4,8,12])for(const destination of ['army','governor','succession','forced'])test(`cumulative governor and personal work survives ${destination} handoff at ${actions} AP`,()=>{
 const s=fresh(actions);if(destination==='succession'||destination==='forced')assert.equal(E.chooseHeir(s,'ren'),true);
 const task=returnFromOffice(s);assert.equal(task.history.filter(r=>r.year===1).reduce((n,r)=>n+r.ap,0),2);
 assert.equal(p(s).initiative.history.reduce((n,r)=>n+r.ap,0),2);conserved(s,4);
 const loaded=E.migrate(s);conserved(loaded,4);
 if(destination==='army')assert.equal(E.recruitArmy(loaded,'ren','willow-home'),true);
 else if(destination==='governor'){assert.equal(E.issueGovernor(loaded,'ren','willow-home',{budget:0}),true);assert.equal(loaded.appointments.items[0].actor.ap,actions-4);}
 else {if(destination==='succession')loaded.court=1; // Declared decision allowance isolates time from the separate court budget.
 assert.equal(destination==='forced'?E.resolveDeath(loaded,'hana','battle'):E.succeed(loaded),true);}
 if(destination!=='governor')assert.equal(army(loaded).ap,actions-4);
 conserved(loaded,4);const again=E.migrate(loaded);conserved(again,4);
 const before=copy(again);assert.equal(destination==='army'?E.recruitArmy(again,'ren','willow-home'):destination==='governor'?E.issueGovernor(again,'ren','willow-home',{budget:0}):E.succeed(again),false);assert.deepEqual(again,before);
 if(destination!=='governor'&&actions>4){const a=army(again),tile=again.map.find(t=>E.legal(again,t.x,t.y,a.id));assert.ok(tile);const cost=E.actionCost(again,tile.x,tile.y,a.id);assert.equal(E.act(again,tile.x,tile.y,a.id),true);assert.equal(a.ap,actions-4-cost);conserved(again,4+cost);}
});
for(const actions of [4,8,12])test(`personal→governor→personal→governor never counts transferred limits twice at ${actions} AP`,()=>{
 const s=fresh(actions);assert.equal(E.scheduleStep(s),true);conserved(s,2);
 const a=returnFromOffice(s);conserved(s,4);
 assert.equal(E.manageInitiative(s,'ren','resume'),true);if(actions>4)assert.equal(E.scheduleStep(s,{wait:false}),true);
 const spent=roleTime(s,p(s)).spent;assert.equal(spent,Math.min(actions,6));s.court=1; // Declared decision allowance for the next responsibility.
 assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);assert.equal(a.actor.ap,actions-spent);conserved(s,spent);
 if(a.actor.ap){E.scheduleStep(s,{wait:false});conserved(s,spent+1);}
});
for(const actions of [4,8,12])test(`old saves reconstruct actual recorded duty costs without adding transferred ceilings at ${actions} AP`,()=>{
 const s=fresh(actions);returnFromOffice(s);delete s.actionTime;const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);conserved(loaded,4);
 assert.equal(E.recruitArmy(loaded,'ren','willow-home'),true);assert.equal(army(loaded).ap,actions-4);conserved(loaded,4);
});
for(const actions of [4,8,12])test(`ordinary replacement carries cumulative governor and study spending at ${actions} AP`,()=>{
 const s=fresh(actions);const aki=E.person(s,'aki');aki.age=18;assert.equal(E.recruitArmy(s,'aki','willow-home'),true);
 returnFromOffice(s);conserved(s,4);assert.equal(E.resolveDeath(s,'aki','battle'),true);assert.equal(army(s).ap,actions-4);conserved(E.migrate(s),4);
});
for(const actions of [4,8,12])test(`a real year boundary refreshes role time once at ${actions} AP`,()=>{
 const s=fresh(actions);s.enemies=[]; // Quiet-year fixture isolates annual refresh from a possible fatal attack.
 returnFromOffice(s);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.endYear(s),true);assert.equal(s.year,2);assert.equal(army(s).ap,actions);conserved(s,0);
});
for(const mutation of [s=>s.actionTime=[],s=>s.actionTime.ren.spent=-1,s=>s.actionTime.ren.personalSpent=5,s=>s.actionTime.ren.year=2,s=>s.actionTime.ren.pool.ap=99,s=>s.actionTime.ren.pool.kind='imaginary',s=>s.actionTime.ren.extra=true])test(`malformed cumulative time rejects atomically ${mutation}`,()=>{
 const s=fresh(8);returnFromOffice(s);mutation(s);const before=copy(s);assert.throws(()=>E.migrate(s),/Saved action time/);assert.deepEqual(s,before);
});
test('private authority ledger never becomes a report or court memory',()=>{
 const s=fresh(8);returnFromOffice(s);assert.ok(s.actionTime);assert.equal(E.knowledgeView(s).actionTime,undefined);assert.equal(s.knowledge.state.actionTime,undefined);
 assert.ok(s.knowledge.reports.every(r=>r.patches.every(p=>p.path[0]!=='actionTime')));assert.doesNotThrow(()=>E.migrate(s));
});
for(const actions of [4,8,12])for(const forced of [false,true])test(`existing heir army keeps cumulative duty and movement expenditure on ${forced?'fatal':'voluntary'} succession at ${actions} AP`,()=>{
 const s=fresh(actions);assert.equal(E.chooseHeir(s,'ren'),true);returnFromOffice(s);s.court=2; // Explicit decision allowance; AP/resources are never injected.
 assert.equal(E.recruitArmy(s,'ren','willow-home'),true);const a=army(s);let spent=4;
 if(actions>4){const tile=s.map.find(t=>E.legal(s,t.x,t.y,a.id)&&E.distance(t,army(s,'hana'))<=1);assert.ok(tile);spent+=E.actionCost(s,tile.x,tile.y,a.id);assert.equal(E.act(s,tile.x,tile.y,a.id),true);}
 conserved(s,spent);assert.equal(forced?E.resolveDeath(s,'hana','battle'):E.succeed(s),true);assert.equal(army(s).id,a.id);assert.equal(a.ap,actions-spent);conserved(E.migrate(s),spent);
});
test('ordinary governor actions continue after annual refresh with one new shared allowance',()=>{
 const s=fresh(8);s.enemies=[];assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);assert.equal(E.endYear(s),true);const task=s.appointments.items[0];assert.equal(task.actor.ap,8);conserved(s,0);if(s.event)assert.equal(E.resolveEvent(s,s.event.choices[0].id),true);
 assert.equal(E.removeDefence(s,task.id,true),true);assert.equal(E.scheduleStep(s),true);conserved(s,3);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(army(s).ap,5);conserved(E.migrate(s),3);
});
test('ledger survives pruned historical narratives without crediting forgotten actions',()=>{
 const s=fresh(8);returnFromOffice(s);const task=s.appointments.items[0];task.history=[];p(s).initiative.history=[];
 const loaded=E.migrate(s);conserved(loaded,4);assert.equal(E.recruitArmy(loaded,'ren','willow-home'),true);assert.equal(army(loaded).ap,4);conserved(loaded,4);
});
