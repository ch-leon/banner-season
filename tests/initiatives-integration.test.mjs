import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy=structuredClone;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const person=(s,id='ren')=>E.person(s,id);
const record=(s,id='ren')=>person(s,id).initiative;
const army=(s,id=s.ruler)=>s.armies.find(a=>a.leaderId===id);
const pulse=s=>assert.equal(E.scheduleStep(s,{wait:false}),true);
const valid=s=>assert.doesNotThrow(()=>E.migrate(s));
function fresh({twoAdults=false}={}){
 const s=E.fresh({fog:false,seed:614923,actions:8});
 // Declared quiet-map fixtures isolate household authority from NPC combat.
 // Money, practice, goals, court time and later actions are earned normally.
 s.enemies=[];for(const rival of s.rivals)rival.truceUntil=1000;
 for(const t of s.map){t.terrain='plain';t.road=true;}
 if(twoAdults)person(s,'aki').age=18; // Explicit adult-cohort fixture.
 E.startKnowledge(s);return s;
}
function resolveEvent(s){if(s.event)assert.equal(local(s,()=>E.resolveEvent(s,s.event.choices[0].id)),true);}
function year(s){resolveEvent(s);assert.equal(E.endYear(s),true);resolveEvent(s);valid(s);}
function walk(s,x,y){const a=army(s);for(const p of E.pathTo(s,x,y,a.id))assert.equal(E.act(s,p.x,p.y,a.id),true);assert.deepEqual({x:a.x,y:a.y},{x,y});}

test('quiet annual play earns real study progress without initializing on reads or migration',()=>{
 const s=fresh(),initial=person(s).attrs.martial,unchanged=copy(s);assert.equal(record(s),undefined);E.initiativeView(s,'ren');E.migrate(s);assert.deepEqual(s,unchanged);
 assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);year(s);assert.equal(record(s).practice,2);assert.equal(record(s).experience,0);assert.equal(person(s).attrs.martial,initial);assert.equal(record(s).spent,0);assert.equal(record(s).actor.ap,4);
 year(s);assert.equal(record(s).experience,1);assert.equal(person(s).attrs.martial,initial+1);assert.ok(person(s).deeds.some(d=>d.includes('adult practice')));assert.equal(s.personalGoals.goals.some(g=>g.personId==='ren'),false);valid(s);
});

test('simultaneous adults reserve real gold and repeated pause resume cannot refresh annual time',()=>{
 const s=fresh({twoAdults:true});assert.equal(E.manageInitiative(s,'ren','fund10'),true);assert.equal(s.gold,50);pulse(s);assert.equal(record(s).actor.ap,2);assert.equal(record(s,'aki').actor.ap,2);assert.equal(record(s).spent,5);assert.equal(record(s).funds,5);
 assert.equal(E.manageInitiative(s,'ren','pause'),true);assert.equal(s.gold,55);assert.deepEqual([record(s).budget,record(s).spent,record(s).funds],[5,5,0]);assert.equal(E.manageInitiative(s,'ren','resume'),true);assert.equal(record(s).actor.ap,2);assert.equal(s.court,0);
 const before=copy(s);assert.equal(E.manageInitiative(s,'ren','resume'),false);assert.deepEqual(s,before);pulse(s);assert.equal(record(s).actor.ap,0);assert.equal(record(s,'aki').actor.ap,0);const spent=copy([record(s),record(s,'aki')]);for(let i=0;i<10;i++)pulse(s);assert.deepEqual([record(s),record(s,'aki')],spent);assert.equal(s.gold,55);valid(s);
});

test('recruitment refunds only unused allowance and transfers already spent personal time into army AP',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);pulse(s);assert.equal(record(s).actor.ap,2);assert.equal(record(s).funds,5);assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);assert.equal(s.gold,30);assert.equal(record(s).status,'paused');assert.equal(record(s).funds,0);assert.equal(record(s).budget,5);assert.equal(army(s,'ren').ap,6);
 const before=copy(s);assert.equal(E.manageInitiative(s,'ren','resume'),false);assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),false);assert.deepEqual(s,before);pulse(s);assert.equal(record(s).actor.ap,2);assert.equal(army(s,'ren').ap,6);valid(s);
});

