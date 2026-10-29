import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';
import {initializeCharacterKnowledge, characterKnowledgeView} from '../dist/knowledge.mjs';

const clone=s=>structuredClone(s),army=s=>s.armies.find(a=>a.leaderId==='relative'),item=s=>s.appointments.items[0],hero=s=>s.people.find(p=>p.id==='relative');
function fixture({fog=false,at=4}={}) {
  const s={mapSize:9,year:1,nextId:1,ruler:'ruler',generation:1,gold:200,court:3,rng:123,settings:{fog,actions:8},campaign:{ended:false},log:[],last:'',
    people:[{id:'ruler',name:'Ruler',age:40,role:'Ruler',attrs:{martial:3,leadership:3,stewardship:3,diplomacy:3}},
      {id:'relative',name:'Relative',age:25,role:'Commander',trait:'Steadfast',attrs:{martial:4,leadership:4,stewardship:3,diplomacy:3},bonds:{ruler:10},resentment:0,injury:0,stress:0}],
    armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8},{id:'relative-army',leaderId:'relative',x:at,y:at,hp:100,ap:8}],
    enemies:[],rivals:[],cities:[{id:'base',name:'Base',x:0,y:0,owner:'you',guard:35,specialty:'balanced',governorId:null,history:[]}],
    map:[],explored:[],pois:[],heirlooms:[],quests:[],expedition:null};
  for(let y=0;y<9;y++)for(let x=0;x<9;x++)s.map.push({x,y,terrain:'plain',road:false});
  s.explored=fog?['0,0','1,1']:s.map.map(t=>`${t.x},${t.y}`);return s;
}
const hooks={
  move(s,a,x,y){const t=s.map.find(t=>t.x===x&&t.y===y),cost=t.terrain==='forest'&&!t.road?2:1;if(a.ap<cost)return false;a.ap-=cost;a.x=x;a.y=y;return true;},
  survey(s,a){army(s).ap-=2;return true;},
  rest(s,a){a.ap-=2;a.restedYear=s.year;a.hp=Math.min(100,a.hp+12);hero(s).injury=Math.max(0,hero(s).injury-1);return true;},
  reinforce(s,a){a.ap-=2;a.hp=Math.min(100,a.hp+35);return true;},
  battle(s,a,e){a.ap-=2;e.hp=Math.max(0,e.hp-20);a.hp-=5;return true;},
  discover(s,a,poi){army(s).ap-=2;s.pois.find(p=>p.id===poi.id).done=true;return true;},
  enterRuin(s,a,poi){army(s).ap-=2;a.expedition={poiId:poi.id,armyId:a.armyId,party:[a.personId],depth:0,loot:0,risk:10,findings:[]};return true;},
  ruinChoice(s,a,choice){army(s).ap--;if(choice==='push'){a.expedition.depth++;a.expedition.loot+=10;a.expedition.findings.push(`Depth ${a.expedition.depth}`);}else{s.gold+=a.expedition.loot;if(a.expedition.depth)s.pois.find(p=>p.id===a.expedition.poiId).done=true;a.expedition=null;}return true;},
  explorationForecast(){return {danger:10,deathRisk:0};}
};
function appoint(s,options={}){assert.equal(A.appointExplorer(s,'relative','base',{objective:{x:4,y:4,radius:2},...options}),true);return item(s);}
function deliver(s){const o=s.appointments.orders.find(o=>o.status==='pending');s.year=Math.max(s.year,o.arrivalYear);assert.equal(A.applyAppointmentOrder(s,o),true);return o;}
function step(s,more={}){return A.appointmentStep(s,{...hooks,...more})[0];}
function ready(s,options={}){const a=appoint(s,options);deliver(s);return a;}
function poi(s,type='ruin',at=4){const p={id:`${type}-site`,name:`Known ${type}`,type,x:at,y:at,done:false};s.pois.push(p);return p;}
function valid(s){const before=clone(s);A.ensureAppointments(s,{validate:true});assert.deepEqual(s,before);}

test('exploration delegates an existing adult army with immutable objective, escrow and no new AP',()=>{
  const s=fixture(),objective={x:4,y:4,radius:2},count=s.armies.length,a=appoint(s,{objective,budget:30,arrivalYear:2});
  objective.x=0;assert.equal(a.objective.x,4);assert.equal(s.appointments.orders[0].direction.objective.x,4);assert.equal(s.gold,170);assert.equal(army(s).ap,8);assert.equal(s.armies.length,count);assert.equal(A.appointmentFor(s,a.armyId),a);
  assert.equal(step(s),undefined);const before=clone(s);for(let i=0;i<10;i++)A.appointmentsView(s);assert.deepEqual(s,before);
  deliver(s);assert.equal(army(s).ap,8);assert.equal(s.appointments.orders[0].receivedYear,2);valid(s);
});

