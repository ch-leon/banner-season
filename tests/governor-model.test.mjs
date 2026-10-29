import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';
import * as E from '../dist/engine.mjs';
import {ensureRealm, applyRealmYear} from '../dist/realm.mjs';
import {initializeCharacterKnowledge, characterKnowledgeView, observeCharacterKnowledge} from '../dist/knowledge.mjs';

const clone=x=>structuredClone(x),item=s=>s.appointments.items.find(a=>a.kind==='govern'),post=s=>s.cities.find(c=>c.id==='post'),p=s=>s.people.find(p=>p.id==='relative');
function fixture() {
  const s={mapSize:7,year:1,nextId:1,ruler:'ruler',generation:1,gold:200,court:3,rng:123,settings:{fog:false,actions:8},campaign:{ended:false},log:[],last:'',
    people:[{id:'ruler',name:'Ruler',age:40,role:'Ruler',attrs:{martial:3,leadership:3,stewardship:3,diplomacy:3}},
      {id:'relative',name:'Relative',age:25,role:'Child',trait:'Thoughtful',attrs:{martial:3,leadership:3,stewardship:6,diplomacy:3},bonds:{ruler:10},resentment:0,injury:0,stress:0},
      {id:'other',name:'Other',age:25,role:'Child',attrs:{martial:3,leadership:3,stewardship:3,diplomacy:3}}],
    armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8}],enemies:[],rivals:[],cities:[
      {id:'home',name:'Home',x:0,y:0,owner:'you',guard:35,specialty:'balanced',governorId:null,history:[]},
      {id:'post',name:'Post',x:3,y:3,owner:'you',guard:35,specialty:'balanced',governorId:null,history:[]}],
    map:[],explored:[],heirlooms:[],pois:[],quests:[]};
  for(let y=0;y<7;y++)for(let x=0;x<7;x++)s.map.push({x,y,terrain:'plain',road:false});
  s.explored=s.map.map(t=>`${t.x},${t.y}`);ensureRealm(s);return s;
}
function appoint(s,options={}){assert.equal(A.appointGovernor(s,'relative','post',options),true);return item(s);}
function deliver(s){const o=s.appointments.orders.find(o=>o.status==='pending');s.year=Math.max(s.year,o.arrivalYear);assert.equal(A.applyAppointmentOrder(s,o),true);return o;}
function step(s,hooks={}){return A.appointmentStep(s,hooks)[0];}
function atPost(s,{budget=60,priority='town',risk='balanced'}={}) {
  appoint(s,{budget,priority,risk});deliver(s);
  while(post(s).governorId!=='relative'&&item(s).actor.ap>0)step(s);
  assert.equal(post(s).governorId,'relative');return item(s);
}
function hostile(s,{id='raiders',hp=20,x=post(s).x+1,y=post(s).y,faction='bandits'}={}){const e={id,name:'Raiders',x,y,hp,faction};s.enemies.push(e);return e;}
function valid(s){const before=clone(s);A.ensureAppointments(s,{validate:true});assert.deepEqual(s,before);}

test('a governor begins at their physical location, travels personally, and installs only on exact-tile arrival',()=>{
  const s=fixture(),armyCount=s.armies.length,a=appoint(s,{budget:60});
  assert.deepEqual(a.actor,{x:0,y:0,ap:8,year:1});assert.equal(a.armyId,null);assert.equal(a.kind,'govern');assert.equal(p(s).role,'Child');assert.equal(post(s).governorId,null);assert.equal(s.gold,140);
  deliver(s);assert.equal(p(s).role,'Governor');assert.equal(post(s).governorId,null);
  const r=step(s);assert.equal(r.action,'travel');assert.equal(a.actor.ap,7);assert.equal(post(s).governorId,null);
  while(a.actor.x!==3||a.actor.y!==3)step(s);
  assert.equal(post(s).governorId,null);const before=a.actor.ap;assert.equal(step(s).action,'arrive');assert.equal(a.actor.ap,before-1);assert.equal(post(s).governorId,'relative');assert.equal(s.armies.length,armyCount);valid(s);
});

