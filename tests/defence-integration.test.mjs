import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy = s => structuredClone(s);
const commander = s => E.person(s,'ren');
const banner = s => s.armies.find(a=>a.leaderId==='ren');
const rulerArmy = s => s.armies.find(a=>a.leaderId===s.ruler);
const appointment = s => s.appointments.items[0];
function campaign({heir=false,remote=false,budget=30}={}) {
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  // Controlled geography removes path luck; all actions below use the real engine.
  for(const t of s.map){t.terrain='plain';t.road=true;}
  s.cities.find(c=>c.id==='mossfield').owner='you';
  if(heir)assert.equal(E.chooseHeir(s,'ren'),true);
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);banner(s).hp=100;s.selectedArmy='willow';
  if(remote){banner(s).x=3;banner(s).y=4;}
  assert.equal(E.issueDefence(s,'ren','mossfield',{budget}),true);
  return s;
}
function travelled(options={}) {
  const s=campaign(options);
  for(let i=0;i<5;i++)assert.equal(E.scheduleStep(s),true);
  assert.ok(E.distance(banner(s),rulerArmy(s))>2);
  return s;
}
function raider(s,{id='test-raider',hp=20,ap=0,x=banner(s).x+1,y=banner(s).y}={}) {
  const e={id,name:'Test raiders',faction:'bandits',x,y,hp,ap,troops:{spear:34,bow:33,horse:33},veteran:0};
  E.observe(s,()=>s.enemies.push(e),{source:'ren',location:banner(s)});return e;
}
function resolveAnnualEvent(s) {
  if(!s.event)return;
  for(const choice of [...s.event.choices])if(E.resolveEvent(s,choice.id))return;
  throw new Error('Fixture annual event has no available choice.');
}
function nextYear(s) {resolveAnnualEvent(s);assert.equal(E.endYear(s),true);resolveAnnualEvent(s);}

test('appointed armies actually travel, cannot be steered, and menu reads grant no actions',()=>{
  const s=campaign(),a=banner(s),initial={x:a.x,y:a.y,ap:a.ap};
  assert.equal(E.act(s,a.x+1,a.y,a.id),false);assert.equal(E.setRetreat(s,a.id,0),false);
  const before=copy(s);
  for(let i=0;i<30;i++){E.knowledgeView(s);E.appointmentsView(s);E.successionReadiness(s);E.familyActionInfo(s,'assignRole','ren','Governor');E.reachable(s,a.id);E.preview(s,a.x+1,a.y,a.id);}
  assert.deepEqual(s,before);
  assert.equal(E.scheduleStep(s),true);assert.notDeepEqual({x:a.x,y:a.y},{x:initial.x,y:initial.y});assert.ok(a.ap<initial.ap);
  const ap=a.ap,enemy=copy(s.enemies),gold=s.gold;
  for(let i=0;i<20;i++)assert.equal(E.issueDefence(s,'ren','mossfield',{budget:30}),false);
  assert.equal(a.ap,ap);assert.equal(s.gold,gold);assert.deepEqual(s.enemies,enemy);
  while(rulerArmy(s).ap>0)assert.equal(E.scheduleStep(s),true);
  const exhausted=copy(s);assert.equal(E.scheduleStep(s),false);assert.deepEqual(s,exhausted);
  assert.ok(a.ap>=0);assert.equal(initial.ap-a.ap,8);
});

test('engine reinforcement spends only escrow and lifetime revisions preserve spending',()=>{
  const s=campaign({budget:30}),a=banner(s),central=s.gold;a.hp=30;
  assert.equal(E.scheduleStep(s),true);assert.equal(a.hp,65);assert.equal(a.ap,6);
  assert.equal(appointment(s).spent,15);assert.equal(appointment(s).funds,15);assert.equal(s.gold,central);
  const before=a.ap;assert.equal(E.reviseDefence(s,appointment(s).id,{priority:'people'}),true);assert.equal(a.ap,before);
  assert.equal(E.scheduleStep(s),true);assert.equal(appointment(s).spent,30);assert.equal(appointment(s).funds,0);assert.equal(s.gold,central);
  assert.equal(E.reviseDefence(s,appointment(s).id,{budget:15}),false);assert.equal(appointment(s).spent,30);
  assert.doesNotThrow(()=>E.migrate(copy(s)));
});

