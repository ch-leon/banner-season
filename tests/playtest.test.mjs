// Independent full-campaign mechanics playtests. Run: node tests/playtest.test.mjs
// Journey tests use public actions only: no injected money, teleports or removal of NPCs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {renderMap} from '../dist/map-view.mjs';

const clone=v=>JSON.parse(JSON.stringify(v));
const directions=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))).filter(p=>p.x||p.y);
const active=s=>E.activeArmy(s);
const person=(s,id)=>s.people.find(p=>p.id===id);
const ageSnapshot=s=>s.people.map(p=>[p.id,p.age]);
function checkState(s){
  assert.ok(Number.isFinite(s.gold)&&s.gold>=0);assert.ok(s.court>=0);
  for(const a of [...s.armies,...s.enemies]){assert.ok(a.hp>=0&&a.hp<=100);assert.ok(a.ap>=0&&a.ap<=s.settings.actions);assert.ok(!['water','mountain'].includes(E.terrain(s,a.x,a.y)));}
  for(const a of s.armies)assert.ok(s.people.some(p=>p.id===a.leaderId&&!['Rebel','Deceased'].includes(p.role)&&!p.exiled),'An army has an unavailable leader');
  assert.equal(new Set(s.armies.filter(a=>a.hp>0).map(a=>`${a.x},${a.y}`)).size,s.armies.filter(a=>a.hp>0).length,'Friendly armies overlap');
  assert.doesNotThrow(()=>E.migrate(clone(s)),'The played game cannot be reloaded');
}
function act(s,fn,{response=false}={}){
  const ages=ageSnapshot(s),year=s.year;assert.equal(fn(),true,s.last);
  if(response&&!s.campaign.ended)E.npc(s);
  assert.equal(s.year,year);assert.deepEqual(ageSnapshot(s),ages,'A non-year action aged the family');checkState(s);
}
function settle(s){
  if(s.event){const choices=[...s.event.choices];assert.ok(choices.some(c=>E.resolveEvent(s,c.id)),'No available annual-event choice');}
  const story=E.storyView(s);if(story?.ready){const c=story.choices.find(c=>c.allowed&&!c.cost)||story.choices.find(c=>c.allowed);assert.ok(c);assert.equal(E.resolveStory(s,c.id),true);}
}
function nextYear(s){settle(s);if(s.campaign.won&&s.campaign.ended)assert.equal(E.continueCampaign(s),true);const old=s.year;assert.equal(E.endYear(s),true,s.last);assert.equal(s.year,old+1);checkState(s);}
function towards(s,target){
  const a=active(s),queue=[target],cost=new Map([[`${target.x},${target.y}`,0]]);
  // Planner can inspect the scenario graph, but every move still passes the public
  // engine's fog, occupancy, terrain, AP and combat guards before execution.
  for(let i=0;i<queue.length;i++)for(const d of directions){const p={x:queue[i].x+d.x,y:queue[i].y+d.y},k=`${p.x},${p.y}`;if(p.x<0||p.y<0||p.x>=s.mapSize||p.y>=s.mapSize||cost.has(k)||['water','mountain'].includes(E.terrain(s,p.x,p.y)))continue;cost.set(k,cost.get(`${queue[i].x},${queue[i].y}`)+1);queue.push(p);}
  return directions.map(d=>({x:a.x+d.x,y:a.y+d.y})).filter(p=>E.legal(s,p.x,p.y,a.id)).sort((p,q)=>(cost.get(`${p.x},${p.y}`)??100)-(cost.get(`${q.x},${q.y}`)??100))[0];
}
function travel(s,target,within=0){
  for(let steps=0;E.distance(active(s),target)>within;steps++){
    assert.ok(steps<150,'Travel made no progress');assert.ok(!s.campaign.ended,s.campaign.reason);
    const p=towards(s,target),a=active(s);
    if(!p||!a.hp||a.ap<E.actionCost(s,p.x,p.y,a.id)){nextYear(s);continue;}
    act(s,()=>E.act(s,p.x,p.y,a.id),{response:true});
  }
}
function campaign(scenario='valley',ambition='legacy'){
  const s=E.fresh({scenario,difficulty:'standard',ambition,fog:true});
  assert.equal(E.sealLoadout(s,['wayfarer-sign','roadcraft','household-ledger','first-banner']),true);
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.buildProject(s,'willow-home','market'),true);assert.equal(E.enactEdict(s,'prosperity'),true);
  return s;
}
function conquer(s){
  let actions=0;
  while(s.cities.some(c=>c.owner!=='you')&&!s.campaign.ended){
    assert.ok(actions++<160&&s.year<25,`Campaign could not make progress: ${s.last}`);
    const a=active(s),target=s.cities.find(c=>['mossfield','rivergate','cedar-keep'].includes(c.id)&&c.owner!=='you')||s.cities.find(c=>c.owner!=='you');
    if(a.hp<65&&E.reinforce(s,a.id)){E.npc(s);checkState(s);continue;}
    if(a.hp<65&&E.restArmy(s,a.id)){E.npc(s);checkState(s);continue;}
    const adjacent=s.enemies.filter(e=>E.distance(e,a)===1&&E.legal(s,e.x,e.y,a.id)).sort((p,q)=>p.hp-q.hp)[0];
    const destination=adjacent||towards(s,target);
    if(destination&&a.hp>0&&a.ap>=E.actionCost(s,destination.x,destination.y,a.id))act(s,()=>E.act(s,destination.x,destination.y,a.id),{response:true});else nextYear(s);
  }
  return {year:s.year,actions};
}
function freeCourt(s,amount=1){if(s.court<amount)nextYear(s);}
function readyArmy(s,ap=2){while(active(s).ap<ap||active(s).hp<=0)nextYear(s);}
function reachRuin(s){const ruin=s.pois.find(p=>p.type==='ruin'&&!p.done);assert.ok(ruin);travel(s,ruin,1);readyArmy(s,4);return ruin;}