test('governor handoff shares personal time refunds unused funds and never runs both authorities',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);pulse(s);assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0,urgent:true}),true);const a=s.appointments.items.find(a=>a.personId==='ren');assert.ok(a);assert.equal(a.actor.ap,6);assert.equal(record(s).status,'paused');assert.equal(record(s).actor.ap,2);assert.deepEqual([record(s).budget,record(s).spent,record(s).funds],[5,5,0]);
 const ap=a.actor.ap;assert.equal(E.manageInitiative(s,'ren','resume'),false);pulse(s);assert.ok(a.actor.ap<ap);assert.equal(record(s).actor.ap,2);assert.equal(record(s).history.filter(h=>h.action==='lesson').length,1);valid(s);const loaded=E.migrate(s);assert.deepEqual(record(loaded),record(s));assert.equal(E.manageInitiative(loaded,'ren','fund10'),false);
});

test('ordinary bond visits travel physically return autonomously and keep lifelong goals separate',()=>{
 const s=fresh();assert.equal(local(s,()=>E.choosePersonalGoal(s,'ren','bond')),true);const goalBefore=copy(s.personalGoals.goals[0]),bond=person(s).bonds.hana;walk(s,3,8);assert.deepEqual({x:record(s).actor.x,y:record(s).actor.y},{x:1,y:8});pulse(s);assert.ok(record(s).history.some(h=>h.action==='travel'));assert.equal(person(s).bonds.hana,bond);assert.equal(record(s).lastVisitYear,null);
 pulse(s);pulse(s);assert.equal(person(s).bonds.hana,bond+5);assert.ok(person(s).deeds.some(d=>d.includes('Visited hana')));assert.equal(record(s).activity,'return');assert.equal(record(s).actor.ap,1);assert.equal(s.personalGoals.goals[0].kind,goalBefore.kind);assert.equal(s.personalGoals.goals[0].chosenYear,goalBefore.chosenYear);assert.equal(s.personalGoals.goals[0].claimedYear,null);pulse(s);assert.equal(record(s).actor.ap,0);assert.notDeepEqual({x:record(s).actor.x,y:record(s).actor.y},record(s).home);valid(s);
 year(s);pulse(s);assert.deepEqual({x:record(s).actor.x,y:record(s).actor.y},record(s).home);assert.equal(record(s).status,'active');assert.equal(record(s).activity,'study');assert.equal(record(s).actor.ap,3);valid(s);
});

test('known enemy obstacles alter actual visit routes and unreachable contacts yield no false bond',()=>{
 const s=fresh();assert.equal(local(s,()=>E.choosePersonalGoal(s,'ren','bond')),true);walk(s,3,8);E.observe(s,()=>s.enemies.push({id:'known-visit-blocker',name:'Known visit blocker',faction:'bandits',x:2,y:7,hp:70,ap:0,troops:{spear:34,bow:33,horse:33}}),{source:'ren',location:{x:1,y:8},report:false});pulse(s);assert.notDeepEqual({x:record(s).actor.x,y:record(s).actor.y},{x:2,y:7});assert.ok(record(s).history.some(h=>h.action==='travel'));valid(s);
 const blocked=fresh();assert.equal(local(blocked,()=>E.choosePersonalGoal(blocked,'ren','bond')),true);walk(blocked,3,8);const bond=person(blocked).bonds.hana;E.observe(blocked,()=>{for(const t of blocked.map)if(E.distance(t,{x:1,y:8})===1)t.terrain='water';},{source:'ren',location:{x:1,y:8},report:false});pulse(blocked);assert.deepEqual({x:record(blocked).actor.x,y:record(blocked).actor.y},{x:1,y:8});assert.equal(person(blocked).bonds.hana,bond);assert.equal(record(blocked).lastVisitYear,null);assert.ok(!record(blocked).history.some(h=>h.action==='visit'||h.action==='travel'));valid(blocked);
});

