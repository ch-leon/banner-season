import {checkpointRoleTime} from '../dist/action-time.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy=structuredClone;
const ren=s=>E.person(s,'ren');
const banner=s=>s.armies.find(a=>a.leaderId==='ren');
const rebel=s=>s.enemies.find(e=>e.faction==='rebel-ren');
const reportedRen=s=>E.knowledgeView(s).people.find(p=>p.id==='ren');
function fixture({local=false}={}){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=100;
  for(const tile of s.map){tile.terrain='plain';tile.road=true;}
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  Object.assign(banner(s),local?{x:2,y:8}:{x:9,y:2});E.startKnowledge(s);
  E.observe(s,()=>{
    Object.assign(ren(s),{injury:0,resentment:100,warned:true,warningYear:1,grievances:['Previously warned claimant']});
  },{source:'ren',location:copy(banner(s)),remote:true,report:false});
  s.rng=10000;return s;
}
function reload(s){const saved=copy(s),before=copy(saved),loaded=E.migrate(saved);assert.deepEqual(saved,before);return loaded;}
function coherent(view){
  for(const a of view.armies)assert.ok(!['Deceased','Rebel','Exiled'].includes(E.person(view,a.leaderId)?.role));
  for(const c of view.cities)if(c.governorId)assert.ok(!['Deceased','Rebel','Exiled'].includes(E.person(view,c.governorId)?.role));
}

test('a distant unappointed revolt stays hidden and reloadable until its dated report arrives',()=>{
  let s=reload(fixture());const oldArmy=copy(banner(s)),knownRole=reportedRen(s).role;
  assert.equal(E.endYear(s),true);assert.equal(ren(s).role,'Rebel');assert.ok(rebel(s));
  assert.equal(E.personLocation(s,'ren'),rebel(s));
  assert.equal(reportedRen(s).role,knownRole);
  assert.ok(E.knowledgeView(s).armies.some(a=>a.id===oldArmy.id));
  assert.ok(!E.knowledgeView(s).enemies.some(e=>e.faction==='rebel-ren'));
  assert.ok(!E.knowledgeView(s).log.some(entry=>entry.type==='revolt'));
  coherent(E.knowledgeView(s));s=reload(s);
  const report=s.knowledge.reports.find(r=>!r.received&&r.entries.some(e=>e.type==='revolt'));
  assert.ok(report);assert.equal(report.source,'ren');assert.equal(report.eventYear,2);assert.ok(report.arrivalYear>s.year);
  s.year=report.arrivalYear;E.deliverReports(s);
  assert.equal(reportedRen(s).role,'Rebel');assert.ok(!E.knowledgeView(s).armies.some(a=>a.id===oldArmy.id));
  assert.ok(E.knowledgeView(s).enemies.some(e=>e.faction==='rebel-ren'));
  coherent(E.knowledgeView(s));reload(s);
});

test('a local revolt is witnessed as one coherent person and banner conversion',()=>{
  const s=fixture({local:true}),oldArmy=banner(s).id;
  assert.equal(E.endYear(s),true);assert.equal(ren(s).role,'Rebel');
  assert.equal(reportedRen(s).role,'Rebel');
  assert.ok(!E.knowledgeView(s).armies.some(a=>a.id===oldArmy));
  assert.ok(E.knowledgeView(s).enemies.some(e=>e.faction==='rebel-ren'));
  coherent(E.knowledgeView(s));reload(s);
});

