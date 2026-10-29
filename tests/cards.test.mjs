// Independent card-system acceptance. Run: node tests/cards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const ids=type=>E.CARD_CATALOG.filter(c=>!type||c.type===type).map(c=>c.id);
const starterIds=()=>E.CARD_CATALOG.filter(c=>c.starter).map(c=>c.id);
const current=s=>s.armies.find(a=>a.id===s.selectedArmy)||s.armies[0];
const who=(s,id)=>s.people.find(p=>p.id===id);
const resources=s=>({gold:s.gold,court:s.court,year:s.year,people:clone(s.people),armies:clone(s.armies)});
function fresh(options={}){const s=E.fresh({fog:false,difficulty:'gentle',...options});s.enemies=[];for(const r of s.rivals)r.truceUntil=1000;return s;}
function allProfile(){return E.normalizeCardProfile({...E.freshCardProfile(),unlocked:ids()});}
function unlockAll(s){E.ensureLegacy(s,allProfile());return s;}
function settle(s){if(s.event){const choices=[...s.event.choices];assert.ok(choices.some(c=>E.resolveEvent(s,c.id)),'No available annual choice');}}
function nextYear(s){settle(s);if(s.campaign.ended&&s.campaign.won)E.continueCampaign(s);assert.equal(E.endYear(s),true,s.last);}
function reconcile(s,p=E.freshCardProfile()){return E.reconcileCards(s,p);}
function captureTown(s){
  const c=s.cities.find(c=>c.owner==='neutral')||s.cities.find(c=>c.owner!=='you');assert.ok(c,'A capturable town is required');
  const a=current(s);let spot;
  for(let dy=-1;dy<=1&&!spot;dy++)for(let dx=-1;dx<=1&&!spot;dx++){const x=c.x+dx,y=c.y+dy;if((dx||dy)&&x>=0&&y>=0&&x<s.mapSize&&y<s.mapSize&&!['water','mountain'].includes(E.terrain(s,x,y))&&!s.armies.some(o=>o!==a&&o.x===x&&o.y===y))spot={x,y};}
  assert.ok(spot);a.x=spot.x;a.y=spot.y;a.hp=100;a.ap=8;c.guard=1;
  assert.equal(E.act(s,c.x,c.y,a.id),true);assert.equal(c.owner,'you');return c;
}
function visitType(s,type){const p=s.pois.find(p=>p.type===type&&!p.done);assert.ok(p);const a=current(s);a.x=p.x;a.y=p.y;a.ap=8;assert.equal(E.visit(s,p.id,a.id),true);return p;}
function returnExpedition(s){const p=s.pois.find(p=>p.type==='ruin'&&!p.done);assert.ok(p);const a=current(s);a.x=p.x;a.y=p.y;a.ap=8;who(s,s.ruler).injury=0;who(s,s.ruler).stress=0;assert.equal(E.startExpedition(s,p.id,[s.ruler],a.id),true);assert.equal(E.expeditionChoice(s,'push'),true);assert.equal(E.expeditionChoice(s,'return'),true);}
function combatFixture(){const s=unlockAll(fresh()),a=current(s);a.x=3;a.y=8;a.hp=100;a.ap=8;a.retreatAt=0;for(const p of [{x:3,y:8},{x:3,y:7}]){const t=s.map.find(t=>t.x===p.x&&t.y===p.y);t.terrain='plain';t.road=false;}s.enemies=[{id:'qa-opponent',faction:'bandits',name:'QA opponent',x:3,y:7,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];return s;}

test('catalog supplies authored types, usable starter choices and exact type limits',()=>{
  assert.deepEqual(E.CARD_LIMITS,{heirloom:1,teaching:2,ambition:1});
  assert.ok(E.CARD_CATALOG.length>=12);assert.equal(new Set(ids()).size,ids().length);
  for(const c of E.CARD_CATALOG){assert.ok(['heirloom','teaching','ambition'].includes(c.type));for(const k of ['id','name','effect','unlock','lore','icon'])assert.equal(typeof c[k],'string',`${c.id}.${k}`);assert.ok(c.effect.length>5);assert.ok(c.unlock.length>5);}
  for(const[type,count]of Object.entries({heirloom:1,teaching:3,ambition:1}))assert.equal(E.CARD_CATALOG.filter(c=>c.type===type&&c.starter).length,count);
  assert.deepEqual(new Set(E.freshCardProfile().unlocked),new Set(starterIds()));
});

test('profiles normalize safely, preserve starters, and merge by pure union',()=>{
  assert.deepEqual(E.normalizeCardProfile(null),E.freshCardProfile());
  const a=E.normalizeCardProfile({version:1,unlocked:['riverglass-ward','riverglass-ward','unknown-card'],discoveries:{'riverglass-ward':{year:2,generation:1,ruler:'Hana',reason:'Visited a shrine'}}});
  const b=E.normalizeCardProfile({version:1,unlocked:['ironleaf-buckle'],discoveries:{}}),aa=clone(a),bb=clone(b);
  const merged=E.mergeCardProfiles(a,b);assert.ok(merged.unlocked.includes('riverglass-ward'));assert.ok(merged.unlocked.includes('ironleaf-buckle'));assert.ok(!merged.unlocked.includes('unknown-card'));
  assert.equal(new Set(merged.unlocked).size,merged.unlocked.length);for(const id of starterIds())assert.ok(merged.unlocked.includes(id));
  assert.deepEqual(a,aa);assert.deepEqual(b,bb);assert.deepEqual(new Set(E.mergeCardProfiles(merged,E.freshCardProfile()).unlocked),new Set(merged.unlocked));
});

test('loadout rejects empty, unknown, locked, duplicate and over-quota cards without mutation',()=>{
  const s=fresh();E.ensureLegacy(s,E.freshCardProfile());
  for(const bad of [[],['not-a-card'],['riverglass-ward'],['roadcraft','roadcraft'],['roadcraft','household-ledger','kindly-court']]){
    const before=clone(s);assert.equal(E.sealLoadout(s,bad),false,JSON.stringify(bad));assert.deepEqual(s,before,'Rejected draft changed state');
  }
  unlockAll(s);
  for(const bad of [ids('heirloom').slice(0,2),ids('ambition').slice(0,2),ids('teaching').slice(0,3)]){const before=clone(s);assert.equal(E.sealLoadout(s,bad),false);assert.deepEqual(s,before);}
});

test('sealing a valid loadout locks it without mutating base stats or movement budgets',()=>{
  const s=fresh(),before=resources(s);const choices=['wayfarer-sign','roadcraft','household-ledger','first-banner'];
  assert.equal(E.sealLoadout(s,choices),true);const info=E.loadoutInfo(s);assert.equal(info.sealed,true);assert.deepEqual(new Set(info.cards),new Set(choices));assert.deepEqual(resources(s),before);
  const sealed=clone(s);assert.equal(E.sealLoadout(s,['kindly-court']),false);assert.deepEqual(s,sealed,'Reseal changed the game');
  const loaded=E.migrate(clone(s));assert.equal(E.loadoutInfo(loaded).sealed,true);assert.deepEqual(E.cardModifiers(loaded),E.cardModifiers(s));
});

test('unsealed drafts and ended campaigns cannot apply bonuses or seal inheritance',()=>{
  const s=fresh();const mods=E.cardModifiers(s);assert.ok(Object.values(mods).every(v=>v===0),'Unsealed ruler has a modifier');
  s.campaign.ended=true;const before=clone(s);assert.equal(E.sealLoadout(s,['wayfarer-sign']),false);assert.deepEqual(s,before);
});

test('succession starts a fresh loadout and archives the former ruler without carrying effects',()=>{
  const s=fresh();assert.equal(E.sealLoadout(s,['wayfarer-sign','household-ledger']),true);assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
  const info=E.loadoutInfo(s);assert.equal(info.rulerId,'ren');assert.equal(info.sealed,false);assert.equal(s.legacy.loadouts.hana.sealed,true);assert.ok(s.legacy.loadouts.hana.cards.includes('wayfarer-sign'));
  assert.ok(Object.values(E.cardModifiers(s,'ren')).every(v=>v===0),'New ruler inherited old sealed effects');assert.ok(Object.values(E.cardModifiers(s,'hana')).every(v=>v===0),'Retired ruler still provides active effects');
  assert.equal(E.sealLoadout(s,['kindly-court']),true);assert.equal(E.loadoutInfo(s).sealed,true);
});

test('new unlocks remain selectable until sealing, while sealed rulers cannot replace cards',()=>{
  const unsealed=fresh();visitType(unsealed,'shrine');reconcile(unsealed);
  assert.equal(E.sealLoadout(unsealed,['riverglass-ward']),true,'An unsealed ruler should be able to choose a freshly earned card');
  const sealed=fresh();E.sealLoadout(sealed,['wayfarer-sign']);visitType(sealed,'shrine');reconcile(sealed);const before=clone(sealed);
  assert.equal(E.sealLoadout(sealed,['riverglass-ward']),false);assert.deepEqual(sealed,before,'New unlock bypassed the sealed-ruler lock');
});

test('real shrine, watchtower, caravan and capture actions unlock their matching cards once',()=>{
  const s=fresh();let profile=E.freshCardProfile();
  assert.ok(!profile.unlocked.includes('riverglass-ward'));visitType(s,'shrine');let result=reconcile(s,profile);profile=result.profile;assert.ok(result.unlocked.some(c=>c.id==='riverglass-ward'));
  visitType(s,'watchtower');result=reconcile(s,profile);profile=result.profile;assert.ok(profile.unlocked.includes('watchful-paths'));
  visitType(s,'caravan');result=reconcile(s,profile);profile=result.profile;assert.ok(profile.unlocked.includes('caravan-logistics'));
  captureTown(s);result=reconcile(s,profile);profile=result.profile;assert.ok(profile.unlocked.includes('ironleaf-buckle'));
  const before=clone(s),pBefore=clone(profile);result=reconcile(s,profile);assert.deepEqual(result.unlocked,[]);assert.deepEqual(result.profile,pBefore);assert.deepEqual(s,before,'Repeated reconciliation changed game state');
});

test('an enemy capture is not evidence that the player earned a capture card',()=>{
  const s=fresh();const a=current(s);a.x=9;a.y=5;const home=s.cities.find(c=>c.owner==='you');home.guard=0;
  s.enemies=[{id:'ren',leaderId:'ren',faction:'rebel-ren',name:'Ren’s claim',x:home.x,y:home.y,hp:65,ap:8,troops:{spear:40,bow:35,horse:25}}];
  E.npc(s);assert.equal(home.owner,'rebel-ren');const result=reconcile(s);assert.ok(!result.profile.unlocked.includes('ironleaf-buckle'),'Enemy capture falsely unlocked a player achievement');
});

test('expedition, promise, governor, marriage and succession unlocks come from working game actions',()=>{
  const s=fresh();s.gold=500;s.court=10;let p=E.freshCardProfile();
  returnExpedition(s);p=reconcile(s,p).profile;assert.ok(p.unlocked.includes('far-horizons'));
  assert.equal(E.promise(s,'ren','estate'),true);assert.equal(E.assignRole(s,'ren','Governor',s.cities.find(c=>c.owner==='you').id),true);
  p=reconcile(s,p).profile;assert.ok(p.unlocked.includes('promise-keeping'));assert.ok(p.unlocked.includes('prosperous-estate'));
  assert.equal(E.marry(s,'hana','cedar'),true);p=reconcile(s,p).profile;assert.ok(p.unlocked.includes('lasting-accord'));
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);p=reconcile(s,p).profile;assert.ok(p.unlocked.includes('ancestor-lantern'));
});

