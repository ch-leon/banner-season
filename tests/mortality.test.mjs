import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const copy = s => structuredClone(s);
const person = (s,id) => E.person(s,id);
function peaceful(options={}) {
  const s=E.fresh({fog:false,...options});s.enemies=[];
  for(const r of s.rivals)r.truceUntil=1000;
  return s;
}
function fight({heir=false,hp=1,mortality='ruthless'}={}) {
  const s=peaceful({mortality}),a=s.armies[0];
  if(heir)assert.equal(E.chooseHeir(s,'ren'),true);
  a.x=2;a.y=8;a.hp=hp;a.retreatAt=0;
  for(const t of s.map)if((t.x===2||t.x===3)&&t.y===8)t.terrain='plain';
  s.enemies=[{id:'fatal-raiders',faction:'bandits',name:'Fatal raiders',x:3,y:8,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];
  return s;
}
function validCommands(s) {
  for(const a of s.armies)assert.ok(!['Deceased','Rebel','Exiled'].includes(person(s,a.leaderId).role));
  for(const c of s.cities)if(c.governorId)assert.notEqual(person(s,c.governorId).role,'Deceased');
  assert.doesNotThrow(()=>E.migrate(copy(s)));
}

test('new campaigns are ruthless, older saves retain their actual mortality rules',()=>{
  const s=E.fresh();assert.equal(s.settings.mortality,'ruthless');
  assert.equal(E.migrate(copy(s)).settings.mortality,'ruthless');
  delete s.settings.mortality;const before=copy(s),old=E.migrate(s);
  assert.equal(old.settings.mortality,'legacy');assert.deepEqual(s,before);
  assert.equal(old.gold,s.gold);assert.deepEqual(old.people,s.people);
});

test('death forecasts and successor views are pure, including repeated reads',()=>{
  const s=fight({hp:30});person(s,s.ruler).injury=3;
  const before=copy(s);
  for(let i=0;i<30;i++) {
    assert.equal(E.preview(s,3,8).deathRisk,45);
    assert.equal(E.woundDeathRisk(s,person(s,s.ruler)),30);
    assert.equal(E.successionReadiness(s).ready,false);
  }
  assert.deepEqual(s,before);
});

test('fatal defeat ends a ruler without a named heir, even with eligible adults alive',()=>{
  const s=fight(),year=s.year;assert.equal(E.preview(s,3,8).deathRisk,100);
  assert.equal(E.act(s,3,8),true);
  assert.equal(person(s,'hana').role,'Deceased');assert.equal(person(s,'hana').deathCause,'battle');
  assert.equal(s.campaign.ended,true);assert.equal(s.campaign.defeated,true);assert.equal(s.year,year);
  assert.equal(s.ruler,'hana');assert.equal(s.generation,1);assert.equal(E.continueCampaign(s),false);
  const before=copy(s);assert.equal(E.endYear(s),false);assert.equal(E.resolveDeath(s,'hana','battle'),false);assert.deepEqual(s,before);
  validCommands(s);
});

test('a named adult inherits immediately on combat death, including cards and heirlooms',()=>{
  const s=fight({heir:true});E.sealLoadout(s,['household-ledger']);const year=s.year,gold=s.gold;
  assert.equal(E.act(s,3,8),true);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);
  assert.equal(s.year,year);assert.equal(s.gold,gold);assert.equal(s.campaign.ended,false);
  assert.equal(person(s,'hana').deathCause,'battle');assert.equal(s.heir,null);
  assert.equal(s.heirlooms[0].holderId,'ren');assert.equal(E.loadoutInfo(s).sealed,false);
  assert.equal(E.familyActionInfo(s,'chooseHeir','hana').allowed,false);
  validCommands(s);const loaded=E.migrate(copy(s));
  assert.deepEqual(loaded.people,s.people);assert.deepEqual(loaded.armies,s.armies);assert.deepEqual(loaded.legacy,s.legacy);assert.equal(loaded.ruler,s.ruler);
});

test('enemy attacks use the same fatality and succession rules',()=>{
  const s=fight({heir:true});E.npc(s);
  assert.equal(s.ruler,'ren');assert.equal(person(s,'hana').role,'Deceased');validCommands(s);
});

test('death during remaining enemy actions ends the year before aging or income',()=>{
  const s=fight(),before={year:s.year,gold:s.gold,age:person(s,'hana').age};
  assert.equal(E.endYear(s),true);assert.equal(s.campaign.defeated,true);
  assert.equal(s.year,before.year);assert.equal(s.gold,before.gold);assert.equal(person(s,'hana').age,before.age);
});

test('critical wounds have seeded outcomes and reload does not reroll them',()=>{
  const s=fight({heir:true,hp:30});s.rng=1;
  assert.equal(E.preview(s,3,8).deathRisk,45);
  const loaded=E.migrate(copy(s));E.act(s,3,8);E.act(loaded,3,8);
  assert.equal(person(s,'hana').role,'Deceased');assert.deepEqual(loaded,s);
  const survivor=fight({hp:30});survivor.rng=10000;E.act(survivor,3,8);
  assert.notEqual(person(survivor,'hana').role,'Deceased');assert.equal(person(survivor,'hana').injury,2);
});