test('personal movement pays real forest costs and cannot enter a blockaded town',()=>{
  const s=fixture();post(s).x=2;post(s).y=0;
  for(const t of s.map)if(t.y!==0)t.terrain='mountain';s.map.find(t=>t.x===1&&t.y===0).terrain='forest';
  const a=appoint(s,{budget:0});deliver(s);assert.equal(step(s).action,'travel');assert.deepEqual([a.actor.x,a.actor.y,a.actor.ap],[1,0,6]);
  s.armies.push({id:'blockade',leaderId:'other',x:2,y:0,hp:100,ap:8});const r=step(s);assert.equal(r.outcome,'inability');assert.equal(a.actor.x,1);assert.equal(a.actor.ap,5);assert.equal(post(s).governorId,null);
});

test('menus, delivery, repeated directions and reappointment cannot refill the same annual AP',()=>{
  const s=fixture(),a=atPost(s,{budget:0}),ap=a.actor.ap,before=clone(s);
  for(let i=0;i<20;i++)A.appointmentsView(s);assert.deepEqual(s,before);
  assert.equal(A.appointGovernor(s,'relative','post'),false);assert.equal(a.actor.ap,ap);
  assert.equal(A.reviseAppointment(s,a.id,{priority:'people'}),true);deliver(s);assert.equal(a.actor.ap,ap);
  assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);assert.equal(a.actor.ap,ap);
  while(a.status!=='ended'&&a.actor.ap>0)step(s);
  assert.equal(a.status,'ended');const remaining=a.actor.ap;
  assert.equal(A.appointGovernor(s,'relative','post',{budget:0}),true);deliver(s);assert.equal(a.actor.ap,remaining);
  while(a.actor.ap>0)step(s);assert.equal(step(s),undefined);
  assert.equal(A.refreshGovernorActions(s,a),false);s.year++;assert.equal(A.refreshGovernorActions(s,a),true);assert.equal(a.actor.ap,8);assert.equal(A.refreshGovernorActions(s,a),false);valid(s);
});

test('eligibility rejects minors, armies, guests, absences, hostile towns and occupied posts without spending',()=>{
  const changes=[s=>p(s).age=17,s=>p(s).guestOf='cedar',s=>p(s).awayUntil=1,s=>p(s).exiled=true,s=>p(s).role='Rebel',s=>s.expedition={party:['relative']},s=>s.armies.push({id:'banner',leaderId:'relative',x:0,y:1,hp:70,ap:8}),s=>post(s).owner='bandits',s=>post(s).governorId='other'];
  for(const change of changes){const s=fixture();change(s);const before=clone(s);assert.equal(A.appointGovernor(s,'relative','post'),false);assert.deepEqual(s,before);}
  const s=fixture();appoint(s);const before=clone(s);assert.equal(A.appointGovernor(s,'other','post'),false);assert.deepEqual(s,before);
});

test('project choices use reserved resources, real realm slots and the existing two-year completion',()=>{
  const s=fixture(),a=atPost(s),central=s.gold,ap=a.actor.ap;
  const r=step(s);assert.equal(r.action,'build');assert.equal(s.realm.towns.post.project.id,'watchpost');assert.equal(a.actor.ap,ap-2);assert.equal(a.spent,25);assert.equal(a.funds,35);assert.equal(s.gold,central);assert.match(r.reason,/town priority.*Thoughtful/);
  s.year=2;applyRealmYear(s);assert.equal(s.realm.towns.post.project.remaining,1);s.year=3;applyRealmYear(s);assert.equal(s.realm.towns.post.project,null);assert.deepEqual(s.realm.towns.post.built,['watchpost']);
  A.refreshGovernorActions(s,a);step(s);assert.equal(s.realm.towns.post.project.id,'granary');assert.equal(a.spent,45);valid(s);
  const people=fixture();atPost(people,{priority:'people'});step(people);assert.equal(people.realm.towns.post.project.id,'infirmary');
  const ambitious=fixture();p(ambitious).trait='Ambitious';atPost(ambitious);step(ambitious);assert.equal(ambitious.realm.towns.post.project.id,'market');
});

test('administration earns one bounded annual reward and no automatic per-pulse income',()=>{
  const s=fixture(),a=atPost(s,{budget:0}),central=s.gold;
  assert.equal(step(s).action,'administer');assert.equal(s.gold,central+3);assert.equal(a.managedYear,1);
  while(a.actor.ap>0)step(s);assert.equal(s.gold,central+3);
  s.year=2;A.refreshGovernorActions(s,a);assert.equal(step(s).action,'administer');assert.equal(s.gold,central+6);valid(s);
});

