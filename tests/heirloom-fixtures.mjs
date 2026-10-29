import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
const local=(s,fn)=>E.observe(s,fn,{remote:false});

export function courtHeirloomFixture(){
 const s=E.fresh({fog:false,seed:614923});E.startKnowledge(s);
 assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);return s;
}
// Exact public-action reproduction: no injected resources, ages or positions.
export function remoteHeirloomFixture(){
 const s=courtHeirloomFixture();assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);
 const a=s.armies.find(a=>a.leaderId==='ren');
 for(const step of E.pathTo(s,4,6,a.id))assert.equal(E.act(s,step.x,step.y,a.id),true);
 assert.equal(E.remotePerson(s,'ren'),true);assert.doesNotThrow(()=>E.migrate(s));return s;
}
// Declared, already received peaceful petition, valid under the save schema.
export function receivePetition(s,kind='heirloom'){
 local(s,()=>Object.assign(E.person(s,'ren'),{resentment:78,supporters:40,
  claim:{kind,targetId:kind==='heirloom'?'willow-standard':null,stage:'petition',openedYear:s.year,dueYear:s.year+1,lastYear:s.year,supporters:40}
 }));assert.doesNotThrow(()=>E.migrate(s));return s;
}
