import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringDecision,applyMentoringPair,mentoringStep,mentoringHaveTime} from '../dist/mentoring.mjs';
import {createInitiative,grantInitiativeFunds,validInitiative} from '../dist/initiatives.mjs';
import {roleTime} from '../dist/action-time.mjs';
import {mentoringFixture,mentoringYear,walkMentoringRuler,resolveMentoringEvent} from './mentoring-fixtures.mjs';

const copy=structuredClone,person=(s,id='aki')=>E.person(s,id),record=(s,id='aki')=>person(s,id).initiative;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const valid=s=>assert.doesNotThrow(()=>E.migrate(s));
const step=s=>{mentoringStep(s);valid(s);};
function pure({funds=10,priority='lessons'}={}){
  const mentor=createInitiative(1,{x:1,y:8}),pupil=createInitiative(1,{x:1,y:8},{attribute:'stewardship'});
  mentor.tutoring={pupilId:'aki',priority,startedYear:1,status:'active'};
  if(funds)grantInitiativeFunds(pupil,funds,1);
  const known={self:{id:'hana',age:42,role:'Mentor',injury:0},people:[{id:'aki',age:16,role:'Child',present:true,x:1,y:8,injury:0,attrs:{stewardship:5},initiative:pupil}],towns:[{id:'willow-home',x:1,y:8,owner:'you'}]};
  return {mentor,pupil,known};
}

test('mentoring planning is pure and uses only the recorded participant and settlement',()=>{
  const {mentor,pupil,known}=pure(),before=copy({mentor,pupil,known});
  assert.equal(mentoringDecision(mentor,{year:1,known}).kind,'lesson');
  assert.deepEqual({mentor,pupil,known},before);
  for(const change of [k=>k.people=[],k=>k.people[0].present=false,k=>k.people[0].x=4,k=>k.people[0].age=18,k=>k.towns[0].owner='bandits',k=>k.self.injury=1]){
    const k=copy(known);change(k);assert.equal(mentoringDecision(mentor,{year:1,known:k}).kind,'wait');
  }
  assert.equal(mentoringDecision(mentor,{year:2,known}),null);
});

test('a paired lesson spends two AP each and only the child reserved five gold atomically',()=>{
  const {mentor,pupil,known}=pure(),action=mentoringDecision(mentor,{year:1,known}),before=copy({mentor,pupil});
  const result=applyMentoringPair(mentor,pupil,action,1);assert.ok(result);
  assert.deepEqual({mentor,pupil},before,'pair application preflights on independent copies');
  assert.equal(result.mentor.actor.ap,2);assert.equal(result.pupil.actor.ap,2);
  assert.equal(result.mentor.spent,0);assert.deepEqual([result.pupil.spent,result.pupil.funds,result.pupil.practice],[5,5,2]);
  assert.equal(validInitiative(result.mentor,1),true);assert.equal(validInitiative(result.pupil,1),true);
  const broke=copy(pupil);broke.funds=0;broke.budget=0;
  assert.equal(applyMentoringPair(mentor,broke,action,1),null);assert.deepEqual(mentor,before.mentor);assert.equal(broke.actor.ap,4);
  const exhausted=copy(mentor);exhausted.actor.ap=1;assert.equal(applyMentoringPair(exhausted,pupil,action,1),null);assert.deepEqual(pupil,before.pupil);
});

test('unfunded supervised practice has no treasury lookup and local visits are once per year',()=>{
  const a=pure({funds:0});assert.equal(mentoringDecision(a.mentor,{year:1,known:a.known}).kind,'practice');
  const b=pure({priority:'bonds'}),action=mentoringDecision(b.mentor,{year:1,known:b.known});assert.equal(action.kind,'visit');
  const out=applyMentoringPair(b.mentor,b.pupil,action,1);assert.deepEqual(out.outcome.bond,{personId:'hana',amount:5});
  assert.equal(out.mentor.actor.ap,3);assert.equal(out.pupil.actor.ap,3);assert.equal(out.pupil.funds,10);
  b.known.people[0].initiative=out.pupil;assert.equal(mentoringDecision(out.mentor,{year:1,known:b.known}).kind,'lesson');
});

test('fresh public succession and mentoring reserve actual funds without an injected adult or treasury',()=>{
  const s=mentoringFixture({quiet:false}),gold=s.gold,court=s.court;
  assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),true);assert.equal(s.gold,gold-10);assert.equal(s.court,court-1);
  assert.equal(record(s).funds,10);assert.equal(record(s,'hana').tutoring.pupilId,'aki');assert.equal(record(s).actor.ap,4);valid(s);
  const before=copy(s);assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),false);assert.deepEqual(s,before);
});