test('remote pending directions survive reload and arrive before autonomous actions',()=>{
  const s=campaign({remote:true}),a=banner(s),o=s.appointments.orders[0];
  assert.deepEqual([o.eventYear,o.dispatchYear,o.arrivalYear,o.source],[1,1,2,'hana']);assert.equal(appointment(s).status,'pending');
  const position={x:a.x,y:a.y,ap:a.ap};E.scheduleStep(s);assert.deepEqual({x:a.x,y:a.y,ap:a.ap},position);
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.appointments,s.appointments);assert.deepEqual(E.knowledgeView(loaded).appointments,E.knowledgeView(s).appointments);
  nextYear(s);nextYear(loaded);assert.equal(s.year,2);assert.equal(appointment(s).status,'pending');
  assert.equal(E.scheduleStep(s),true);assert.equal(E.scheduleStep(loaded),true);
  assert.equal(appointment(s).status,'active');assert.equal(s.appointments.orders[0].status,'delivered');assert.ok(banner(s).ap<8);
  assert.deepEqual(loaded.appointments,s.appointments);assert.deepEqual(banner(loaded),banner(s));
});

test('real remote combat changes the world before its log and strength report arrive',()=>{
  const s=travelled(),a=banner(s);raider(s,{hp:60});const knownBefore=E.knowledgeView(s),actualBefore=a.hp;
  assert.equal(E.scheduleStep(s),true);assert.ok(s.log.some(e=>e.type==='battle'&&e.text.includes('Test raiders')));
  assert.ok(a.hp<actualBefore);assert.ok(!E.knowledgeView(s).log.some(e=>e.type==='battle'&&e.text.includes('Test raiders')));
  assert.equal(E.knowledgeView(s).armies.find(x=>x.id===a.id).hp,knownBefore.armies.find(x=>x.id===a.id).hp);
  assert.ok(s.knowledge.reports.some(r=>!r.received&&r.entries.some(e=>e.type==='battle')));
  const loaded=E.migrate(copy(s));assert.deepEqual(E.knowledgeView(loaded).armies,E.knowledgeView(s).armies);
  nextYear(s);nextYear(loaded);
  assert.ok(E.knowledgeView(s).log.some(e=>e.type==='battle'&&e.text.includes('Test raiders')));
  assert.ok(E.reportsView(s).some(r=>r.source==='ren'&&r.eventYear===1&&r.dispatchYear===1&&r.arrivalYear===2));
  assert.deepEqual(E.reportsView(loaded),E.reportsView(s));assert.deepEqual(loaded.knowledge,s.knowledge);
});

test('a cautious defender retreats from a real local superior force',()=>{
  const s=travelled(),a=banner(s);a.hp=60;raider(s,{hp:100});const old={x:a.x,y:a.y};
  const e=s.enemies[0],before=E.distance(a,e);assert.equal(E.scheduleStep(s),true);
  assert.notDeepEqual({x:a.x,y:a.y},old);assert.ok(E.distance(a,e)>before);
  assert.equal(appointment(s).history.at(-1).action,'retreat');assert.match(appointment(s).history.at(-1).reason,/Preserves survivors/);
});

test('enemy combat permanently kills an exhausted appointed commander without teleporting a replacement',()=>{
  const s=travelled(),a=banner(s),id=a.id;a.hp=1;a.ap=0;raider(s,{hp:100,ap:2});
  assert.equal(E.scheduleStep(s),true);assert.equal(commander(s).role,'Deceased');assert.equal(commander(s).deathCause,'battle');
  assert.ok(!s.armies.some(a=>a.id===id));assert.equal(s.campaign.ended,false);assert.notEqual(E.knowledgeView(s).people.find(p=>p.id==='ren').role,'Deceased');
  assert.equal(E.scheduleStep(s),true);assert.equal(appointment(s).status,'ended');
  assert.notEqual(E.knowledgeView(s).appointments.items.find(a=>a.id===appointment(s).id).status,'ended','Remote termination is learned through a report.');
  const loaded=E.migrate(copy(s));assert.equal(commander(loaded).role,'Deceased');assert.deepEqual(loaded.appointments,s.appointments);
});

test('urgent accounts charge once and deliver a dated current account on the next scheduled pulse',()=>{
  const s=travelled(),a=banner(s);E.observe(s,()=>{a.hp=77;},{source:'ren',location:a});
  const gold=s.gold,ap=a.ap,rulerAP=rulerArmy(s).ap;
  assert.equal(E.requestAccount(s,appointment(s).id,true),true);assert.equal(s.gold,gold-10);assert.equal(a.ap,ap);assert.equal(rulerArmy(s).ap,rulerAP);
  assert.equal(E.requestAccount(s,appointment(s).id,true),false);assert.equal(s.gold,gold-10);
  const loaded=E.migrate(copy(s));assert.equal(loaded.knowledge.requests.length,1);
  assert.equal(E.scheduleStep(s),true);assert.equal(E.scheduleStep(loaded),true);
  const report=E.reportsView(s).find(r=>r.source==='ren'&&r.arrivalYear===s.year);assert.ok(report);assert.equal(report.eventYear,s.year);assert.equal(report.dispatchYear,s.year);
  assert.equal(E.knowledgeView(s).armies.find(x=>x.id===a.id).hp,banner(s).hp);assert.equal(s.knowledge.requests.length,0);assert.deepEqual(loaded.knowledge,s.knowledge);
});

