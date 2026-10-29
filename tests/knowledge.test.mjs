import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {renderMap} from '../dist/map-view.mjs';
import {detectMoment} from '../dist/moment-events.mjs';
const copy=s=>structuredClone(s);
function fixture(){const s=E.fresh({fog:false});s.enemies=[];E.startKnowledge(s);return s;}
const remote={source:'Mossfield watch',location:{x:3,y:3}};
function later(s,n=1){s.year+=n;E.deliverReports(s);}

test('remote capture is absent from map, objectives, chronicle, notices and scenes until delivery',()=>{
 const s=fixture(),before=E.knowledgeView(s),c=s.cities.find(c=>c.id==='mossfield');
 E.observe(s,()=>{c.owner='you';c.history.push('Secretly taken');E.checkObjective(s);s.log.unshift({year:s.year,type:'capture',text:'Secretly taken'});},remote);
 const known=E.knowledgeView(s);assert.equal(known.cities.find(c=>c.id==='mossfield').owner,'neutral');
 assert.equal(E.objectiveProgress(known).current,E.objectiveProgress(before).current);
 assert.ok(!E.campaignSummary(known).includes('Secretly taken'));assert.ok(!renderMap(known).includes('Secretly taken'));
 E.recordNotices(s,before);assert.ok(!E.noticesView(s).some(n=>n.target.id==='mossfield'));assert.equal(detectMoment(before,known),null);
 later(s);assert.equal(E.knowledgeView(s).cities.find(c=>c.id==='mossfield').owner,'you');
 assert.match(E.knowledgeLabel(s,'cities','mossfield'),/Year 1/);assert.ok(E.campaignSummary(E.knowledgeView(s)).includes('Report arrived Year 2; event Year 1'));
});

test('money reports are additive and cannot undo newer local spending',()=>{
 const s=fixture(),gold=s.gold;
 E.observe(s,()=>{s.gold+=12;},remote);assert.equal(E.knowledgeView(s).gold,gold);
 E.observe(s,()=>{s.gold-=9;},{remote:false});assert.equal(E.knowledgeView(s).gold,gold-9);
 later(s);assert.equal(E.knowledgeView(s).gold,gold+3);assert.equal(s.gold,gold+3);
 const before=copy(s);E.deliverReports(s);assert.equal(E.knowledgeView(s).gold,gold+3);assert.equal(s.gold,before.gold);
});

test('a newer local observation supersedes older delayed ownership reports',()=>{
 const s=fixture(),c=s.cities.find(c=>c.id==='mossfield');
 E.observe(s,()=>{c.owner='cedar';},remote);
 E.observe(s,()=>{s.armies[0].x=c.x;s.armies[0].y=c.y;c.owner='you';},{remote:false});E.witnessKnowledge(s);
 later(s,2);assert.equal(E.knowledgeView(s).cities.find(x=>x.id===c.id).owner,'you');
});

test('unobserved enemy actions do not generate omniscient courier reports',()=>{
 const s=E.fresh({fog:false});s.armies[0].x=0;s.armies[0].y=10;s.enemies=s.enemies.slice(0,1);s.enemies[0].x=9;s.enemies[0].y=0;
 E.startKnowledge(s);const before=copy(E.knowledgeView(s).enemies);E.npc(s);
 assert.equal(E.reportsView(s).length,0);assert.equal(s.knowledge.reports.length,0);assert.deepEqual(E.knowledgeView(s).enemies,before);
});

test('nested remote actions cannot be re-published by a local outer action',()=>{
 const s=fixture();E.observe(s,()=>{s.gold-=3;E.observe(s,()=>{s.cities[1].guard=1;s.gold+=4;},remote);s.people[0].stress=4;},{remote:false});
 assert.equal(E.knowledgeView(s).cities[1].guard,24);assert.equal(E.knowledgeView(s).gold,57);assert.equal(E.knowledgeView(s).people[0].stress,4);
 later(s);assert.equal(E.knowledgeView(s).gold,61);assert.equal(E.knowledgeView(s).cities[1].guard,1);
});

test('cached knowledge corruption, prototype paths and malformed message dates are rejected',()=>{
 const s=fixture();E.observe(s,()=>{s.cities[1].guard=1;},remote);
 for(const change of [
  q=>q.knowledge.state.armies.willow.hp=-1,
  q=>q.knowledge.state.people.hana.role='Deceased',
  q=>q.knowledge.reports[0].patches[0].path=['__proto__','bad'],
  q=>q.knowledge.reports[0].arrivalYear=q.year+4,
  q=>q.knowledge.reports[0].patches[0].delta=Infinity,
  q=>q.knowledge.sequence=-1
 ]){const bad=copy(s);change(bad);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
 assert.doesNotThrow(()=>E.migrate(s));
});

test('report payload is immutable after dispatch and persists before and after arrival',()=>{
 const s=fixture();E.observe(s,()=>{s.cities[1].guard=7;},remote);const first=copy(s.knowledge.reports[0]);
 E.observe(s,()=>{s.cities[1].guard=3;},remote);assert.deepEqual(s.knowledge.reports[0],first);
 const loaded=E.migrate(s);assert.deepEqual(loaded.knowledge,s.knowledge);later(s);later(loaded);assert.deepEqual(loaded.knowledge,s.knowledge);
 assert.deepEqual(E.migrate(s).knowledge,s.knowledge);
});

test('remote serious injuries produce an honest two-year direction estimate',()=>{
 const s=fixture();E.observe(s,()=>{s.people.find(p=>p.id==='ren').role='Governor';s.people.find(p=>p.id==='ren').injury=2;s.cities[1].governorId='ren';},{remote:false});
 assert.deepEqual(E.directionEstimate(s,'ren'),{arrivalYear:3,delay:2,cost:0});
});
