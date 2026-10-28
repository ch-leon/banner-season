// Independent Living Realm acceptance. Run: node tests/realm.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const clone=v=>JSON.parse(JSON.stringify(v));
const ruler=s=>s.people.find(p=>p.id===s.ruler);
const home=s=>s.cities.find(c=>c.owner==='you');
const army=s=>s.armies.find(a=>a.id===s.selectedArmy)||s.armies[0];
const person=(s,id)=>s.people.find(p=>p.id===id);
const town=s=>s.realm.towns[home(s).id];
const resources=s=>({gold:s.gold,court:s.court,year:s.year,ap:s.armies.map(a=>a.ap),ages:s.people.map(p=>[p.id,p.age])});
function fresh(){const s=E.fresh({fog:false,difficulty:'gentle'});s.enemies=[];for(const r of s.rivals)r.truceUntil=1000;return s;}
function settle(s){if(s.event){const choices=[...s.event.choices];assert.ok(choices.some(c=>E.resolveEvent(s,c.id)),'No affordable household event');}}
function next(s){settle(s);if(s.campaign.ended&&s.campaign.won)E.continueCampaign(s);assert.equal(E.endYear(s),true,s.last);}
function complete(s,id){s.gold=500;s.court=10;assert.equal(E.buildProject(s,home(s).id,id),true);next(s);next(s);assert.ok(town(s).built.includes(id));}
function withBuildings(s,ids){town(s).built=[...ids];town(s).project=null;return s;}
function storyChoice(s){const view=E.storyView(s);assert.ok(view?.ready,'Expected a ready story');return view.choices.find(c=>c.allowed&&(!c.cost||c.cost===0))||view.choices.find(c=>c.allowed);}

test('realm and story facade exports match the playable contract',()=>{
  for(const name of ['ensureRealm','normalizeRealm','buildProject','projectInfo','enactEdict','edictInfo','realmOutlook','realmTownEffects','applyRealmYear','ensureStories','normalizeStories','yearStories','storyView','resolveStory'])assert.equal(typeof E[name],'function',`${name} missing`);
  assert.deepEqual(new Set(E.BUILDINGS.map(b=>b.id)),new Set(['market','granary','infirmary','watchpost']));
  assert.deepEqual(new Set(E.EDICTS.map(e=>e.id)),new Set(['prosperity','defence','care']));
  assert.deepEqual(new Set(E.CONDITIONS.map(c=>c.id)),new Set(['fair','harvest','drought','winter']));
  for(const b of E.BUILDINGS){assert.equal(b.years,2);assert.ok(b.cost>=20&&b.cost<=35);assert.ok(b.description.length>10);}
});

test('project guards reject invalid, unaffordable and non-owned construction without mutation',()=>{
  const s=fresh();const own=home(s),foreign=s.cities.find(c=>c.owner!=='you');
  for(const[city,id]of [['missing','market'],[own.id,'unknown'],[foreign.id,'market']]){const before=clone(s);assert.equal(E.buildProject(s,city,id),false);assert.deepEqual(s,before);}
  s.gold=0;let before=clone(s);assert.equal(E.buildProject(s,own.id,'market'),false);assert.deepEqual(s,before);
  s.gold=500;s.court=0;before=clone(s);assert.equal(E.buildProject(s,own.id,'market'),false);assert.deepEqual(s,before);
});

test('construction pays its real cost and takes exactly two year transitions',()=>{
  const s=fresh(),city=home(s),info=E.projectInfo(s,city.id,'market'),before=resources(s),b=E.BUILDINGS.find(b=>b.id==='market');
  assert.equal(info.allowed,true);assert.equal(E.buildProject(s,city.id,'market'),true);assert.equal(s.gold,before.gold-b.cost);assert.equal(s.court,before.court-1);assert.equal(s.year,before.year);assert.deepEqual(s.people.map(p=>[p.id,p.age]),before.ages);
  assert.equal(town(s).project.remaining,2);assert.ok(!town(s).built.includes('market'));
  next(s);assert.equal(town(s).project.remaining,1);assert.ok(!town(s).built.includes('market'));
  next(s);assert.equal(town(s).project,null);assert.ok(town(s).built.includes('market'));
  const completed=clone(s);E.applyRealmYear(s);assert.deepEqual(s,completed,'Repeat annual hook changed completed construction');
});

