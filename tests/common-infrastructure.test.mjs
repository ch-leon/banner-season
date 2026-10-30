import {checkpointRoleTime} from '../dist/action-time.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
function fixture(){const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;assert.equal(E.recruitArmy(s,'ren','willow-home'),true);return s;}
test('urgent dispatch reserves actual money once without granting actions',()=>{
 const s=fixture(),before=s.armies.map(a=>a.ap),gold=s.gold;
 assert.equal(E.issueDefence(s,'ren','willow-home',{budget:30,urgent:true}),true);
 assert.equal(s.gold,gold-40);assert.deepEqual(s.armies.map(a=>a.ap),before);
 const o=s.appointments.orders[0];assert.equal(o.arrivalYear,s.year);assert.equal(o.status,'pending');assert.equal(o.courierCost,10);
 assert.equal(E.issueDefence(s,'ren','willow-home',{budget:30,urgent:true}),false);assert.equal(s.gold,gold-40);
 const loaded=E.migrate(structuredClone(s));assert.equal(loaded.appointments.orders[0].status,'pending');
 E.scheduleStep(loaded);assert.equal(loaded.appointments.orders[0].status,'delivered');
 assert.ok(loaded.armies.find(a=>a.leaderId==='ren').ap<before[1]);
});
test('urgent direction estimate is disclosed without disclosing actual remote conditions',()=>{
 const s=fixture();E.startKnowledge(s);const a=s.armies.find(a=>a.leaderId==='ren');
 const baseline=E.directionEstimate(s,'ren',{urgent:true});
 E.observe(s,()=>{a.x=9;a.y=1;E.person(s,'ren').injury=3;},{source:'ren',location:{x:9,y:1}});
 assert.deepEqual(E.directionEstimate(s,'ren',{urgent:true}),baseline);assert.equal(baseline.cost,10);assert.equal(baseline.arrivalYear,s.year);
});
test('insufficient actual cash cannot send urgent direction even with stale rich accounts',()=>{
 const s=fixture();E.startKnowledge(s);s.gold=9;const court=s.court;
 assert.equal(E.issueDefence(s,'ren','willow-home',{budget:0,urgent:true}),false);
 assert.equal(s.gold,9);assert.equal(s.court,court);assert.equal(s.appointments.items.length,0);
});
test('urgent removal and recall charge once and preserve physical return',()=>{
 const s=fixture();assert.equal(E.issueDefence(s,'ren','willow-home',{budget:0}),true);E.scheduleStep(s);s.court=3;
 const a=s.appointments.items[0],army=s.armies.find(x=>x.leaderId==='ren');army.x=7;army.y=7;army.ap=8;
 const gold=s.gold;assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),true);assert.equal(s.gold,gold-10);
 assert.equal(a.status,'active');E.scheduleStep(s);assert.equal(a.status,'recalling');assert.ok(E.appointmentFor(s,army.id));
 const after=s.gold;assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),false);assert.equal(s.gold,after);
 const loaded=E.migrate(structuredClone(s));assert.equal(loaded.appointments.items[0].status,'recalling');
});

test('received card evidence persists to campaign without unlocking an unseen remote achievement',()=>{
 const s=fixture();E.startKnowledge(s);
 E.observe(s,()=>E.recordCardEvent(s,'shrine'),{source:'ren',location:{x:9,y:8}});
 const profile=E.freshCardProfile();const before=E.reconcileReceivedCards(s,profile);
 assert.ok(!before.profile.unlocked.includes('riverglass-ward'));
 assert.ok(!s.knowledge.state.legacy.unlocked.includes('riverglass-ward'));
 s.year=2;E.deliverReports(s);const received=E.reconcileReceivedCards(s,before.profile);
 assert.ok(received.profile.unlocked.includes('riverglass-ward'));
 assert.ok(s.legacy.unlocked.includes('riverglass-ward'));
 assert.ok(s.knowledge.state.legacy.unlocked.includes('riverglass-ward'));
 const loaded=E.migrate(structuredClone(s));assert.ok(loaded.legacy.unlocked.includes('riverglass-ward'));
 const entries=loaded.log.filter(e=>e.type==='legacy').length;
 E.reconcileReceivedCards(loaded,received.profile);assert.equal(loaded.log.filter(e=>e.type==='legacy').length,entries);
});