test('permanent collection survives new campaigns and importing an older campaign snapshot',()=>{
  const s=fresh();visitType(s,'shrine');const earned=reconcile(s).profile;
  const next=fresh();E.ensureLegacy(next,earned);assert.ok(next.legacy.unlocked.includes('riverglass-ward'));assert.equal(E.loadoutInfo(next).sealed,false);
  const old=fresh();delete old.legacy;const imported=E.migrate(clone(old));E.ensureLegacy(imported,earned);const combined=reconcile(imported,earned).profile;
  assert.ok(combined.unlocked.includes('riverglass-ward'));
  const mirrorOnly=clone(s);const fromBackup=reconcile(E.migrate(mirrorOnly),E.freshCardProfile()).profile;assert.ok(fromBackup.unlocked.includes('riverglass-ward'));
});

test('first-banner ambition requires a new capture after sealing and pays exactly once',()=>{
  const s=fresh();captureTown(s);reconcile(s);assert.equal(E.sealLoadout(s,['first-banner']),true);
  let progress=E.cardAmbitionProgress(s);assert.equal(progress.id,'first-banner');assert.equal(progress.current,0);assert.equal(progress.claimed,false);
  const before=s.gold;captureTown(s);progress=E.cardAmbitionProgress(s);assert.equal(progress.complete,true);assert.equal(progress.claimed,true);assert.equal(s.gold-before,35,'Capture should award 15 plus the 20-gold ambition once');
  const rewarded=s.gold;const snapshot=clone(s);E.cardAmbitionProgress(s);reconcile(s);reconcile(s);assert.equal(s.gold,rewarded);assert.deepEqual(s,snapshot,'Reading/reconciling completed ambition changed state');
  const restored=E.migrate(clone(s));reconcile(restored);assert.equal(restored.gold,rewarded);assert.equal(E.cardAmbitionProgress(restored).claimed,true);
});

