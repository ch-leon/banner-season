import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringPardonFixture} from './mentoring-pardon-fixtures.mjs';
import {mentoringFixture,mentoringYear} from './mentoring-fixtures.mjs';
import {activeTutor,assignedTutor,personalActivityEligible,personalAccountRetained} from '../dist/personal-activity.mjs';
import {reconcileMentoring,deliverMentoringNotices} from '../dist/adult-initiative.mjs';
import {roleTime,remainingRoleActions} from '../dist/action-time.mjs';
const copy=structuredClone,p=E.person,r=(s,id)=>p(s,id).initiative,local=(s,fn)=>E.observe(s,fn,{remote:false});
const round=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);assert.doesNotThrow(()=>E.migrate(loaded));return loaded;};
function pardon(s){const gold=s.gold,court=s.court;assert.equal(local(s,()=>E.resolveClaim(s,'aki','pardon')),true);assert.equal(s.gold,gold-20);assert.equal(s.court,court-1);return round(s);}
for(const actions of [4,8,12])test(`${actions} AP: paid pardon of a naturally aged minor retains a paused account, never stale tutoring authority`,()=>{
 let s=mentoringPardonFixture({actions}),old=copy(r(s,'aki')),intent=copy(r(s,'hana')),notice=copy(s.mentoringNotices.hana);s=pardon(s);
 assert.equal(p(s,'aki').age,17);assert.equal(p(s,'aki').role,'Child');assert.equal(r(s,'aki').status,'paused');assert.equal(activeTutor(s,'aki'),undefined);assert.equal(assignedTutor(s,'aki'),undefined);assert.equal(personalActivityEligible(s,p(s,'aki')),false);
 for(const key of ['history','experience','practice','funds','budget','spent'])assert.deepEqual(r(s,'aki')[key],old[key],key);
 assert.deepEqual(r(s,'hana'),intent);assert.deepEqual(s.mentoringNotices.hana,notice);assert.ok(r(s,'aki').actor.ap<=remainingRoleActions(s,p(s,'aki')));
 const before=copy(s);assert.equal(E.resolveClaim(s,'aki','pardon'),false);assert.equal(E.manageInitiative(s,'aki','resume'),false);assert.equal(E.recruitArmy(s,'aki','willow-home'),false);assert.deepEqual(s,before);
 for(let i=0;i<4;i++){const child=copy(r(s,'aki'));E.scheduleStep(s,{wait:false});assert.deepEqual(r(s,'aki'),child);s=round(s);}
 mentoringYear(s);s=round(s);assert.equal(p(s,'aki').age,18);assert.equal(r(s,'hana').tutoring.status,'ended');assert.equal(s.mentoringNotices.hana,undefined);assert.equal(r(s,'aki').status,'paused');
 // Adulthood unlocks the ordinary local paid Resume; pardon did not start it.
 const info=E.initiativeView(s,'aki').actions.resume;
 if(info.allowed){const gold=s.gold,court=s.court,ap=r(s,'aki').actor.ap;assert.equal(E.manageInitiative(s,'aki','resume'),true);assert.equal(s.gold,gold);assert.equal(s.court,court-1);assert.equal(r(s,'aki').actor.ap,ap);round(s);}
});
for(const actions of [4,8,12])test(`${actions} AP: pardon after ordinary termination receipt respects current physical eligibility and adult shared time`,()=>{
 const s=mentoringPardonFixture({actions});mentoringYear(s);round(s);assert.equal(s.mentoringNotices.hana,undefined);assert.equal(p(s,'aki').age,18);
 const before=copy(s),allowed=E.familyActionInfo(s,'resolveClaim','aki','pardon').allowed;
 if(allowed){const loaded=pardon(s);assert.equal(r(loaded,'aki').status,'active');assert.equal(activeTutor(loaded,'aki'),undefined);assert.ok(r(loaded,'aki').actor.ap<=remainingRoleActions(loaded,p(loaded,'aki')));}
 else{assert.equal(E.resolveClaim(s,'aki','pardon'),false);assert.deepEqual(s,before);}
});
// Additional transition matrix: Yui's declared age35 provides a second mentor;
// Aki's declared return changes only position. No money, time, record status,
// ledger, skills or rewards are injected. These are not natural-life journeys.
function reassigned(actions=12){
 const s=pardon(mentoringPardonFixture({actions}));
 const ruler=s.armies.find(a=>a.leaderId===s.ruler);for(const tile of E.pathTo(s,1,8,ruler.id))assert.equal(E.act(s,tile.x,tile.y,ruler.id),true);
 local(s,()=>{p(s,'yui').age=35;Object.assign(r(s,'aki').actor,{x:1,y:8});});round(s);
 assert.equal(local(s,()=>E.assignRole(s,'yui','Mentor')),true);round(s);
 const before=roleTime(s,p(s,'aki'));assert.equal(E.appointMentor(s,'yui','aki',{budget:0}),true);round(s);
 assert.equal(activeTutor(s,'aki').id,'yui');assert.equal(assignedTutor(s,'aki').id,'yui');assert.deepEqual(roleTime(s,p(s,'aki')),before);assert.equal(r(s,'hana').tutoring.status,'active');assert.ok(s.mentoringNotices.hana);return s;
}
for(const actions of [4,8,12])for(const transition of ['age','death','office'])test(`${actions} AP: ${transition} closes the newer pair before any older stale intention`,()=>{
 const s=reassigned(actions),oldNotice=copy(s.mentoringNotices.hana),oldTime=roleTime(s,p(s,'aki'));
 if(transition==='age')local(s,()=>{p(s,'aki').age=18;reconcileMentoring(s);});
 if(transition==='death')assert.equal(E.resolveDeath(s,'aki','battle'),true);
 if(transition==='office'){
  // A declared adulthood/court-decision boundary isolates same-year handoff.
  local(s,()=>{p(s,'aki').age=18;s.court=1;});assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0,urgent:true}),true);
 }
 round(s);assert.equal(r(s,'yui').tutoring.status,'ended');assert.equal(activeTutor(s,'aki'),undefined);assert.deepEqual(s.mentoringNotices.hana,oldNotice);assert.ok(roleTime(s,p(s,'aki')).spent>=oldTime.spent);
 const prior=copy(s);deliverMentoringNotices(s);assert.deepEqual(s,prior);
});
for(const actions of [4,8,12])test(`${actions} AP: a second remote mentor loss retains a pupil account without resurrecting either pair`,()=>{
 const s=reassigned(actions);E.observe(s,()=>Object.assign(r(s,'yui').actor,{x:0,y:5}),{source:'yui',location:{x:0,y:5},report:false});round(s);
 assert.equal(E.resolveDeath(s,'yui','battle'),true);round(s);assert.ok(s.mentoringNotices.hana);assert.equal(s.mentoringNotices.aki.sourceId,'yui');assert.equal(activeTutor(s,'aki'),undefined);assert.equal(personalActivityEligible(s,p(s,'aki')),false);assert.equal(personalAccountRetained(s,p(s,'aki')),true);
 const child=copy(r(s,'aki'));E.scheduleStep(s,{wait:false});assert.deepEqual(r(s,'aki'),child);round(s);mentoringYear(s);round(s);assert.deepEqual(s.mentoringNotices,{});
});
test('a delayed child account keeps its annual ledger binding but no lesson authority',()=>{
 const s=mentoringFixture({appointed:true,pupilId:'yui'}),childAge=p(s,'yui').age;
 // Declared severe injury uses the existing two-year courier delay.
 E.observe(s,()=>{Object.assign(r(s,'hana').actor,{x:0,y:5});p(s,'hana').injury=2;},{source:'hana',location:{x:0,y:5},report:false});
 E.resolveDeath(s,'hana','battle');round(s);assert.equal(s.mentoringNotices.yui.arrivalYear,3);mentoringYear(s);round(s);
 assert.equal(s.year,2);assert.equal(p(s,'yui').age,childAge+1);assert.equal(r(s,'yui').status,'active');assert.equal(activeTutor(s,'yui'),undefined);assert.equal(personalActivityEligible(s,p(s,'yui')),false);assert.equal(personalAccountRetained(s,p(s,'yui')),true);assert.equal(s.actionTime.yui.pool.kind,'personal');assert.equal(r(s,'yui').actor.year,2);
 const child=copy(r(s,'yui'));E.scheduleStep(s);assert.deepEqual(r(s,'yui'),child);round(s);mentoringYear(s);round(s);assert.equal(r(s,'yui').status,'paused');assert.deepEqual(s.mentoringNotices,{});
});
test('mutual forged closure intentions cannot stand in for an originating settled participant',()=>{
 const s=mentoringFixture({appointed:true}),before=copy(s);s.mentoringNotices={hana:{mentorId:'hana',pupilId:'aki',sourceId:'aki',eventYear:1,arrivalYear:2},aki:{mentorId:'hana',pupilId:'aki',sourceId:'hana',eventYear:1,arrivalYear:2}};
 const bad=copy(s);assert.throws(()=>E.migrate(s),/mentoring termination notice/);assert.deepEqual(s,bad);round(before);
});