test('a delayed reduction cannot undo construction spending incurred during transit',()=>{
  const s=fixture(),a=atPost(s),central=s.gold;
  assert.equal(A.reviseAppointment(s,a.id,{budget:0,arrivalYear:2}),true);assert.equal(s.gold,central);
  assert.equal(step(s).action,'build');assert.equal(a.spent,25);assert.equal(a.budget,60);valid(s);
  deliver(s);assert.deepEqual([a.budget,a.spent,a.funds,s.gold],[25,25,0,central+35]);assert.match(a.history.at(-1).result,/already consumed/);valid(s);
});

test('known hostile forces preempt economy; a governor uses the existing garrison hook and paid fortification',()=>{
  const s=fixture(),a=atPost(s),enemy=hostile(s);const guard=post(s).guard;
  const r=step(s,{governDefend(s,a,e){a.actor.ap-=2;post(s).guard-=4;e.hp-=10;return true;}});
  assert.equal(r.action,'defend');assert.equal(post(s).guard,guard-4);assert.equal(enemy.hp,10);assert.equal(a.spent,0);assert.equal(s.realm.towns.post.project,null);
  const fort=fixture(),b=atPost(fort);post(fort).guard=35;hostile(fort,{hp:1,x:5,y:3});const gold=fort.gold;
  assert.equal(step(fort).action,'fortify');assert.equal(post(fort).guard,40);assert.equal(b.spent,10);assert.equal(b.funds,50);assert.equal(fort.gold,gold);valid(fort);
});

test('risk, skills, relationships and traits give concrete refuge, hold and refusal decisions',()=>{
  const s=fixture(),a=atPost(s,{risk:'bold'});p(s).resentment=80;p(s).bonds.ruler=-10;hostile(s,{hp:100});const r=step(s);
  assert.equal(r.outcome,'refusal');assert.equal(r.action,'retreat');assert.match(r.reason,/resentment 80, ruler bond -10/);assert.equal(post(s).guard,35);
  const hold=fixture();p(hold).trait='Steadfast';p(hold).attrs.leadership=12;p(hold).attrs.martial=12;atPost(hold,{risk:'bold'});hostile(hold,{hp:70,x:5,y:3});assert.equal(step(hold).action,'fortify');
});

test('care is personal, costs AP once per year, and never occurs during a known attack',()=>{
  const s=fixture(),a=atPost(s,{budget:0});p(s).injury=2;p(s).stress=30;const before=a.actor.ap;
  assert.equal(step(s).action,'rest');assert.deepEqual([p(s).injury,p(s).stress,a.actor.ap,a.actor.restedYear],[1,15,before-2,1]);
  const second=step(s);assert.notEqual(second.action,'rest');assert.equal(p(s).injury,1);
  const attack=fixture();atPost(attack);p(attack).injury=2;hostile(attack);assert.equal(step(attack).action,'retreat');assert.equal(p(attack).injury,2);
});

test('post loss never teleports the governor; removal clears authority only on delivery and recall is physical',()=>{
  const s=fixture(),a=atPost(s,{budget:0}),before=clone(a.actor);post(s).owner='bandits';post(s).governorId=null;p(s).role='Child';
  const lost=step(s);assert.equal(lost.action,'retreat');assert.equal(a.status,'active');assert.equal(a.actor.ap,before.ap-1);assert.ok(Math.abs(a.actor.x-before.x)<=1&&Math.abs(a.actor.y-before.y)<=1);
  s.year=2;A.refreshGovernorActions(s,a);assert.equal(A.endAppointment(s,a.id,false,{arrivalYear:3}),true);assert.equal(a.status,'active');deliver(s);assert.equal(a.status,'holding');assert.equal(p(s).role,'Child');
  const pos={x:a.actor.x,y:a.actor.y};step(s);assert.deepEqual({x:a.actor.x,y:a.actor.y},pos);
  assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);
  while(a.actor.ap>0&&a.status!=='ended')step(s);
  assert.equal(a.status,'ended');assert.ok(Math.max(a.actor.x,a.actor.y)<=1);assert.equal(p(s).role,'Child');valid(s);
});