test('seeing a formerly distant rebel clears incompatible cached command and office without revealing a distant replacement',()=>{
  const s=fixture(),oldArmy=banner(s).id,far=s.cities.find(c=>c.id==='mossfield');
  // These stale records were previously received together. The rebel's later
  // physical appearance can refute their service, but cannot reveal this town.
  s.knowledge.state.cities[far.id].governorId='ren';
  assert.equal(E.endYear(s),true);assert.equal(reportedRen(s).role,'Commander');
  const owner=E.knowledgeView(s).cities.find(c=>c.id===far.id).owner;
  E.observe(s,()=>{
    Object.assign(rebel(s),{x:2,y:8});
    far.owner='cedar';
  },{source:'ren',location:{x:9,y:2},remote:true,report:false});
  E.witnessKnowledge(s);
  const known=E.knowledgeView(s);assert.equal(reportedRen(s).role,'Rebel');
  assert.ok(!known.armies.some(a=>a.id===oldArmy));
  assert.equal(known.cities.find(c=>c.id===far.id).governorId,null);
  assert.equal(known.cities.find(c=>c.id===far.id).owner,owner);
  coherent(known);reload(s);
});

test('reconciliation witnessed locally removes the old distant rebel identity without copying unrelated forces',()=>{
  const s=fixture();assert.equal(E.endYear(s),true);
  s.year=3;E.deliverReports(s);assert.equal(reportedRen(s).role,'Rebel');
  const hostile=copy(rebel(s));
  E.observe(s,()=>{
    s.enemies=s.enemies.filter(e=>e.faction!=='rebel-ren');ren(s).role='Child';ren(s).resentment=25;
    s.enemies.push({...hostile,id:'unrelated-cedar',leaderId:undefined,faction:'cedar',x:9,y:1});
  },{source:'ren',location:{x:9,y:2},remote:true,report:false});
  E.witnessKnowledge(s);
  assert.equal(reportedRen(s).role,'Child');
  assert.ok(!E.knowledgeView(s).enemies.some(e=>e.faction==='rebel-ren'));
  assert.ok(!E.knowledgeView(s).enemies.some(e=>e.id==='unrelated-cedar'));
  coherent(E.knowledgeView(s));reload(s);
});

test('absent and exiled people without a located banner never fall back to a nearby faction or court',()=>{
  for(const condition of [{role:'Rebel',exiled:true},{role:'Exiled'},{role:'Commander',awayUntil:4,guestOf:'cedar'},{role:'Rebel'}]){
    const s=fixture();E.observe(s,()=>{
      // Declared absence fixture settles the removed actor, as real exile/revolt does.
      checkpointRoleTime(s,ren(s));Object.assign(ren(s),condition);s.armies=s.armies.filter(a=>a.leaderId!=='ren');
      s.enemies.push({id:'cedar-neighbour',faction:'cedar',name:'Cedar',x:2,y:8,hp:50,ap:0,troops:{spear:34,bow:33,horse:33}});
    },{source:'ren',location:{x:9,y:2},remote:true,report:false});
    assert.equal(E.personLocation(s,'ren'),null);assert.equal(E.remotePerson(s,'ren'),true);
    E.witnessKnowledge(s);assert.equal(reportedRen(s).role,'Commander');
    coherent(E.knowledgeView(s));reload(s);
  }
});

test('a real local exile records the political outcome without locating the departed person at Cedar or court',()=>{
  const s=fixture({local:true});
  assert.equal(E.observe(s,()=>E.resolveClaim(s,'ren','exile'),{remote:false}),true);
  assert.equal(ren(s).exiled,true);assert.equal(reportedRen(s).exiled,true);
  assert.equal(E.personLocation(s,'ren'),null);assert.equal(E.remotePerson(s,'ren'),true);
  assert.ok(!E.knowledgeView(s).armies.some(a=>a.leaderId==='ren'));
  E.witnessKnowledge(s);coherent(E.knowledgeView(s));reload(s);
});

test('physical rebel identity is resolved by its leader or faction while death location retains priority',()=>{
  const s=fixture();s.armies=s.armies.filter(a=>a.leaderId!=='ren');ren(s).role='Rebel';
  const enemy={id:'legacy-rebel-banner',faction:'rebel-ren',x:9,y:2,hp:50,ap:0};s.enemies=[enemy];
  assert.equal(E.personLocation(s,'ren'),enemy);
  enemy.faction='cedar';enemy.leaderId='ren';assert.equal(E.personLocation(s,'ren'),enemy);
  ren(s).role='Deceased';ren(s).deathLocation={x:8,y:2};
  assert.deepEqual(E.personLocation(s,'ren'),{x:8,y:2});
  delete ren(s).deathLocation;assert.equal(E.personLocation(s,'ren'),null);
  assert.equal(E.personLocation(s,'nonexistent'),null);
});