test('malformed pending terrain reports reject on import before delivery can damage the cache',()=>{
 const s=fixture();E.startKnowledge(s);E.observe(s,()=>{s.map[0].terrain='forest';},{source:'ren',location:{x:9,y:8}});
 for(const patch of [{path:['map'],present:true,value:[null]},{path:['map','0'],present:false},{path:['map','0','terrain'],present:true,value:'lava'},{path:['map','0','road'],present:true,value:3}]){
  const bad=structuredClone(s);bad.knowledge.reports[0].patches=[patch];const before=structuredClone(bad);
  assert.throws(()=>E.migrate(bad),/Saved reports/);assert.deepEqual(bad,before);
 }
 const good=E.migrate(structuredClone(s));good.year=2;E.deliverReports(good);assert.equal(E.knowledgeView(good).map[0].terrain,'forest');assert.doesNotThrow(()=>E.migrate(good));
});

test('a returned successor immediately knows their present position despite an older received travel account',()=>{
 const s=fixture();E.startKnowledge(s);const a=s.armies.find(a=>a.leaderId==='ren');
 E.observe(s,()=>{a.x=9;a.y=2;E.observeCharacterKnowledge(s,'ren');},{source:'ren',location:{x:9,y:2}});
 s.year=2;E.deliverReports(s);assert.equal(E.knowledgeView(s).armies.find(x=>x.id===a.id).x,9);
 E.observe(s,()=>{a.x=1;a.y=8;E.observeCharacterKnowledge(s,'ren');},{source:'ren',location:{x:9,y:2}});
 E.observe(s,()=>{s.heir='ren';s.court=3;},{remote:false});assert.equal(E.succeed(s),true);
 let view=E.knowledgeView(s);assert.deepEqual([view.armies.find(x=>x.leaderId==='ren').x,view.armies.find(x=>x.leaderId==='ren').y],[1,8]);
 const loaded=E.migrate(s);loaded.year=4;E.deliverReports(loaded);view=E.knowledgeView(loaded);assert.deepEqual([view.armies.find(x=>x.leaderId==='ren').x,view.armies.find(x=>x.leaderId==='ren').y],[1,8]);assert.doesNotThrow(()=>E.migrate(loaded));
});

test('malformed non-map pending reports reject atomically before delivery and cannot disable reload',()=>{
 const s=fixture();Object.assign(s.armies.find(a=>a.leaderId==='ren'),{x:9,y:2});E.startKnowledge(s);
 E.observe(s,()=>{s.cities.find(c=>c.id==='mossfield').guard=17;},{source:'Mossfield watch',location:{x:3,y:3}});
 const patches=[
  {path:['cities','cedar-keep','guard'],present:true,value:null},
  {path:['cities','cedar-keep','guard'],present:true,value:-1},
  {path:['cities','cedar-keep','history'],present:true,value:null},
  {path:['cities','cedar-keep','specialty'],present:true,value:'lava'},
  {path:['people','ren','attrs'],present:true,value:null},
  {path:['people','ren','attrs'],present:true,value:{martial:4}},
  {path:['people','ren','attrs','martial'],present:true,value:'4'},
  {path:['people','ren','attrs','martial'],present:true,value:101},
  {path:['people','ren','attrs'],present:false},
  {path:['people','ren','deeds'],present:true,value:[null]},
  {path:['people','ren','grievances'],present:true,value:[17]},
  {path:['people','ren','quirks'],present:true,value:[{name:null}]},
  {path:['people','ren','bonds','aki'],present:true,value:null},
  {path:['people','ren','bonds','new-contact'],present:true,value:null},
  {path:['people','ren','deeds','0'],present:true,value:null},
  {path:['cities','cedar-keep','history'],present:true,value:[null]},
  {path:['cities','mossfield','history','0'],present:true,value:null},
  {path:['heirlooms',s.heirlooms[0].id,'history'],present:true,value:[null]},
  {path:['armies',s.armies[1].id,'troops'],present:true,value:null},
  {path:['armies',s.armies[1].id,'hp'],present:true,value:-1},
  {path:['rivals','cedar','heir'],present:true,value:null},
  {path:['explored'],present:true,value:[null]},
  {path:['campaign','won'],present:true,value:null},
  {path:['campaign','won'],present:false},
  {path:['settings'],present:false}
 ];
 for(const patch of patches){
  const bad=structuredClone(s);bad.knowledge.reports[0].patches=[patch];const before=structuredClone(bad);
  assert.throws(()=>E.migrate(bad),/Saved report/,JSON.stringify(patch));assert.deepEqual(bad,before);
  // A later observation must not hide malformed immutable payload values.
  bad.knowledge.stamps.push({path:patch.path,seq:++bad.knowledge.sequence});
  assert.throws(()=>E.migrate(bad),/Saved report/,JSON.stringify(patch));
 }
 const good=E.migrate(s);assert.equal(E.endYear(good),true);assert.equal(E.knowledgeView(good).cities.find(c=>c.id==='mossfield').guard,17);assert.doesNotThrow(()=>E.migrate(good));
});