test('death, rebellion and inheritance settle the same field ledger without resurrection',()=>{
  for(const role of ['Deceased','Rebel','Exiled']){
    const s=fixture(),a=atPost(s);assert.equal(A.reviseAppointment(s,a.id,{budget:90,arrivalYear:2}),true);p(s).role=role;step(s);
    assert.deepEqual([a.status,a.funds,a.spent],['ended',0,60]);assert.equal(post(s).governorId,null);deliver(s);assert.equal(s.gold,140);assert.equal(a.status,'ended');valid(s);
  }
  const s=fixture(),a=atPost(s);s.ruler='relative';step(s);assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(s.gold,200);assert.equal(post(s).governorId,null);
});

test('governor schema rejects malformed nested actors, years, duplicate people and town responsibilities without repair',()=>{
  const good=fixture();atPost(good);valid(good);
  const changes=[s=>item(s).actor=null,s=>item(s).actor.ap=-1,s=>item(s).actor.ap=9,s=>item(s).actor.x=99,s=>delete item(s).actor.year,s=>item(s).actor.year=2,s=>item(s).actor.restedYear=-1,s=>item(s).managedYear=2,s=>item(s).armyId='spawned',s=>{const a=clone(item(s));a.id='duplicate';a.personId='other';s.appointments.items.push(a);},s=>item(s).history[0].action='free-income'];
  for(const change of changes){const s=clone(good);change(s);const before=clone(s);assert.throws(()=>A.ensureAppointments(s,{validate:true}),/appointments/i);assert.deepEqual(s,before);}
});

test('paired unseen worlds produce the same governor decision and retain the same personal knowledge',()=>{
  const first=fixture();initializeCharacterKnowledge(first,{newCampaign:true});appoint(first,{budget:0});deliver(first);
  const second=clone(first);
  post(first).owner='bandits';post(first).guard=1;post(second).guard=60;
  first.map.find(t=>t.x===6&&t.y===6).terrain='water';second.map.find(t=>t.x===6&&t.y===6).terrain='forest';
  hostile(first,{x:6,y:6,hp:100});hostile(second,{x:5,y:6,hp:1});
  const firstAction=step(first),secondAction=step(second);
  assert.deepEqual(firstAction,secondAction);assert.deepEqual(item(first).actor,item(second).actor);assert.deepEqual(characterKnowledgeView(first,'relative'),characterKnowledgeView(second,'relative'));
  assert.equal(characterKnowledgeView(first,'relative').towns.find(c=>c.id==='post').owner,'you');assert.equal(firstAction.action,'travel');
});

test('governor observations follow the actor rather than the assigned destination',()=>{
  const s=fixture();initializeCharacterKnowledge(s,{newCampaign:true});const a=appoint(s,{budget:0});deliver(s);
  hostile(s,{x:4,y:3,hp:20});observeCharacterKnowledge(s,'relative');assert.equal(characterKnowledgeView(s,'relative').enemies.length,0);
  step(s);assert.deepEqual([a.actor.x,a.actor.y],[1,1]);observeCharacterKnowledge(s,'relative');assert.equal(characterKnowledgeView(s,'relative').enemies.length,0);
  step(s);observeCharacterKnowledge(s,'relative');assert.equal(characterKnowledgeView(s,'relative').enemies[0].id,'raiders');
});

test('holding governors have no administrative or garrison authority, but can flee a personal threat',()=>{
  const s=fixture(),a=atPost(s);assert.ok(A.appointmentForPerson(s,'relative'));
  assert.equal(A.endAppointment(s,a.id),true);deliver(s);assert.equal(post(s).governorId,null);assert.equal(a.funds,0);
  const before=s.gold;assert.equal(step(s).action,'wait');assert.equal(s.gold,before);assert.equal(a.managedYear,undefined);
  hostile(s);let used=false;const r=step(s,{governDefend(){used=true;return true;}});assert.equal(r.action,'retreat');assert.equal(used,false);assert.equal(s.gold,before);assert.equal(s.realm.towns.post.project,null);
});

