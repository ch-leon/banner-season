import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as G from '../dist/personal-goals.mjs';
const copy=s=>structuredClone(s);
const fresh=()=>E.fresh({difficulty:'gentle',fog:false});
const goal=(s,id)=>G.personalGoalsView(s,id).goal;

test('personal goal choice spends one court and cannot be replaced or farmed',()=>{
  const s=fresh(),before=s.court;
  assert.equal(G.choosePersonalGoal(s,'ren','study'),true);assert.equal(s.court,before-1);
  assert.equal(goal(s,'ren').status,'active');assert.equal(goal(s,'ren').progress,0);
  const snapshot=copy(s);assert.equal(G.choosePersonalGoal(s,'ren','explorer'),false);assert.deepEqual(s,snapshot);
  assert.equal(G.claimPersonalGoal(s,'ren'),false);assert.deepEqual(s,snapshot);
});

test('real training earns a study goal and celebration rewards exactly once across reload',()=>{
  const s=fresh(),p=E.person(s,'ren'),lead=p.attrs.leadership;
  assert.ok(G.choosePersonalGoal(s,p.id,'study'));
  assert.ok(E.recover(s,p.id,'training'));G.evaluatePersonalGoals(s);assert.equal(goal(s,p.id).progress,1);
  assert.ok(E.recover(s,p.id,'training'));G.evaluatePersonalGoals(s);assert.equal(goal(s,p.id).status,'ready');
  const readySnapshot=copy(s);assert.equal(G.choosePersonalGoal(s,p.id,'claim'),false);assert.deepEqual(s,readySnapshot,'Claim is not a selectable goal kind');
  assert.equal(G.choosePersonalGoal(s,p.id,'unknown'),false);assert.deepEqual(s,readySnapshot);
  const count=s.log.length;G.evaluatePersonalGoals(s);assert.equal(s.log.length,count,'Ready checkpoint logs only once');
  const restored=E.migrate(copy(s));assert.equal(goal(restored,p.id).status,'ready');
  const court=restored.court;assert.ok(G.claimPersonalGoal(restored,p.id));assert.equal(restored.court,court);
  assert.equal(E.person(restored,p.id).attrs.leadership,lead+1);assert.equal(goal(restored,p.id).status,'claimed');
  const claimed=copy(restored);assert.equal(G.claimPersonalGoal(restored,p.id),false);assert.deepEqual(restored,claimed);
  const reloaded=E.migrate(copy(restored));const after=copy(reloaded);assert.equal(G.claimPersonalGoal(reloaded,p.id),false);assert.deepEqual(reloaded,after);
  assert.ok(E.person(reloaded,p.id).deeds.some(d=>d.includes('Fulfilled Master a new lesson')));
});

test('governorship must be earned after choice and remains a memory after leaving office',()=>{
  const s=fresh(),home=E.ownedCities(s)[0];
  assert.ok(G.choosePersonalGoal(s,'ren','governor'));assert.ok(E.assignRole(s,'ren','Governor',home.id));
  G.evaluatePersonalGoals(s);assert.equal(goal(s,'ren').status,'ready');
  assert.ok(E.assignRole(s,'ren','Child'));G.evaluatePersonalGoals(s);assert.equal(goal(s,'ren').status,'ready');
  assert.ok(G.claimPersonalGoal(s,'ren'));
  const other=fresh();assert.ok(E.assignRole(other,'ren','Governor',E.ownedCities(other)[0].id));const before=copy(other);
  assert.equal(G.choosePersonalGoal(other,'ren','governor'),false);assert.deepEqual(other,before,'Existing appointments cannot earn retroactive goals');
});

test('bond goal follows the selected person and can be earned through household festivals',()=>{
  const s=fresh();assert.ok(G.choosePersonalGoal(s,'ren','bond'));const chosen=goal(s,'ren');
  assert.equal(chosen.bondId,'hana');assert.equal(chosen.baseline,25);
  assert.ok(E.recover(s,'hana','festival'));assert.ok(E.recover(s,'hana','festival'));G.evaluatePersonalGoals(s);assert.equal(goal(s,'ren').progress,16);
  assert.ok(E.endYear(s));if(s.event)assert.ok(s.event.choices.some(c=>E.resolveEvent(s,c.id)));
  assert.ok(E.recover(s,'hana','festival'));G.evaluatePersonalGoals(s);assert.equal(goal(s,'ren').status,'ready');
  assert.ok(G.claimPersonalGoal(s,'ren'));assert.equal(goal(s,'ren').claimedYear,s.year);
});