test('a pending self-proposed governorship grants no office and declining it is a single paid decision',()=>{
 const s=fresh();assert.equal(local(s,()=>E.choosePersonalGoal(s,'ren','governor')),true);pulse(s);assert.equal(record(s).proposal?.status,'pending');assert.equal(record(s).proposal.kind,'govern');assert.equal(person(s).role,'Child');assert.equal(s.cities.find(c=>c.id==='willow-home').governorId,null);assert.equal(s.appointments.items.length,0);const resentment=person(s).resentment,court=s.court;
 assert.equal(E.manageInitiative(s,'ren','decline'),true);assert.equal(s.court,court-1);assert.equal(person(s).resentment,resentment+8);assert.equal(record(s).proposal.status,'declined');assert.ok(person(s).grievances.some(g=>g.reason.includes('request to govern')));const before=copy(s);assert.equal(E.manageInitiative(s,'ren','decline'),false);assert.deepEqual(s,before);pulse(s);assert.equal(record(s).proposal.status,'declined');valid(s);
});

test('earned initiative lessons advance an existing lifelong study goal without auto claiming its reward',()=>{
 const s=fresh();assert.equal(local(s,()=>E.choosePersonalGoal(s,'ren','study')),true);const chosen=copy(s.personalGoals.goals[0]);assert.equal(E.manageInitiative(s,'ren','fund20'),true);year(s);year(s);const goal=s.personalGoals.goals.find(g=>g.personId==='ren');assert.equal(record(s).spent,20);assert.equal(record(s).experience,2);assert.equal(goal.kind,chosen.kind);assert.equal(goal.chosenYear,chosen.chosenYear);assert.equal(goal.baseline,chosen.baseline);assert.equal(goal.progress,2);assert.ok(goal.readyYear!==null);assert.equal(goal.claimedYear,null);assert.equal(person(s).attrs.martial,chosen.baseline+2);assert.equal(E.choosePersonalGoal(s,'ren','explorer'),false);valid(s);
});

test('earned martial experience changes a later actual battle counterfactually',()=>{
 const earned=fresh(),baseline=person(earned).attrs.martial;assert.equal(E.manageInitiative(earned,'ren','fund10'),true);year(earned);assert.equal(person(earned).attrs.martial,baseline+1);assert.equal(record(earned).experience,1);assert.equal(local(earned,()=>E.recruitArmy(earned,'ren','willow-home')),true);const a=army(earned,'ren');E.observe(earned,()=>earned.enemies.push({id:'practice-consequence',name:'Practice consequence',faction:'bandits',x:a.x+1,y:a.y,hp:90,ap:0,troops:{spear:34,bow:33,horse:33}}),{source:'ren',location:a});
 const without=copy(earned);person(without).attrs.martial-=1;const hit=E.preview(earned,a.x+1,a.y,a.id),weaker=E.preview(without,a.x+1,a.y,a.id);assert.ok(hit.dealt>weaker.dealt,'remove only the earned martial point and damage must fall');assert.equal(E.act(earned,a.x+1,a.y,a.id),true);assert.equal(E.act(without,a.x+1,a.y,a.id),true);assert.ok(earned.enemies.find(e=>e.id==='practice-consequence').hp<without.enemies.find(e=>e.id==='practice-consequence').hp);valid(earned);valid(without);
});