for(const actions of [4,8,12])test(`shared ${actions}-action year bounds both mentoring participants across reload and repeated pulses`,()=>{
  const s=mentoringFixture({actions,appointed:true}),skill=person(s).attrs.stewardship;
  step(s);assert.equal(record(s).actor.ap,2);assert.equal(record(s,'hana').actor.ap,2);
  const reloaded=E.migrate(s);step(reloaded);assert.equal(record(reloaded).actor.ap,0);assert.equal(record(reloaded,'hana').actor.ap,0);
  assert.equal(record(reloaded).spent,10);assert.equal(person(reloaded).attrs.stewardship,skill+1);assert.equal(record(reloaded).experience,1);
  assert.equal(roleTime(reloaded,person(reloaded)).spent,4);assert.equal(roleTime(reloaded,person(reloaded,'hana')).spent,4);
  assert.equal(mentoringHaveTime(reloaded),false);const before=copy(reloaded);for(let i=0;i<10;i++)mentoringStep(reloaded);assert.deepEqual(reloaded,before);valid(reloaded);
});

test('local community visit earns a reciprocal bond only from actual supervised presence',()=>{
  const s=mentoringFixture({appointed:true,priority:'bonds'}),a=person(s).bonds.hana,b=person(s,'hana').bonds.aki;
  step(s);assert.equal(person(s).bonds.hana,a+5);assert.equal(person(s,'hana').bonds.aki,b+5);assert.equal(record(s).lastVisitYear,1);
  assert.ok(person(s).deeds.some(d=>d.includes('local community')));assert.equal(record(s).funds,10);assert.equal(record(s).actor.ap,3);assert.equal(record(s,'hana').actor.ap,3);
  step(s);assert.equal(person(s).bonds.hana,a+5);assert.equal(record(s).actor.ap,1);assert.equal(record(s).spent,5);
  step(s);assert.equal(person(s).bonds.hana,a+5);assert.equal(record(s).actor.ap,1);assert.equal(record(s,'hana').actor.ap,0);valid(s);
});

test('ending and revising a local pair settles only unused money without restoring personal time',()=>{
  const s=mentoringFixture({appointed:true});step(s);s.court=3; // Declared court allowance isolates repeated management.
  assert.equal(E.endMentoring(s,'hana'),true);assert.equal(record(s).funds,0);assert.equal(record(s).spent,5);assert.equal(s.gold,55);
  assert.equal(record(s).status,'paused');assert.equal(record(s,'hana').tutoring.status,'ended');valid(s);
  assert.equal(E.appointMentor(s,'hana','aki',{budget:10,priority:'bonds'}),true);assert.equal(record(s).actor.ap,2);assert.equal(record(s,'hana').actor.ap,2);assert.equal(record(s).practice,2);valid(s);
  const before=copy(s);assert.equal(E.appointMentor(s,'hana','aki',{budget:0,priority:'bonds'}),false);assert.deepEqual(s,before);
  step(s);assert.equal(record(s).actor.ap,1);assert.equal(record(s,'hana').actor.ap,1);valid(s);
});

test('reassigning a pupil returns the previous reserve and preserves both histories and positions',()=>{
  const s=mentoringFixture({appointed:true});step(s);s.court=3;const prior=copy(record(s));
  assert.equal(E.appointMentor(s,'hana','yui',{budget:10}),true);assert.equal(record(s).status,'paused');assert.equal(record(s).funds,0);
  assert.equal(record(s).experience,prior.experience);assert.equal(record(s).practice,prior.practice);assert.deepEqual(record(s).actor,prior.actor);
  assert.equal(record(s,'hana').actor.ap,2);assert.equal(record(s,'yui').actor.ap,4);assert.equal(record(s,'yui').funds,10);valid(s);
  step(s);assert.equal(record(s,'hana').actor.ap,0);assert.equal(record(s,'yui').actor.ap,2);assert.equal(record(s).practice,prior.practice);valid(s);
});

