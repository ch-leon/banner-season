import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
const copy = s => structuredClone(s);
const p = (s,id) => E.person(s,id);
function household() { const s=E.fresh({lifespan:90});s.gold=200;s.court=20;return s; }
function familyYear(s) { s.year++;s.court=20;E.yearFamily(s); }
function rejected(s, fn) { const before=copy(s);assert.equal(fn(),false);assert.deepEqual(s,before); }

test('succession previews are pure and ordinary succession remains optional',()=>{
  const s=household();const before=copy(s);E.successionView(s);E.claimantView(s);assert.deepEqual(s,before);
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(s.succession.agreements.length,0);
});
test('a paid title settlement is unique and honored at succession without replay',()=>{
  const s=household();E.chooseHeir(s,'ren');p(s,'aki').resentment=55;
  const info=E.settlementActionInfo(s,'aki','title'),gold=s.gold,court=s.court;
  assert.equal(info.allowed,true);assert.equal(E.offerSettlement(s,'aki','title'),true);assert.equal(s.gold,gold-18);assert.equal(s.court,court-1);
  assert.equal(p(s,'aki').resentment,55-info.reduction);rejected(s,()=>E.offerSettlement(s,'aki','title'));
  const expected=E.successionView(s).relatives.find(x=>x.personId==='aki').projectedResentment;
  assert.equal(E.succeed(s),true);assert.equal(p(s,'aki').resentment,expected);assert.equal(s.succession.agreements[0].status,'honored');
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.succession,s.succession);assert.equal(loaded.gold,s.gold);
});
test('a settlement governorship grants a real office and matches a thoughtful ambition',()=>{
  const s=household();E.chooseHeir(s,'ren');p(s,'aki').age=18;p(s,'aki').resentment=60;
  const info=E.settlementActionInfo(s,'aki','office','willow-home');assert.equal(info.allowed,true);
  assert.equal(E.offerSettlement(s,'aki','office','willow-home'),true);assert.equal(p(s,'aki').role,'Governor');assert.equal(s.cities[0].governorId,'aki');
  const amount=p(s,'aki').resentment;assert.equal(E.succeed(s),true);assert.equal(p(s,'aki').resentment,Math.max(0,amount-12));
});
test('a succession heirloom is transferred once and is not also inherited by the ruler',()=>{
  const s=household();E.chooseHeir(s,'ren');const hana=p(s,'hana').attrs.leadership,aki=p(s,'aki').attrs.leadership;
  assert.equal(E.offerSettlement(s,'aki','heirloom','willow-standard'),true);assert.equal(s.heirlooms[0].holderId,'aki');assert.equal(p(s,'hana').attrs.leadership,hana-1);assert.equal(p(s,'aki').attrs.leadership,aki+1);
  assert.equal(E.succeed(s),true);assert.equal(s.heirlooms[0].holderId,'aki');assert.equal(s.succession.agreements[0].status,'honored');
});
test('withdrawing the promised grant creates a broken-settlement grievance on succession',()=>{
  const s=household();E.chooseHeir(s,'ren');E.offerSettlement(s,'aki','heirloom','willow-standard');E.transferHeirloom(s,'willow-standard','hana');
  const expected=E.successionView(s).relatives.find(x=>x.personId==='aki').projectedResentment;
  E.succeed(s);assert.equal(s.succession.agreements[0].status,'broken');assert.equal(p(s,'aki').resentment,expected);assert.ok(p(s,'aki').grievances.some(g=>g.reason==='The succession settlement was not kept'));
});
test('settlement guards reject heirs minors occupied offices commanders expeditions and insufficient resources',()=>{
  const s=household();E.chooseHeir(s,'ren');
  rejected(s,()=>E.offerSettlement(s,'ren','title'));rejected(s,()=>E.offerSettlement(s,'yui','title'));rejected(s,()=>E.offerSettlement(s,'aki','office','willow-home'));
  p(s,'aki').age=18;s.expedition={party:['aki']};rejected(s,()=>E.offerSettlement(s,'aki','title'));s.expedition=null;
  s.gold=0;rejected(s,()=>E.offerSettlement(s,'aki','title'));s.gold=200;
  s.cities[0].governorId='ren';rejected(s,()=>E.offerSettlement(s,'aki','office','willow-home'));s.cities[0].governorId=null;
  s.armies.push({...s.armies[0],id:'aki-army',leaderId:'aki'});rejected(s,()=>E.offerSettlement(s,'aki','office','willow-home'));
});
test('claimants petition then issue an ultimatum before marching in revolt',()=>{
  const s=household();E.chooseHeir(s,'aki');p(s,'ren').resentment=63;
  familyYear(s);let claim=E.claimantView(s,'ren');assert.equal(claim.stage,'petition');assert.equal(p(s,'ren').role,'Child');const support=claim.supporters;
  familyYear(s);claim=E.claimantView(s,'ren');assert.equal(claim.stage,'ultimatum');assert.ok(claim.supporters>support);assert.equal(p(s,'ren').role,'Child');
  familyYear(s);assert.equal(p(s,'ren').role,'Rebel');assert.equal(E.claimantView(s,'ren').stage,'revolt');assert.ok(s.enemies.some(e=>e.faction==='rebel-ren'));
  assert.equal(E.resolveClaim(s,'ren','pardon'),true);assert.equal(E.claimantView(s,'ren'),null);assert.ok(!s.enemies.some(e=>e.faction==='rebel-ren'));
});
test('meeting a named heirloom demand resolves peacefully and transfers its real bonus once',()=>{
  const s=household();E.chooseHeir(s,'aki');p(s,'ren').resentment=70;familyYear(s);const v=E.claimantView(s,'ren');assert.equal(v.demand.kind,'heirloom');
  const court=s.court;assert.equal(E.answerDemand(s,'ren'),true);assert.equal(s.heirlooms[0].holderId,'ren');assert.equal(s.court,court-1);assert.equal(p(s,'ren').resentment,30);assert.equal(p(s,'ren').claim.stage,'settled');rejected(s,()=>E.answerDemand(s,'ren'));
  familyYear(s);assert.notEqual(p(s,'ren').role,'Rebel');
});
test('estate and council demands have distinct costs and meaningful outcomes',()=>{
  const s=household();E.chooseHeir(s,'ren');p(s,'aki').age=18;p(s,'aki').resentment=70;p(s,'yui').age=18;p(s,'yui').resentment=70;familyYear(s);
  assert.equal(E.claimantView(s,'aki').demand.kind,'estate');let gold=s.gold;assert.equal(E.answerDemand(s,'aki'),true);assert.equal(s.gold,gold-30);assert.equal(p(s,'aki').role,'Governor');assert.equal(p(s,'aki').resentment,10);
  assert.equal(E.claimantView(s,'yui').demand.kind,'recognition');gold=s.gold;assert.equal(E.answerDemand(s,'yui'),true);assert.equal(s.gold,gold-12);assert.equal(p(s,'yui').resentment,30);assert.equal(p(s,'yui').recognisedUntil,s.year+2);
});
test('a claimant away on an expedition cannot negotiate or spend resources',()=>{
  const s=household();E.chooseHeir(s,'aki');p(s,'ren').resentment=70;familyYear(s);s.expedition={party:['ren']};rejected(s,()=>E.answerDemand(s,'ren'));rejected(s,()=>E.resolveClaim(s,'ren','pardon'));
});
test('old saves initialize optional politics fields and malformed imports are rejected',()=>{
  const s=household();delete s.succession;const loaded=E.migrate(copy(s));assert.deepEqual(loaded.succession,{agreements:[]});
  const a=household();E.chooseHeir(a,'ren');E.offerSettlement(a,'aki','title');const duplicate=copy(a);duplicate.succession.agreements.push(copy(duplicate.succession.agreements[0]));assert.throws(()=>E.migrate(duplicate),/succession|claimant/i);
  const bad=copy(a);bad.succession.agreements[0].personId='missing';assert.throws(()=>E.migrate(bad),/succession|claimant/i);
  const claim=household();p(claim,'ren').claim={kind:'recognition',targetId:null,stage:'petition',openedYear:1,dueYear:2,lastYear:1,supporters:Infinity};assert.throws(()=>E.migrate(claim),/succession|claimant/i);
});
