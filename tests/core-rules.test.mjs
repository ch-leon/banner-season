import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {PLAY_SETTINGS,playCampaign,summarize} from './balance-players.mjs';

const core=(options={})=>E.fresh({...PLAY_SETTINGS,seed:4242,...options});
const town=(s,id)=>s.cities.find(c=>c.id===id);
const place=(unit,at)=>{unit.x=at.x;unit.y=at.y;};
const passYear=s=>{for(let i=0;s.event&&i<4;i++)E.resolveEvent(s,s.event.choices.find(c=>c.id!=='roads'&&c.id!=='festival').id);return E.endYear(s);};
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
/** Leaves only the banners a test is about. */
const quiet=s=>{s.enemies=[];for(const r of s.rivals)r.musteredYear=s.year+0;return s;};

test('a campaign without the setting stays classic, new and saved',()=>{
  const s=E.fresh();assert.equal(s.settings.rules,'classic');assert.equal(s.cities.length,4);
  const old=structuredClone(s);delete old.settings.rules;assert.equal(E.migrate(old).settings.rules,'classic');
  old.settings.rules='other';assert.throws(()=>E.migrate(old),/rules are invalid/);
  assert.equal(E.townGift(s,'mossfield'),null);assert.equal(E.valleyRace(s),null);assert.equal(E.reinforceCost(s),15);
});

test('independent responsibilities and dated reports cannot start in core games',()=>{
  const orders=s=>[E.issueDefence(s,'ren','willow-home'),E.issueGovernor(s,'ren','willow-home'),E.issueExploration(s,'ren','willow-home',{objective:{x:3,y:3,radius:2}}),E.issueCampaign(s,'ren','cedar-keep')];
  const s=core();s.gold=500;E.startKnowledge(s);
  assert.equal(s.knowledge,undefined);
  assert.deepEqual(orders(s),[false,false,false,false]);
  assert.equal(s.knowledge,undefined);assert.equal(s.appointments.items.length,0);assert.equal(E.knowledgeView(s),s);
  const classic=E.fresh();classic.gold=500;E.startKnowledge(classic);assert.ok(classic.knowledge);
  assert.equal(E.issueGovernor(classic,'ren','willow-home'),true);
});

test('strain illness starts in classic games and not in core games',()=>{
  for(const [rules,ill] of [['classic',true],['core',false]]){
    const s=core({rules});E.person(s,'hana').stress=95;passYear(s);
    assert.equal(Boolean(E.person(s,'hana').illness),ill,rules);
  }
});

test('local plots start in classic games and not in core games',()=>{
  for(const [rules,plot] of [['classic',true],['core',false]]){
    const s=core({rules}),ren=E.person(s,'ren');
    ren.resentment=80;ren.grievances=[{year:1,reason:'Passed over',resolved:false}];
    s.heir='aki';E.person(s,'aki').age=20;
    passYear(s);
    assert.equal(Boolean(E.person(s,'hana').politicalThreat),plot,rules);
  }
});

test('adults run their own activities in classic games only',()=>{
  const classic=core({rules:'classic'}),s=core();passYear(classic);passYear(s);
  assert.ok(classic.people.some(p=>p.initiative));assert.ok(s.people.every(p=>!p.initiative));
});

test('eight reachable towns never overlap on any country or map size',()=>{
  for(const scenario of ['valley','highlands','crossroads'])for(const mapSize of E.MAP_SIZES)for(const freshMap of [true,false])for(let seed=1;seed<=12;seed++){
    const s=core({scenario,mapSize,freshMap,seed:seed*7919}),label=`${scenario} ${mapSize} ${seed}`;
    assert.equal(s.cities.length,8,label);
    const spots=[...s.cities,...s.pois].map(p=>`${p.x},${p.y}`);assert.equal(new Set(spots).size,spots.length,label);
    const units=[...s.armies,...s.enemies].map(p=>`${p.x},${p.y}`);assert.equal(new Set(units).size,units.length,label);
    const open=(x,y)=>!['water','mountain'].includes(E.terrain(s,x,y)),seen=new Set([`${s.armies[0].x},${s.armies[0].y}`]),queue=[s.armies[0]];
    while(queue.length){const p=queue.pop();for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const n={x:p.x+dx,y:p.y+dy},k=`${n.x},${n.y}`;if(!seen.has(k)&&open(n.x,n.y)){seen.add(k);queue.push(n);}}}
    for(const p of [...s.cities,...s.enemies])assert.ok(seen.has(`${p.x},${p.y}`),`${label} ${p.id}`);
    E.migrate(s);
  }
});

