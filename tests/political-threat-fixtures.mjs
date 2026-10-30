import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

// Mechanism fixture: quiet NPCs, plain roads, funded choices and elevated
// resentment/adult age are declared setup, not earned-resource balance evidence.
// The grievance, claim, warning, choices and outcomes use public game actions.
export function politicalFixture({mortality='ruthless',adultHeir=true,seed=614923}={}) {
  const s=E.fresh({fog:false,actions:12,mortality,seed});s.enemies=[];s.gold=240;
  for(const r of s.rivals)r.truceUntil=1000;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  if(adultHeir)E.person(s,'aki').age=18;
  E.startKnowledge(s);
  E.observe(s,()=>{assert.equal(E.chooseHeir(s,'aki'),true);E.person(s,'ren').resentment=68;},{remote:false});
  assert.equal(E.endYear(s),true);assert.equal(E.person(s,'hana').politicalThreat?.stage,'warned');
  return s;
}
export function resolvePoliticalEvent(s){if(s.event)assert.equal(E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false}),true);}
export function advancePoliticalYear(s){resolvePoliticalEvent(s);return E.endYear(s);}
export function walkPoliticalArmy(s,id,x,y){const a=s.armies.find(a=>a.leaderId===id),path=E.pathTo(s,x,y,a.id);assert.ok(path.length);for(const t of path)assert.equal(E.act(s,t.x,t.y,a.id),true);}
export function remotePoliticalFixture({witness=false}={}){
  const s=politicalFixture();resolvePoliticalEvent(s);
  E.observe(s,()=>{assert.equal(E.honor(s,'ren'),true);assert.equal(E.succeed(s),true);assert.equal(E.assignRole(s,'hana','Commander'),true);},{remote:false});
  assert.equal(advancePoliticalYear(s),true);resolvePoliticalEvent(s);
  // Adult initiative now keeps unassigned Ren physically at the old court.
  // Give him a non-command office so this isolated absent-army fixture still
  // has no eligible replacement at Hana’s later death, using a paid action.
  E.observe(s,()=>{assert.equal(witness?E.recruitArmy(s,'ren','willow-home'):E.assignRole(s,'ren','Diplomat'),true);assert.equal(E.recruitArmy(s,'hana','willow-home'),true);},{remote:false});
  walkPoliticalArmy(s,'aki',8,2);
  assert.equal(E.remotePerson(s,'hana'),true);assert.equal(s.year,3);
  return s;
}
