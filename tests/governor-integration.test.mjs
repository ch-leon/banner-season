import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const town=s=>s.cities.find(c=>c.id==='willow-home');
const item=s=>s.appointments.items.find(a=>a.kind==='govern');
const ren=s=>E.person(s,'ren');
const copy=structuredClone;
export function governorFixture({budget=30,priority='town',risk='balanced'}={}){
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=200;
 for(const t of s.map){t.terrain='plain';t.road=true;}
 assert.equal(E.issueGovernor(s,'ren','willow-home',{budget,priority,risk,urgent:true}),true);
 E.scheduleStep(s,{wait:false});E.scheduleStep(s,{wait:false});
 assert.equal(town(s).governorId,'ren');return s;
}
function depart(s){E.observe(s,()=>Object.assign(s.armies.find(a=>a.leaderId===s.ruler),{x:8,y:8}),{remote:false});}
function attack(s,{hp=18,ap=0,x=2,y=9}={}){
 E.observe(s,()=>s.enemies.push({id:'governor-raiders',name:'Unseen raiders',faction:'bandits',x,y,hp,ap,troops:{spear:34,bow:33,horse:33}}),{source:'ren',location:item(s).actor,report:false});
}
const step=s=>E.scheduleStep(s,{wait:false});

test('governor is playable without an army: costs, physical arrival, real projects and reload',()=>{
 const s=governorFixture({budget:60}),a=item(s),armyCount=s.armies.length;
 assert.equal(s.court,2);assert.equal(s.gold,130);assert.equal(a.actor.ap,6);assert.equal(a.armyId,null);assert.equal(ren(s).role,'Governor');
 step(s);assert.equal(s.realm.towns['willow-home'].project.id,'market');assert.equal(a.spent,30);assert.equal(a.funds,30);assert.equal(a.actor.ap,4);assert.equal(s.armies.length,armyCount);
 const loaded=E.migrate(s);assert.deepEqual(item(loaded),a);assert.equal(loaded.realm.towns['willow-home'].project.id,'market');
});

test('unseen attack gets a local garrison response and only a delayed dated account reaches the ruler',()=>{
 let s=governorFixture({budget:0});depart(s);const received=E.knowledgeView(s),guard=town(s).guard,ap=item(s).actor.ap;
 attack(s,{hp:25,ap:2,x:1,y:9});E.npc(s);assert.equal(town(s).guard,guard-20);assert.equal(E.knowledgeView(s).cities.find(c=>c.id===town(s).id).guard,guard);assert.equal(E.knowledgeView(s).enemies.some(e=>e.id==='governor-raiders'),false);
 step(s);assert.equal(item(s).history.at(-1).action,'defend');assert.equal(item(s).actor.ap,ap-2);assert.ok(!s.enemies.some(e=>e.id==='governor-raiders'));assert.ok(town(s).guard<=guard);
 assert.deepEqual(E.knowledgeView(s).cities,received.cities);assert.ok(s.knowledge.reports.some(r=>!r.received&&r.source==='ren'&&r.entries.some(e=>e.text.includes('garrison'))));
 const snapshots=copy(s.knowledge.reports);s=E.migrate(s);assert.deepEqual(s.knowledge.reports,snapshots);
 assert.equal(E.endYear(s),true);s=E.migrate(s);
 const r=s.knowledge.reports.find(r=>r.received&&r.source==='ren'&&r.entries.some(e=>e.text.includes('garrison')));assert.ok(r);assert.equal(r.eventYear,1);assert.equal(r.dispatchYear,1);assert.equal(r.arrivalYear,2);assert.ok(E.knowledgeView(s).log.some(e=>e.text.includes('garrison')&&e.text.includes('event Year 1')));
});

test('paired distant worlds have identical ruler views and governor choices before observation',()=>{
 const a=governorFixture({budget:0});depart(a);const b=copy(a);
 E.observe(b,()=>{const c=b.cities.find(c=>c.id==='cedar-keep');c.owner='bandits';c.guard=1;b.enemies.push({id:'hidden-force',name:'Hidden force',faction:'cedar',x:9,y:2,hp:99,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'Hidden force',location:{x:9,y:2},report:false});
 const beforeA=E.knowledgeView(a),beforeB=E.knowledgeView(b);assert.deepEqual(beforeA,beforeB);
 step(a);step(b);assert.deepEqual(item(a).history.at(-1),item(b).history.at(-1));assert.deepEqual(item(a).actor,item(b).actor);assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));
});