test('every town but home teaches a gift, and it leaves with the town',()=>{
  const s=core();
  for(const c of s.cities)assert.equal(Boolean(E.townGift(s,c.id)),c.id!=='willow-home',c.id);
  assert.equal(E.reinforceCost(s),15);town(s,'reedmere').owner='you';assert.equal(E.reinforceCost(s),10);
  town(s,'reedmere').owner='cedar';assert.equal(E.reinforceCost(s),15);
});

test('taught troops strike harder, by their share of the army',()=>{
  const strike=(gift,type)=>{
    const s=quiet(core()),a=s.armies[0],target=town(s,'stonewick');
    if(gift)town(s,gift).owner='you';
    const beside=s.map.find(t=>distance(t,target)===1&&!['water','mountain'].includes(t.terrain)&&!s.cities.some(c=>c.x===t.x&&c.y===t.y));
    place(a,beside);a.troops={spear:15,bow:15,horse:15,[type]:70};
    return E.preview(s,target.x,target.y,a.id).dealt;
  };
  for(const [gift,type] of [['mossfield','bow'],['pinewatch','horse'],['cedar-keep','spear']])assert.ok(strike(gift,type)>strike(null,type)+3,gift);
  assert.ok(strike('mossfield','bow')>strike('mossfield','horse'));
});

test('yearly gifts add gold, recovery and garrison',()=>{
  const after=(gift)=>{
    const s=quiet(core());for(const c of s.cities)if(c.id!=='willow-home')c.owner='neutral';
    if(gift)town(s,gift).owner='you';else town(s,'pinewatch').owner='you';
    s.armies[0].hp=20;town(s,'willow-home').guard=30;passYear(s);return s;
  };
  const plain=after(null);
  assert.equal(after('rivergate').gold,plain.gold+E.VALLEY.tolls);
  assert.equal(after('fernhollow').armies[0].hp,plain.armies[0].hp+E.VALLEY.healing);
  assert.equal(town(after('stonewick'),'willow-home').guard,town(plain,'willow-home').guard+E.VALLEY.garrisonRepair);
});

test('taking a town leaves a garrison behind and costs more actions than a skirmish',()=>{
  const s=quiet(core()),a=s.armies[0],target=town(s,'mossfield');
  place(a,s.map.find(t=>distance(t,target)===1&&!['water','mountain'].includes(t.terrain)));target.guard=1;
  assert.equal(E.actionCost(s,target.x,target.y,a.id),E.VALLEY.assaultCost);
  assert.equal(E.act(s,target.x,target.y,a.id),true);
  assert.equal(target.owner,'you');assert.equal(a.hp,100-E.VALLEY.garrisonLeft);
});

test('extra banners cost gold to raise and to keep',()=>{
  const s=quiet(core());s.gold=39;assert.equal(E.recruitArmy(s,'ren','willow-home'),false);
  s.gold=60;assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(s.gold,60-E.VALLEY.bannerCost);
  assert.equal(E.bannerUpkeep(s),E.VALLEY.bannerUpkeep);
});

test('a house takes a village with one assault a year, even at peace with you',()=>{
  const s=quiet(core({graceYears:0})),village=town(s,'stonewick');
  s.rivals[0].truceUntil=50;village.guard=30;
  s.enemies=[{id:'cedar-banner',faction:'cedar',name:'Cedar vanguard',x:village.x,y:village.y,hp:90,ap:8,troops:{spear:15,bow:15,horse:70},veteran:0}];
  passYear(s);assert.equal(village.owner,'neutral');assert.equal(s.year,2);
  passYear(s);assert.equal(village.owner,'cedar');
});