test('actual depth-two expedition return credits only participating explorers',()=>{
  const s=fresh(),ruin=s.pois.find(p=>p.type==='ruin');
  // Isolated location fixture; all expedition spending, risks and return use public actions.
  s.armies[0].x=ruin.x;s.armies[0].y=ruin.y;
  assert.ok(G.choosePersonalGoal(s,'ren','explorer'));assert.ok(G.choosePersonalGoal(s,'hana','explorer'));
  assert.ok(E.startExpedition(s,ruin.id,['ren']));assert.ok(E.expeditionChoice(s,'push'));assert.ok(E.expeditionChoice(s,'push'));
  assert.equal(goal(s,'ren').status,'active','The party must actually return');
  assert.ok(E.expeditionChoice(s,'return'));
  assert.equal(goal(s,'ren').status,'ready');assert.equal(goal(s,'hana').progress,0,'Nearby army leader is not an expedition participant');
  assert.equal(goal(s,'ren').expeditionPoiId,ruin.id);assert.ok(G.claimPersonalGoal(s,'ren'));
});

test('shallow returns and expeditions completed before choosing do not grant progress',()=>{
  const s=fresh(),ruin=s.pois.find(p=>p.type==='ruin');
  assert.equal(G.recordPersonalExpedition(s,{partyIds:['ren'],poiId:ruin.id,depth:2}),false);
  assert.ok(G.choosePersonalGoal(s,'ren','explorer'));const before=copy(s);
  assert.equal(G.recordPersonalExpedition(s,{partyIds:['ren'],poiId:ruin.id,depth:1}),false);assert.deepEqual(s,before);
  assert.equal(G.recordPersonalExpedition(s,{partyIds:['ren'],poiId:'missing',depth:2}),false);assert.deepEqual(s,before);
  assert.equal(goal(s,'ren').progress,0);
});

test('personal goal guards reject unavailable people and exhausted court without mutation',()=>{
  const changes=[s=>{s.court=0;},s=>{E.person(s,'ren').role='Rebel';},s=>{E.person(s,'ren').awayUntil=s.year+2;},s=>{s.expedition={party:['ren']};},s=>{s.campaign.ended=true;},s=>{E.person(s,'ren').role='Deceased';}];
  for(const change of changes){const s=fresh();change(s);const before=copy(s);assert.equal(G.choosePersonalGoal(s,'ren','study'),false);assert.deepEqual(s,before);}
  const s=fresh();for(const [id,kind]of [['missing','study'],['yui','explorer'],['hana','bond'],['hana','governor'],['ren','missing']]){const before=copy(s);assert.equal(G.choosePersonalGoal(s,id,kind),false);assert.deepEqual(s,before);}
});

test('goal views are pure and reward caps never lower an already advanced skill',()=>{
  const s=fresh();assert.ok(G.choosePersonalGoal(s,'ren','study'));
  const p=E.person(s,'ren');p.attrs.martial+=2;p.attrs.leadership=14; // Attribute-cap regression fixture.
  const before=copy(s);for(let i=0;i<3;i++)assert.equal(G.personalGoalsView(s,'ren').goal.status,'ready');assert.deepEqual(s,before);
  assert.ok(G.claimPersonalGoal(s,'ren'));assert.equal(p.attrs.leadership,14);const after=copy(s);G.personalGoalsView(s,'ren');assert.deepEqual(s,after);
});

test('personal goals retain progress and target person through succession',()=>{
  const s=fresh();assert.ok(G.choosePersonalGoal(s,'aki','bond'));assert.ok(E.chooseHeir(s,'ren'));assert.ok(E.succeed(s));
  const g=goal(s,'aki');assert.equal(g.bondId,'hana');assert.equal(s.ruler,'ren');
  assert.deepEqual(E.migrate(copy(s)).personalGoals,s.personalGoals);
});

test('old saves gain empty goals and malformed imported goal records are rejected',()=>{
  const old=fresh();delete old.personalGoals;const snapshot=copy(old);const migrated=E.migrate(old);assert.deepEqual(migrated.personalGoals,{version:1,goals:[]});assert.deepEqual(old,snapshot);
  const s=fresh();assert.ok(G.choosePersonalGoal(s,'ren','study'));
  const mutations=[g=>{g.personId='missing';},g=>{g.kind='invented';},g=>{g.progress=99;},g=>{g.claimedYear=1;},g=>{g.readyYear=1;},g=>{g.attribute='gold';},g=>{g.target=1;},g=>{g.chosenYear=10000;}];
  for(const mutate of mutations){const bad=copy(s);mutate(bad.personalGoals.goals[0]);assert.throws(()=>E.migrate(bad));}
  const duplicate=copy(s);duplicate.personalGoals.goals.push(copy(duplicate.personalGoals.goals[0]));assert.throws(()=>E.migrate(duplicate));
  for(const malformed of [null,[],{version:2,goals:[]},{version:1,goals:'bad'}]){const bad=copy(s);bad.personalGoals=malformed;assert.throws(()=>E.migrate(bad));}
});
