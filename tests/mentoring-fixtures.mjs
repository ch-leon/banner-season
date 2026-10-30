import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

export const mentoringPerson=(s,id)=>E.person(s,id);
export const mentoringRulerArmy=s=>s.armies.find(a=>a.leaderId===s.ruler);
export function resolveMentoringEvent(s){if(s.event)assert.equal(E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false}),true);}
export function mentoringYear(s){resolveMentoringEvent(s);assert.equal(E.endYear(s),true);resolveMentoringEvent(s);return s;}
export function walkMentoringRuler(s,x,y){
  const a=mentoringRulerArmy(s),path=E.pathTo(s,x,y,a.id);assert.ok(path.length);
  for(const tile of path)assert.equal(E.act(s,tile.x,tile.y,a.id),true);
  assert.deepEqual({x:a.x,y:a.y},{x,y});return s;
}

// Declared quiet-map mechanism fixture: rival truces, no hostile NPCs and known
// plain roads isolate the household journey. No money, age, education, skill,
// bond, practice or AP is injected. Succession and mentorship use public actions.
export function mentoringFixture({actions=12,seed=614923,pupilId='aki',priority='lessons',budget=10,appointed=false,remote=false,quiet=true}={}){
  const s=E.fresh({fog:false,actions,seed});
  if(quiet){s.enemies=[];for(const rival of s.rivals)rival.truceUntil=1000;for(const tile of s.map){tile.terrain='plain';tile.road=true;}}
  E.startKnowledge(s);
  assert.equal(E.observe(s,()=>E.chooseHeir(s,'ren'),{remote:false}),true);
  assert.equal(E.observe(s,()=>E.succeed(s),{remote:false}),true);
  assert.equal(E.person(s,'hana').role,'Mentor');
  if(appointed||remote)assert.equal(E.appointMentor(s,'hana',pupilId,{priority,budget}),true);
  if(remote)walkMentoringRuler(s,5,8);
  assert.doesNotThrow(()=>E.migrate(s));return s;
}
export const mentoringReadyFixture=()=>mentoringFixture();
export const mentoringRemoteFixture=()=>mentoringFixture({remote:true});
