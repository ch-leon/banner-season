import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringFixture,mentoringYear} from './mentoring-fixtures.mjs';
import {mentoringReassignmentFixture,mentoringTwoPairFixture,corruptMentoringCycle} from './mentoring-received-fixtures.mjs';
const copy=structuredClone,p=E.person,r=(s,id)=>p(s,id).initiative;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const round=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);assert.doesNotThrow(()=>E.migrate(loaded));return loaded;};
const publicView=s=>{const v=E.knowledgeView(s);delete v.rng;delete v.nextId;delete v.knowledge;return v;};
function removeAgreements(value){if(!value||typeof value!=='object')return;delete value.tutorId;for(const child of Object.values(value))removeAgreements(child);}

test('witnessed pupil agreement disambiguates a new mentor without rewriting an unseen old intention',()=>{
 let s=mentoringReassignmentFixture();const old=copy(r(s,'hana')),notice=copy(s.mentoringNotices.hana);
 assert.equal(E.appointMentor(s,'yui','aki',{budget:0}),true);s=round(s);
 assert.equal(E.activeTutor(s,'aki').id,'yui');assert.equal(E.activeTutor(E.knowledgeView(s),'aki').id,'yui');
 assert.equal(r(s,'aki').tutorId,'yui');assert.deepEqual(r(s,'hana'),old);assert.deepEqual(s.mentoringNotices.hana,notice);
 for(const state of [s,E.knowledgeView(s)]){
  assert.equal(E.mentoringInfo(state,'yui','aki',{budget:0,priority:'bonds'}).allowed,true);
  assert.equal(E.mentoringInfo(state,'hana','aki',{budget:0,priority:'bonds'}).allowed,false);
  assert.equal(E.mentoringView(state,'hana').actions.end.allowed,false);
 }
 const gold=s.gold,court=s.court,actor=copy(r(s,'aki').actor);
 assert.equal(E.appointMentor(s,'yui','aki',{budget:0,priority:'bonds'}),true);
 assert.equal(s.gold,gold);assert.equal(s.court,court-1);assert.deepEqual(r(s,'aki').actor,actor);
 const unchanged=copy(s);assert.equal(E.appointMentor(s,'yui','aki',{budget:0,priority:'bonds'}),false);assert.deepEqual(s,unchanged);
 round(s);mentoringYear(s);round(s);assert.equal(r(s,'hana').tutoring.status,'ended');
});

for(const victim of ['hana','aki'])test(`unreceived ${victim} termination preserves the pupil agreement and all received decisions`,()=>{
 const alive=mentoringFixture({appointed:true});E.observe(alive,()=>Object.assign(r(alive,victim).actor,{x:0,y:5}),{source:victim,location:{x:0,y:5},report:false});
 const fatal=copy(alive);E.resolveDeath(fatal,victim,'battle');
 for(const s of [alive,fatal])round(s);assert.deepEqual(publicView(alive),publicView(fatal));
 assert.equal(r(E.knowledgeView(fatal),'aki').tutorId,'hana');
 if(victim==='hana')assert.equal(r(fatal,'aki').tutorId,'hana');else assert.equal(r(fatal,'aki').tutorId,null);
 mentoringYear(fatal);round(fatal);assert.equal(r(fatal,'aki').tutorId,null);
});

test('older mentor accounts arriving after a witnessed new agreement cannot reclaim the pupil',()=>{
 const s=mentoringReassignmentFixture();
 // Declared remote position creates a real older activity report; its arrival
 // is left unchanged. The new court appointment then records the pupil choice.
 E.observe(s,()=>{r(s,'hana').actor.x=7;},{source:'hana',location:{x:7,y:8}});
 assert.ok(s.knowledge.reports.some(q=>!q.received&&q.source==='hana'));
 assert.equal(E.appointMentor(s,'yui','aki',{budget:0}),true);
 const queue=copy(s.knowledge.reports);s.knowledge.reports.reverse();round(s);
 // Receipt alone: no annual adulthood transition to obscure the ordering test.
 s.year++;E.deliverReports(s);round(s);
 assert.equal(E.activeTutor(E.knowledgeView(s),'aki')?.id,'yui');
 for(const report of queue)assert.deepEqual(s.knowledge.reports.find(q=>q.id===report.id).patches,report.patches);
 const received=publicView(s);E.deliverReports(s);assert.deepEqual(publicView(s),received);
});