test('capture ambitions reset for a new ruler, with a fresh baseline rather than retroactive reward',()=>{
  const s=fresh();E.sealLoadout(s,['first-banner']);captureTown(s);assert.equal(E.cardAmbitionProgress(s).claimed,true);E.chooseHeir(s,'ren');E.succeed(s);const gold=s.gold;
  assert.equal(E.sealLoadout(s,['first-banner']),true);assert.equal(E.cardAmbitionProgress(s).current,0);assert.equal(E.cardAmbitionProgress(s).claimed,false);assert.equal(s.gold,gold);
});

test('annual card effects apply once per year and do not compound after reload',()=>{
  const bare=fresh(),enhanced=clone(bare);E.sealLoadout(enhanced,['household-ledger']);nextYear(bare);nextYear(enhanced);
  assert.equal(enhanced.gold-bare.gold,4,'Ledger should add exactly 4 annual gold');
  const before=clone(enhanced);E.applyCardYear(enhanced);E.applyCardYear(enhanced);assert.deepEqual(enhanced,before,'Repeated year hook duplicated benefit');
  const restored=E.migrate(clone(enhanced)),gold=restored.gold;E.applyCardYear(restored);assert.equal(restored.gold,gold,'Reload duplicated annual benefit');
});

test('succession in an already-processed year cannot claim a second annual card payout',()=>{
  const s=fresh();E.sealLoadout(s,['household-ledger']);nextYear(s);settle(s);s.court=3;
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);assert.equal(E.sealLoadout(s,['household-ledger']),true);
  const before=s.gold;E.applyCardYear(s);assert.equal(s.gold,before,'A second ruler claimed the same year’s annual payout');
});