test('a house at peace never strikes your banner or your towns',()=>{
  const s=quiet(core({graceYears:0})),home=town(s,'willow-home');
  s.rivals[0].truceUntil=50;for(const c of s.cities)if(c.owner==='neutral')c.owner='cedar';
  s.enemies=[{id:'cedar-banner',faction:'cedar',name:'Cedar vanguard',x:s.armies[0].x+1,y:s.armies[0].y,hp:90,ap:8,troops:{spear:15,bow:15,horse:70},veteran:0}];
  passYear(s);assert.equal(s.armies[0].hp,100);assert.ok(home.guard>=35);assert.equal(home.owner,'you');
});

const attacker=(at,more={})=>({id:'cedar-banner',faction:'cedar',name:'Cedar vanguard',x:at.x,y:at.y,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0,...more});
const beside=(s,p)=>s.map.find(t=>distance(t,p)===1&&!['water','mountain'].includes(t.terrain)&&!s.cities.some(c=>c.x===t.x&&c.y===t.y));

test('standing walls shelter a banner inside its own town',()=>{
  const s=quiet(core({graceYears:0})),home=town(s,'willow-home'),a=s.armies[0];
  place(a,home);s.enemies=[attacker(beside(s,home))];const guard=home.guard;
  while(s.enemies[0].ap>0)E.npc(s);
  assert.equal(a.hp,100);assert.equal(home.guard,guard-E.VALLEY.siege.standard);assert.equal(s.enemies[0].hp,100-E.VALLEY.wallsStrike);
  home.guard=0;s.enemies[0].ap=8;E.npc(s);assert.ok(a.hp<100);
});

test('a rival banner strikes your army at most twice a year in the open',()=>{
  const s=quiet(core({graceYears:0})),a=s.armies[0];
  const field=s.map.find(t=>!['water','mountain'].includes(t.terrain)&&s.cities.every(c=>distance(c,t)>2)&&beside(s,t));
  place(a,field);a.retreatAt=0;s.enemies=[attacker(beside(s,field))];
  for(let i=0;i<8;i++)E.npc(s);
  assert.equal(s.enemies[0].strikes,E.VALLEY.rivalStrikes);assert.equal(s.enemies[0].ap,0);assert.ok(a.hp>0);E.migrate(s);
});

test('losing a ruler in battle ends the fighting and brings the heir home',()=>{
  const s=quiet(core({graceYears:0})),a=s.armies[0];
  const field=s.map.find(t=>!['water','mountain'].includes(t.terrain)&&s.cities.every(c=>distance(c,t)>2)&&beside(s,t));
  place(a,field);a.hp=5;s.enemies=[attacker(beside(s,field)),attacker(town(s,'pinewatch'),{id:'second'})];
  E.npc(s);
  assert.equal(s.ruler,'ren');assert.equal(s.campaign.ended,false);
  const heir=s.armies.find(u=>u.leaderId==='ren');assert.equal(heir.hp,50);assert.ok(distance(heir,town(s,'willow-home'))<=1);
  assert.ok(s.enemies.every(e=>e.ap===0));E.migrate(s);
});

test('a house raises banners as its land grows, after the quiet years',()=>{
  const s=core({graceYears:3}),count=()=>s.enemies.filter(e=>e.faction==='cedar').length;
  while(s.year<3)passYear(s);assert.equal(count(),1);
  while(s.year<5)passYear(s);assert.ok(count()>=2);assert.ok(count()<=E.VALLEY.maxBanners.standard);E.migrate(s);
});

test('a rival wins only after a warning has stood for two years',()=>{
  const s=quiet(core());for(const id of ['rivergate','fernhollow','stonewick','reedmere'])town(s,id).owner='cedar';
  passYear(s);assert.equal(s.campaign.race.warnedYear,2);assert.equal(s.campaign.ended,false);
  assert.ok(s.notices.some(n=>/winning the valley/.test(n.title)));E.migrate(s);
  passYear(s);assert.equal(s.campaign.ended,false);
  passYear(s);assert.equal(s.campaign.defeated,true);assert.match(s.campaign.reason,/House Cedar holds/);E.migrate(s);
});

test('taking towns back ends the warning',()=>{
  const s=quiet(core());for(const id of ['rivergate','fernhollow'])town(s,id).owner='cedar';
  passYear(s);assert.ok(s.campaign.race);
  town(s,'rivergate').owner='you';quiet(s);passYear(s);assert.equal(s.campaign.race,undefined);
});