for(const scenario of ['valley','highlands','crossroads'])test(`${scenario}: a legal campaign can explore, build, fight and reach the conquest ending`,()=>{
  const s=campaign(scenario,'unify');const result=conquer(s);
  assert.ok(s.campaign.won&&s.campaign.ended);assert.ok(s.cities.every(c=>c.owner==='you'));assert.ok(s.log.some(e=>e.type==='battle'));assert.ok(s.log.some(e=>e.type==='capture'));
  assert.ok(s.realm.towns['willow-home'].built.includes('market'));assert.equal(E.cardAmbitionProgress(s).claimed,true);
  assert.ok(s.explored.length>40);assert.ok(result.year<=12);
  const snapshot=clone(s);assert.equal(E.continueCampaign(s),true);assert.equal(s.gold,snapshot.gold);assert.deepEqual(s.armies,snapshot.armies);checkState(s);
});

test('legal family and realm journey links promises, armies, governorships, marriage and inherited buildings',()=>{
  const s=campaign();conquer(s);while(s.year<3)nextYear(s);freeCourt(s,3);
  assert.equal(E.assignRole(s,'aki','Governor','mossfield'),true);assert.equal(E.promise(s,'ren','command'),true);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  assert.equal(s.armies.length,2);nextYear(s);assert.equal(person(s,'ren').promise.fulfilled,true);
  assert.equal(E.marry(s,'ren','reed'),true);assert.equal(E.educate(s,'yui','diplomacy'),true);assert.equal(E.buildProject(s,'willow-home','granary'),true);
  assert.ok(s.realm.towns['willow-home'].plots.some(p=>p.kind==='granary'));nextYear(s);nextYear(s);assert.ok(s.realm.towns['willow-home'].built.includes('granary'));
  const prior=clone(s);assert.equal(E.succeed(s),true);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(E.loadoutInfo(s).sealed,false);
  assert.deepEqual(s.realm.towns,prior.realm.towns);assert.ok(person(s,'hana').role==='Mentor');assert.equal(s.armies.filter(a=>a.leaderId==='ren').length,1);
  assert.equal(E.birth(s),true);assert.ok(E.children(s).some(p=>p.age===0&&p.otherParent===person(s,'ren').spouse));checkState(s);
});