test('quest ambition ignores earlier quests and rewards two subsequent completions',()=>{
  const s=unlockAll(fresh());visitType(s,'watchtower');assert.equal(E.sealLoadout(s,['far-horizons']),true);
  assert.equal(E.cardAmbitionProgress(s).current,0);visitType(s,'caravan');assert.equal(E.cardAmbitionProgress(s).current,1);
  s.court=10;E.chooseHeir(s,'ren');
  // Succession would open a new loadout, so the second new quest comes from a relic instead.
  const poi=s.pois.find(p=>p.type==='ruin'&&!p.done),a=current(s);a.x=poi.x;a.y=poi.y;a.ap=8;
  assert.equal(E.startExpedition(s,poi.id,[s.ruler],a.id),true);assert.equal(E.expeditionChoice(s,'push'),true);assert.equal(E.expeditionChoice(s,'push'),true);assert.equal(E.expeditionChoice(s,'return'),true);
  const progress=E.cardAmbitionProgress(s);assert.equal(progress.complete,true);assert.equal(progress.claimed,true);
  const gold=s.gold;reconcile(s,allProfile());reconcile(s,allProfile());assert.equal(s.gold,gold);
});

test('peace ambition starts at seal, resets on war and pays only after three new consecutive years',()=>{
  const base=unlockAll(fresh());for(let i=0;i<3;i++)nextYear(base);settle(base);const s=clone(base);
  E.sealLoadout(s,['lasting-accord']);assert.equal(E.cardAmbitionProgress(s).current,0);
  nextYear(s);assert.equal(E.cardAmbitionProgress(s).current,1);
  s.rivals.find(r=>r.id==='cedar').truceUntil=0;nextYear(s);assert.equal(E.cardAmbitionProgress(s).current,0,'War did not break consecutive peace');
  for(const r of s.rivals)r.truceUntil=1000;
  nextYear(s);nextYear(s);assert.equal(E.cardAmbitionProgress(s).claimed,false);
  const before=clone(s),control=clone(s);control.legacy.loadouts[control.ruler].sealed=false;nextYear(s);nextYear(control);
  assert.equal(E.cardAmbitionProgress(s).complete,true);assert.equal(E.cardAmbitionProgress(s).claimed,true);assert.equal(s.gold-control.gold,25,'Peace ambition should pay exactly 25 gold');
  const paid=s.gold;E.applyCardYear(s);reconcile(s,allProfile());assert.equal(s.gold,paid);assert.equal(before.year+1,s.year);
});