test('governor retaliation uses received political knowledge, never unseen current treaties',()=>{
  const s=fixture();s.rivals=[{id:'cedar',name:'Cedar',truceUntil:0,relation:0}];initializeCharacterKnowledge(s,{newCampaign:true});const a=atPost(s,{budget:0});
  hostile(s,{faction:'cedar'});const other=clone(s);s.rivals[0].truceUntil=99;
  const defend=(s,a,e)=>{a.actor.ap-=2;return true;};assert.equal(step(s,{governDefend:defend}).action,'defend');assert.equal(step(other,{governDefend:defend}).action,'defend');
  assert.equal(characterKnowledgeView(s,'relative').rivals[0].truceUntil,0);
  // The ruler's received political record is then carried by the next immutable direction.
  s.characterKnowledge.records.ruler.politics.cedar.facts.truceUntil=99;
  assert.equal(A.reviseAppointment(s,a.id,{risk:'bold'}),true);deliver(s);
  assert.equal(characterKnowledgeView(s,'relative').rivals[0].truceUntil,99);assert.notEqual(step(s,{governDefend:defend}).action,'defend');
});


test('an installed governor vacates the office on retreat while retaining the responsibility',()=>{
  const s=fixture(),a=atPost(s,{risk:'cautious'});hostile(s,{hp:100});assert.equal(step(s).action,'retreat');
  assert.equal(post(s).governorId,null);assert.equal(a.status,'active');assert.equal(p(s).role,'Governor');
});

test('couriers cannot replace a governor appointed during transit and refunds remain conserved',()=>{
  const pending=fixture(),a=appoint(pending,{budget:60,arrivalYear:2});post(pending).governorId='other';deliver(pending);
  assert.equal(pending.appointments.orders[0].status,'cancelled');assert.equal(a.status,'ended');assert.equal(post(pending).governorId,'other');assert.equal(pending.gold,200);valid(pending);
  const s=fixture(),b=atPost(s,{budget:60});assert.equal(A.reviseAppointment(s,b.id,{cityId:'home',budget:90,arrivalYear:2}),true);
  s.cities[0].governorId='other';const prior=post(s).governorId;deliver(s);
  assert.equal(s.appointments.orders.at(-1).status,'cancelled');assert.equal(b.cityId,'post');assert.equal(post(s).governorId,prior);assert.equal(b.budget,60);assert.equal(b.funds,60);assert.equal(s.gold,140);valid(s);
});

test('a physical journey that encounters a newly occupied office returns authority without stealing it',()=>{
  const s=fixture(),a=appoint(s,{budget:60});deliver(s);post(s).governorId='other';
  while(a.actor.x!==3||a.actor.y!==3)step(s);const r=step(s);
  assert.equal(r.outcome,'inability');assert.equal(a.status,'holding');assert.equal(post(s).governorId,'other');assert.equal(p(s).role,'Child');assert.equal(s.gold,200);valid(s);
});

test('fresh engine integration travels, starts a real realm project, reloads each stage and refreshes only next year',()=>{
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=200;
  for(const tile of s.map){tile.terrain='plain';tile.road=true;}s.cities.find(c=>c.id==='mossfield').owner='you';
  const count=s.armies.length;assert.equal(E.issueGovernor(s,'ren','mossfield',{budget:60}),true);
  const a=s.appointments.items[0],location=E.personLocation(s,'ren');assert.deepEqual([location.x,location.y],[1,8]);
  for(let i=0;i<8;i++){assert.equal(E.scheduleStep(s),true);const before=clone(s);const loaded=E.migrate(s);assert.deepEqual(s,before);assert.deepEqual(loaded.appointments,s.appointments);}
  assert.equal(a.actor.ap,0);assert.equal(s.armies.length,count);assert.equal(s.cities.find(c=>c.id==='mossfield').governorId,'ren');assert.equal(s.realm.towns.mossfield.project.remaining,2);
  assert.equal(E.endYear(s),true);assert.equal(a.actor.year,2);assert.equal(a.actor.ap,8);assert.equal(s.realm.towns.mossfield.project.remaining,1);assert.doesNotThrow(()=>E.migrate(s));
});


test('foreign visits suspend personal actions without granting a fresh allowance',()=>{
  const s=fixture(),a=appoint(s,{budget:0});deliver(s);p(s).guestOf='cedar';const before=clone(a.actor);
  assert.equal(step(s),undefined);assert.deepEqual(a.actor,before);p(s).guestOf=null;step(s);assert.equal(a.actor.ap,before.ap-1);
});
