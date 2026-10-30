import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringPardonFixture} from './mentoring-pardon-fixtures.mjs';
const local=(s,fn)=>E.observe(s,fn,{remote:false});

// Declared reassignment boundary: Yui's age, Aki's return position and available
// court decisions isolate the UI handoff. Rebellion/separation are inherited
// threshold fixtures, not claims of untouched naturally earned play.
export function mentoringReassignmentFixture(){
  const s=mentoringPardonFixture({actions:12});
  assert.equal(local(s,()=>E.resolveClaim(s,'aki','pardon')),true);
  const ruler=s.armies.find(a=>a.leaderId===s.ruler);
  for(const tile of E.pathTo(s,1,8,ruler.id))assert.equal(E.act(s,tile.x,tile.y,ruler.id),true);
  local(s,()=>{E.person(s,'yui').age=35;Object.assign(E.person(s,'aki').initiative.actor,{x:1,y:8});s.court=5;});
  assert.equal(local(s,()=>E.assignRole(s,'yui','Mentor')),true);
  assert.ok(s.mentoringNotices.hana);
  assert.doesNotThrow(()=>E.migrate(s));return s;
}

// A fifth person is born through the public action. Declared money, court and
// age thresholds produce two otherwise valid pairs for corruption validation.
export function mentoringTwoPairFixture(){
  const s=E.fresh({fog:false,actions:12,seed:614923});s.enemies=[];E.startKnowledge(s);
  local(s,()=>{s.gold=200;s.court=20;});assert.equal(local(s,()=>E.birth(s)),true);
  const child=s.people.at(-1);
  local(s,()=>{child.age=8;E.person(s,'yui').age=35;});
  assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(local(s,()=>E.succeed(s)),true);
  local(s,()=>s.court=10);assert.equal(local(s,()=>E.assignRole(s,'yui','Mentor')),true);
  assert.equal(E.appointMentor(s,'hana','aki',{budget:10}),true);
  assert.equal(E.appointMentor(s,'yui',child.id,{budget:10}),true);
  assert.doesNotThrow(()=>E.migrate(s));return s;
}
export function corruptMentoringCycle(s){
  const child=E.person(s,'yui').initiative.tutoring.pupilId;
  const n=(mentorId,pupilId,sourceId)=>({mentorId,pupilId,sourceId,eventYear:s.year,arrivalYear:s.year+1});
  s.mentoringNotices={hana:n('hana','aki','aki'),aki:n('yui','aki','yui'),yui:n('yui',child,child),[child]:n('hana',child,'hana')};
  return s;
}