test('governor account snapshots own position, personal AP and only towns actually witnessed',()=>{
 const s=governorFixture({budget:0});depart(s);const cedar=s.cities.find(c=>c.id==='cedar-keep');
 E.observe(s,()=>{cedar.owner='bandits';cedar.history.push('Secret capture');},{source:'Hidden force',location:cedar,report:false});
 assert.equal(E.requestAccount(s,item(s).id,true),true);E.processAccounts(s);
 const r=s.knowledge.reports.at(-1);assert.ok(r.patches.some(p=>p.path.join('.')===`appointments.items.${item(s).id}`));assert.ok(!r.patches.some(p=>p.path[0]==='armies'&&p.path[1]===null));assert.ok(!r.patches.some(p=>p.path[0]==='cities'&&p.path[1]===cedar.id));assert.ok(!JSON.stringify(E.knowledgeView(s)).includes('Secret capture'));E.migrate(s);
});

test('removal preserves physical absence and AP; recall returns physically and cannot refill actions',()=>{
 let s=governorFixture({budget:60});depart(s);const a=item(s),ap=a.actor.ap;
 assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);step(s);assert.equal(a.status,'holding');assert.equal(town(s).governorId,null);assert.equal(a.actor.ap,ap-1);assert.equal(E.remotePerson(s,'ren'),true);assert.equal(E.recruitArmy(s,'ren','willow-home'),false);assert.equal(E.assignRole(s,'ren','Child'),false);
 s=E.migrate(s);assert.equal(item(s).status,'holding');assert.equal(E.personLocation(s,'ren').x,1);
 // Renew the court budget through a normal calendar transition, not a menu.
 assert.equal(E.endYear(s),true);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});
 assert.equal(E.removeDefence(s,item(s).id,true,{urgent:true}),true);step(s);assert.equal(item(s).status,'recalling');assert.ok(E.distance(item(s).actor,s.armies[0])>1);E.migrate(s);
});

test('guarded legacy paths cannot teleport or duplicate governor authority',()=>{
 const s=governorFixture({budget:0}),before=copy(s);assert.equal(E.assignRole(s,'ren','Commander'),false);assert.equal(E.recruitArmy(s,'ren','willow-home'),false);assert.equal(E.buildProject(s,'willow-home','market'),false);assert.equal(E.specialize(s,'willow-home','trade'),false);assert.deepEqual(s,before);
 const remote=E.fresh({fog:false});remote.enemies=[];remote.cities.find(c=>c.id==='mossfield').owner='you';E.startKnowledge(remote);
 assert.equal(E.assignRole(remote,'ren','Governor','mossfield'),false);assert.match(E.familyActionInfo(remote,'assignRole','ren',{role:'Governor',cityId:'mossfield'}).reason,/responsibility/);assert.equal(E.personLocation(remote,'ren').x,1);
});

test('governor actor malformed report payloads reject atomically while partial legitimate reports remain loadable',()=>{
 const s=governorFixture({budget:0});depart(s);step(s);const before=copy(s);
 for(const patch of [{path:['appointments','items',item(s).id,'actor'],present:true,value:null},{path:['appointments','items',item(s).id,'actor','ap'],present:true,value:null},{path:['appointments','items',item(s).id,'actor','x'],present:true,value:999},{path:['appointments','items',item(s).id,'actor','year'],present:false}]){
  const bad=copy(s);bad.knowledge.reports.at(-1).patches=[patch];assert.throws(()=>E.migrate(bad));assert.deepEqual(s,before);
 }
 E.migrate(s);
});

test('lethal capture records governor actual death location without a court teleport and ends authority',()=>{
 const s=governorFixture({budget:30});depart(s);const a=item(s);town(s).guard=0;a.actor.ap=0;attack(s,{hp:80,ap:2,x:1,y:9});
 E.npc(s);assert.equal(ren(s).role,'Deceased');assert.deepEqual(ren(s).deathLocation,{x:1,y:9});assert.equal(town(s).governorId,null);step(s);assert.equal(a.status,'ended');assert.equal(a.funds,0);E.migrate(s);
});