test('income ambition requires new annual earnings and pays its reward only once',()=>{
  const s=unlockAll(fresh());for(let i=0;i<3;i++)nextYear(s);settle(s);E.sealLoadout(s,['prosperous-estate']);assert.equal(E.cardAmbitionProgress(s).current,0);
  let previous=0,seenReward=false;
  for(let i=0;i<12&&!seenReward;i++) {
    const control=clone(s);control.legacy.loadouts[control.ruler].sealed=false;nextYear(s);nextYear(control);
    const p=E.cardAmbitionProgress(s);assert.ok(p.current>=previous,'Income progress fell');previous=p.current;
    if(p.claimed){assert.equal(s.gold-control.gold,35,'Income ambition should pay exactly 35 gold');seenReward=true;}else assert.equal(s.gold-control.gold,0);
  }
  assert.ok(seenReward,'Income ambition never completed');const paid=s.gold;E.applyCardYear(s);reconcile(s,allProfile());assert.equal(s.gold,paid);
});

test('attack and defense cards affect actual combat exactly as their preview says',()=>{
  for(const id of ['wayfarer-sign','ironleaf-buckle','riverglass-ward']) {
    const base=combatFixture(),s=clone(base);assert.equal(E.sealLoadout(s,[id]),true);
    const plain=E.preview(base,3,7),buffed=E.preview(s,3,7);
    if(id!=='riverglass-ward')assert.equal(buffed.dealt-plain.dealt,id==='wayfarer-sign'?2:4,'Attack card did not deliver its advertised bonus');else assert.equal(plain.received-buffed.received,2,'Ward did not deliver its advertised protection');
    const a=current(s),enemy=s.enemies[0];assert.equal(E.act(s,3,7),true);assert.equal(100-enemy.hp,buffed.dealt);assert.equal(100-a.hp,buffed.received);
  }
});

