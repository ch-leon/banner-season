import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {legacyMentoringReassignmentFixture,legacyMentoringAmbiguousFixture,oldMentoringRepresentation} from './mentoring-legacy-fixtures.mjs';
import {mentoringFixture,mentoringYear} from './mentoring-fixtures.mjs';
import {roleTime} from '../dist/action-time.mjs';
const copy=structuredClone,p=E.person,r=(s,id)=>p(s,id).initiative;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const round=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);assert.doesNotThrow(()=>E.migrate(loaded));return loaded;};
function hasAgreement(value){return !!value&&typeof value==='object'&&(Object.hasOwn(value,'tutorId')||Object.values(value).some(hasAgreement));}

test('exact prior-head legacy reassignment remains identifiable and revisable after unchanged migration',()=>{
 const original=legacyMentoringReassignmentFixture(),s=round(original),loadedBeforeRead=copy(s),known=E.knowledgeView(s),options={priority:'bonds',budget:0};
 assert.equal(s.court,2);assert.equal(hasAgreement(s),false);assert.equal(E.activeTutor(s,'aki')?.id,'yui');assert.equal(E.activeTutor(known,'aki')?.id,'yui');
 assert.equal(r(known,'hana').tutoring.startedYear,1);assert.equal(r(known,'yui').tutoring.startedYear,2);
 assert.equal(E.mentoringInfo(s,'yui','aki',options).allowed,true);assert.equal(E.mentoringInfo(known,'yui','aki',options).allowed,true);
 assert.deepEqual(s,loadedBeforeRead,'rendering/inference does not synthesize a pupil agreement');
 assert.deepEqual(s,{...original,lastNpc:[]},'migration only clears the established transient NPC animation');
 const old=copy(r(s,'hana')),notice=copy(s.mentoringNotices.hana),gold=s.gold,ap=r(s,'aki').actor.ap;
 assert.equal(E.appointMentor(s,'yui','aki',options),true);assert.equal(s.court,1);assert.equal(s.gold,gold);assert.equal(r(s,'aki').actor.ap,ap);
 assert.equal(r(s,'aki').tutorId,'yui');assert.equal(r(s,'yui').tutoring.priority,'bonds');assert.deepEqual(r(s,'hana'),old);assert.deepEqual(s.mentoringNotices.hana,notice);round(s);
});
for(const reverse of [false,true])test(`latest legacy received appointment ignores record ordering (${reverse})`,()=>{
 const s=legacyMentoringReassignmentFixture(),known=E.knowledgeView(s);if(reverse)known.people.reverse();
 assert.equal(E.activeTutor(known,'aki')?.id,'yui');assert.equal(E.mentoringView(known,'hana').actions.end.allowed,false);
 assert.equal(E.mentoringInfo(known,'hana','aki',{priority:'bonds',budget:0}).allowed,false);round(s);
});
test('a newer ended received agreement never revives an older active intention',()=>{
 const s=legacyMentoringReassignmentFixture();assert.equal(E.endMentoring(s,'yui'),true);oldMentoringRepresentation(s);round(s);
 const known=E.knowledgeView(s);assert.equal(r(known,'hana').tutoring.status,'active');assert.equal(r(known,'yui').tutoring.status,'ended');
 assert.equal(E.activeTutor(known,'aki'),undefined);assert.equal(E.receivedTutoring(known,'aki').ambiguous,false);assert.equal(hasAgreement(s),false);
});
test('equal-year legacy accounts remain ambiguous and a local confirmation records only the actual existing pair',()=>{
 const s=legacyMentoringAmbiguousFixture(),known=E.knowledgeView(s),options={priority:'lessons',budget:0};
 assert.equal(E.activeTutor(s,'aki')?.id,'yui');assert.equal(E.activeTutor(known,'aki'),undefined);assert.equal(E.receivedTutoring(known,'aki').ambiguous,true);
 const info=E.mentoringInfo(known,'yui','aki',options);assert.equal(info.allowed,true);assert.equal(info.confirmation,true);
 const before=copy(s),oldTime=roleTime(s,p(s,'aki'));assert.equal(E.appointMentor(s,'hana','aki',options),false);assert.deepEqual(s,before,'a stale alternative cannot steal actual authority');
 assert.equal(E.appointMentor(s,'yui','aki',options),true);assert.equal(s.court,before.court-1);assert.equal(s.gold,before.gold);assert.deepEqual(roleTime(s,p(s,'aki')),oldTime);
 assert.deepEqual(r(s,'hana'),r(before,'hana'));assert.deepEqual(s.mentoringNotices,before.mentoringNotices);assert.equal(r(s,'aki').tutorId,'yui');
 assert.equal(E.activeTutor(E.knowledgeView(s),'aki')?.id,'yui');round(s);
 const confirmed=copy(s);assert.equal(E.appointMentor(s,'yui','aki',options),false);assert.deepEqual(s,confirmed);
});
for(const remote of ['aki','yui'])test(`legacy confirmation cannot operate on remote ${remote} or grant resources`,()=>{
 const s=legacyMentoringAmbiguousFixture();E.observe(s,()=>Object.assign(r(s,remote).actor,{x:9,y:2}),{source:remote,location:{x:9,y:2},report:false});round(s);
 const before=copy(s);assert.equal(E.appointMentor(s,'yui','aki',{priority:'lessons',budget:0}),false);assert.deepEqual(s,before);
});
for(const variant of ['newer','tied'])test(`${variant} received legacy agreements cannot mask duplicated real authority on import`,()=>{
 const bad=variant==='newer'?legacyMentoringReassignmentFixture():legacyMentoringAmbiguousFixture();delete bad.mentoringNotices;const input=copy(bad);
 assert.throws(()=>E.migrate(bad),/mentoring authority/);assert.deepEqual(bad,input);
});
test('legacy inference never reads hidden participant history, positions or private notice state',()=>{
 const a=legacyMentoringReassignmentFixture(),b=copy(a);
 E.observe(b,()=>{Object.assign(r(b,'hana').actor,{x:9,y:2});r(b,'hana').history.at(-1).result='A private history outside the ruler’s evidence.';},{source:'hana',location:{x:9,y:2},report:false});
 for(const s of [a,b])round(s);
 assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));
 for(const s of [a,b]){const k=E.knowledgeView(s);assert.equal(E.activeTutor(k,'aki')?.id,'yui');assert.equal(E.mentoringInfo(k,'yui','aki',{priority:'bonds',budget:0}).allowed,true);}
});
test('reordered old reports and receipt cannot replace the later legacy agreement or mutate historical payloads',()=>{
 const s=legacyMentoringReassignmentFixture();const before=copy(s.knowledge.reports);s.knowledge.reports.reverse();round(s);
 assert.equal(E.activeTutor(E.knowledgeView(s),'aki')?.id,'yui');
 assert.equal(E.appointMentor(s,'yui','aki',{priority:'bonds',budget:0}),true);mentoringYear(s);round(s);
 for(const report of before)assert.deepEqual(s.knowledge.reports.find(q=>q.id===report.id).patches,report.patches);
 const after=copy(E.knowledgeView(s)),reports=copy(after.knowledge.reports);delete after.knowledge;
 E.deliverReports(s);const delivered=E.knowledgeView(s);assert.deepEqual(delivered.knowledge.reports,reports);delete delivered.knowledge;
 assert.deepEqual(delivered,after,'receipt may refresh local observation stamps but not received facts or resources');
});
test('single legacy agreement can be explicitly confirmed once without a new allowance or passive load changes',()=>{
 const s=oldMentoringRepresentation(mentoringFixture({appointed:true}));local(s,()=>s.court=2);const original=copy(s);round(s);assert.deepEqual(s,original);
 const child=copy(r(s,'aki')),mentor=copy(r(s,'hana'));assert.equal(E.appointMentor(s,'hana','aki',{priority:'lessons',budget:0}),true);
 assert.equal(s.court,1);assert.equal(s.gold,original.gold);assert.equal(r(s,'aki').tutorId,'hana');
 for(const field of ['actor','budget','funds','spent','history','experience'])assert.deepEqual(r(s,'aki')[field],child[field]);assert.deepEqual(r(s,'hana'),mentor);
 const after=copy(s);assert.equal(E.appointMentor(s,'hana','aki',{priority:'lessons',budget:0}),false);assert.deepEqual(s,after);round(s);
});
