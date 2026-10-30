import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {initiativeVisitFixture} from './initiatives-fixtures.mjs';
const copy=structuredClone;
function returned(){const s=E.fresh({actions:8,seed:614923});E.startKnowledge(s);assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);assert.equal(E.scheduleStep(s),true);assert.equal(E.removeDefence(s,s.appointments.items[0].id,true),true);assert.equal(E.scheduleStep(s),true);assert.equal(E.person(s,'ren').initiative.actor.ap,2);assert.doesNotThrow(()=>E.migrate(s));return s;}
function atomic(s,pattern=/Saved action time/){const before=copy(s);assert.throws(()=>E.migrate(s),pattern);assert.deepEqual(s,before);}
const corruptPersonal={
 'foreign army':s=>s.actionTime.ren.pool={kind:'army',id:'willow',ap:4},
 'missing army':s=>s.actionTime.ren.pool={kind:'army',id:'missing-army',ap:4},
 'missing governor':s=>s.actionTime.ren.pool={kind:'governor',id:'missing-governor',ap:4},
 'ended governor instead of active study':s=>s.actionTime.ren.pool={kind:'governor',id:s.appointments.items[0].id,ap:6},
 'foreign personal identity':s=>s.actionTime.ren.pool.id='hana',
 'missing personal identity':s=>s.actionTime.ren.pool.id='missing-person',
 'baseline below current actor':s=>s.actionTime.ren.pool.ap=1,
 'baseline forgetting retained study':s=>s.actionTime.ren.pool.ap=2,
 'baseline beyond personal allowance':s=>s.actionTime.ren.pool.ap=5,
 'erased live pool':s=>s.actionTime.ren.pool=null,
 'settled but unbound live actor':s=>{s.actionTime.ren.spent=4;s.actionTime.ren.personalSpent=2;s.actionTime.ren.pool=null;},
 'overspent total plus baseline':s=>s.actionTime.ren.spent=6,
 'overspent personal plus baseline':s=>s.actionTime.ren.personalSpent=2,
 'missing personal actor':s=>delete E.person(s,'ren').initiative,
};
for(const [name,change] of Object.entries(corruptPersonal))test(`import atomically rejects ${name}`,()=>{const s=returned();change(s);atomic(s);});
for(const kind of ['army','governor'])for(const corruption of ['foreign','missing','low','null','wrong-kind'])test(`${kind} pool ${corruption} cannot discard its pending expenditure`,()=>{
 const s=returned();if(kind==='army'){assert.equal(E.recruitArmy(s,'ren','willow-home'),true);const a=s.armies.find(a=>a.leaderId==='ren'),tile=s.map.find(t=>E.legal(s,t.x,t.y,a.id));assert.ok(tile);assert.equal(E.act(s,tile.x,tile.y,a.id),true);}else{assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0}),true);assert.equal(E.scheduleStep(s,{wait:false}),true);}
 assert.doesNotThrow(()=>E.migrate(s));const r=s.actionTime.ren;
 if(corruption==='foreign')r.pool.id=kind==='army'?'willow':'a-foreign-appointment';
 if(corruption==='missing')r.pool.id='absent';
 if(corruption==='low')r.pool.ap=0;
 if(corruption==='null')r.pool=null;
 if(corruption==='wrong-kind')r.pool={kind:'personal',id:'ren',ap:2};
 atomic(s);
});
test('an existing governor owned by another adult is not a usable ledger pool',()=>{
 const s=returned();E.person(s,'aki').age=18;assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0}),true);assert.doesNotThrow(()=>E.migrate(s));const a=s.appointments.items.find(a=>a.personId==='aki');s.actionTime.ren.pool={kind:'governor',id:a.id,ap:4};atomic(s);
});
for(const place of ['root','nested-person','report-value','memory'])test(`private execution ledger contamination in received ${place} is rejected`,()=>{
 const s=returned();
 if(place==='root')s.knowledge.state.actionTime=copy(s.actionTime);
 if(place==='nested-person')s.knowledge.state.people.ren.actionTime=copy(s.actionTime.ren);
 if(place==='report-value'){const seq=++s.knowledge.sequence;s.knowledge.reports.push({id:`bad-private-${seq}`,seq,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+1,source:'ren',text:'Private ledger contamination.',patches:[{path:['people','ren'],present:true,value:{...copy(s.knowledge.state.people.ren),actionTime:copy(s.actionTime.ren)}}],entries:[],received:false});}
 if(place==='memory'){s.knowledge.actionTime=copy(s.actionTime);}
 atomic(s,/Saved reports or ruler knowledge/);
});
for(const actions of [4,8,12])test(`valid ${actions}-action old save and repeated migrations retain cumulative authority without rebuilding knowledge`,()=>{
 const s=E.fresh({actions,seed:614923});E.startKnowledge(s);E.issueGovernor(s,'ren','willow-home',{budget:0});E.scheduleStep(s);E.removeDefence(s,s.appointments.items[0].id,true);E.scheduleStep(s);delete s.actionTime;const knowledge=copy(s.knowledge),before=copy(s);let loaded=E.migrate(s);loaded=E.migrate(loaded);assert.deepEqual(s,before);assert.deepEqual(loaded.knowledge,knowledge);assert.equal(loaded.actionTime,undefined);assert.equal(E.recruitArmy(loaded,'ren','willow-home'),true);assert.equal(loaded.armies.find(a=>a.leaderId==='ren').ap,actions-4);assert.doesNotThrow(()=>E.migrate(loaded));
});
test('valid delayed and partial personal evidence is independent of actual ledger validation',()=>{
 const s=initiativeVisitFixture();E.scheduleStep(s,{wait:false});assert.ok(s.knowledge.reports.some(r=>!r.received));const knowledge=copy(s.knowledge),characters=copy(s.characterKnowledge),ledger=copy(s.actionTime);const loaded=E.migrate(s);assert.deepEqual(loaded.knowledge,knowledge);assert.deepEqual(loaded.characterKnowledge,characters);assert.deepEqual(loaded.actionTime,ledger);assert.equal(E.knowledgeView(loaded).actionTime,undefined);
});
test('legitimate terminal cleanup detaches the actor and reloads without requiring a dead army',()=>{
 const s=returned();assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(s.actionTime.ren.pool,null);assert.doesNotThrow(()=>E.migrate(s));
});
for(const pool of [null,{kind:'personal',id:'ren',ap:0}])test(`an older forged account cannot detach current personal spending: ${JSON.stringify(pool)}`,()=>{
 const s=E.fresh({actions:8,seed:614923});s.enemies=[];E.startKnowledge(s);E.scheduleStep(s);assert.equal(E.endYear(s),true);if(s.event)E.resolveEvent(s,s.event.choices[0].id);E.scheduleStep(s);assert.equal(E.person(s,'ren').initiative.actor.ap,2);assert.doesNotThrow(()=>E.migrate(s));s.actionTime.ren={year:1,spent:4,personalSpent:4,pool};atomic(s);
});
test('a paused old personal account can be settled when terminal cleanup advances its actor date',async()=>{
 const {stopAdultInitiative}=await import('../dist/adult-initiative.mjs');const s=returned();s.year++; // Declared interrupted annual-cleanup fixture, before normal refresh.
 stopAdultInitiative(s,E.person(s,'ren'));assert.equal(s.actionTime.ren.year,s.year);assert.equal(s.actionTime.ren.pool,null);assert.doesNotThrow(()=>E.migrate(s));
});
test('admitted ledgerless legacy overspending exhausts time without poisoning the next handoff',()=>{
 const s=returned(),task=s.appointments.items[0];delete s.actionTime;
 // Declared historical-overdraw fixture; no claim this trace was naturally
 // earned in the current build. Older ledgerless validation admits these costs.
 const cost=copy(task.history.find(r=>r.ap===1));for(let i=0;i<8;i++)task.history.push(copy(cost));
 const loaded=E.migrate(s);assert.equal(E.recruitArmy(loaded,'ren','willow-home'),true);assert.equal(loaded.armies.find(a=>a.leaderId==='ren').ap,0);assert.doesNotThrow(()=>E.migrate(loaded));
});
