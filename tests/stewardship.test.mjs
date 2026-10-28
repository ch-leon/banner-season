import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy=s=>structuredClone(s);
function resolveYear(s){
  if(!s.event)return;
  for(const c of s.event.choices){if(E.resolveEvent(s,c.id))return;}
  throw new Error('No annual choice could resolve');
}
function developedRealm(){
  const s=E.fresh({ambition:'stewardship',difficulty:'gentle',lifespan:84,fog:false});
  // Ownership is isolated setup; construction, aging and succession use public actions.
  s.enemies=[];const first=s.cities.find(c=>c.owner==='you'),second=s.cities.find(c=>c.owner==='neutral');second.owner='you';
  assert.equal(E.buildProject(s,first.id,'granary'),true);assert.equal(E.buildProject(s,second.id,'granary'),true);
  for(let i=0;i<2;i++){assert.equal(E.endYear(s),true);resolveYear(s);}
  assert.deepEqual(E.objectiveProgress(s).current,2);
  return s;
}
function inheritedRealm(){
  const s=developedRealm();assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
  assert.equal(s.campaign.stewardship.status,'holding');assert.equal(E.objectiveProgress(s).current,3);return s;
}

test('stewardship is opt-in and older saves cannot infer a past inheritance',()=>{
  const ordinary=E.fresh();assert.equal(ordinary.settings.ambition,'legacy');assert.equal(ordinary.campaign.stewardship,undefined);
  const s=developedRealm();s.generation=3;delete s.campaign.stewardship;
  const loaded=E.migrate(copy(s));assert.equal(loaded.campaign.stewardship.status,'awaiting');assert.equal(E.objectiveProgress(loaded).current,2);E.checkObjective(loaded);assert.equal(loaded.campaign.won,false);
});

test('two built towns must pass through actual succession and a later annual review',()=>{
  const s=inheritedRealm(),record=copy(s.campaign.stewardship),year=s.year;
  assert.equal(record.previousRulerId,'hana');assert.equal(record.rulerId,'ren');assert.equal(record.generation,2);assert.equal(record.successionYear,year);assert.equal(record.townIds.length,2);
  E.checkObjective(s);assert.equal(s.campaign.won,false,'ordinary objective checks cannot substitute for annual review');
  assert.equal(E.endYear(s),true);assert.equal(s.year,year+1);assert.equal(s.campaign.stewardship.status,'complete');assert.equal(s.campaign.won,true);assert.equal(E.objectiveProgress(s).current,4);
});

test('forced succession during a yearly turn waits for the following review',()=>{
  const s=developedRealm();assert.equal(E.chooseHeir(s,'ren'),true);s.people.find(p=>p.id===s.ruler).age=s.settings.lifespan-1;
  assert.equal(E.endYear(s),true);assert.equal(s.ruler,'ren');assert.equal(s.campaign.stewardship.successionYear,s.year);assert.equal(s.campaign.won,false);
  resolveYear(s);assert.equal(E.endYear(s),true);assert.equal(s.campaign.won,true);
});

test('an actual enemy capture breaks the inherited holdings even if immediately retaken',()=>{
  const s=inheritedRealm(),record=s.campaign.stewardship;
  const city=s.cities.find(c=>record.townIds.includes(c.id)&&!s.armies.some(a=>E.distance(a,c)<=1));assert.ok(city);city.guard=0;
  s.enemies=[{id:'siege-fixture',faction:'bandits',name:'Claiming raiders',x:city.x,y:city.y,hp:80,ap:2,troops:{spear:34,bow:33,horse:33}}];
  E.npc(s);assert.equal(city.owner,'bandits');assert.equal(record.status,'lost');
  city.owner='you';s.enemies=[];E.checkObjective(s);assert.equal(record.status,'lost');assert.equal(E.endYear(s),true);assert.equal(s.campaign.won,false);
});

test('a different developed town cannot replace one named in the inheritance',()=>{
  const s=inheritedRealm(),record=s.campaign.stewardship,missing=s.cities.find(c=>c.id===record.townIds[0]);missing.owner='cedar';
  const replacement=s.cities.find(c=>!record.townIds.includes(c.id));replacement.owner='you';s.realm.towns[replacement.id].built=['market'];
  E.invalidateStewardship(s);assert.equal(record.status,'lost');assert.equal(E.endYear(s),true);assert.equal(s.campaign.won,false);
});

test('holding state survives save/reload and repeated views do not progress or award it',()=>{
  const s=inheritedRealm(),before=copy(s);for(let i=0;i<4;i++)E.objectiveProgress(s);assert.deepEqual(s,before);
  const loaded=E.migrate(copy(s));assert.deepEqual(loaded.campaign.stewardship,s.campaign.stewardship);assert.equal(loaded.gold,s.gold);assert.equal(E.endYear(loaded),true);assert.equal(loaded.campaign.won,true);
  const won=copy(loaded);E.checkObjective(loaded);E.objectiveProgress(loaded);assert.deepEqual(loaded,won);
});

test('malformed stewardship records are rejected without mutating imported input',()=>{
  const good=inheritedRealm();
  const cases=[s=>s.campaign.stewardship=null,s=>s.campaign.stewardship.townIds=['missing','missing'],s=>s.campaign.stewardship.successionYear=s.year+1,s=>s.campaign.stewardship.previousRulerId=s.ruler,s=>s.campaign.stewardship.generation=999,s=>s.campaign.stewardship.status='invented',s=>s.campaign.stewardship.rulerId='aki',s=>s.campaign.stewardship.status='complete'];
  for(const modify of cases){const s=copy(good);modify(s);const before=copy(s);assert.throws(()=>E.migrate(s),/stewardship/i);assert.deepEqual(s,before);}
});

test('existing conquest and prosperity still win through their original conditions',()=>{
  for(const ambition of ['unify','prosper']){
    const s=E.fresh({ambition});for(const c of s.cities)c.owner='you';s.gold=300;E.checkObjective(s);assert.equal(s.campaign.won,true);assert.equal(s.campaign.stewardship,undefined);
  }
});