test('formal surveys cost 2 AP and 5 escrow even when all terrain is already personally known',()=>{
  const s=fixture(),a=ready(s),gold=s.gold;
  assert.equal(a.surveyed.length,0);const r=step(s);assert.equal(r.action,'survey');assert.equal(army(s).ap,6);assert.equal(a.spent,5);assert.equal(a.funds,25);assert.equal(s.gold,gold);assert.equal(a.surveyed.length,25);
  assert.equal(step(s).action,'wait');assert.equal(a.status,'active');assert.equal(a.completedYear,1);const spent=a.spent;
  while(army(s).ap>0)step(s);assert.equal(step(s),undefined);assert.equal(a.spent,spent);assert.equal(army(s).ap,0);
  assert.equal(A.endAppointment(s,a.id),true);deliver(s);assert.equal(a.status,'holding');assert.equal(a.funds,0);valid(s);
});

test('failed, unaffordable or single-AP surveys never create survey evidence or spend authority',()=>{
  for(const budget of [0,4]){const s=fixture(),a=ready(s,{budget});assert.equal(step(s).outcome,'inability');assert.equal(a.surveyed.length,0);assert.equal(a.spent,0);}
  const s=fixture(),a=ready(s);army(s).ap=1;assert.equal(step(s).outcome,'inability');assert.equal(a.surveyed.length,0);assert.equal(a.spent,0);assert.equal(army(s).ap,0);
  const failed=fixture(),b=ready(failed);assert.equal(step(failed,{survey:()=>false}).outcome,'inability');assert.equal(b.surveyed.length,0);assert.equal(b.spent,0);assert.equal(army(failed).ap,7);
});

test('known frontiers lead toward the objective and never turn neutral or hostile settlements into conquest',()=>{
  const s=fixture({fog:true,at:1}),a=ready(s,{objective:{x:6,y:6,radius:2}});
  for(let i=0;i<5;i++)assert.equal(step(s).action,'travel');assert.deepEqual([army(s).x,army(s).y],[6,6]);assert.equal(a.surveyed.length,0);assert.equal(step(s).action,'survey');assert.equal(a.surveyed.length,25);
  const blocked=fixture({at:0});for(const t of blocked.map)if(t.y!==0)t.terrain='mountain';blocked.cities.push({id:'neutral',name:'Neutral',owner:'neutral',x:2,y:0});
  ready(blocked,{objective:{x:6,y:0,radius:2}});for(let i=0;i<8;i++)step(blocked);assert.ok(army(blocked).x<2);assert.equal(blocked.cities[1].owner,'neutral');assert.match(item(blocked).history.at(-1).reason,/known terrain|survey|authority/);
});

test('objective clipping is geometric and no travel or ordinary observation counts as survey',()=>{
  const s=fixture({at:0}),a=ready(s,{objective:{x:0,y:0,radius:2}});assert.equal(A.explorationArea(s,a.objective).length,9);assert.equal(a.surveyed.length,0);
  step(s);assert.equal(a.surveyed.length,9);assert.deepEqual(new Set(a.surveyed),new Set(A.explorationArea(s,a.objective)));valid(s);
});

test('objective revisions reset only on delivery; equivalent objectives and repeated commands are inert',()=>{
  const s=fixture(),a=ready(s);step(s);const surveyed=clone(a.surveyed),ap=army(s).ap;
  assert.equal(A.reviseAppointment(s,a.id,{objective:{radius:2,y:4,x:4}}),false);assert.equal(A.appointExplorer(s,'relative','base',{objective:{x:4,y:4,radius:2}}),false);assert.equal(army(s).ap,ap);
  assert.equal(A.reviseAppointment(s,a.id,{risk:'bold'}),true);deliver(s);assert.deepEqual(a.surveyed,surveyed);step(s);assert.equal(a.completedYear,1);
  assert.equal(A.reviseAppointment(s,a.id,{objective:{x:7,y:7,radius:2},arrivalYear:2}),true);assert.deepEqual(a.surveyed,surveyed);assert.equal(a.completedYear,1);deliver(s);assert.deepEqual(a.surveyed,[]);assert.equal(a.completedYear,undefined);assert.equal(a.objective.x,7);assert.equal(army(s).ap,ap-1);valid(s);
});