test('missing, minor, deceased, rebellious, exiled and absent heirs cannot avert death',()=>{
  const changes=[s=>{s.heir=null},s=>{person(s,'ren').age=17},s=>{person(s,'ren').role='Deceased'},s=>{person(s,'ren').role='Rebel'},s=>{person(s,'ren').role='Exiled'},s=>{person(s,'ren').awayUntil=s.year+1}];
  for(const change of changes){const s=fight({heir:true});change(s);assert.equal(E.successionReadiness(s).ready,false);E.act(s,3,8);assert.equal(s.campaign.defeated,true);}
});

test('adult extended household members can inherit, but retired rulers cannot return',()=>{
  const s=peaceful();assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
  person(s,'aki').age=18;assert.equal(E.chooseHeir(s,'aki'),true);
  assert.equal(E.successionReadiness(s).ready,true);assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(s.ruler,'aki');
  const before=copy(s);assert.equal(E.chooseHeir(s,'hana'),false);assert.deepEqual(s,before);
});

test('the ruler and minors outside the direct line cannot be named successor',()=>{
  const s=peaceful(),before=copy(s);assert.equal(E.chooseHeir(s,'hana'),false);assert.deepEqual(s,before);
  person(s,'aki').parent=null;const young=copy(s);assert.equal(E.chooseHeir(s,'aki'),false);assert.deepEqual(s,young);
});

test('a killed commander is replaced without stale leadership and a killed heir is cleared',()=>{
  const s=peaceful();assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  s.event={id:'mentor',target:'ren',title:'An unfinished lesson',text:'A lesson',choices:[]};
  assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(s.heir,null);assert.equal(s.campaign.ended,false);
  assert.equal(s.event,null,'A dead relative must not leave an actionable personal event');
  assert.equal(E.successionReadiness(s).ready,false);validCommands(s);
});

test('fatal wounds resolve before passive healing and active rest prevents that wound risk',()=>{
  const s=peaceful();person(s,'hana').injury=2;s.rng=1;const rested=copy(s);
  assert.equal(E.woundDeathRisk(s,person(s,'hana')),20);
  assert.equal(E.recover(rested,'hana','rest'),true);assert.equal(E.woundDeathRisk(rested,person(rested,'hana')),0);
  E.endYear(s);E.endYear(rested);
  assert.equal(s.campaign.defeated,true);assert.equal(person(s,'hana').deathCause,'wounds');
  assert.equal(rested.campaign.ended,false);assert.equal(person(rested,'hana').role,'Ruler');
});

test('healthy peaceful years do not roll arbitrary early deaths',()=>{
  const s=peaceful(),before=s.rng;assert.equal(E.woundDeathRisk(s,person(s,'hana')),0);
  E.endYear(s);assert.equal(s.rng,before);assert.equal(s.campaign.ended,false);
});

test('a deceased governor releases their office and successor death persists through reload',()=>{
  const s=peaceful();E.chooseHeir(s,'ren');E.assignRole(s,'ren','Governor','willow-home');
  E.resolveDeath(s,'ren','wounds');assert.equal(s.cities[0].governorId,null);assert.equal(s.heir,null);validCommands(s);
  assert.equal(E.migrate(copy(s)).people.find(p=>p.id==='ren').deathCause,'wounds');
});

test('deep ruin deaths abandon loot, clear the expedition and allow a surviving heir to inherit',()=>{
  const s=peaceful();E.chooseHeir(s,'ren');const ruin=s.pois.find(p=>p.type==='ruin'),a=s.armies[0];a.x=ruin.x;a.y=ruin.y;
  E.startExpedition(s,ruin.id,['hana','ren'],a.id);s.expedition.depth=2;s.expedition.loot=50;
  const before=copy(s),forecast=E.expeditionForecast(s);assert.ok(forecast.deathRisk>0);assert.deepEqual(s,before);
  let fatal=null;
  for(let seed=1;seed<1000;seed++) {const attempt=copy(s);attempt.rng=seed;E.expeditionChoice(attempt,'push');if(person(attempt,'hana').role==='Deceased'){fatal=attempt;break;}}
  assert.ok(fatal,'A fatal branch must be reachable');assert.equal(fatal.expedition,null);assert.equal(fatal.ruler,'ren');assert.equal(fatal.gold,s.gold);
  assert.equal(person(fatal,'hana').deathCause,'expedition');validCommands(fatal);
});

test('a defeat after an earlier victory cannot use continue to resurrect the dynasty',()=>{
  const s=fight();s.campaign.won=true;s.campaign.continued=true;E.act(s,3,8);
  assert.equal(E.continueCampaign(s),false);assert.equal(E.migrate(copy(s)).campaign.defeated,true);
});

test('legacy battles preserve survival and malformed mortality data is rejected',()=>{
  const s=fight({mortality:'legacy'});assert.equal(E.preview(s,3,8).deathRisk,0);E.act(s,3,8);assert.equal(person(s,'hana').role,'Ruler');
  const changes=[s=>{s.settings.mortality='chill'},s=>{s.settings.mortality=null},s=>{s.campaign.defeated='yes'},s=>{s.campaign.defeated=true},s=>{person(s,'hana').deathCause='battle'},s=>{person(s,'hana').role='Deceased'}];
  for(const change of changes){const invalid=E.fresh();change(invalid);assert.throws(()=>E.migrate(invalid));}
});
