import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

// Portable reviewer reproduction: no fabricated reports or cached facts.
export function revoltFixture(appointed=false){
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=100;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  const location=appointed?{x:3,y:3}:{x:9,y:2};
  Object.assign(s.armies.find(a=>a.leaderId==='ren'),location);
  if(appointed){
    E.person(s,'aki').age=18;assert.equal(E.recruitArmy(s,'aki','willow-home'),true);
    Object.assign(s.armies.find(a=>a.leaderId==='aki'),{x:4,y:3});
    s.cities.find(c=>c.id==='mossfield').owner='you';
    E.initializeCharacterKnowledge(s,{newCampaign:true});
    assert.equal(E.issueDefence(s,'ren','mossfield',{budget:0,urgent:true}),true);
    assert.equal(E.scheduleStep(s),true);
  }else E.startKnowledge(s);
  E.observe(s,()=>Object.assign(E.person(s,'ren'),{
    injury:appointed?3:0,resentment:100,warned:true,warningYear:1,
    grievances:[{year:1,reason:'Previously warned claimant',resolved:false}]
  }),{source:'ren',location,report:false});
  s.rng=10000;assert.doesNotThrow(()=>E.migrate(s));return s;
}
