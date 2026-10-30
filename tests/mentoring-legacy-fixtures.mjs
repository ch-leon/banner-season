import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

export function oldMentoringRepresentation(value){
  if(value&&typeof value==='object'){
    delete value.tutorId;
    for(const child of Object.values(value))oldMentoringRepresentation(child);
  }
  return value;
}

// Exact portable compatibility construction supplied by the independent
// verifier: it was deep-equal to their entire original prior-head save.
// Quiet map, separation/rebellion thresholds, second-mentor age, pupil return
// and court allowance are declared fixtures, not untouched natural play.
export function legacyMentoringReassignmentFixture(){
  const s=E.fresh({fog:false,actions:12,seed:614923});
  const p=id=>E.person(s,id),local=f=>E.observe(s,f,{remote:false});
  s.enemies=[];for(const rival of s.rivals)rival.truceUntil=1000;
  for(const tile of s.map){tile.terrain='plain';tile.road=true;}
  E.startKnowledge(s);
  assert.equal(local(()=>E.chooseHeir(s,'ren')),true);
  assert.equal(local(()=>E.succeed(s)),true);
  assert.equal(E.appointMentor(s,'hana','aki',{priority:'lessons',budget:10}),true);
  E.observe(s,()=>{
    Object.assign(p('aki').initiative.actor,{x:0,y:5});
    Object.assign(p('aki'),{resentment:100,warned:true,warningYear:1});
  },{source:'aki',location:{x:0,y:5},report:false});
  s.rng=10000;assert.equal(E.endYear(s),true);
  if(s.event)assert.equal(local(()=>E.resolveEvent(s,s.event.choices[0].id)),true);
  const army=s.armies.find(a=>a.leaderId===s.ruler);
  assert.equal(E.act(s,0,7,army.id),true);E.scheduleStep(s,{wait:false});
  assert.equal(local(()=>E.resolveClaim(s,'aki','pardon')),true);
  for(const tile of E.pathTo(s,1,8,army.id))assert.equal(E.act(s,tile.x,tile.y,army.id),true);
  local(()=>{p('yui').age=35;Object.assign(p('aki').initiative.actor,{x:1,y:8});s.court=4;});
  assert.equal(local(()=>E.assignRole(s,'yui','Mentor')),true);
  assert.equal(E.appointMentor(s,'yui','aki',{budget:0}),true);
  return oldMentoringRepresentation(s);
}

// Additional declared timestamp-boundary fixture: two received agreements share
// the current year. This is not the exact prior-head compatibility input above.
export function legacyMentoringAmbiguousFixture(){
  const s=legacyMentoringReassignmentFixture();
  E.observe(s,()=>E.person(s,'hana').initiative.tutoring.startedYear=s.year,{remote:false});
  assert.doesNotThrow(()=>E.migrate(s));return s;
}