test('death returns only unused allowance closes activity and remains terminal after reload',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);pulse(s);assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(person(s).role,'Deceased');assert.equal(record(s).status,'ended');assert.equal(record(s).funds,0);assert.deepEqual([record(s).budget,record(s).spent],[5,5]);assert.equal(s.gold,55);valid(s);const loaded=E.migrate(s),before=copy(record(loaded));pulse(loaded);assert.deepEqual(record(loaded),before);assert.equal(E.manageInitiative(loaded,'ren','resume'),false);valid(loaded);
 const gold=loaded.gold,refunds=record(loaded).history.filter(h=>h.action==='refund').length;assert.equal(E.resolveDeath(loaded,'ren','battle'),false);assert.equal(E.resolveDeath(loaded,'ren','illness'),false);assert.equal(loaded.gold,gold);assert.equal(record(loaded).history.filter(h=>h.action==='refund').length,refunds);assert.deepEqual(record(loaded),before);valid(loaded);
});

test('unobserved distant ownership and forces cannot change personal choices or the ruler projection',()=>{
 const a=fresh();assert.equal(E.manageInitiative(a,'ren','fund10'),true);pulse(a);const b=copy(a);
 E.observe(b,()=>{const cedar=b.cities.find(c=>c.id==='cedar-keep');cedar.owner='bandits';cedar.guard=1;b.enemies.push({id:'unobserved-initiative-force',name:'Unobserved initiative force',faction:'bandits',x:9,y:2,hp:99,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'Unobserved force',location:{x:9,y:2},report:false});
 assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));assert.deepEqual(E.characterKnowledgeView(a,'ren'),E.characterKnowledgeView(b,'ren'));pulse(a);pulse(b);assert.deepEqual(record(a),record(b));assert.deepEqual(person(a).attrs,person(b).attrs);assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));assert.deepEqual(E.characterKnowledgeView(a,'ren'),E.characterKnowledgeView(b,'ren'));valid(a);valid(b);
});

test('a prepared successor retires personal activity refunds funds and halts the old authority on ruler death',()=>{
 const s=fresh();assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(E.manageInitiative(s,'ren','fund20'),true);pulse(s);const ap=record(s).actor.ap;assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(record(s).status,'ended');assert.equal(record(s).actor.ap,ap);assert.equal(record(s).funds,0);assert.equal(record(s).budget,5);assert.equal(s.gold,55);assert.equal(E.manageInitiative(s,'ren','resume'),false);valid(s);const loaded=E.migrate(s);assert.equal(loaded.ruler,'ren');assert.equal(record(loaded).status,'ended');assert.equal(loaded.campaign.ended,false);valid(loaded);
});

test('corrupt actual sealed personal and pending initiative snapshots reject atomically',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);pulse(s);valid(s);
 for(const change of [r=>r.extra=true,r=>r.actor.ap=5,r=>r.actor.ap=4,r=>r.actor.year=s.year+1,r=>r.funds++,r=>r.status='ended',r=>r.home={x:-1,y:0},r=>{r.activity='visit';r.targetId='unknown';},r=>r.proposal={kind:'govern',year:s.year,townId:'unknown',status:'pending'},r=>r.history[0].ap=3]){const bad=copy(s);change(record(bad));const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
 const personal=copy(s),memory=personal.characterKnowledge.records.ren.people.ren;assert.ok(memory.facts.initiative);memory.facts.initiative.actor.ap=5;const before=copy(personal);assert.throws(()=>E.migrate(personal));assert.deepEqual(personal,before);
 const pending=copy(s),seq=++pending.knowledge.sequence,badRecord=copy(record(s));badRecord.funds++;pending.knowledge.reports.push({id:`bad-initiative-${seq}`,seq,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+1,source:'ren',text:'Malformed sealed personal activity.',patches:[{path:['people','ren','initiative'],present:true,value:badRecord}],entries:[],received:false});const unmodified=copy(pending);assert.throws(()=>E.migrate(pending));assert.deepEqual(pending,unmodified);
 const nested=copy(s),n=++nested.knowledge.sequence;nested.knowledge.reports.push({id:`nested-initiative-${n}`,seq:n,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+1,source:'ren',text:'Illegal unsealed activity update.',patches:[{path:['people','ren','initiative','funds'],present:true,value:0}],entries:[],received:false});assert.throws(()=>E.migrate(nested));
});