test('holding four towns alarms the houses until you fall back',()=>{
  const s=quiet(core({graceYears:0}));for(const id of ['mossfield','rivergate','fernhollow'])town(s,id).owner='you';
  assert.equal(E.isAlarmed(s),false);passYear(s);assert.equal(E.isAlarmed(s),true);
  assert.ok(s.notices.some(n=>/houses are alarmed/.test(n.title)));assert.equal(E.isAlarmed(E.migrate(s)),true);
  town(s,'rivergate').owner='neutral';quiet(s);passYear(s);assert.equal(E.isAlarmed(s),false);
});

test('an alarmed house marches even under a ruler who keeps to home, unless there is a truce',()=>{
  const s=core({graceYears:0}),reed=s.enemies.find(e=>e.faction==='reed'),homes=s.cities.filter(c=>c.owner==='reed');
  place(reed,homes[0]);const next=peace=>E.houseTarget(s,reed,{peace,trait:'Thoughtful',homes,nearest:null});
  assert.equal(next(false),null);s.campaign.alarmYear=1;
  assert.notEqual(next(false),null);assert.equal(next(true),null);
});

test('a house looks elsewhere when another banner already stands on the town it wants',()=>{
  const s=core({graceYears:0}),[reed,other]=['reed','cedar'].map(id=>s.enemies.find(e=>e.faction===id)),homes=s.cities.filter(c=>c.owner==='reed');
  place(reed,homes[0]);s.campaign.alarmYear=1;const next=()=>E.houseTarget(s,reed,{peace:false,trait:'Thoughtful',homes,nearest:null});
  const wanted=next();place(other,wanted);assert.notEqual(next()?.id,wanted.id);assert.ok(next());
});

test('holding six towns unites the valley',()=>{
  const s=quiet(core());for(const id of ['mossfield','rivergate','fernhollow','stonewick'])town(s,id).owner='you';
  passYear(s);assert.equal(s.campaign.won,false);town(s,'pinewatch').owner='you';
  assert.equal(E.objectiveProgress(s).current,6);E.checkObjective(s);assert.equal(s.campaign.won,true);
});

test('three generations also needs a realm of four towns',()=>{
  const s=quiet(core({ambition:'legacy'}));s.generation=3;E.ruler(s).age=40;
  E.checkObjective(s);assert.equal(s.campaign.won,false);assert.match(E.objectiveProgress(s).detail,/hold 4 towns/);
  for(const id of ['mossfield','rivergate','fernhollow'])town(s,id).owner='you';
  E.checkObjective(s);assert.equal(s.campaign.won,true);
});

test('each treaty with a house costs more than the last',()=>{
  const s=core();s.gold=500;const cedar=s.rivals[0];
  assert.equal(E.diplomacy(s,'cedar','truce'),true);assert.equal(s.gold,475);
  cedar.truceUntil=0;assert.equal(E.diplomacy(s,'cedar','truce'),true);assert.equal(s.gold,475-25-E.VALLEY.truceStep);
  cedar.truceUntil=0;s.gold=30;assert.match(E.campaignActionInfo(s,'truce','cedar').reason,/Requires 65 gold/);
});

test('damaged race records are rejected',()=>{
  for(const damage of [s=>{s.campaign.race={houseId:'nobody',warnedYear:1};},s=>{s.campaign.race={houseId:'cedar',warnedYear:99};},s=>{s.rivals[0].treaties=-1;},s=>{s.enemies[0].siegedYear='x';},s=>{s.campaign.alarmYear=99;}]){
    const s=core();damage(s);assert.throws(()=>E.migrate(s),/valley race is invalid/);
  }
});

// Fills a town with houses until it has this many buildings.
const grow=(s,id,count)=>{s.gold=9999;while(E.townView(s,id).buildings.length<count)assert.equal(E.buildProject(s,id,'house'),true);};