for(const destination of ['old-position','new-position'])test(`empty-position evidence cannot reveal a distant unit or wrongly handle its older ${destination} report`,()=>{
  const s=fixture(),contact={id:'cedar-contact',faction:'cedar',name:'Cedar patrol',x:2,y:8,hp:60,ap:0,troops:{spear:34,bow:33,horse:33}};
  // Establish a received contact at A, then queue a complete dated rediscovery.
  // The later eyewitness only sees that A is empty; it cannot see B.
  s.enemies=[copy(contact)];delete s.knowledge;E.startKnowledge(s);
  s.enemies=[];
  E.observe(s,()=>s.enemies.push({...copy(contact),...(destination==='new-position'?{x:9,y:0}:{})}),{source:'ren',location:{x:9,y:2},remote:true});
  const report=s.knowledge.reports.at(-1);assert.ok(report);
  E.observe(s,()=>Object.assign(s.enemies[0],{x:9,y:0}),{source:'ren',location:{x:9,y:2},remote:true,report:false});
  E.witnessKnowledge(s);
  assert.ok(!E.knowledgeView(s).enemies.some(e=>e.id===contact.id));
  assert.deepEqual([s.knowledge.state.enemies[contact.id].x,s.knowledge.state.enemies[contact.id].y],[2,8],'The private dated contact remains a complete base for later reports.');
  const absence=s.knowledge.absences.find(a=>a.group==='enemies'&&a.id===contact.id);
  assert.deepEqual([absence.x,absence.y,absence.source],[2,8,'Eyewitness']);
  E.witnessKnowledge(s);assert.equal(s.knowledge.absences.filter(a=>a.id===contact.id).length,1);
  let loaded=reload(s);loaded.year=report.arrivalYear;E.deliverReports(loaded);
  const known=E.knowledgeView(loaded).enemies.find(e=>e.id===contact.id);
  if(destination==='new-position')assert.deepEqual([known?.x,known?.y],[9,0]);
  else assert.equal(known,undefined,'A dated report of A cannot resurrect a contact refuted by later sight.');
  reload(loaded);
});

test('an older scalar movement report can relocate an absent contact using its retained complete identity',()=>{
  const s=fixture(),contact={id:'cedar-scalar-contact',faction:'cedar',name:'Cedar patrol',x:2,y:8,hp:60,ap:0,troops:{spear:34,bow:33,horse:33}};
  s.enemies=[contact];delete s.knowledge;E.startKnowledge(s);
  E.observe(s,()=>Object.assign(contact,{x:9,y:0}),{source:'ren',location:{x:9,y:2},remote:true});
  const report=s.knowledge.reports.at(-1);assert.ok(report.patches.every(p=>p.path.length>2));
  E.witnessKnowledge(s);assert.ok(!E.knowledgeView(s).enemies.some(e=>e.id===contact.id));
  let loaded=reload(s);loaded.year=report.arrivalYear;E.deliverReports(loaded);
  const known=E.knowledgeView(loaded).enemies.find(e=>e.id===contact.id);
  assert.deepEqual([known?.x,known?.y,known?.hp],[9,0,60]);reload(loaded);
});

test('a commander whose friendly banner leaves the local view has unknown location instead of court',()=>{
  const s=fixture({local:true});
  E.observe(s,()=>Object.assign(banner(s),{x:9,y:0}),{source:'ren',location:{x:9,y:0},remote:true,report:false});
  E.witnessKnowledge(s);const view=E.knowledgeView(s);
  assert.ok(!view.armies.some(a=>a.leaderId==='ren'));assert.equal(E.personLocation(view,'ren'),null);
  assert.equal(E.remotePerson(s,'ren'),true);reload(s);
});
