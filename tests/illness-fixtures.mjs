import * as E from '../dist/engine.mjs';

// Mechanism fixtures: stress, quiet NPCs and optional remote position are declared
// setup, not evidence of earned resources or human balance.
export function illnessFixture({personId='hana',stage='exposed',remote=false,mortality='ruthless',seed=614923}={}) {
  const s=E.fresh({fog:false,actions:12,seed,mortality});s.enemies=[];
  for(const r of s.rivals)r.truceUntil=1000;
  if(remote){E.recruitArmy(s,personId,'willow-home');Object.assign(s.armies.find(a=>a.leaderId===personId),{x:9,y:2});}
  E.startKnowledge(s);
  E.observe(s,()=>E.person(s,personId).stress=74,{source:personId,location:E.personLocation(s,personId),report:false});
  E.endYear(s);
  if(stage==='ill')advanceIllnessYear(s);
  return s;
}
export function resolveIllnessEvent(s){if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});}
export function advanceIllnessYear(s){resolveIllnessEvent(s);return E.endYear(s);}