test('remote lessons stay unseen through reload until their dated immutable account arrives',()=>{
  const s=mentoringFixture({remote:true}),skill=person(s).attrs.stewardship,received=E.person(E.knowledgeView(s),'aki').attrs.stewardship;
  step(s);step(s);assert.equal(person(s).attrs.stewardship,skill+1);assert.equal(E.person(E.knowledgeView(s),'aki').attrs.stewardship,received);
  assert.ok(s.knowledge.reports.some(r=>!r.received&&r.source==='hana'&&r.eventYear===1));
  const loaded=E.migrate(s);assert.equal(E.person(E.knowledgeView(loaded),'aki').attrs.stewardship,received);assert.deepEqual(record(loaded),record(s));
  mentoringYear(loaded);assert.equal(E.person(E.knowledgeView(loaded),'aki').attrs.stewardship,skill+1);
  assert.ok(loaded.knowledge.reports.some(r=>r.received&&r.source==='hana'&&r.eventYear===1&&r.arrivalYear===2));valid(loaded);
});

test('unobserved distant changes cannot change mentoring choices, effects, or received views',()=>{
  const a=mentoringFixture({remote:true}),b=copy(a);
  E.observe(b,()=>{const town=b.cities.find(c=>c.id==='cedar-keep');town.owner='bandits';town.guard=1;},{source:'Distant uprising',location:{x:9,y:2},report:false});
  assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));step(a);step(b);
  assert.deepEqual(record(a),record(b));assert.deepEqual(record(a,'hana'),record(b,'hana'));assert.deepEqual(person(a).attrs,person(b).attrs);
  assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));assert.deepEqual(E.characterKnowledgeView(a,'hana'),E.characterKnowledgeView(b,'hana'));
});

test('remote mentoring management rejects atomically and does not fund or move a child',()=>{
  const s=mentoringFixture({remote:true});s.court=3;const before=copy(s);
  assert.equal(E.appointMentor(s,'hana','aki',{budget:20}),false);assert.equal(E.endMentoring(s,'hana'),false);assert.deepEqual(s,before);
  assert.equal(E.manageInitiative(s,'aki','resume'),false);assert.equal(E.recruitArmy(s,'aki','willow-home'),false);assert.deepEqual(s,before);
});

test('actual separation pauses rewards without remotely teleporting or spending the child’s time',()=>{
  const s=mentoringFixture({appointed:true,priority:'bonds'}),bond=person(s).bonds.hana,childAP=record(s).actor.ap;
  // Declared displacement models a physically separated cohort; no reward/AP changes.
  E.observe(s,()=>{record(s).actor.x=4;},{source:'aki',location:{x:4,y:8},report:false});
  valid(s);step(s);assert.equal(person(s).bonds.hana,bond);assert.equal(record(s).actor.ap,childAP);assert.equal(record(s).actor.x,4);assert.equal(record(s,'hana').actor.ap,3);assert.equal(record(s).funds,10);
});

test('an unavailable pupil’s unobserved personal narrative is never copied into a mentor report',()=>{
  const a=mentoringFixture({remote:true});
  // Declared separation and alternate private narrative isolate report-source
  // discipline; neither changes spending, earned progress or knowledge at court.
  E.observe(a,()=>{Object.assign(record(a).actor,{x:0,y:5});},{source:'aki',location:{x:0,y:5},report:false});
  const b=copy(a);E.observe(b,()=>{record(b).history[0].result='A private account absent from the mentor’s evidence.';},{source:'aki',location:{x:0,y:5},report:false});
  assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));assert.deepEqual(E.characterKnowledgeView(a,'hana'),E.characterKnowledgeView(b,'hana'));
  step(a);step(b);assert.deepEqual(a.knowledge.reports,b.knowledge.reports);assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));
});

test('illness or injury rests the pair rather than producing free lessons or spending pupil funds',()=>{
  for(const id of ['hana','aki']){
    const s=mentoringFixture({appointed:true});local(s,()=>person(s,id).injury=1);const before=copy(record(s));step(s);
    assert.equal(record(s).funds,before.funds);assert.equal(record(s).practice,before.practice);assert.equal(record(s).actor.ap,before.actor.ap);assert.equal(record(s,'hana').actor.ap,3);
  }
});

test('naturally reaching adulthood ends supervision but retains earned progress and the same personal record',()=>{
  const s=mentoringFixture({appointed:true}),baseline=person(s).attrs.stewardship;
  mentoringYear(s);assert.equal(person(s).age,17);assert.equal(record(s).experience,1);assert.equal(person(s).attrs.stewardship,baseline+1);
  mentoringYear(s);assert.equal(person(s).age,18);assert.equal(record(s,'hana').tutoring.status,'ended');assert.equal(record(s,'hana').status,'paused');
  assert.equal(record(s).status,'active');assert.equal(record(s).experience,1);assert.equal(record(s).practice,2);assert.equal(record(s).spent,10);
  assert.ok(record(s).history.some(h=>h.action==='lesson'));assert.equal(E.appointMentor(s,'hana','aki',{budget:0}),false);valid(s);
});

