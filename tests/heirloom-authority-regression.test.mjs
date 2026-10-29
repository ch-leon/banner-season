import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {courtHeirloomFixture,remoteHeirloomFixture,receivePetition} from './heirloom-fixtures.mjs';
const copy=structuredClone,local=(s,fn)=>E.observe(s,fn,{remote:false});
const item=s=>s.heirlooms.find(h=>h.id==='willow-standard');
const variants=[
 {name:'ordinary transfer',prepare:s=>s,info:s=>E.familyActionInfo(s,'transferHeirloom','willow-standard','ren'),run:s=>E.transferHeirloom(s,'willow-standard','ren')},
 {name:'succession grant',prepare:s=>s,info:s=>E.settlementActionInfo(s,'ren','heirloom','willow-standard'),run:s=>E.offerSettlement(s,'ren','heirloom','willow-standard')},
 {name:'petition response',prepare:s=>receivePetition(s),info:s=>E.claimantView(s,'ren')?.answerInfo||{allowed:false},run:s=>E.answerDemand(s,'ren')}
];
function rejected(s,fn){const before=copy(s);assert.equal(fn(),false);assert.deepEqual(s,before);}
for(const variant of variants){
 test(`${variant.name} rejects the public-action distant recipient atomically`,()=>{
  const s=variant.prepare(remoteHeirloomFixture()),ordinary=E.familyActionInfo(s,'transferHeirloom','willow-standard','ren'),before=copy(s);
  assert.equal(ordinary.allowed,false);assert.equal(variant.info(s).allowed,false);assert.equal(variant.info(s).reason,ordinary.reason);
  assert.deepEqual(s,before);rejected(s,()=>local(s,()=>variant.run(s)));assert.doesNotThrow(()=>E.migrate(s));
 });
 test(`${variant.name} rejects unavailable recipients and holders without side effects`,()=>{
  const conditions=[
   s=>local(s,()=>Object.assign(E.person(s,'ren'),{awayUntil:s.year+2,guestOf:'cedar'})),
   s=>local(s,()=>{E.person(s,'ren').exiled=true;}),
   s=>local(s,()=>{s.expedition={poiId:s.pois.find(p=>p.type==='ruin').id,armyId:s.armies[0].id,party:['ren'],depth:0,loot:0,risk:0,findings:[]};}),
   s=>local(s,()=>{s.expedition={poiId:s.pois.find(p=>p.type==='ruin').id,armyId:s.armies[0].id,party:['hana'],depth:0,loot:0,risk:0,findings:[]};}),
   s=>E.resolveDeath(s,'ren','battle')
  ];
  for(const condition of conditions){const s=variant.prepare(courtHeirloomFixture());condition(s);assert.equal(variant.info(s).allowed,false);rejected(s,()=>variant.run(s));assert.doesNotThrow(()=>E.migrate(s));}
 });
 test(`${variant.name} cannot bypass actual court authority`,()=>{
  const s=courtHeirloomFixture();assert.equal(local(s,()=>E.assignRole(s,'ren','Commander')),true);assert.equal(local(s,()=>E.assignRole(s,'ren','Child')),true);assert.equal(s.court,0);
  variant.prepare(s);assert.equal(variant.info(s).allowed,false);rejected(s,()=>variant.run(s));assert.doesNotThrow(()=>E.migrate(s));
 });
 test(`${variant.name} preserves a local handoff's exact cost, bonus and once-only history across reload`,()=>{
  const s=variant.prepare(courtHeirloomFixture()),before=copy(s);assert.equal(variant.info(s).allowed,true);assert.equal(local(s,()=>variant.run(s)),true);
  assert.equal(s.court,before.court-1);assert.equal(s.gold,before.gold);assert.deepEqual(s.armies.map(a=>a.ap),before.armies.map(a=>a.ap));
  assert.equal(item(s).holderId,'ren');assert.equal(item(s).history.length,item(before).history.length+1);
  assert.equal(E.person(s,'hana').attrs.leadership,E.person(before,'hana').attrs.leadership-1);assert.equal(E.person(s,'ren').attrs.leadership,E.person(before,'ren').attrs.leadership+1);
  rejected(s,()=>variant.run(s));const loaded=E.migrate(s);assert.deepEqual(loaded.heirlooms,s.heirlooms);assert.deepEqual(loaded.people,s.people);
 });
}
test('remote titles and recognition demands cannot bypass ordinary personal-action presence',()=>{
 const s=remoteHeirloomFixture();assert.equal(E.familyActionInfo(s,'honor','ren').allowed,false);assert.equal(E.settlementActionInfo(s,'ren','title').allowed,false);rejected(s,()=>E.offerSettlement(s,'ren','title'));
 receivePetition(s,'recognition');assert.equal(E.claimantView(s,'ren').answerInfo.allowed,false);rejected(s,()=>E.answerDemand(s,'ren'));
 receivePetition(s,'estate');assert.equal(E.claimantView(s,'ren').answerInfo.allowed,false);rejected(s,()=>E.answerDemand(s,'ren'));
});
test('a remote named heir cannot be treated as present by an alternate succession menu',()=>{
 const s=E.fresh({fog:false,seed:614923});E.startKnowledge(s);local(s,()=>E.chooseHeir(s,'ren'));local(s,()=>E.recruitArmy(s,'ren','willow-home'));
 const a=s.armies.find(a=>a.leaderId==='ren');for(const step of E.pathTo(s,4,6,a.id))E.act(s,step.x,step.y,a.id);
 assert.equal(E.remotePerson(s,'ren'),true);
 for(const [kind,target] of [['title',null],['heirloom','willow-standard']]){const info=E.settlementActionInfo(s,'aki',kind,target);assert.equal(info.allowed,false);assert.match(info.reason,/Recall the named heir/);rejected(s,()=>E.offerSettlement(s,'aki',kind,target));}
});
test('a stale local preview cannot authorize a remote actual transfer through any entry point',()=>{
 for(const variant of variants){
  const s=variant.prepare(courtHeirloomFixture()),old=E.knowledgeView(s);
  E.observe(s,()=>{E.recruitArmy(s,'ren','willow-home');const a=s.armies.find(a=>a.leaderId==='ren');a.x=9;a.y=2;},{source:'ren',location:{x:9,y:2},remote:true,report:false});
  assert.equal(variant.info(old).allowed,true);assert.equal(variant.info(s).allowed,false);rejected(s,()=>variant.run(s));
 }
});
test('succession and claimant views remain pure when a remote heirloom grant is unavailable',()=>{
 const s=receivePetition(remoteHeirloomFixture()),before=copy(s);E.successionView(s);E.claimantView(s);for(const variant of variants)variant.info(s);assert.deepEqual(s,before);
 const legacy=copy(s);delete legacy.succession;for(const variant of variants)rejected(legacy,()=>variant.run(legacy));assert.equal(legacy.succession,undefined);
});
