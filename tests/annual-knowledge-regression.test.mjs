import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy=structuredClone;
function prosperity(){
  const s=E.fresh({ambition:'prosper',fog:false,seed:614923});
  s.enemies=[];s.gold=226;
  for(const c of s.cities.slice(0,3))c.owner='you';
  s.realm.condition='fair';s.realm.forecast='fair';
  E.startKnowledge(s);return s;
}
function annual(s){
  // This fixture isolates annual accounting from optional household choices.
  E.observe(s,()=>{s.event=null;s.realm.forecast='fair';},{remote:false});
  assert.equal(E.endYear(s),true);
}

test('annual remote income records an achievement without revealing or ending it before reports',()=>{
  const s=prosperity();annual(s);
  const known=E.knowledgeView(s);
  assert.equal(s.gold,250);assert.equal(known.gold,234);
  assert.equal(E.objectiveProgress(known).current,384);
  assert.equal(s.campaign.won,false);assert.equal(s.campaign.ended,false);
  assert.equal(known.campaign.won,false);assert.equal(known.knowledge.achievement,undefined);
  assert.equal(s.knowledge.achievement.eventYear,2);
  assert.ok(!E.campaignSummary(known).includes('fulfilled'));
  assert.ok(!known.log.some(e=>e.text.includes('fulfilled its ambition')));
  const loaded=E.migrate(copy(s));
  assert.deepEqual(loaded.knowledge.achievement,s.knowledge.achievement);
  assert.equal(E.knowledgeView(loaded).gold,234);
  assert.equal(loaded.campaign.ended,false);
});

test('received income confirms the saved achievement once and preserves the original event year',()=>{
  let s=prosperity();annual(s);s=E.migrate(copy(s));annual(s);
  assert.equal(s.campaign.won,true);assert.equal(s.campaign.ended,true);
  assert.equal(s.campaign.achievement.eventYear,2);assert.equal(s.campaign.achievement.confirmedYear,3);
  assert.equal(E.knowledgeView(s).campaign.won,true);assert.equal(s.knowledge.achievement,undefined);
  assert.equal(E.objectiveProgress(E.knowledgeView(s)).current,400);
  assert.match(E.objectiveProgress(E.knowledgeView(s)).detail,/Achieved in Year 2; confirmed.*Year 3/);
  const count=s.log.filter(e=>e.text.includes('fulfilled its ambition')).length;
  s=E.migrate(copy(s));E.deliverReports(s);E.checkObjective(s);
  assert.equal(s.log.filter(e=>e.text.includes('fulfilled its ambition')).length,count);
  assert.equal(count,1);
});

test('later local spending cannot erase an already earned but unreported achievement',()=>{
  let s=prosperity();annual(s);
  E.observe(s,()=>{s.gold-=80;},{remote:false});E.checkObjective(s);
  assert.equal(s.campaign.won,false);assert.equal(s.gold,170);
  s=E.migrate(copy(s));annual(s);
  assert.ok(s.gold<250);assert.ok(E.knowledgeView(s).gold<250);
  assert.equal(s.campaign.won,true);assert.equal(s.campaign.achievement.eventYear,2);
  assert.equal(E.objectiveProgress(E.knowledgeView(s)).current,400);
});

test('local objective completion remains immediate and cannot use merely stale known riches',()=>{
  const s=prosperity();
  E.observe(s,()=>{s.gold=250;E.checkObjective(s);},{remote:false});
  assert.equal(s.campaign.won,true);assert.equal(E.knowledgeView(s).campaign.won,true);
  const stale=prosperity();stale.knowledge.state.gold=300;E.checkObjective(stale);
  assert.equal(stale.campaign.won,false);assert.equal(stale.knowledge.achievement,undefined);
});

test('a pending achievement cannot resurrect a dynasty defeated before its reports arrive',()=>{
  const s=prosperity();annual(s);
  E.observe(s,()=>E.resolveDeath(s,'hana','battle'),{remote:false});
  assert.equal(s.campaign.defeated,true);s.year++;
  E.deliverReports(s);E.checkObjective(s);
  assert.equal(s.campaign.won,false);assert.equal(s.campaign.ended,true);
  assert.equal(E.continueCampaign(s),false);assert.doesNotThrow(()=>E.migrate(copy(s)));
});

test('malformed pending and confirmed achievement records are rejected without mutating saves',()=>{
  const s=prosperity();annual(s);
  for(const change of [a=>a.eventYear=0,a=>a.throughSeq=Number.MAX_SAFE_INTEGER,a=>a.kind='unify',a=>a.target=1,a=>a.hasReports='yes']){
    const bad=copy(s);change(bad.knowledge.achievement);const before=copy(bad);
    assert.throws(()=>E.migrate(bad),/achievement/);assert.deepEqual(bad,before);
  }
  const bad=copy(s);bad.campaign.achievement={...bad.knowledge.achievement,confirmedYear:3};
  assert.throws(()=>E.migrate(bad),/achievement/);
});

test('annual refresh cannot generate courier intelligence about an unobserved rival',()=>{
  let s=E.fresh({fog:false,difficulty:'gentle',seed:614923});
  s.enemies=s.enemies.filter(e=>e.faction==='cedar');
  const enemy=s.enemies[0];enemy.x=9;enemy.y=0;enemy.hp=50;enemy.ap=0;
  E.startKnowledge(s);const known=copy(E.knowledgeView(s).enemies);
  annual(s);assert.equal(enemy.hp,55);assert.equal(enemy.ap,s.settings.actions);
  assert.equal(s.knowledge.reports.some(r=>r.patches.some(p=>p.path[0]==='enemies')),false);
  assert.deepEqual(E.knowledgeView(s).enemies,known);
  s=E.migrate(copy(s));s.enemies[0].ap=0;annual(s);
  assert.equal(s.knowledge.reports.some(r=>r.patches.some(p=>p.path[0]==='enemies')),false);
  assert.deepEqual(E.knowledgeView(s).enemies,known);
});

test('a real remote town observer can report annual rival recovery with normal delivery delay',()=>{
  const s=E.fresh({fog:false,difficulty:'gentle',seed:614923});
  s.cities.find(c=>c.id==='mossfield').owner='you';
  s.enemies=s.enemies.filter(e=>e.faction==='cedar');
  const enemy=s.enemies[0];enemy.x=4;enemy.y=3;enemy.hp=50;enemy.ap=0;
  E.startKnowledge(s);annual(s);
  const reports=s.knowledge.reports.filter(r=>r.patches.some(p=>p.path[0]==='enemies'));
  assert.equal(reports.length,1);assert.equal(reports[0].source,'Mossfield');
  assert.equal(reports[0].arrivalYear,s.year+1);assert.equal(reports[0].received,false);
  assert.equal(E.knowledgeView(s).enemies[0].hp,50);
  s.year++;E.deliverReports(s);assert.equal(E.knowledgeView(s).enemies[0].hp,55);
});