test('a mentored skill has a later financial consequence after natural adulthood, not just a label',()=>{
  const earned=mentoringFixture({appointed:true}),baseline=person(earned).attrs.stewardship;
  mentoringYear(earned);mentoringYear(earned);assert.equal(person(earned).age,18);assert.equal(record(earned).experience,1);
  assert.ok(person(earned).attrs.stewardship>=baseline+1,'ordinary annual childhood growth remains a separately recorded legacy source');
  assert.equal(local(earned,()=>E.assignRole(earned,'aki','Governor','willow-home')),true);const without=copy(earned);person(without).attrs.stewardship--;
  const a=earned.gold,b=without.gold;mentoringYear(earned);mentoringYear(without);
  assert.equal((earned.gold-a)-(without.gold-b),1,'remove only the earned point and actual yearly town income falls by one');valid(earned);valid(without);
});

for(const id of ['hana','aki'])test(`death of ${id} closes both activities once and survives reload`,()=>{
  const s=mentoringFixture({appointed:true});step(s);assert.equal(E.resolveDeath(s,id,'battle'),true);valid(s);
  assert.equal(record(s,'hana').tutoring.status,'ended');assert.equal(record(s).funds,0);assert.equal(record(s).spent,5);assert.equal(s.gold,55);
  assert.equal(record(s,id).status,'ended');const loaded=E.migrate(s),before=copy(loaded);assert.equal(E.resolveDeath(loaded,id,'battle'),false);assert.deepEqual(loaded,before);valid(loaded);
});

test('legacy saves gain no mentoring records or rewards merely by viewing or loading',()=>{
  const s=mentoringFixture(),before=copy(s);E.mentoringView(s,'hana');E.mentoringInfo(s,'hana','aki');const loaded=E.migrate(s);
  assert.deepEqual(s,before);assert.equal(record(s),undefined);assert.equal(record(loaded),undefined);assert.equal(record(loaded,'hana').tutoring,undefined);
});

test('corrupt mentoring links and sealed reports reject without mutating the imported campaign',()=>{
  const s=mentoringFixture({remote:true});step(s);
  for(const change of [r=>r.tutoring.extra=true,r=>r.tutoring.pupilId='missing',r=>r.tutoring.pupilId='hana',r=>r.tutoring.priority='combat',r=>r.tutoring.startedYear=2,r=>r.tutoring.status='teleport']){
    const bad=copy(s);change(record(bad,'hana'));const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);
  }
  const bad=copy(s),report=bad.knowledge.reports.find(r=>r.patches.some(p=>p.path.join('.')==='people.hana.initiative'));
  assert.ok(report);report.patches.find(p=>p.path.join('.')==='people.hana.initiative').value.tutoring.pupilId='missing';const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);
});

for(const age of [0,5,6,11,12,17,18])test(`mentoring age boundary ${age} never grants adult authority`,()=>{
  const s=mentoringFixture();local(s,()=>person(s).age=age);const before=copy(s),eligible=age>=6&&age<18;
  assert.equal(E.mentoringInfo(s,'hana','aki',{budget:10}).allowed,eligible);
  assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),eligible);
  if(!eligible)assert.deepEqual(s,before);else{assert.equal(E.recruitArmy(s,'aki','willow-home'),false);assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0,urgent:true}),false);assert.equal(E.choosePersonalGoal(s,'aki','governor'),false);valid(s);}
});