test('each new town level offers one pick of two, and waiting never blocks the year',()=>{
  const s=quiet(core()),view=()=>E.townView(s,'willow-home');
  assert.equal(view().pick,null);grow(s,'willow-home',7);
  assert.equal(view().pick.level,2);assert.deepEqual(view().pick.options.map(r=>r.id),['toll-gate','war-chest']);
  passYear(s);assert.equal(view().pick.level,2);
  assert.equal(E.chooseTownReward(s,'willow-home','stone-walls'),false);
  const gold=s.gold;assert.equal(E.chooseTownReward(s,'willow-home','war-chest'),true);assert.equal(s.gold,gold+40);
  assert.equal(E.chooseTownReward(s,'willow-home','toll-gate'),false);
  assert.equal(view().pick.level,3);assert.equal(E.chooseTownReward(s,'willow-home','drill-yard'),true);assert.equal(view().pick,null);
  assert.equal(E.realmTownEffects(s,'willow-home').healing,15);
  E.migrate(s);assert.deepEqual(view().rewards.map(r=>r.id),['war-chest','drill-yard']);assert.equal(view().pick,null);
});

test('clearing and rebuilding never offers a reward twice, and keeps one still waiting',()=>{
  const s=quiet(core()),id='willow-home',clear=()=>E.removeBuilding(s,id,E.townView(s,id).buildings[0].tile);
  grow(s,id,3);clear();assert.equal(E.townView(s,id).level,1);
  E.migrate(s);assert.equal(E.townView(s,id).pick.level,2);
  assert.equal(E.chooseTownReward(s,id,'war-chest'),true);grow(s,id,3);assert.equal(E.townView(s,id).pick,null);
});

test('yearly rewards belong to the town and leave with it',()=>{
  const s=quiet(core()),id='willow-home',home=town(s,id);grow(s,id,7);
  const gold=E.realmYearEffects(s,id).income,guard=E.realmYearEffects(s,id);
  E.chooseTownReward(s,id,'toll-gate');E.chooseTownReward(s,id,'stone-walls');
  assert.equal(E.realmYearEffects(s,id).income,gold+5);
  assert.equal(E.realmYearEffects(s,id).guardCap,guard.guardCap+20);assert.equal(E.realmTownEffects(s,id).defense,4);
  home.owner='cedar';assert.equal(E.realmYearEffects(s,id).income,0);assert.equal(E.chooseTownReward(s,id,'veterans'),false);
  home.owner='you';assert.equal(E.realmYearEffects(s,id).income,gold+5);
});

test('veterans reach every standing army, once',()=>{
  const s=quiet(core());grow(s,'willow-home',12);
  for(const id of ['toll-gate','stone-walls','veterans'])assert.equal(E.chooseTownReward(s,'willow-home',id),true);
  assert.equal(s.armies[0].veteran,3);assert.equal(E.townView(s,'willow-home').pick,null);E.migrate(s);
});

test('older rules have no level rewards and damaged records are rejected',()=>{
  const old=E.fresh();old.enemies=[];grow(old,'willow-home',7);
  assert.equal(E.townView(old,'willow-home').pick,null);assert.equal(old.realm.towns['willow-home'].peak,undefined);
  for(const damage of [{peak:9},{peak:2,rewards:{2:'guildhall'}},{peak:1,rewards:{2:'war-chest'}},{peak:2,rewards:[]}]){
    const s=core();Object.assign(s.realm.towns['willow-home'],damage);assert.throws(()=>E.migrate(s),/level rewards are invalid/);
  }
});

test('short balance check: only expanding wins',()=>{
  const runs=(player,n)=>summarize(Array.from({length:n},(_,i)=>playCampaign(player,{seed:1000+i*7919})));
  const idle=runs('idle',8),home=runs('home',8),settler=runs('settler',8),builder=runs('builder',16);
  assert.equal(settler.winRate,0);assert.ok(settler.earliestEnd>6);
  assert.equal(idle.winRate,0);assert.ok(idle.earliestEnd>5);assert.equal(home.winRate,0);
  assert.ok(builder.winRate>=.5&&builder.winRate<=.95,`builder won ${builder.winRate}`);assert.ok(builder.winYear>=8);
});
test('the same seed plays the same campaign',()=>assert.deepEqual(playCampaign('builder',{seed:77}),playCampaign('builder',{seed:77})));