test('each town permits one active project and at most two total slots, with no duplicates',()=>{
  const s=fresh();s.gold=500;s.court=10;const id=home(s).id;
  E.buildProject(s,id,'market');let before=clone(s);assert.equal(E.buildProject(s,id,'granary'),false);assert.deepEqual(s,before);assert.equal(E.buildProject(s,id,'market'),false);
  next(s);next(s);s.court=10;before=clone(s);assert.equal(E.buildProject(s,id,'market'),false);assert.deepEqual(s,before);
  assert.equal(E.buildProject(s,id,'granary'),true);next(s);next(s);s.court=10;before=clone(s);assert.equal(E.buildProject(s,id,'infirmary'),false);assert.deepEqual(s,before);
});

test('occupied projects pause, resume after recapture and survive succession',()=>{
  const s=fresh(),city=home(s);E.buildProject(s,city.id,'market');city.owner='cedar';next(s);assert.equal(s.realm.towns[city.id].project.remaining,2);
  city.owner='you';s.court=3;assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);assert.equal(s.realm.towns[city.id].project.remaining,2);assert.equal(s.generation,2);
  next(s);assert.equal(town(s).project.remaining,1);next(s);assert.ok(town(s).built.includes('market'));
});

test('forecasts are pure, deterministic and exactly match the following year',()=>{
  const s=fresh();assert.equal(E.realmOutlook(s).current.id,'fair');
  for(let i=0;i<8;i++){
    const before=clone(s),outlook=E.realmOutlook(s);for(let r=0;r<5;r++)assert.deepEqual(E.realmOutlook(s),outlook);assert.deepEqual(s,before,'Reading forecast consumed RNG or changed state');
    const imported=E.migrate(clone(s));assert.equal(E.realmOutlook(imported).next.id,outlook.next.id);
    const ap=s.settings.actions;next(s);assert.equal(E.realmOutlook(s).current.id,outlook.next.id);assert.ok(s.armies.every(a=>a.ap===ap),'Annual condition changed AP allowance');
  }
});

test('one council edict costs one court, is locked this year and affects the next year only',()=>{
  const s=fresh(),before=resources(s);assert.equal(E.enactEdict(s,'prosperity'),true);assert.equal(s.court,before.court-1);assert.equal(s.gold,before.gold);assert.equal(s.year,before.year);
  const locked=clone(s);assert.equal(E.enactEdict(s,'care'),false);assert.equal(E.enactEdict(s,'prosperity'),false);assert.deepEqual(s,locked);
  next(s);assert.equal(E.enactEdict(s,'care'),true,'Next year should permit a fresh edict');
  const bad=clone(s);assert.equal(E.enactEdict(s,'unknown'),false);assert.deepEqual(s,bad);
});

test('prosperity adds three gold per friendly town exactly once at the next transition',()=>{
  const bare=fresh(),buffed=clone(bare);E.enactEdict(buffed,'prosperity');assert.equal(buffed.gold,bare.gold);next(bare);next(buffed);
  assert.equal(buffed.gold-bare.gold,3*bare.cities.filter(c=>c.owner==='you').length);
  const before=clone(buffed);E.applyRealmYear(buffed);E.applyRealmYear(buffed);assert.deepEqual(buffed,before);
  next(bare);next(buffed);assert.equal(buffed.gold-bare.gold,3,'Expired prosperity kept awarding gold');
});

test('care and defence have concrete one-year healing, stress and garrison effects',()=>{
  for(const id of ['care','defence']){
    const bare=fresh();army(bare).hp=40;for(const p of bare.people)p.stress=40;home(bare).guard=0;const buffed=clone(bare);E.enactEdict(buffed,id);next(bare);next(buffed);
    if(id==='care'){assert.equal(army(buffed).hp-army(bare).hp,5);assert.equal(person(bare,'ren').stress-person(buffed,'ren').stress,8);}
    else assert.equal(home(buffed).guard-home(bare).guard,8);
    const difference=id==='care'?army(buffed).hp-army(bare).hp:home(buffed).guard-home(bare).guard;
    next(bare);next(buffed);assert.equal(id==='care'?army(buffed).hp-army(bare).hp:home(buffed).guard-home(bare).guard,difference,'Expired edict applied again');
  }
});

test('market income is real, and buildings stop benefiting an occupied town',()=>{
  const bare=fresh(),market=withBuildings(clone(bare),['market']);next(bare);next(market);assert.equal(market.gold-bare.gold,4);
  const c=home(market);c.owner='cedar';const effects=E.realmTownEffects(market,c.id);for(const value of Object.values(effects))assert.ok(value===0||value===false,'Occupied town still benefits player');
});