for(const actions of [4,8,12])test(`mentoring resumes once after a lifespan succession interrupts the ${actions}-action annual refresh`,()=>{
  const s=mentoringFixture({actions,pupilId:'yui',appointed:true});step(s);step(s);
  // Declared age/decision threshold fixture triggers the existing natural-age
  // death path. No activity, actor AP, funding or evidence is replaced.
  local(s,()=>{person(s,'ren').age=s.settings.lifespan-1;person(s,'aki').age=18;s.court=3;});
  assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);valid(s);
  const history=copy(record(s,'yui').history),spent=record(s,'yui').spent;
  assert.equal(E.endYear(s),true);assert.equal(s.ruler,'aki');assert.equal(s.year,2);
  assert.equal(record(s,'hana').actor.year,1);assert.equal(record(s,'yui').actor.year,1);
  assert.equal(record(s,'hana').actor.ap,0);assert.equal(record(s,'yui').actor.ap,0);
  assert.deepEqual(record(s,'yui').history,history,'the interrupted transition grants no further lesson');valid(s);
  const loaded=E.migrate(s);assert.equal(mentoringHaveTime(loaded),true);
  assert.equal(E.scheduleStep(loaded,{wait:false}),true);
  assert.equal(record(loaded,'hana').actor.year,2);assert.equal(record(loaded,'yui').actor.year,2);
  assert.equal(record(loaded,'hana').actor.ap,2);assert.equal(record(loaded,'yui').actor.ap,2);
  assert.equal(record(loaded,'yui').spent,spent);assert.equal(record(loaded,'yui').practice,1);
  assert.equal(roleTime(loaded,person(loaded,'hana')).spent,2);assert.equal(roleTime(loaded,person(loaded,'yui')).spent,2);valid(loaded);
  assert.equal(E.scheduleStep(loaded,{wait:false}),true);assert.equal(record(loaded,'hana').actor.ap,0);assert.equal(record(loaded,'yui').actor.ap,0);
  const final=copy([record(loaded,'hana'),record(loaded,'yui')]);for(let i=0;i<5;i++)assert.equal(E.scheduleStep(loaded,{wait:false}),true);
  assert.deepEqual([record(loaded,'hana'),record(loaded,'yui')],final,'same-year repeated steps cannot replenish either actor');valid(loaded);
});

test('a deceased mentor’s delayed evidence reaches a successor and older arrival cannot revive the pair',()=>{
  const s=mentoringFixture({remote:true,pupilId:'yui'});step(s);step(s);
  const accounts=s.knowledge.reports.filter(r=>!r.received&&r.source==='hana'&&r.patches.some(p=>p.path.join('.')==='people.yui.initiative'));
  assert.ok(accounts.length>=2);assert.equal(record(s,'yui').experience,1);
  // Explicit courier-order fixture: preserve every immutable factual payload,
  // delaying the earlier account one extra year within the supported envelope.
  accounts[0].arrivalYear=3;
  assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(E.person(E.knowledgeView(s),'hana').role,'Mentor');valid(s);
  local(s,()=>{person(s,'aki').age=18;s.court=3;}); // Declared adult successor threshold.
  assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);assert.equal(s.ruler,'aki');
  const sent=copy(s.knowledge.reports.map(({received,...report})=>report));valid(s);
  let loaded=E.migrate(s);loaded.knowledge.reports.reverse();valid(loaded);
  mentoringYear(loaded);assert.equal(loaded.year,2);assert.equal(E.person(E.knowledgeView(loaded),'hana').role,'Deceased');
  assert.equal(E.person(E.knowledgeView(loaded),'yui').initiative.experience,1);assert.equal(E.person(E.knowledgeView(loaded),'yui').initiative.status,'paused');
  assert.equal(loaded.knowledge.reports.find(r=>r.id===accounts[0].id).received,false);
  loaded=E.migrate(loaded);mentoringYear(loaded);assert.equal(loaded.year,3);
  assert.equal(loaded.knowledge.reports.find(r=>r.id===accounts[0].id).received,true);
  assert.equal(E.person(E.knowledgeView(loaded),'yui').initiative.experience,1);assert.equal(E.person(E.knowledgeView(loaded),'yui').initiative.status,'paused');
  assert.equal(E.person(E.knowledgeView(loaded),'hana').initiative.tutoring.status,'ended');
  for(const report of sent){const actual=loaded.knowledge.reports.find(r=>r.id===report.id);assert.ok(actual);const {received,...payload}=actual;assert.deepEqual(payload,report,'sent facts and provenance remain immutable across death and succession');}
  const before=copy({state:loaded.knowledge.state,reports:loaded.knowledge.reports,mentor:record(loaded,'hana'),pupil:record(loaded,'yui'),gold:loaded.gold});
  E.deliverReports(loaded);E.deliverReports(loaded);
  // Delivery also records a fresh local eyewitness stamp; its sequence may
  // advance, but repeated receipt cannot change facts, narrative or resources.
  assert.deepEqual({state:loaded.knowledge.state,reports:loaded.knowledge.reports,mentor:record(loaded,'hana'),pupil:record(loaded,'yui'),gold:loaded.gold},before);valid(loaded);
});