test('remaining annual teachings have their advertised recovery, family, diplomacy and town effects',()=>{
  // Isolate teaching bonuses from the new, separately tested fatal-wound rolls.
  const setup=()=>{const s=unlockAll(fresh({mortality:'legacy'}));current(s).hp=40;who(s,s.ruler).injury=4;for(const p of s.people){p.stress=40;p.resentment=30;}return s;};
  for(const id of ['kindly-court','field-medicine','promise-keeping','caravan-logistics']) {
    const bare=setup(),buffed=clone(bare);E.sealLoadout(buffed,[id]);nextYear(bare);nextYear(buffed);
    if(id==='kindly-court'){assert.equal(who(bare,'ren').resentment-who(buffed,'ren').resentment,3);assert.equal(who(bare,'ren').stress-who(buffed,'ren').stress,3);}
    if(id==='field-medicine'){assert.equal(current(buffed).hp-current(bare).hp,8);assert.equal(who(bare,'hana').injury-who(buffed,'hana').injury,1);}
    if(id==='promise-keeping')for(let i=0;i<bare.rivals.length;i++)assert.equal(buffed.rivals[i].relation-bare.rivals[i].relation,3);
    if(id==='caravan-logistics')assert.equal(buffed.gold-bare.gold,2*bare.cities.filter(c=>c.owner==='you').length);
  }
});

test('forest defense and expedition lantern benefits are concrete and bounded',()=>{
  const bare=combatFixture();bare.map.find(t=>t.x===3&&t.y===8).terrain='forest';const guarded=clone(bare);E.sealLoadout(guarded,['watchful-paths']);
  assert.equal(E.preview(bare,3,7).received-E.preview(guarded,3,7).received,3);
  const normal=unlockAll(fresh()),lit=clone(normal);E.sealLoadout(lit,['ancestor-lantern']);
  for(const s of [normal,lit]){const p=s.pois.find(p=>p.type==='ruin'),a=current(s);a.x=p.x;a.y=p.y;assert.equal(E.startExpedition(s,p.id,[s.ruler],a.id),true);assert.equal(E.expeditionChoice(s,'push'),true);}
  assert.equal(normal.expedition.risk-lit.expedition.risk,12);assert.ok(lit.expedition.risk>=5);
});

test('a final campaign-winning capture pays its sealed ambition once before the ending',()=>{
  const s=fresh({ambition:'unify'}),target=s.cities.find(c=>c.owner==='neutral');for(const c of s.cities)if(c!==target)c.owner='you';E.sealLoadout(s,['first-banner']);
  const before=s.gold;captureTown(s);assert.equal(s.campaign.won,true);assert.equal(s.campaign.ended,true);assert.equal(s.gold-before,35);assert.equal(E.cardAmbitionProgress(s).claimed,true);
  const result=reconcile(s);assert.ok(result.profile.unlocked.includes('ancestor-lantern'));const paid=s.gold;E.continueCampaign(s);reconcile(s,result.profile);assert.equal(s.gold,paid);
});

test('roadcraft changes ruler forest movement, but not another commander’s cost',()=>{
  const s=unlockAll(fresh()),a=current(s);s.court=10;s.gold=200;assert.equal(E.recruitArmy(s,'ren',s.cities.find(c=>c.owner==='you').id),true);s.selectedArmy=a.id;
  a.x=3;a.y=8;const forest=s.map.find(t=>t.x===3&&t.y===7);forest.terrain='forest';forest.road=false;
  assert.equal(E.preview(s,3,7,a.id).cost,2);assert.equal(E.sealLoadout(s,['roadcraft']),true);assert.equal(E.preview(s,3,7,a.id).cost,1);
  const other=s.armies.find(v=>v.leaderId==='ren');other.x=2;other.y=7;assert.equal(E.preview(s,3,7,other.id).cost,2,'Ruler-specific terrain bonus leaked to another army');
  const before=a.ap;assert.equal(E.act(s,3,7,a.id),true);assert.equal(a.ap,before-1);
});