test('granaries provide modest income and shield only their town from harsh conditions',()=>{
  for(const condition of ['fair','drought','winter']){
    const bare=fresh();bare.realm.forecast=condition;const protectedTown=withBuildings(clone(bare),['granary']);next(bare);next(protectedTown);
    const expected=condition==='drought'?5:condition==='winter'?4:2;
    assert.equal(protectedTown.gold-bare.gold,expected,`${condition} granary effect`);
    assert.equal(E.realmOutlook(bare).current.id,condition);
  }
});

test('watchposts improve garrison recovery and make defensive combat previews honest',()=>{
  const bare=fresh();home(bare).guard=0;const guarded=withBuildings(clone(bare),['watchpost']);next(bare);next(guarded);assert.equal(home(guarded).guard-home(bare).guard,4);
  for(const s of [bare,guarded]){
    const c=home(s),a=army(s);a.x=c.x;a.y=c.y;a.hp=100;a.ap=8;a.retreatAt=0;
    const target={x:c.x+1,y:c.y};const t=s.map.find(t=>t.x===target.x&&t.y===target.y);t.terrain='plain';t.road=false;
    s.enemies=[{id:'qa-siege',faction:'bandits',name:'QA siege',...target,hp:100,ap:8,troops:{spear:34,bow:33,horse:33}}];
  }
  const target=bare.enemies[0],plain=E.preview(bare,target.x,target.y),preview=E.preview(guarded,target.x,target.y);assert.equal(plain.received-preview.received,4);
  assert.equal(E.act(guarded,target.x,target.y),true);assert.equal(100-army(guarded).hp,preview.received);assert.equal(100-guarded.enemies[0].hp,preview.dealt);
});

test('watchposts reduce actual siege damage to sixteen without protecting the occupying enemy army',()=>{
  const bare=fresh(),fortified=withBuildings(clone(bare),['watchpost']);
  for(const s of [bare,fortified]){
    const c=home(s),a=army(s);a.x=9;a.y=5;c.guard=40;
    s.enemies=[{id:'qa-invader',faction:'bandits',name:'QA invader',x:c.x,y:c.y,hp:100,ap:8,troops:{spear:34,bow:33,horse:33}}];
    E.npc(s);
  }
  assert.equal(home(bare).guard,20);assert.equal(home(fortified).guard,24,'Watchpost should reduce a 20-point siege hit to 16');
  for(const s of [bare,fortified]){const c=home(s),a=army(s);a.x=c.x+1;a.y=c.y;a.hp=100;a.ap=8;}
  const c=home(bare),plain=E.preview(bare,c.x,c.y),defended=E.preview(fortified,c.x,c.y);
  assert.equal(defended.dealt,plain.dealt,'Enemy occupying a friendly watchpost received its combat protection');assert.equal(defended.received,plain.received);
});

test('defence has a real benefit even when a friendly garrison begins at its normal cap',()=>{
  const bare=fresh();home(bare).guard=40;const defended=clone(bare);E.enactEdict(defended,'defence');next(bare);next(defended);assert.equal(home(defended).guard-home(bare).guard,8);
});

test('infirmaries heal nearby armies once, never stack or heal distant armies',()=>{
  const bare=fresh();army(bare).hp=20;const treated=withBuildings(clone(bare),['infirmary']);next(bare);next(treated);assert.equal(army(treated).hp-army(bare).hp,6);
  const far=fresh();army(far).hp=20;army(far).x=9;army(far).y=5;const farBuilt=withBuildings(clone(far),['infirmary']);next(far);next(farBuilt);assert.equal(army(farBuilt).hp,army(far).hp);
  const overlap=fresh();army(overlap).hp=20;const second=overlap.cities.find(c=>c.owner==='neutral');second.x=2;second.y=9;second.owner='you';withBuildings(overlap,['infirmary']);overlap.realm.towns[second.id].built=['infirmary'];const single=clone(overlap);single.realm.towns[second.id].built=[];next(single);next(overlap);assert.equal(army(overlap).hp,army(single).hp,'Two nearby infirmaries stacked');
});

test('old saves initialize expansions without payouts and preserve sealed cards and history',()=>{
  const s=fresh();E.sealLoadout(s,['household-ledger']);const old=clone(s);delete old.realm;delete old.stories;const before=resources(old),cards=clone(old.legacy),log=clone(old.log),rng=old.rng;
  const migrated=E.migrate(old);assert.deepEqual(resources(migrated),before);assert.deepEqual(migrated.legacy,cards);assert.deepEqual(migrated.log,log);assert.equal(migrated.rng,rng);assert.ok(migrated.realm&&migrated.stories);
  const stable=clone(migrated);E.applyRealmYear(migrated);E.yearStories(migrated);assert.deepEqual(migrated,stable,'Migration caused a catch-up reward');
});

