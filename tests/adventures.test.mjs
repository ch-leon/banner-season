import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {PLAY_SETTINGS} from './balance-players.mjs';
import {adventureSheet} from '../dist/adventure-sheet.mjs';

const core=(options={})=>{const s=E.fresh({...PLAY_SETTINGS,seed:4242,...options});s.enemies=[];return s;};
const open=(s,t)=>!['water','mountain'].includes(E.terrain(s,t.x,t.y))&&!s.cities.some(c=>c.x===t.x&&c.y===t.y);
const beside=(s,p)=>s.map.find(t=>E.distance(t,p)===1&&open(s,t));
const passYear=s=>{while(s.event)assert.ok(s.event.choices.some(c=>E.resolveEvent(s,c.id)));assert.equal(E.endYear(s),true,s.last);};
const ruin=s=>s.pois.find(p=>p.type==='ruin');
function atRuin(s=core()){const a=s.armies[0],t=beside(s,ruin(s));a.x=t.x;a.y=t.y;return {s,a,poi:ruin(s)};}
/** Goes all the way down with an army that cannot lose. */
function clear(s,a){for(const poi=ruin(s);E.dungeonView(s).depth<5;){a.hp=100;a.ap=8;assert.ok(E.openDoor(s,E.dungeonView(s).doors[0].id),poi.name);}}
const mission=(s,kind,more={})=>{const t=beside(s,s.armies[0]),q={id:'mission-9',kind,x:t.x,y:t.y,until:s.year+2,...more};s.missions.open=[q];return q;};