test('survey completion preserves budget/risk/priority revision semantics without new spending',()=>{
  const s=fixture(),a=ready(s);step(s);step(s);const spent=a.spent;poi(s,'shrine');
  assert.equal(A.reviseAppointment(s,a.id,{priority:'discoveries',budget:60}),true);deliver(s);step(s);assert.equal(a.completedYear,1);assert.equal(a.spent,spent);assert.equal(s.pois[0].done,false);valid(s);
});

test('discoveries priority visits only personally known sites en route or inside the objective',()=>{
  const s=fixture(),site=poi(s,'shrine'),a=ready(s,{priority:'discoveries'});const gold=s.gold;
  assert.equal(step(s).action,'discover');assert.equal(site.done,true);assert.equal(a.spent,5);assert.equal(army(s).ap,6);assert.equal(s.gold,gold);
  const survey=fixture();poi(survey,'shrine');ready(survey,{priority:'survey'});assert.equal(step(survey).action,'survey');assert.equal(survey.pois[0].done,false);
  const hidden=fixture({at:1});poi(hidden,'shrine',8);ready(hidden,{priority:'discoveries'});assert.notEqual(step(hidden).action,'discover');
});

for(const [risk,max] of [['cautious',1],['balanced',2],['bold',4]])test(`${risk} ruin judgement reserves return AP and limits depth ${max}`,()=>{
  const s=fixture(),site=poi(s),a=ready(s,{priority:'discoveries',risk,budget:30});const rulerEx={poiId:'ruler-ruin',party:['ruler'],loot:99};s.expedition=rulerEx;
  assert.equal(step(s).action,'enter');assert.equal(a.spent,5);assert.equal(army(s).ap,6);
  for(let i=0;i<max;i++){assert.equal(step(s).action,'push');assert.equal(a.expedition.depth,i+1);}
  assert.equal(step(s).action,'return');assert.equal(a.expedition,null);assert.equal(site.done,true);assert.equal(s.expedition,rulerEx);assert.equal(s.expedition.loot,99);assert.ok(army(s).ap>=1);valid(s);
});

test('ruin choices adapt to wounds, supplies, known attacks, forecast and delivered revisions',()=>{
  const changes=[s=>hero(s).injury=2,s=>item(s).funds=0,s=>s.enemies.push({id:'attack',faction:'bandits',hp:90,x:5,y:4}),s=>{A.reviseAppointment(s,item(s).id,{objective:{x:5,y:5,radius:2}});deliver(s);}];
  for(const change of changes){const s=fixture();poi(s);const a=ready(s,{priority:'discoveries',risk:'bold'});step(s);change(s);assert.equal(step(s).action,'return');assert.equal(a.expedition,null);assert.equal(a.expeditionReturn,undefined);}
  const s=fixture();poi(s);ready(s,{priority:'discoveries'});step(s);assert.equal(step(s,{explorationForecast:()=>({danger:90,deathRisk:20})}).action,'return');
});

test('removal and recall first return from a personal ruin without moving the army or swapping ruler expeditions',()=>{
  for(const recall of [false,true]){
    const s=fixture();poi(s);const a=ready(s,{priority:'discoveries'});step(s);step(s);const position=[army(s).x,army(s).y];
    assert.equal(A.endAppointment(s,a.id,recall),true);deliver(s);assert.equal(step(s).action,'return');assert.equal(a.expedition,null);assert.deepEqual([army(s).x,army(s).y],position);assert.equal(a.status,recall?'recalling':'holding');valid(s);
  }
});

test('local danger and broken trust cause deterministic refuge or refusal rather than a campaign',()=>{
  const s=fixture(),a=ready(s,{risk:'bold'});hero(s).resentment=80;hero(s).bonds.ruler=-20;s.enemies.push({id:'local',name:'Strong force',hp:100,x:5,y:4,faction:'bandits'});army(s).hp=30;
  const r=step(s);assert.equal(r.outcome,'refusal');assert.equal(r.action,'retreat');assert.match(r.reason,/resentment 80, ruler bond -20/);assert.equal(a.spent,0);
  const watch=fixture();ready(watch);watch.enemies.push({id:'near',hp:10,x:6,y:4,faction:'bandits'});assert.equal(step(watch).action,'wait');assert.deepEqual([army(watch).x,army(watch).y],[4,4]);
});

test('care, replacement troops and self-defence use existing AP and the same lifetime spending ledger',()=>{
  const s=fixture({at:1}),a=ready(s);army(s).hp=30;assert.equal(step(s).action,'reinforce');assert.deepEqual([a.spent,a.funds,army(s).ap],[15,15,6]);
  hero(s).injury=2;assert.equal(step(s).action,'rest');assert.equal(hero(s).injury,1);assert.equal(army(s).ap,4);
  const combat=fixture();ready(combat);combat.enemies.push({id:'near',hp:10,x:5,y:4,faction:'bandits'});assert.equal(step(combat).action,'defend');assert.equal(army(combat).ap,6);
});

