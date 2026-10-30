import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringFixture,resolveMentoringEvent} from './mentoring-fixtures.mjs';

// Declared separation and rebellion threshold/RNG inputs, not naturally earned
// tension. No age, cash, AP, lifecycle status or ledger is injected. Quiet-map
// assumptions come from mentoringFixture; all subsequent actions are public.
export function mentoringPardonOpening({actions=12}={}){
  const s=mentoringFixture({appointed:true,actions});
  E.observe(s,()=>{
    Object.assign(E.person(s,'aki').initiative.actor,{x:0,y:5});
    Object.assign(E.person(s,'aki'),{resentment:100,warned:true,warningYear:1});
  },{source:'aki',location:{x:0,y:5},report:false});
  s.rng=10000;
  assert.equal(E.person(s,'aki').age,16);
  assert.doesNotThrow(()=>E.migrate(s));
  return s;
}

// Mirrors the visible End year -> resolve household event -> move to(0,7)
// journey. The ordinary response moves the rebel adjacent and the ruler sees
// him, while Hana's separate termination notice remains due next year.
export function mentoringPardonFixture({actions=12}={}){
  const s=mentoringPardonOpening({actions});
  assert.equal(E.endYear(s),true);resolveMentoringEvent(s);
  assert.equal(s.year,2);assert.equal(E.person(s,'aki').age,17);
  assert.equal(E.person(s,'aki').role,'Rebel');
  assert.equal(E.person(E.knowledgeView(s),'aki').role,'Child');
  const ruler=s.armies.find(a=>a.leaderId===s.ruler);
  assert.equal(E.act(s,0,7,ruler.id),true);E.scheduleStep(s,{wait:false});
  assert.equal(E.person(E.knowledgeView(s),'aki').role,'Rebel');
  assert.equal(s.mentoringNotices.hana.arrivalYear,3);
  assert.equal(E.familyActionInfo(s,'resolveClaim','aki','pardon').allowed,true);
  assert.doesNotThrow(()=>E.migrate(s));
  return s;
}