test('recruiting a returning former governor preserves their remaining annual actions',()=>{
 const s=governorFixture({budget:0}),a=item(s);assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),true);step(s);assert.equal(a.status,'ended');const ap=a.actor.ap;
 // The return pulse also permits two AP of personal study. The old expected
 // governor snapshot alone reproduced the independently reported excess-time bug.
 const personalSpent=ren(s).initiative.history.filter(r=>r.year===s.year).reduce((n,r)=>n+r.ap,0);assert.equal(personalSpent,2);
 assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(s.armies.find(b=>b.leaderId==='ren').ap,ap-personalSpent);assert.equal(s.armies.find(b=>b.leaderId==='ren').ap,3);assert.equal(E.migrate(s).armies.find(b=>b.leaderId==='ren').ap,3);
});

test('unreceived legal peace prevents a stale governor attack without spending garrison strength',()=>{
 const s=governorFixture({budget:0});depart(s);attack(s);const guard=town(s).guard;
 E.observe(s,()=>{s.enemies[0].faction='cedar';s.rivals.find(r=>r.id==='cedar').truceUntil=3;},{source:'Cedar court',location:{x:9,y:2},report:false});
 const before=item(s).actor.ap;step(s);assert.equal(item(s).history.at(-1).outcome,'inability');assert.equal(s.enemies[0].hp,18);assert.equal(town(s).guard,guard);assert.equal(item(s).actor.ap,before-1);E.migrate(s);
});

test('locally disproved governor position remains unknown through reload and an older dated report',()=>{
 const s=governorFixture({budget:0}),a=item(s),old=copy(a),oldSeq=s.knowledge.sequence;
 E.observe(s,()=>Object.assign(a.actor,{x:8,y:8}),{source:'ren',location:{x:8,y:8},report:false});E.witnessKnowledge(s);
 assert.equal(E.personLocation(E.knowledgeView(s),'ren'),null);assert.deepEqual(E.personLocation(s,'ren'),a.actor);E.migrate(s);
 // An older sealed full account can supply mandatory identity fields, but its
 // refuted position cannot become a current location again.
 const report={id:'governor-old-position',seq:oldSeq,eventYear:1,dispatchYear:1,arrivalYear:1,source:'ren',text:'Older position.',patches:[{path:['appointments','items',a.id],present:true,value:old}],entries:[],received:false};
 s.knowledge.reports.push(report);E.deliverReports(s);assert.equal(E.personLocation(E.knowledgeView(s),'ren'),null);assert.equal(E.personLocation(E.knowledgeView(E.migrate(s)),'ren'),null);
});

test('death immediately ends an exhausted governor and never replenishes the dead actor next year',()=>{
 const s=governorFixture({budget:30});depart(s);const a=item(s);a.actor.ap=0;const budget=a.budget;
 assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(a.spent,budget);assert.equal(town(s).governorId,null);E.migrate(s);
 assert.equal(E.endYear(s),true);assert.equal(a.actor.ap,0);assert.equal(a.actor.year,1);E.migrate(s);
});

test('delivered removal releases town authority while the former governor remains physically absent',()=>{
 const s=governorFixture({budget:0});E.person(s,'aki').age=18;depart(s);const a=item(s),before={x:a.actor.x,y:a.actor.y};
 assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);step(s);assert.equal(a.status,'holding');assert.equal(E.remotePerson(s,'ren'),true);assert.deepEqual({x:a.actor.x,y:a.actor.y},before);
 const beforeReplacement=copy(s);assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0,urgent:true}),false);assert.deepEqual(s,beforeReplacement);
 assert.equal(E.specialize(s,'willow-home','trade'),false);assert.equal(E.projectInfo(s,'willow-home','market').allowed,false); // release is still unreceived
 E.endYear(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});
 assert.equal(E.specialize(s,'willow-home','trade'),true);
 assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0,urgent:true}),true);step(s);
 assert.equal(s.appointments.items.find(task=>task.personId==='aki').status,'active');assert.equal(a.status,'holding');assert.equal(E.recruitArmy(s,'ren','willow-home'),false);E.migrate(s);
});

test('delivered recall releases the town before the governor has physically returned',()=>{
 const s=governorFixture({budget:0});depart(s);const a=item(s);
 assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),true);step(s);assert.equal(a.status,'recalling');assert.equal(E.remotePerson(s,'ren'),true);
 assert.equal(E.buildProject(s,'willow-home','market'),false);E.endYear(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});
 assert.equal(E.buildProject(s,'willow-home','market'),true);assert.equal(E.recruitArmy(s,'ren','willow-home'),false);E.migrate(s);
});