test('switching an ended banner between defence and exploration preserves AP and consumed authority',()=>{
  const s=fixture({at:1}),a=ready(s,{objective:{x:1,y:1,radius:2}});step(s);const spent=a.spent;assert.equal(spent,5);assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);step(s);assert.equal(a.status,'ended');const ap=army(s).ap,id=a.id;
  assert.equal(A.appointDefender(s,'relative','base',{budget:30}),true);deliver(s);assert.equal(a.id,id);assert.equal(a.kind,'defend');assert.equal(a.spent,spent);assert.equal(a.objective,undefined);assert.equal(a.surveyed,undefined);assert.equal(a.expedition,undefined);assert.equal(army(s).ap,ap);valid(s);
  assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);step(s);assert.equal(a.status,'ended');const after=army(s).ap;
  assert.equal(A.appointExplorer(s,'relative','base',{objective:{x:4,y:4,radius:2},budget:30}),true);deliver(s);assert.equal(a.kind,'explore');assert.equal(a.spent,spent);assert.equal(army(s).ap,after);valid(s);
});

test('explorer death or inheritance abandons personal ruin loot and cannot be revived by a delayed direction',()=>{
  for(const inheritance of [false,true]){
    const s=fixture();poi(s);const a=ready(s,{priority:'discoveries'});step(s);step(s);assert.equal(A.reviseAppointment(s,a.id,{budget:60,arrivalYear:2}),true);
    if(inheritance)s.ruler='relative';else{hero(s).role='Deceased';s.armies=s.armies.filter(x=>x.leaderId!=='relative');}
    step(s);assert.equal(a.status,'ended');assert.equal(a.expedition,null);assert.equal(a.expeditionReturn,undefined);deliver(s);assert.equal(a.status,'ended');valid(s);
  }
});

test('role-specific nested schema rejects malformed objectives, surveys and personal expeditions without repair',()=>{
  const good=fixture();poi(good);ready(good,{priority:'discoveries'});step(good);valid(good);
  const changes=[s=>item(s).objective.radius=3,s=>item(s).objective.x=-1,s=>item(s).surveyed=['8,8'],s=>item(s).surveyed=['4,4','4,4'],s=>item(s).expedition.party=['ruler'],s=>item(s).expedition.armyId='wrong',s=>item(s).expedition.depth=5,s=>item(s).expedition.loot=-1,s=>item(s).expedition.findings=[{}],s=>item(s).expeditionReturn=false,s=>item(s).completedYear=1,s=>s.appointments.orders[0].direction.objective.radius=0];
  for(const change of changes){const s=clone(good);change(s);const before=clone(s);assert.throws(()=>A.ensureAppointments(s,{validate:true}),/appointments/i);assert.deepEqual(s,before);}
});

test('paired hidden worlds produce identical plans, survey ledgers and personal knowledge',()=>{
  const s=fixture({fog:true,at:1});poi(s,'shrine',8);s.cities.push({id:'far-town',name:'Far town',x:8,y:7,owner:'you',guard:35,specialty:'balanced',governorId:null});
  initializeCharacterKnowledge(s,{newCampaign:true});ready(s,{objective:{x:6,y:6,radius:2},priority:'discoveries'});const other=clone(s);
  s.map.find(t=>t.x===8&&t.y===8).terrain='water';other.map.find(t=>t.x===8&&t.y===8).terrain='forest';
  s.pois[0].done=true;s.cities[1].owner='bandits';s.enemies.push({id:'unseen-force',name:'Far force',faction:'bandits',hp:100,x:8,y:8});other.enemies.push({id:'unseen-force',name:'Far force',faction:'bandits',hp:1,x:7,y:8});
  assert.deepEqual(step(s),step(other));assert.deepEqual(item(s).surveyed,item(other).surveyed);assert.deepEqual([army(s).x,army(s).y],[army(other).x,army(other).y]);assert.deepEqual(characterKnowledgeView(s,'relative'),characterKnowledgeView(other,'relative'));
  assert.equal(characterKnowledgeView(s,'relative').places.length,0);assert.equal(item(s).surveyed.length,0);
});