test('ruler travel discounts do not leak into enemy pathfinding or action budgets',()=>{
  const bare=fresh(),a=current(bare);a.x=1;a.y=8;
  bare.enemies=[{id:'qa-raider',faction:'bandits',name:'QA raider',x:7,y:7,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0}];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const tile=bare.map.find(t=>t.x===7+dx&&t.y===7+dy);tile.terrain=dx||dy?'forest':'plain';tile.road=false;}
  const enhanced=clone(bare);E.sealLoadout(enhanced,['roadcraft']);E.npc(bare);E.npc(enhanced);
  assert.equal(bare.enemies[0].ap,6,'Fixture should force a two-point forest step');assert.deepEqual(enhanced.enemies,bare.enemies,'Enemy movement benefited from the player’s teaching');
});

test('combat effects belong to the ruler, not sibling armies or opposing attackers',()=>{
  const siblingBase=combatFixture();siblingBase.court=10;siblingBase.gold=200;
  const a=current(siblingBase);a.x=1;a.y=8;
  assert.equal(E.recruitArmy(siblingBase,'ren',siblingBase.cities.find(c=>c.owner==='you').id),true);
  const ren=siblingBase.armies.find(a=>a.leaderId==='ren');ren.x=3;ren.y=8;ren.hp=100;ren.ap=8;
  const siblingBuffed=clone(siblingBase);E.sealLoadout(siblingBuffed,['wayfarer-sign']);
  assert.deepEqual(E.preview(siblingBuffed,3,7,ren.id),E.preview(siblingBase,3,7,ren.id),'Sibling army received the ruler’s attack bonus');
  const bare=combatFixture(),warded=clone(bare);E.sealLoadout(warded,['riverglass-ward']);E.npc(bare);E.npc(warded);
  assert.ok(current(warded).hp>current(bare).hp,'Ward did not protect the ruler when the enemy initiated combat');
  assert.equal(warded.enemies[0].hp,bare.enemies[0].hp,'The enemy inherited the ruler’s defensive modifier');
});

test('malformed profiles and malicious saved loadouts are rejected rather than awarding bonuses',()=>{
  for(const raw of [[],{version:2,unlocked:[],discoveries:{}},{version:1,unlocked:'all',discoveries:{}},{version:1,unlocked:[],discoveries:[]}])assert.throws(()=>E.normalizeCardProfile(raw));
  const original=unlockAll(fresh());E.sealLoadout(original,['wayfarer-sign']);
  const corruptions=[
    s=>{s.legacy.counters.capture=Infinity;},
    s=>{s.legacy.counters.income=-5;},
    s=>{s.legacy.loadouts[s.ruler].cards=['wayfarer-sign','ironleaf-buckle'];},
    s=>{s.legacy.loadouts[s.ruler].cards=['roadcraft','roadcraft'];},
    s=>{s.legacy.loadouts[s.ruler].cards=['not-a-card'];},
    s=>{s.legacy.version=999;}
  ];
  for(const corrupt of corruptions){const s=clone(original);corrupt(s);assert.throws(()=>E.migrate(s),'Malformed legacy data accepted');}
});

test('collection provenance is bounded, unknown IDs are filtered and invalid provenance is rejected',()=>{
  const raw={version:1,unlocked:['riverglass-ward','unknown-card'],discoveries:{'riverglass-ward':{year:2,generation:1,ruler:'H'.repeat(10000),reason:'R'.repeat(10000)},'unknown-card':{garbage:true}}};
  const normal=E.normalizeCardProfile(raw);assert.ok(normal.discoveries['riverglass-ward'].ruler.length<=1000);assert.ok(normal.discoveries['riverglass-ward'].reason.length<=1000);assert.ok(!normal.unlocked.includes('unknown-card'));assert.ok(!Object.hasOwn(normal.discoveries,'unknown-card'));
  for(const value of [-1,Infinity,'2']){const corrupt=clone(raw);corrupt.discoveries['riverglass-ward'].year=value;assert.throws(()=>E.normalizeCardProfile(corrupt));}
  const missing=clone(raw);delete missing.discoveries['riverglass-ward'].reason;assert.throws(()=>E.normalizeCardProfile(missing));
});
