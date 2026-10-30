import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {reconcileMentoring} from '../dist/adult-initiative.mjs';
import {roleTime,remainingRoleActions} from '../dist/action-time.mjs';
import {yearFamily} from '../dist/family.mjs';
const copy=structuredClone,local=(s,fn)=>E.observe(s,fn,{remote:false}),p=(s,id)=>E.person(s,id),r=(s,id)=>p(s,id).initiative;
const round=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);assert.doesNotThrow(()=>E.migrate(loaded));return loaded;};
const resolve=s=>{if(s.event)assert.equal(local(s,()=>E.resolveEvent(s,s.event.choices[0].id)),true);};
// Quiet enemies isolate lifecycle accounting. The original household, money,
// ages, heir choice, retirement, appointment and lesson resources are unedited.
function fresh(actions=8){const s=E.fresh({fog:false,actions,seed:614923});s.enemies=[];E.startKnowledge(s);assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(local(s,()=>E.succeed(s)),true);assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),true);return round(s);}
const pulse=s=>{assert.equal(E.scheduleStep(s,{wait:false}),true);round(s);};
// Court resets below are declared transition fixtures; personal AP, money,
// records, pools and costs are never reset during a transition chain.
for(const actions of [4,8,12])for(const turns of [0,1,2])test(`${actions} AP mentor after ${turns} lessons transfers cumulative time into an army`,()=>{
 let s=fresh(actions);for(let i=0;i<turns;i++)pulse(s);const before=copy(r(s,'aki')),spent=turns*2;
 assert.equal(roleTime(s,p(s,'hana')).spent,spent);assert.equal(roleTime(s,p(s,'aki')).spent,spent);
 local(s,()=>s.court=3);assert.equal(E.endMentoring(s,'hana'),true);s=round(s);assert.equal(r(s,'aki').status,'paused');assert.equal(r(s,'aki').funds,0);assert.equal(r(s,'aki').experience,before.experience);assert.equal(r(s,'aki').spent,before.spent);
 assert.equal(local(s,()=>E.assignRole(s,'hana','Child')),true);s=round(s);assert.equal(local(s,()=>E.recruitArmy(s,'hana','willow-home')),true);s=round(s);
 assert.equal(s.armies.find(a=>a.leaderId==='hana').ap,actions-spent);const frozen=copy(s);assert.equal(E.endMentoring(s,'hana'),false);assert.equal(E.recruitArmy(s,'hana','willow-home'),false);assert.deepEqual(s,frozen);
});
for(const actions of [4,8,12])test(`${actions} AP mentor reappointment and governor handoff cannot refill either participant`,()=>{
 let s=fresh(actions);pulse(s);local(s,()=>s.court=3);assert.equal(E.endMentoring(s,'hana'),true);s=round(s);assert.equal(E.appointMentor(s,'hana','aki',{budget:0}),true);s=round(s);assert.equal(r(s,'hana').actor.ap,2);assert.equal(r(s,'aki').actor.ap,2);
 assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);s=round(s);assert.equal(r(s,'hana').tutoring.status,'ended');assert.equal(r(s,'aki').status,'paused');assert.equal(s.appointments.items.at(-1).actor.ap,actions-2);pulse(s);assert.ok(remainingRoleActions(s,p(s,'hana'))<=actions-2);round(s);
});
for(const actions of [4,8,12])for(const forced of [false,true])test(`${actions} AP ${forced?'forced':'voluntary'} accession retains the aged pupil's consumed time`,()=>{
 let s=fresh(actions);pulse(s);
 // Explicit adulthood threshold fixture isolates a same-year role transfer.
 local(s,()=>{p(s,'aki').age=18;reconcileMentoring(s);s.court=3;});s=round(s);assert.equal(r(s,'aki').actor.ap,2);assert.equal(r(s,'aki').status,'active');assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);
 if(forced)assert.equal(E.resolveDeath(s,'ren','battle'),true);else assert.equal(local(s,()=>E.succeed(s)),true);
 s=round(s);assert.equal(s.ruler,'aki');assert.equal(s.armies.find(a=>a.leaderId==='aki').ap,actions-2);assert.equal(r(s,'aki').status,'ended');assert.equal(r(s,'hana').tutoring.status,'ended');const before=copy(s);assert.equal(E.succeed(s),false);assert.deepEqual(s,before);
});
for(const victim of ['hana','aki'])for(const turns of [0,1,2])test(`${victim} death after ${turns} lessons settles both sides once`,()=>{
 let s=fresh();for(let i=0;i<turns;i++)pulse(s);const gold=s.gold,unused=r(s,'aki').funds,partner=victim==='hana'?'aki':'hana',position=copy(r(s,partner).actor);
 assert.equal(E.resolveDeath(s,victim,'battle'),true);s=round(s);assert.equal(s.gold,gold+unused);assert.equal(r(s,victim).status,'ended');assert.equal(r(s,partner).status,'paused');assert.deepEqual(r(s,partner).actor,position);assert.equal(r(s,'hana').tutoring.status,'ended');const before=copy(s);assert.equal(E.resolveDeath(s,victim,'battle'),false);assert.deepEqual(s,before);
});
test('natural 17 to 18 ends only the established pairing and keeps earned history and finite accounts',()=>{
 let s=fresh();pulse(s);pulse(s);assert.equal(E.endYear(s),true);resolve(s);s=round(s);assert.equal(p(s,'aki').age,17);assert.equal(r(s,'hana').tutoring.status,'active');const earned=r(s,'aki').experience;
 assert.equal(E.endYear(s),true);resolve(s);s=round(s);assert.equal(p(s,'aki').age,18);assert.equal(r(s,'hana').tutoring.status,'ended');assert.equal(r(s,'aki').status,'active');assert.ok(r(s,'aki').experience>=earned);assert.equal(r(s,'aki').funds,0);assert.equal(r(s,'aki').actor.ap,4);assert.equal(roleTime(s,p(s,'aki')).spent,0);assert.equal(p(s,'yui').initiative,undefined);
});
test('a legitimate succession does not silently switch an established pupil to children of the new ruler',()=>{
 const s=fresh();pulse(s);local(s,()=>{p(s,'yui').age=18;s.court=3;});assert.equal(local(s,()=>E.chooseHeir(s,'yui')),true);assert.equal(local(s,()=>E.succeed(s)),true);round(s);assert.equal(r(s,'hana').tutoring.pupilId,'aki');assert.equal(r(s,'hana').tutoring.status,'active');pulse(s);assert.equal(r(s,'aki').experience,1);
});
for(const age of [5,6,11,12,16,17,18])test(`age ${age}: mentoring, court training and adult authority gates remain distinct`,()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.startKnowledge(s);local(s,()=>p(s,'aki').age=age);E.chooseHeir(s,'ren');E.succeed(s);const before=copy(s),eligible=age>=6&&age<18;
 assert.equal(E.appointMentor(s,'hana','aki',{budget:0}),eligible);if(!eligible)assert.deepEqual(s,before);round(s);
 local(s,()=>s.court=3);assert.equal(E.familyActionInfo(s,'recover','aki','training').allowed,age>=12);assert.equal(E.familyActionInfo(s,'chooseHeir','aki').allowed,age>=18);
 if(age<18){const frozen=copy(s);assert.equal(E.recruitArmy(s,'aki','willow-home'),false);assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0}),false);assert.equal(E.assignRole(s,'aki','Mentor'),false);assert.equal(E.manageInitiative(s,'aki','fund10'),false);assert.deepEqual(s,frozen);}
});
test('court tuition consumes the pupil time already shared with mentoring and cannot duplicate a scheduled reward',()=>{
 const s=fresh();local(s,()=>s.court=3);assert.equal(local(s,()=>E.recover(s,'aki','training')),true);round(s);assert.equal(r(s,'aki').actor.ap,2);const attrs=copy(p(s,'aki').attrs);pulse(s);assert.equal(r(s,'aki').actor.ap,0);assert.deepEqual(p(s,'aki').attrs,attrs);assert.equal(r(s,'aki').practice,2);const before=copy(s);assert.equal(E.recover(s,'aki','training'),false);assert.deepEqual(s,before);pulse(s);round(s);
});
for(const terminal of ['exile','revolt'])test(`mentor ${terminal} ends the pair; paid pardon/role return preserves experience without new time`,()=>{
 let s=fresh(),mentor='hana';
 if(terminal==='revolt'){
   // A founder has no claimant parent. This explicit age-35 fixture appoints
   // Ren (a legitimate descendant) rather than changing the rebellion rules.
   s=E.fresh({fog:false,seed:614923});s.enemies=[];E.startKnowledge(s);mentor='ren';
   local(s,()=>p(s,mentor).age=35);assert.equal(local(s,()=>E.assignRole(s,mentor,'Mentor')),true);assert.equal(E.appointMentor(s,mentor,'aki',{budget:10}),true);
 }
 pulse(s);local(s,()=>{s.court=3;p(s,mentor).resentment=100;p(s,mentor).warned=true;p(s,mentor).warningYear=0;});const old=copy(r(s,'aki'));
 if(terminal==='exile')assert.equal(local(s,()=>E.resolveClaim(s,mentor,'exile')),true);
 else {yearFamily(s);assert.equal(p(s,mentor).role,'Rebel');}
 s=round(s);assert.equal(r(s,mentor).tutoring.status,'ended');assert.equal(r(s,'aki').status,'paused');assert.equal(r(s,'aki').experience,old.experience);assert.equal(r(s,'aki').actor.ap,old.actor.ap);
 if(terminal==='revolt'){assert.equal(local(s,()=>E.resolveClaim(s,mentor,'pardon')),true);s=round(s);assert.equal(r(s,mentor).status,'active');assert.equal(r(s,mentor).actor.ap,2);const frozen=copy(s);assert.equal(E.resolveClaim(s,mentor,'pardon'),false);assert.deepEqual(s,frozen);}
});
for(const age of [12,16,17,18])test(`current ruler child age ${age} keeps original heir designation threshold`,()=>{
 const s=E.fresh({fog:false,seed:614923});p(s,'aki').age=age;assert.equal(E.familyActionInfo(s,'chooseHeir','aki').allowed,age>=16);if(age<18){E.chooseHeir(s,'aki');assert.equal(E.successionReadiness(s).ready,false);}
});
test('bounded seeded mentoring traces reload after each action and transition without recreating resources',()=>{
 let snapshots=0;
 for(const actions of [4,8,12])for(const seed of [1,17,614923]){
  const s=E.fresh({fog:false,actions,seed});s.enemies=[];for(const rival of s.rivals)rival.truceUntil=1000;E.startKnowledge(s);
  local(s,()=>E.chooseHeir(s,'ren'));local(s,()=>E.succeed(s));assert.equal(E.appointMentor(s,'hana',seed===17?'aki':'yui',{priority:seed===1?'bonds':'lessons',budget:10}),true);
  for(let year=0;year<4;year++){
   for(let turn=0;turn<3;turn++){E.scheduleStep(s,{wait:false});round(s);snapshots++;}
   if(s.campaign.ended)break;resolve(s);assert.equal(E.endYear(s),true);resolve(s);round(s);snapshots++;
   const t=r(s,'hana').tutoring;
   if(t.status==='active'&&s.gold>=10&&s.court>0)assert.equal(E.appointMentor(s,'hana',t.pupilId,{priority:t.priority,budget:10}),true);
   round(s);snapshots++;
  }
 }
 console.log(`Mentoring seeded traces: ${snapshots} accepted snapshots across nine four-year traces.`);
});
test('the first local court course after interrupted annual refresh dates and debits the pupil account once',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.startKnowledge(s);E.chooseHeir(s,'ren');E.succeed(s);E.appointMentor(s,'hana','yui',{budget:10});
 // A declared age/death threshold plus injured mentor leaves pupil time unused
 // when the ruler dies during annual processing, before personal pool refresh.
 local(s,()=>{p(s,'yui').age=12;p(s,'hana').injury=1;p(s,'ren').age=s.settings.lifespan-1;p(s,'aki').age=18;s.court=3;});E.chooseHeir(s,'aki');assert.equal(E.endYear(s),true);assert.equal(s.year,2);assert.equal(s.ruler,'aki');assert.equal(r(s,'yui').actor.year,1);assert.equal(r(s,'yui').actor.ap,4);round(s);
 assert.equal(local(s,()=>E.recover(s,'yui','training')),true);round(s);assert.equal(r(s,'yui').actor.year,2);assert.equal(r(s,'yui').actor.ap,2);assert.equal(roleTime(s,p(s,'yui')).spent,2);
 assert.equal(local(s,()=>E.recover(s,'yui','training')),true);round(s);assert.equal(r(s,'yui').actor.ap,0);const before=copy(s);assert.equal(E.recover(s,'yui','training'),false);assert.deepEqual(s,before);
});
for(const actions of [4,8,12])test(`${actions} AP court tuition before a first mentorship already consumes the child's shared allowance`,()=>{
 const s=E.fresh({fog:false,actions,seed:614923});s.enemies=[];E.startKnowledge(s);E.chooseHeir(s,'ren');E.succeed(s);assert.equal(p(s,'aki').initiative,undefined);assert.equal(local(s,()=>E.recover(s,'aki','training')),true);round(s);assert.equal(r(s,'aki').status,'paused');assert.equal(r(s,'aki').actor.ap,2);assert.equal(roleTime(s,p(s,'aki')).spent,2);
 // One explicit extra court decision isolates a same-year handoff; time and
 // money remain the values produced by the public course.
 local(s,()=>s.court=1);assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),true);assert.equal(r(s,'aki').actor.ap,2);pulse(s);assert.equal(r(s,'aki').actor.ap,0);assert.equal(r(s,'aki').experience,0);assert.equal(r(s,'aki').practice,2);assert.equal(roleTime(s,p(s,'aki')).spent,4);round(s);
});