test('classic games keep the old expedition and have no missions',()=>{
  const s=E.fresh();assert.equal(s.missions,undefined);assert.equal(ruin(s).dungeon,undefined);
  const {a}=atRuin(s);assert.equal(E.enterDungeon(s,ruin(s).id),false);assert.equal(adventureSheet(s,ruin(s),a),null);
  assert.equal(E.startExpedition(s,ruin(s).id,['hana']),true);assert.equal(E.dungeonView(s),null);
});
test('entering costs actions, and the army stays put until it climbs out',()=>{
  const {s,a,poi}=atRuin();assert.equal(E.startExpedition(s,poi.id,['hana']),false);
  assert.equal(E.enterDungeon(s,poi.id),true);assert.equal(a.ap,8-E.DUNGEON.enterCost);
  assert.equal(E.enterDungeon(s,poi.id),false);assert.equal(E.reachable(s).length,0);assert.equal(E.endYear(s),false);
  assert.equal(E.expeditionChoice(s,'push'),false);
  assert.equal(E.leaveDungeon(s),true);assert.equal(s.expedition,null);assert.equal(poi.done,false);
});
test('each door costs what its forecast says, and reloading cannot change it',()=>{
  for(let seed=1;seed<=60;seed++)for(const id of [0,1]){
    const {s,a,poi}=atRuin(core({seed:seed*7919}));a.hp=60;assert.ok(E.enterDungeon(s,poi.id));
    const door=E.dungeonView(s).doors[id],again=E.migrate(s),hp=a.hp,result=E.openDoor(s,id);
    assert.deepEqual(E.openDoor(again,id),result);assert.equal(again.armies[0].hp,a.hp);
    if(door.troop||result.trapped)assert.ok(hp-a.hp>=door.low&&hp-a.hp<=door.high,`${door.kind} ${hp-a.hp} ${door.low}-${door.high}`);
    if(result.driven)assert.ok(door.driven>0);if(!door.driven)assert.equal(result.driven,false);
    E.migrate(s);
  }
});
test('leaving banks the gold and closes the ruin for some years',()=>{
  const {s,poi}=atRuin();E.enterDungeon(s,poi.id);const {gold}=s,{seed}=poi.dungeon;
  let found;while(!found?.gold)found=E.openDoor(s,E.dungeonView(s).doors.sort((a,b)=>b.gold-a.gold)[0].id);
  assert.equal(s.gold,gold);const carried=s.expedition.loot;E.leaveDungeon(s);assert.equal(s.gold,gold+carried);
  assert.equal(poi.done,true);assert.notEqual(poi.dungeon.seed,seed);assert.equal(poi.dungeon.tier,1);
  for(let i=0;i<E.DUNGEON.closedYears;i++){assert.equal(poi.done,true);s.enemies=[];passYear(s);}
  assert.equal(poi.done,false);assert.ok(s.notices.some(n=>/open again/.test(n.title)));E.migrate(s);
});
test('a beaten banner is driven out wounded with half the gold, never killed',()=>{
  let seen=0;
  for(let seed=1;seed<=40;seed++){
    const {s,a,poi}=atRuin(core({seed:seed*31}));E.enterDungeon(s,poi.id);s.expedition.loot=41;a.hp=22;
    const door=E.dungeonView(s).doors.find(d=>d.driven===100);if(!door)continue;
    const {gold}=s;seen++;const r=E.openDoor(s,door.id);
    assert.equal(r.driven,true);assert.equal(s.gold,gold+20);assert.equal(a.hp,10);assert.equal(E.person(s,'hana').injury,2);assert.equal(E.person(s,'hana').role,'Ruler');
    assert.equal(s.expedition,null);assert.equal(poi.done,true);E.migrate(s);
  }
  assert.ok(seen>5);
});
test('the guardian gives one of two treasures, and relics serve the realm',()=>{
  const {s,a,poi}=atRuin();E.enterDungeon(s,poi.id);clear(s,a);
  assert.equal(E.leaveDungeon(s),false);const {treasures}=E.dungeonView(s);assert.equal(treasures.length,2);
  E.migrate(s);assert.equal(E.takeTreasure(s,'nothing'),false);assert.equal(E.takeTreasure(s,'dawn-standard').id,'dawn-standard');
  assert.equal(E.relicStrike(s),E.DUNGEON.strike);assert.ok(s.heirlooms.some(h=>h.name==='Dawn Standard'));assert.ok(s.quests.find(q=>q.id==='relic').done);
  assert.equal(poi.dungeon.tier,2);assert.equal(poi.dungeon.opens,s.year+E.DUNGEON.clearedYears);E.migrate(s);
  const other=core();other.relics=['harvest-idol','moon-bell'];const plain=core();other.armies[0].hp=plain.armies[0].hp=20;passYear(other);passYear(plain);
  assert.equal(other.gold,plain.gold+E.DUNGEON.harvest);assert.equal(other.armies[0].hp,plain.armies[0].hp+E.DUNGEON.healing);
});
test('hired healers work once',()=>{
  const {s,a,poi}=atRuin();s.gold=29;assert.equal(E.enterDungeon(s,poi.id,a.id,{healers:true}),false);s.gold=30;
  assert.equal(E.enterDungeon(s,poi.id,a.id,{healers:true}),true);assert.equal(s.gold,0);assert.equal(E.useHealers(s),false);
  a.hp=50;assert.equal(E.useHealers(s).healed,30);assert.equal(E.useHealers(s),false);assert.equal(E.dungeonView(s).healers,null);
});
test('rivals cannot strike a banner underground',()=>{
  const {s,a,poi}=atRuin(core({graceYears:0}));E.enterDungeon(s,poi.id);
  const t=s.map.find(t=>E.distance(t,a)===1&&open(s,t)&&(t.x!==poi.x||t.y!==poi.y));
  s.enemies=[{id:'foe',faction:'bandits',name:'Raiders',x:t.x,y:t.y,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];
  for(let i=0;i<4;i++)E.npc(s);assert.equal(a.hp,100);
});
test('a banner that climbs out is safe at the ruin until the year turns, or until it moves',()=>{
  const setup=()=>{
    const {s,a,poi}=atRuin(core({graceYears:0}));E.enterDungeon(s,poi.id);a.hp=60;E.openDoor(s,0);if(s.expedition)E.leaveDungeon(s);assert.equal(poi.done,true);
    const t=s.map.find(t=>E.distance(t,a)===1&&open(s,t)&&(t.x!==poi.x||t.y!==poi.y));
    s.enemies=[{id:'foe',faction:'bandits',name:'Raiders',x:t.x,y:t.y,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];
    return {s:E.migrate(s),hp:a.hp};
  };
  const attacked=s=>{for(let i=0;i<4;i++){s.enemies[0].ap=8;if(E.npc(s).some(a=>a.type==='attack'))return true;}return false;};
  const camped=setup();assert.equal(E.sheltered(camped.s,camped.s.armies[0]),true);assert.equal(attacked(camped.s),false);assert.equal(camped.s.armies[0].hp,camped.hp);
  const later=setup();later.s.year++;assert.equal(E.sheltered(later.s,later.s.armies[0]),false);assert.equal(attacked(later.s),true);
  const moved=setup(),a=moved.s.armies[0];a.x+=1;assert.equal(E.sheltered(moved.s,a),false);
});
test('missions arrive from year 5, never more than two, on open ground, and expire',()=>{
  const kinds=new Set();
  for(let seed=1;seed<=12;seed++){
    const s=core({seed:seed*101}),ends=new Map();
    for(let i=0;i<14&&!s.campaign.ended;i++){
      s.enemies=[];passYear(s);if(s.campaign.ended)break;
      if(s.year<E.MISSIONS.firstYear)assert.equal(s.missions.open.length,0);assert.ok(s.missions.open.length<=2);
      for(const q of s.missions.open){kinds.add(q.kind);assert.ok(open(s,q));assert.ok(q.until>=s.year);ends.set(q.id,q.until);const v=E.missionView(s,q);assert.doesNotMatch(v.title+v.text+v.reward,/undefined|NaN/);}
      E.migrate(s);
    }
    assert.ok(ends.size>=3);
  }
  assert.equal(kinds.size,6);
});
test('beating raiders lowers the village walls by the promised amount',()=>{
  const s=core(),village=s.cities.find(c=>c.id==='fernhollow');mission(s,'raiders',{cityId:village.id,hp:50,troop:'bow'});
  const info=E.missionInfo(s,'mission-9'),a=s.armies[0],guard=village.guard;assert.equal(info.allowed,true);
  assert.equal(E.doMission(s,'mission-9'),true);assert.equal(village.guard,guard-E.MISSIONS.raiders.walls);assert.equal(a.hp,100-info.fight.lost);assert.equal(s.missions.open.length,0);
});
test('a fight this army would lose is not offered',()=>{
  const s=core();s.armies[0].hp=12;mission(s,'den',{hp:100,troop:'horse'});assert.match(E.missionInfo(s,'mission-9').reason,/too strong/);assert.equal(E.doMission(s,'mission-9'),false);
});
test('travellers follow the banner, reach their town by themselves and leave if it falls',()=>{
  const s=core(),a=s.armies[0],home=s.cities.find(c=>c.id==='willow-home');
  a.x=home.x+3;a.y=home.y;for(let x=home.x;x<=home.x+4;x++)Object.assign(s.map.find(t=>t.x===x&&t.y===home.y),{terrain:'plain'});
  mission(s,'merchants',{cityId:home.id});assert.equal(E.doMission(s,'mission-9'),true);assert.equal(E.missionsView(s)[0].travelling,true);
  const {gold}=s;E.migrate(s);E.act(s,a.x-1,a.y);assert.equal(s.gold,gold);E.act(s,a.x-1,a.y);assert.equal(s.gold,gold+E.MISSIONS.merchants.gold);assert.equal(s.missions.open.length,0);
  mission(s,'master',{cityId:home.id});const heir=E.person(s,s.heir),was=heir.attrs.martial;E.doMission(s,'mission-9');assert.equal(heir.attrs.martial,was+1);
  mission(s,'merchants',{cityId:home.id,armyId:'gone'});passYear(s);assert.equal(s.missions.open.some(q=>q.id==='mission-9'),false);
});
test('gatekeepers and sellswords take gold',()=>{
  const s=core(),keep=s.cities.find(c=>c.id==='cedar-keep'),guard=keep.guard;mission(s,'gatekeeper',{cityId:keep.id});
  s.gold=89;assert.match(E.missionInfo(s,'mission-9').reason,/90 gold/);s.gold=160;assert.equal(E.doMission(s,'mission-9'),true);assert.equal(s.gold,70);assert.equal(keep.guard,guard-60);
  mission(s,'sellswords');s.armies[0].hp=30;assert.equal(E.doMission(s,'mission-9'),true);assert.equal(s.armies[0].hp,100);assert.equal(s.gold,10);
});
test('a core save from before dungeons loads, even during an old expedition',()=>{
  const {s,poi}=atRuin(),old=structuredClone(s);delete old.missions;delete old.relics;for(const p of old.pois)delete p.dungeon;
  const loaded=E.migrate(old);assert.ok(ruin(loaded).dungeon);assert.deepEqual(loaded.relics,[]);assert.equal(loaded.missions.next,E.MISSIONS.firstYear);
  old.expedition={poiId:poi.id,armyId:'willow',party:['hana'],depth:1,loot:20,risk:10,findings:[]};
  const during=E.migrate(old);assert.equal(E.dungeonView(during),null);assert.equal(E.expeditionChoice(during,'return'),true);assert.equal(during.expedition,null);
  while(during.pois.find(p=>p.id===poi.id).done){during.enemies=[];passYear(during);assert.ok(during.year<6);}
});
test('damaged records are rejected',()=>{
  for(const damage of [s=>{s.relics=['crown'];},s=>{ruin(s).dungeon.tier=0;},s=>{s.missions.open=[{id:'x',kind:'den',x:1,y:1,until:3,hp:-1,troop:'bow'}];},s=>{s.missions.seed='x';}]){
    const s=core();damage(s);assert.throws(()=>E.migrate(s),/dungeon is invalid|missions are invalid/);
  }
});