test('income ambitions count actual town projects, weather and edicts but exclude separate card gold',()=>{
  const s=fresh();E.ensureLegacy(s,{...E.freshCardProfile(),unlocked:E.CARD_CATALOG.map(c=>c.id)});E.sealLoadout(s,['prosperous-estate','household-ledger']);withBuildings(s,['market']);s.realm.forecast='harvest';E.enactEdict(s,'prosperity');
  const before=s.gold;next(s);
  assert.equal(E.cardAmbitionProgress(s).current,18,'Expected 8 base +4 market +3 harvest +3 edict town income');
  assert.equal(s.gold-before,22,'The separate ledger bonus should still grant 4 additional gold');
});

test('story reads are pure and a pending story never becomes a new end-year blocker',()=>{
  const s=fresh();assert.equal(E.storyView(s),null);next(s);const view=E.storyView(s);assert.ok(view?.ready);assert.equal(view.stages,2);const before=clone(s);
  for(let i=0;i<5;i++)assert.deepEqual(E.storyView(s),view);assert.deepEqual(s,before);
  next(s);assert.ok(E.storyView(s)?.ready);assert.equal(s.year,3);
});

test('stories have an affordable choice, reject invalid repeats and follow up two years later',()=>{
  const s=fresh();next(s);s.gold=0;const view=E.storyView(s);assert.ok(view.choices.some(c=>c.allowed),'No free story choice exists');const before=clone(s);
  assert.equal(E.resolveStory(s,'unknown-choice'),false);assert.deepEqual(s,before);
  const paid=view.choices.find(c=>c.cost>0);if(paid){assert.equal(E.resolveStory(s,paid.id),false);assert.deepEqual(s,before);}
  const choice=storyChoice(s),prior=resources(s);assert.equal(E.resolveStory(s,choice.id),true);assert.equal(s.year,prior.year);assert.equal(s.court,prior.court);assert.deepEqual(s.armies.map(a=>a.ap),prior.ap);assert.deepEqual(s.people.map(p=>[p.id,p.age]),prior.ages);
  const after=clone(s);assert.equal(E.resolveStory(s,choice.id),false);assert.deepEqual(s,after);
  let follow=E.storyView(s);assert.equal(follow.ready,false);assert.equal(follow.due,s.year+2);next(s);assert.equal(E.storyView(s).ready,false);next(s);assert.equal(E.storyView(s).ready,true);
  const finalChoice=storyChoice(s);assert.equal(E.resolveStory(s,finalChoice.id),true);assert.equal(s.stories.completed.length,1);const completed=clone(s);assert.equal(E.resolveStory(s,finalChoice.id),false);assert.deepEqual(s,completed);E.yearStories(s);assert.deepEqual(s,completed,'Annual repeat duplicated a story reward');
});

test('story branches change follow-up content and inherit safely across succession',()=>{
  const origin=fresh();origin.gold=500;next(origin);const choices=E.storyView(origin).choices.filter(c=>c.allowed);assert.ok(choices.length>=2);const branches=[];
  for(const choice of choices.slice(0,2)){
    const s=clone(origin);assert.equal(E.resolveStory(s,choice.id),true);s.court=3;E.chooseHeir(s,'ren');E.succeed(s);const afterSuccession=E.migrate(clone(s));next(afterSuccession);next(afterSuccession);const v=E.storyView(afterSuccession);assert.ok(v.ready);assert.equal(afterSuccession.generation,2);branches.push(v.text);
  }
  assert.notEqual(branches[0],branches[1],'Different branches returned identical follow-up text');
});

function completeAllStories(){
  const s=fresh();
  for(let i=0;i<18&&s.stories.completed.length<3;i++){
    const view=E.storyView(s);if(view?.ready){const c=storyChoice(s);assert.equal(E.resolveStory(s,c.id),true);}
    if(s.stories.completed.length<3)next(s);
  }
  assert.equal(s.stories.completed.length,3);return s;
}

test('all three authored arcs finish through legal yearly play and never restart or repay',()=>{
  const s=completeAllStories();assert.deepEqual(s.stories.completed.map(c=>c.id),['rebuilding','scholars','border']);
  const records=clone(s.stories.completed);for(let i=0;i<4;i++)next(s);assert.equal(E.storyView(s),null);assert.deepEqual(s.stories.completed,records);
  const restored=E.migrate(clone(s));assert.deepEqual(restored.stories.completed,records);const before=clone(restored);E.yearStories(restored);assert.deepEqual(restored,before);
});