test('an absent named heir cannot inherit until an actual recall returns them to the ruler',()=>{
  const absent=travelled({heir:true});assert.equal(E.successionReadiness(absent).ready,false);assert.match(E.successionReadiness(absent).reason,/absent/);
  const fatal=E.migrate(copy(absent));assert.equal(E.resolveDeath(fatal,'hana','battle'),true);assert.equal(fatal.campaign.defeated,true);assert.equal(fatal.ruler,'hana');
  nextYear(absent);assert.equal(E.removeDefence(absent,appointment(absent).id,true),true);
  assert.equal(E.successionReadiness(absent).ready,false);
  for(let year=0;year<4&&appointment(absent).status!=='ended';year++){
    while(rulerArmy(absent).ap>0&&appointment(absent).status!=='ended')assert.equal(E.scheduleStep(absent),true);
    if(appointment(absent).status!=='ended')nextYear(absent);
  }
  assert.equal(appointment(absent).status,'ended');assert.ok(E.distance(banner(absent),rulerArmy(absent))<=1);assert.equal(E.successionReadiness(absent).ready,true);
  assert.equal(E.resolveDeath(absent,'hana','battle'),true);assert.equal(absent.ruler,'ren');assert.equal(absent.generation,2);assert.equal(absent.campaign.ended,false);assert.doesNotThrow(()=>E.migrate(copy(absent)));
});

test('a generation change pauses the remaining enemy schedule and annual refresh',()=>{
  const s=campaign({heir:true});rulerArmy(s).hp=1;
  raider(s,{id:'first',x:2,y:8,hp:100,ap:2});raider(s,{id:'second',x:9,y:9,hp:100,ap:2});
  const later=s.enemies[1],year=s.year,second=copy(later);assert.equal(E.endYear(s),true);
  assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(s.year,year);assert.deepEqual(later,second);
  assert.ok(banner(s).ap<8,'Succession must not refresh the successor’s remaining annual AP.');
});

test('an ending dynasty stops the scheduler and cannot advance time through repeated inputs',()=>{
  const s=campaign();rulerArmy(s).hp=1;raider(s,{id:'fatal',x:2,y:8,hp:100,ap:2});raider(s,{id:'later',x:9,y:9,hp:100,ap:2});const second=copy(s.enemies[1]);
  E.scheduleStep(s);assert.equal(s.campaign.defeated,true);assert.deepEqual(s.enemies.find(e=>e.id==='later'),second);
  const before=copy(s);for(let i=0;i<5;i++){assert.equal(E.scheduleStep(s),false);assert.equal(E.endYear(s),false);}const after=copy(s);after.knowledge.sequence=before.knowledge.sequence;assert.deepEqual(after,before);
});

test('migrate rejects living death dates and dead people in commands, offices or expedition parties without input mutation',()=>{
  const changes=[
    s=>{commander(s).diedYear=-4;},
    s=>{commander(s).role='Deceased';commander(s).diedYear=s.year;},
    s=>{const p=E.person(s,'aki');p.role='Deceased';p.diedYear=s.year;s.cities[0].governorId=p.id;},
    s=>{const p=E.person(s,'aki');p.role='Deceased';p.diedYear=s.year;s.expedition={armyId:'willow',party:[p.id]};}
  ];
  for(const change of changes){const s=campaign();change(s);const before=copy(s);assert.throws(()=>E.migrate(s));assert.deepEqual(s,before);}
});

test('recall follows the dispatched destination and needs renewed direction after the ruler moves',()=>{
  const s=travelled();nextYear(s);
  assert.equal(E.removeDefence(s,appointment(s).id,true),true);
  const sent=s.appointments.orders.at(-1),destination=copy(sent.recallTarget);
  assert.deepEqual(destination,{x:1,y:8});
  for(let x=2;x<=5;x++)assert.equal(E.act(s,x,8,rulerArmy(s).id),true);
  assert.deepEqual(sent.recallTarget,destination);
  for(let years=0;years<3;years++){
    while(rulerArmy(s).ap>0)assert.equal(E.scheduleStep(s),true);
    nextYear(s);
  }
  assert.equal(appointment(s).status,'recalling');assert.ok(E.distance(banner(s),destination)<=1);assert.ok(E.distance(banner(s),rulerArmy(s))>1);
  assert.match(appointment(s).history.at(-1).reason,/ruler has moved/);
  assert.equal(E.removeDefence(s,appointment(s).id,true),true);assert.deepEqual(s.appointments.orders.at(-1).recallTarget,{x:5,y:8});
  assert.doesNotThrow(()=>E.migrate(copy(s)));
});