test('a dynasty can reach its third-generation ending using only earned resources and legal choices',()=>{
  const s=campaign();conquer(s);let profile=E.reconcileCards(s,E.freshCardProfile()).profile;
  freeCourt(s);assert.equal(E.succeed(s),true);
  for(let turns=0;turns<60&&!s.campaign.ended;turns++){
    settle(s);profile=E.reconcileCards(s,profile).profile;
    if(!E.loadoutInfo(s).sealed)assert.equal(E.sealLoadout(s,['ancestor-lantern','kindly-court','household-ledger']),true);
    const r=person(s,s.ruler),kids=E.children(s).filter(p=>!['Deceased','Rebel'].includes(p.role)&&!p.exiled).sort((a,b)=>b.age-a.age);
    if(!kids.length)assert.equal(E.birth(s),true,s.last);
    if(!s.heir&&kids.some(p=>p.age>=16)&&s.court)assert.equal(E.chooseHeir(s,kids.find(p=>p.age>=16).id),true);
    const heir=person(s,s.heir);
    if(s.generation<3&&heir?.age>=18&&s.court)assert.equal(E.succeed(s),true);
    for(const p of s.people)if(p.id!==s.ruler&&p.resentment>=60&&E.familyActionInfo(s,'honor',p.id).allowed)assert.equal(E.honor(s,p.id),true);
    nextYear(s);
  }
  assert.ok(s.campaign.won&&s.campaign.ended,'Legal dynasty did not reach its ending');assert.ok(s.generation>=3);assert.ok(person(s,s.ruler).age>=30);assert.ok(s.people.length>=6);checkState(s);
});

test('legal landmark and expedition journey reveals sites, unlocks cards, returns loot and preserves yearly blockers',()=>{
  const s=campaign();conquer(s);E.selectArmy(s,'willow');let profile=E.freshCardProfile();
  for(const type of ['shrine','watchtower','caravan']){
    const poi=s.pois.find(p=>p.type===type&&!p.done);travel(s,poi,1);readyArmy(s,2);act(s,()=>E.visit(s,poi.id),{response:true});profile=E.reconcileCards(s,profile).profile;
  }
  for(const id of ['riverglass-ward','watchful-paths','caravan-logistics'])assert.ok(profile.unlocked.includes(id));
  const ruin=reachRuin(s);if(person(s,s.ruler).injury||person(s,s.ruler).stress>=90){freeCourt(s);assert.equal(E.recover(s,s.ruler,'rest'),true);}
  assert.equal(E.startExpedition(s,ruin.id,[s.ruler]),true);E.npc(s);const year=s.year;assert.equal(E.endYear(s),false);assert.equal(s.year,year,'Blocked year consumed time');
  act(s,()=>E.expeditionChoice(s,'push'),{response:true});act(s,()=>E.expeditionChoice(s,'push'),{response:true});const gold=s.gold,loot=s.expedition.loot;
  assert.equal(E.expeditionChoice(s,'return'),true);assert.ok(s.gold>=gold+loot);assert.equal(s.expedition,null);assert.ok(s.heirlooms.length>=2);
  profile=E.reconcileCards(s,profile).profile;assert.ok(profile.unlocked.includes('far-horizons'));nextYear(s);checkState(s);
});

test('legal diplomacy is affordable, enforces peace and returns a court ward after the advertised term',()=>{
  const s=campaign();conquer(s);freeCourt(s,3);const ren=person(s,'ren');
  // A designated heir cannot be sent away, so use the adult governor-aged sibling.
  while(person(s,'aki').age<18)nextYear(s);freeCourt(s,3);
  assert.equal(E.diplomacy(s,'cedar','trade'),true);assert.equal(E.diplomacy(s,'cedar','truce'),true);assert.equal(E.diplomacy(s,'cedar','hostage'),true);
  const guest=s.people.find(p=>p.guestOf==='cedar');assert.ok(guest);assert.notEqual(guest.id,ren.id);const departure=s.year;
  assert.equal(E.assignRole(s,guest.id,'Diplomat'),false,'A relative abroad accepted a home appointment');
  nextYear(s);nextYear(s);assert.ok(guest.awayUntil>=s.year);nextYear(s);assert.equal(s.year,departure+3);assert.equal(guest.guestOf,undefined);assert.equal(guest.awayUntil,undefined);
  checkState(s);
});