test('personal knowledge supplies remembered places and politics, not unseen global treaty updates',()=>{
  const s=fixture();s.rivals=[{id:'cedar',name:'Cedar',relation:0,truceUntil:0}];poi(s,'shrine');initializeCharacterKnowledge(s,{newCampaign:true});ready(s,{priority:'discoveries'});
  assert.equal(characterKnowledgeView(s,'relative').places[0].id,'shrine-site');assert.equal(step(s).action,'discover');
  s.enemies.push({id:'patrol',name:'Cedar patrol',faction:'cedar',hp:10,x:5,y:4});const other=clone(s);s.rivals[0].truceUntil=99;
  assert.equal(step(s).action,'defend');assert.equal(step(other).action,'defend');assert.equal(characterKnowledgeView(s,'relative').rivals[0].truceUntil,0);
});

test('personality and skills lower ruin depth concretely while all policies preserve a return action',()=>{
  const thoughtful=fixture();hero(thoughtful).trait='Thoughtful';poi(thoughtful);ready(thoughtful,{priority:'discoveries',risk:'bold'});assert.equal(A.explorationDepthLimit(thoughtful,item(thoughtful)),3);
  const inexperienced=fixture();hero(inexperienced).attrs={martial:1,leadership:1};poi(inexperienced);ready(inexperienced,{priority:'discoveries',risk:'balanced'});assert.equal(A.explorationDepthLimit(inexperienced,item(inexperienced)),1);
  const last=fixture();poi(last);const a=ready(last,{priority:'discoveries',risk:'bold'});step(last);army(last).ap=1;assert.equal(step(last).action,'return');assert.equal(a.expedition,null);assert.equal(army(last).ap,0);
  const entry=fixture();poi(entry);const b=ready(entry,{priority:'discoveries'});army(entry).ap=3;assert.equal(step(entry).outcome,'inability');assert.equal(b.expedition,null);assert.equal(b.spent,0);
});

test('surveys and a delayed budget reduction interleave without undoing field spending',()=>{
  const s=fixture(),a=ready(s,{budget:30});assert.equal(A.reviseAppointment(s,a.id,{budget:0,arrivalYear:2}),true);
  assert.equal(step(s).action,'survey');assert.equal(a.spent,5);assert.equal(a.funds,25);const gold=s.gold;valid(s);
  deliver(s);assert.equal(a.budget,5);assert.equal(a.spent,5);assert.equal(a.funds,0);assert.equal(s.gold,gold+25);assert.equal(a.surveyed.length,25);valid(s);
});

test('common before/after order and turn hooks enclose survey, completion and personal ruin return',()=>{
  const s=fixture();appoint(s);const events=[];
  A.appointmentStep(s,{...hooks,beforeOrder(s,o,a){events.push(['before order',a.status]);return 1;},afterOrder(s,o,a,t){assert.equal(t,1);events.push(['after order',a.status]);},beforeTurn(s,a){events.push(['before turn',a.surveyed.length]);return 2;},afterTurn(s,a,t){assert.equal(t,2);events.push(['after turn',a.surveyed.length]);}});
  assert.deepEqual(events,[['before order','pending'],['after order','active'],['before turn',0],['after turn',25]]);
  const r=fixture();poi(r);ready(r,{priority:'discoveries'});step(r);A.reviseAppointment(r,item(r).id,{risk:'cautious'});deliver(r);const before=clone(item(r).expedition);let returned=false;
  step(r,{beforeTurn(s,a){assert.deepEqual(a.expedition,before);return 'token';},afterTurn(s,a,t){assert.equal(t,'token');assert.equal(a.expedition,null);returned=true;}});assert.equal(returned,true);
});

test('foreign guests, missing armies and malformed objective requests cannot gain appointments or authority',()=>{
  const changes=[s=>hero(s).guestOf='cedar',s=>hero(s).age=17,s=>hero(s).awayUntil=1,s=>s.armies.pop(),s=>s.cities[0].owner='neutral'];
  for(const change of changes){const s=fixture();change(s);const before=clone(s);assert.equal(A.appointExplorer(s,'relative','base',{objective:{x:4,y:4,radius:2}}),false);assert.deepEqual(s,before);}
  for(const objective of [null,{x:4,y:4,radius:1},{x:99,y:4,radius:2},{x:4,y:4,radius:2,hidden:'field'},{x:4,y:4}]){const s=fixture(),before=clone(s);assert.equal(A.appointExplorer(s,'relative','base',{objective}),false);assert.deepEqual(s,before);}
});


test('removed explorers may seek serious wound care but cannot spend on exploration or replacements',()=>{
  const s=fixture({at:1}),a=ready(s);assert.equal(A.endAppointment(s,a.id),true);deliver(s);hero(s).injury=2;army(s).hp=30;
  const before=a.spent;assert.equal(step(s).action,'rest');assert.equal(hero(s).injury,1);assert.equal(a.spent,before);assert.equal(a.funds,0);assert.equal(a.surveyed.length,0);assert.equal(a.status,'holding');
});