test('serious remote wounds delay reports for two years without exposing immediate medical telemetry',()=>{
  const s=travelled(),a=banner(s),known=E.knowledgeView(s).people.find(p=>p.id==='ren').injury;
  E.observe(s,()=>{commander(s).injury=2;},{source:'ren',location:a});
  const report=s.knowledge.reports.at(-1);assert.equal(report.arrivalYear,report.dispatchYear+2);assert.equal(report.source,'ren');
  assert.equal(E.knowledgeView(s).people.find(p=>p.id==='ren').injury,known);
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.knowledge.reports.at(-1),report);
});

test('malformed appointment and report payloads are rejected through migrate without changing input',()=>{
  const good=travelled();raider(good,{hp:60});E.scheduleStep(good);
  const changes=[
    s=>{appointment(s).risk='impossible';},
    s=>{appointment(s).spent=-1;},
    s=>{s.appointments.orders[0].source='nonexistent';},
    s=>{s.appointments.orders[0].arrivalYear=99;},
    s=>{s.knowledge.reports[0].patches[0].path=['__proto__','polluted'];},
    s=>{s.knowledge.reports[0].eventYear=s.year+1;},
    s=>{s.knowledge.reports[0].arrivalYear=s.year+3;}
  ];
  for(const modify of changes){const s=copy(good);modify(s);const original=copy(s);assert.throws(()=>E.migrate(s));assert.deepEqual(s,original);}
});


test('remote removal refunds real escrow before its delayed financial account arrives',()=>{
  const s=travelled();assert.equal(E.removeDefence(s,appointment(s).id,false),true);nextYear(s);
  const actual=s.gold,known=E.knowledgeView(s).gold,refund=appointment(s).funds;
  assert.equal(E.scheduleStep(s),true);assert.equal(appointment(s).status,'holding');assert.equal(s.gold,actual+refund);
  assert.equal(E.knowledgeView(s).gold,known,'A remote escrow refund must remain unreported until delivery.');
  assert.notEqual(E.knowledgeView(s).appointments.items.find(a=>a.id===appointment(s).id).status,'holding');
});

test('appointed relatives cannot be redirected through visit or expedition APIs',()=>{
 const s=campaign(),a=banner(s),ruin=s.pois.find(p=>p.type==='ruin'),landmark=s.pois.find(p=>p.type==='shrine');
 a.x=ruin.x;a.y=ruin.y;
 assert.equal(E.startExpedition(s,ruin.id,['ren'],a.id),false);
 a.x=landmark.x;a.y=landmark.y;
 assert.equal(E.visit(s,landmark.id,a.id),false);
});

test('local court festivities cannot heal or reinforce absent appointees',()=>{
 const s=travelled(),a=banner(s);a.hp=35;commander(s).stress=60;
 s.event={id:'harvest',title:'Harvest',choices:[{id:'train',label:'Train',detail:'Local troops'}]};
 E.observe(s,()=>E.resolveEvent(s,'train'),{remote:false});assert.equal(a.hp,35);
 s.event={id:'harvest',title:'Harvest',choices:[{id:'feast',label:'Feast',detail:'Local family'}]};
 E.observe(s,()=>E.resolveEvent(s,'feast'),{remote:false});assert.equal(commander(s).stress,60);
 assert.equal(E.observe(s,()=>E.recover(s,'hana','festival'),{remote:false}),true);assert.equal(commander(s).stress,60);
});

test('a present appointed heir inherits without remaining trapped behind autonomous controls',()=>{
 const s=campaign({heir:true,budget:20}),heirArmy=banner(s),gold=s.gold;
 E.resolveDeath(s,'hana','battle');assert.equal(s.ruler,'ren');assert.equal(appointment(s).status,'ended');assert.equal(s.gold,gold+20);
 assert.ok(E.reachable(s,heirArmy.id).length>0);assert.doesNotThrow(()=>E.migrate(s));
});

test('carried heirlooms cannot be teleported to an absent defender',()=>{
 const s=travelled();s.heirlooms.push({id:'test-relic',name:'Test relic',holderId:'hana',bonus:1,appliedBonus:1,history:[]});
 const before=copy(s);assert.equal(E.transferHeirloom(s,'test-relic','ren'),false);assert.deepEqual(s,before);
});