test('a relative exploring a ruin cannot simultaneously leave as a foreign court ward',()=>{
  const s=campaign();conquer(s);const ruin=reachRuin(s);freeCourt(s);E.chooseHeir(s,'aki');freeCourt(s);
  assert.equal(E.startExpedition(s,ruin.id,['hana','ren']),true);const before=clone(s);
  assert.equal(E.campaignActionInfo(s,'hostage','cedar').allowed,false);assert.equal(E.diplomacy(s,'cedar','hostage'),false);assert.deepEqual(s,before,'Rejected diplomatic action changed resources');
  assert.equal(E.expeditionChoice(s,'return'),true);assert.equal(E.campaignActionInfo(s,'hostage','cedar').allowed,true);assert.equal(E.diplomacy(s,'cedar','hostage'),true);assert.equal(person(s,'ren').guestOf,'cedar');
});

test('a commander accompanying another army’s expedition cannot move their own army simultaneously',()=>{
  const s=campaign();conquer(s);freeCourt(s);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);E.selectArmy(s,'willow');const ruin=reachRuin(s);
  assert.equal(E.startExpedition(s,ruin.id,['hana','ren'],'willow'),true);const second=s.armies.find(a=>a.leaderId==='ren');
  assert.deepEqual(E.reachable(s,second.id),[],'An underground commander can still issue map orders');
  const before=clone(s);for(const d of directions)assert.equal(E.act(s,second.x+d.x,second.y+d.y,second.id),false);assert.deepEqual(s,before,'Invalid order spent resources or changed the map');
  assert.equal(E.expeditionChoice(s,'return'),true);assert.ok(E.reachable(s,second.id).length>0);const destination=directions.map(d=>({x:second.x+d.x,y:second.y+d.y})).find(p=>E.legal(s,p.x,p.y,second.id));assert.ok(destination);assert.equal(E.act(s,destination.x,destination.y,second.id),true);
});

test('an expedition member cannot be recruited into a new army until returning',()=>{
  const s=campaign();conquer(s);freeCourt(s);const ruin=reachRuin(s);assert.equal(E.startExpedition(s,ruin.id,['hana','ren'],'willow'),true);
  const before=clone(s);assert.equal(E.recruitArmy(s,'ren','willow-home'),false);assert.deepEqual(s,before,'Invalid recruitment changed the household or treasury');
  assert.equal(E.expeditionChoice(s,'return'),true);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.ok(s.armies.some(a=>a.leaderId==='ren'));
});

test('the SVG fallback does not disclose an unexplored road through a visible road connection',()=>{
  const s=E.fresh({fog:true});const visible={x:6,y:0},hidden={x:7,y:0};s.explored=[`${visible.x},${visible.y}`];
  assert.ok(!s.armies.some(a=>a.x===hidden.x&&a.y===hidden.y));assert.ok(!s.cities.some(c=>c.owner==='you'&&c.x===hidden.x&&c.y===hidden.y));
  const road=s.map.find(t=>t.x===visible.x&&t.y===visible.y),neighbour=s.map.find(t=>t.x===hidden.x&&t.y===hidden.y);road.terrain='plain';road.road=true;neighbour.terrain='plain';neighbour.road=false;
  const withoutRoad=clone(s),withRoad=clone(s);withRoad.map.find(t=>t.x===hidden.x&&t.y===hidden.y).road=true;
  const before=clone(withRoad);assert.equal(renderMap(withRoad),renderMap(withoutRoad),'Visible SVG geometry reveals a hidden neighbour’s road');assert.deepEqual(withRoad,before,'Rendering changed the campaign');
});