test('valid stale army reports, nullable office changes and atomic entity creation remain importable',()=>{
 const s=fixture();E.startKnowledge(s);const army=s.armies.find(a=>a.leaderId==='ren');
 E.observe(s,()=>{army.hp=84;},{source:'ren',location:{x:9,y:2}});
 // Declared entity-removal fixture performs the same private time settlement as real terminal cleanup.
 E.observe(s,()=>{checkpointRoleTime(s,E.person(s,'ren'));s.armies=s.armies.filter(a=>a.id!==army.id);},{remote:false});
 // The older strength report must neither recreate the removed army nor reject
 // a valid save merely because its target has since ceased to exist.
 let loaded=E.migrate(s);loaded.year++;E.deliverReports(loaded);assert.ok(!E.knowledgeView(loaded).armies.some(a=>a.id===army.id));assert.doesNotThrow(()=>E.migrate(loaded));
 let c=loaded.cities.find(c=>c.id==='mossfield');
 E.observe(loaded,()=>{c.governorId='ren';E.person(loaded,'ren').role='Governor';},{source:'Mossfield watch',location:c});
 loaded=E.migrate(loaded);loaded.year++;E.deliverReports(loaded);assert.doesNotThrow(()=>E.migrate(loaded));
 c=loaded.cities.find(c=>c.id==='mossfield');E.observe(loaded,()=>{c.governorId=null;},{source:'Mossfield watch',location:c});
 E.observe(loaded,()=>{loaded.enemies.push({id:'new-valid-contact',name:'New watch',faction:'bandits',x:9,y:2,hp:30,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'ren',location:{x:9,y:2}});
 E.observe(loaded,()=>{E.person(loaded,'ren').deeds=['First deed',{year:loaded.year,text:'A later deed'}];E.person(loaded,'ren').quirks=['Steadfast',{name:'Patient'}];c.history.push({year:loaded.year,text:'Mixed-format town history'});},{source:'ren',location:{x:9,y:2}});
 loaded=E.migrate(loaded);loaded.year++;E.deliverReports(loaded);assert.ok(E.knowledgeView(loaded).enemies.some(e=>e.id==='new-valid-contact'));
 assert.doesNotThrow(()=>E.migrate(loaded));
});

test('legitimate report transactions can finish projects and clear temporary nullable state',()=>{
 const s=fixture();s.realm.towns['willow-home'].project={id:'market',remaining:1,started:s.year};
 s.realm.edict={id:'care',year:s.year};s.realm.lastEnactedYear=s.year;E.startKnowledge(s);
 E.observe(s,()=>{s.realm.towns['willow-home'].built.push('market');s.realm.towns['willow-home'].project=null;s.realm.edict=null;},{source:'Remote works',location:{x:9,y:2}});
 const loaded=E.migrate(s);loaded.year++;E.deliverReports(loaded);
 assert.equal(E.knowledgeView(loaded).realm.towns['willow-home'].project,null);
 assert.equal(E.knowledgeView(loaded).realm.edict,null);assert.doesNotThrow(()=>E.migrate(loaded));
});
