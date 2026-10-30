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

const healthReport=(r,id)=>r.patches.some(p=>p.path[0]==='people'&&p.path[1]===id&&(p.path[2]==='illness'||p.path.length===2&&p.value?.illness));
// Original independent reproduction: older envelopes use the supported two-year
// delay, so a Year-2 warning arrives only after the actual Year-4 outcome.
export function delayedIllnessOutcomePair(){
 const s=illnessFixture({personId:'ren',remote:true});
 for(const r of s.knowledge.reports)if(!r.received&&healthReport(r,'ren'))r.arrivalYear=4;
 advanceIllnessYear(s);
 for(const r of s.knowledge.reports)if(!r.received&&r.eventYear===3&&healthReport(r,'ren'))r.arrivalYear=5;
 resolveIllnessEvent(s);
 return [1,614923].map(seed=>{const state=structuredClone(s);state.rng=seed;E.endYear(state);return state;});
}
// Care is paid locally through the actual action, then this mechanism fixture
// places the known departing army remotely. Recovery is due Year 3, before the
// episode's original hard Year-4 deadline; its ordinary account has not arrived.
export function earlyCareOutcomePair(plan='care'){
 const s=illnessFixture({personId:'ren'});
 E.observe(s,()=>{E.recover(s,'ren',plan);E.recruitArmy(s,'ren','willow-home');Object.assign(s.armies.find(a=>a.leaderId==='ren'),{x:9,y:2});},{remote:false});
 advanceIllnessYear(s);
 const hidden=structuredClone(s),a=hidden.armies.find(a=>a.leaderId==='ren');
 E.observe(hidden,()=>E.resolveDeath(hidden,'ren','battle'),{source:'ren',location:a,report:false});
 return [s,hidden];
}

// Public annual/reconciliation path for a warning paused by rebellion. Only the
// initial strain/grievance setup and quiet starting rivals are declared fixtures.
export function reconciledRestFixture(){
 const s=E.fresh({fog:false,actions:4,seed:614923});s.enemies=[];
 for(const r of s.rivals)r.truceUntil=1000;E.startKnowledge(s);
 E.observe(s,()=>Object.assign(E.person(s,'ren'),{stress:74,resentment:100,warned:true,warningYear:1}),{remote:false});
 E.endYear(s);resolveIllnessEvent(s);E.endYear(s);resolveIllnessEvent(s);return s;
}

// Independent grief/illness reproduction. Ren's actual remote outcome is not
// known at court until its ordinary Year-5 report; Hana is near the warning
// threshold so any premature grief also changes visible action eligibility.
export function mourningIllnessFixture(){
 const s=illnessFixture({personId:'ren',remote:true,stage:'ill'});resolveIllnessEvent(s);
 E.observe(s,()=>{E.person(s,'hana').bonds.ren=50;E.person(s,'hana').stress=64;},{remote:false});return s;
}

// Independent accession/direction reproduction. Only roads, funds and adult age
// are declared setup. Aki travels out and back with public path/action calls;
// death notices, clocks, private ledgers and courier envelopes are untouched.
export function successorDeathDirectionFixture({supportArmy=false,outcome='illness'}={}){
 const s=illnessFixture({personId:'ren',remote:true,stage:'ill',seed:614923});resolveIllnessEvent(s);
 E.observe(s,()=>{for(const tile of s.map){tile.terrain='plain';tile.road=true;}s.gold=200;E.person(s,'aki').age=18;if(!E.recruitArmy(s,'aki','willow-home'))throw Error('Aki recruitment failed.');},{remote:false});
 const army=s.armies.find(a=>a.leaderId==='aki');
 const walk=(x,y)=>{const path=E.pathTo(s,x,y,army.id);if(!path.length)throw Error(`No route to ${x},${y}`);for(const tile of path)if(!E.act(s,tile.x,tile.y,army.id))throw Error('Aki travel failed.');};
 walk(8,2);
 if(outcome==='battle'){E.observe(s,()=>E.person(s,'ren').injury=2,{source:'ren',location:{x:9,y:2},report:false});if(!E.resolveDeath(s,'ren','battle'))throw Error('Witnessed battle death failed.');}
 if(outcome==='revolt')E.observe(s,()=>Object.assign(E.person(s,'ren'),{resentment:100,warned:true,warningYear:2}),{source:'ren',location:E.personLocation(s,'ren'),report:false});
 if(supportArmy)E.observe(s,()=>{E.person(s,'yui').age=18;if(!E.recruitArmy(s,'yui','willow-home'))throw Error('Yui recruitment failed.');const a=s.armies.find(a=>a.leaderId==='yui');for(const tile of E.pathTo(s,2,7,a.id))if(!E.act(s,tile.x,tile.y,a.id))throw Error('Yui travel failed.');},{remote:false});
 s.rng=outcome==='illness'?1:614923;if(!E.endYear(s))throw Error('Illness transition failed.');resolveIllnessEvent(s);walk(2,8);return s;
}

export function partialDeathDirectionFixture(){
 const s=successorDeathDirectionFixture({outcome:'battle'}),memory=s.characterKnowledge.records.aki.people.ren;
 delete memory.facts.diedYear;if(memory.rulerSeqs)delete memory.rulerSeqs.diedYear;if(memory.fieldEvidence)delete memory.fieldEvidence.diedYear;return s;
}