function reachArc(id){
  const s=fresh();s.gold=500;
  for(let i=0;i<20;i++){
    const view=E.storyView(s);if(view?.id===id&&view.stage===1&&view.ready)return s;
    if(view?.ready)E.resolveStory(s,storyChoice(s).id);
    next(s);
  }
  assert.fail(`Could not reach ${id}`);
}

test('both branches of all three arcs have distinct real costs and follow-up rewards',()=>{
  const routes=[
    {arc:'rebuilding',first:'fund',cost:20,last:'market',gold:40,craft:1},
    {arc:'rebuilding',first:'volunteers',cost:0,last:'charter',gold:18,craft:1},
    {arc:'scholars',first:'host',cost:15,last:'school',gold:0,care:2,stress:8},
    {arc:'scholars',first:'copy',cost:0,last:'exchange',gold:12,relations:8},
    {arc:'border',first:'negotiate',cost:10,last:'accord',gold:0,care:1,cedar:12},
    {arc:'border',first:'fortify',cost:0,last:'levy',gold:20,valor:1}
  ];
  for(const route of routes){
    const s=reachArc(route.arc),before=s.gold;assert.equal(E.resolveStory(s,route.first),true);assert.equal(before-s.gold,route.cost);
    next(s);next(s);for(const p of s.people)p.stress=40;for(const r of s.rivals)r.relation=0;
    const previous=clone(s);assert.equal(E.resolveStory(s,route.last),true);assert.equal(s.gold-previous.gold,route.gold,`${route.arc}/${route.first} reward`);
    for(const key of ['craft','care','valor'])if(route[key])assert.equal(s.traditions[key]-previous.traditions[key],route[key]);
    if(route.stress)assert.equal(person(previous,'ren').stress-person(s,'ren').stress,route.stress);
    if(route.relations)for(const rival of s.rivals)assert.equal(rival.relation,route.relations);
    if(route.cedar)assert.equal(s.rivals.find(r=>r.id==='cedar').relation,route.cedar);
    assert.deepEqual(s.people.map(p=>p.attrs),previous.people.map(p=>p.attrs),'Story caused uncontrolled attribute inflation');
    const paid=clone(s);assert.equal(E.resolveStory(s,route.last),false);assert.deepEqual(s,paid,'Story reward could be repeated');
  }
});

test('strict realm migration rejects impossible buildings, projects, conditions and annual markers',()=>{
  const base=fresh(),id=home(base).id;
  const corruptions=[
    s=>{s.realm=null;},
    s=>{s.realm.version=99;},
    s=>{s.realm.towns[id].built=['market','market'];},
    s=>{s.realm.towns[id].built=['market','granary','infirmary'];},
    s=>{s.realm.towns[id].built=['unknown'];},
    s=>{s.realm.towns[id].project={id:'market',remaining:-1,started:s.year};},
    s=>{s.realm.towns[id].project={id:'market',remaining:3,started:s.year};},
    s=>{s.realm.towns[id].project={id:'market',remaining:2,started:s.year+1};},
    s=>{s.realm.forecast='firestorm';},
    s=>{s.realm.lastAppliedYear=s.year+1;},
    s=>{s.realm.edict={id:'unknown',year:s.year};}
  ];
  for(const corrupt of corruptions){const s=clone(base);corrupt(s);assert.throws(()=>E.migrate(s),'Corrupt realm data was accepted');}
});

test('strict story migration rejects unknown, impossible and phantom arcs while restoring trusted prose',()=>{
  const active=fresh();next(active);
  const cases=[
    s=>{s.stories=null;},
    s=>{s.stories.version=99;},
    s=>{s.stories.active.id='unknown';},
    s=>{s.stories.active.stage=3;},
    s=>{s.stories.active.started=s.year+1;},
    s=>{s.stories.active.choices=[{id:'mint-gold',year:s.year}];},
    s=>{s.stories.lastAppliedYear=s.year+1;}
  ];
  for(const corrupt of cases){const s=clone(active);corrupt(s);assert.throws(()=>E.migrate(s),'Corrupt story data was accepted');}
  const finished=completeAllStories();next(finished);next(finished);const phantom=clone(finished);phantom.stories.active={stage:1,started:phantom.year,due:phantom.year,choices:[]};phantom.stories.nextStart=phantom.year;
  assert.throws(()=>E.migrate(phantom),'A phantom fourth arc was accepted');
  const tampered=clone(finished);tampered.stories.completed[0].title='Untrusted imported title';tampered.stories.completed[0].summary='Untrusted imported reward';const restored=E.migrate(tampered);assert.notEqual(restored.stories.completed[0].title,tampered.stories.completed[0].title);assert.notEqual(restored.stories.completed[0].summary,tampered.stories.completed[0].summary);
});