test('legacy absent pupil agreement remains unknown on load and is written by a real appointment only',()=>{
 const s=mentoringFixture({appointed:true});removeAgreements(s);const before=copy(s),loaded=round(s);
 assert.deepEqual(loaded,s);assert.equal(Object.hasOwn(r(loaded,'aki'),'tutorId'),false);assert.equal(E.activeTutor(loaded,'aki')?.id,'hana');assert.deepEqual(s,before);
 local(loaded,()=>loaded.court=1);assert.equal(E.appointMentor(loaded,'hana','aki',{priority:'bonds',budget:0}),true);assert.equal(r(loaded,'aki').tutorId,'hana');round(loaded);
});

for(const [label,value] of [['unknown','missing'],['self','aki'],['object',{}],['number',4],['explicit-unassigned',null],['wrong-mentor','ren']])test(`corrupt actual pupil agreement ${label} rejects atomically`,()=>{
 const s=mentoringFixture({appointed:true}),bad=copy(s);r(bad,'aki').tutorId=value;const input=copy(bad);
 assert.throws(()=>E.migrate(bad),/activity|mentoring/);assert.deepEqual(bad,input);round(s);
});
for(const location of ['projection','report','memory'])test(`malformed ${location} pupil agreement rejects before import`,()=>{
 const s=mentoringFixture({remote:true}),bad=copy(s);
 if(location==='projection')bad.knowledge.state.people.aki.initiative.tutorId='missing';
 if(location==='memory')bad.characterKnowledge.records.hana.people.aki.facts.initiative.tutorId='missing';
 if(location==='report'){
  E.observe(bad,()=>{r(bad,'aki').practice=1;},{source:'aki',location:E.personLocation(bad,'aki')});
  bad.knowledge.reports.at(-1).patches.find(q=>q.path[0]==='people'&&q.path[1]==='aki'&&q.path[2]==='initiative').value.tutorId='missing';
 }
 const input=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,input);round(s);
});

for(const legacy of [false,true])for(const reverse of [false,true])test(`four-notice cycle rejects atomically (legacy=${legacy}, reordered=${reverse})`,()=>{
 const s=mentoringTwoPairFixture();if(legacy)removeAgreements(s);round(s);
 const bad=corruptMentoringCycle(copy(s));if(reverse)bad.mentoringNotices=Object.fromEntries(Object.entries(bad.mentoringNotices).reverse());
 const input=copy(bad);assert.throws(()=>E.migrate(bad),/mentoring termination notice/);assert.deepEqual(bad,input);round(s);
});

for(const reverse of [false,true])test(`independent valid notices retain both reserves until receipt (reordered=${reverse})`,()=>{
 const s=mentoringTwoPairFixture(),child=r(s,'yui').tutoring.pupilId;
 for(const [id,x] of [['aki',0],[child,9]])E.observe(s,()=>Object.assign(r(s,id).actor,{x,y:2}),{source:id,location:{x,y:2},report:false});
 for(const mentor of ['hana','yui'])assert.equal(local(s,()=>E.assignRole(s,mentor,'Child')),true);
 if(reverse)s.mentoringNotices=Object.fromEntries(Object.entries(s.mentoringNotices).reverse());
 round(s);assert.equal(Object.keys(s.mentoringNotices).length,2);assert.equal(r(s,'aki').funds,10);assert.equal(r(s,child).funds,10);
 mentoringYear(s);round(s);assert.deepEqual(s.mentoringNotices,{});assert.equal(r(s,'aki').funds,0);assert.equal(r(s,child).funds,0);
});
