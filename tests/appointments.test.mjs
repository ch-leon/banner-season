import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';

function fixture({fog=false}={}) {
  const s={year:1,nextId:10,ruler:'ruler',generation:1,gold:100,settings:{actions:8,fog},campaign:{ended:false},people:[
    {id:'ruler',name:'Ruler',age:40,role:'Ruler'},
    {id:'relative',name:'Relative',age:25,role:'Commander',trait:'Thoughtful',attrs:{martial:3,leadership:3},bonds:{ruler:10},resentment:0,injury:0,stress:0}],
    armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8},{id:'relative-army',leaderId:'relative',x:1,y:1,hp:100,ap:8}],
    enemies:[],rivals:[],cities:[{id:'home',name:'Home',owner:'you',x:0,y:0},{id:'post',name:'Post',owner:'you',x:5,y:5}],map:[],explored:['0,0','1,1']};
  for(let y=0;y<7;y++)for(let x=0;x<7;x++)s.map.push({x,y,terrain:'plain'});
  return s;
}
const army=s=>s.armies[1];
const relative=s=>s.people[1];
const item=s=>s.appointments.items[0];
const hooks={
  move(s,a,x,y){a.x=x;a.y=y;a.ap--;return true;},
  rest(s,a){a.ap-=2;a.hp=Math.min(100,a.hp+12);a.restedYear=s.year;relative(s).injury=Math.max(0,relative(s).injury-1);return true;},
  reinforce(s,a){a.ap-=2;a.hp=Math.min(100,a.hp+35);return true;},
  battle(s,a,e){a.ap-=2;e.hp-=40;a.hp-=10;return true;}
};
function appoint(s,options={}){assert.equal(A.appointDefender(s,'relative','post',options),true);return item(s);}
function deliver(s){const order=s.appointments.orders.at(-1);assert.equal(A.applyAppointmentOrder(s,order),true);return order;}
const enemy=(s,{hp=60,x=2,y=1,faction='bandits'}={})=>s.enemies.push({id:'enemy',name:'Raiders',hp,x,y,faction});

test('escrowed delayed directions persist without actions or repeated delivery',()=>{
  const s=fixture(),a=appoint(s,{budget:30,arrivalYear:2}),before=structuredClone(s.armies);
  assert.equal(s.gold,70);assert.equal(a.funds,30);assert.equal(a.status,'pending');
  assert.deepEqual(A.appointmentStep(s,hooks),[]);assert.deepEqual(s.armies,before);
  const order=s.appointments.orders[0];assert.deepEqual([order.eventYear,order.dispatchYear,order.arrivalYear,order.source],[1,1,2,'ruler']);
  const loaded=structuredClone(s);A.ensureAppointments(loaded,{validate:true});s.year=2;deliver(s);
  assert.deepEqual(s.armies,before);assert.equal(A.applyAppointmentOrder(s,order),false);
  assert.equal(A.appointDefender(s,'relative','post'),false);assert.equal(s.gold,70);
});

test('directions cannot replenish AP and one step consumes one bounded action',()=>{
  const s=fixture();appoint(s);deliver(s);const start=army(s).ap;
  assert.equal(A.reviseAppointment(s,item(s).id,{risk:'bold'}),true);assert.equal(A.reviseAppointment(s,item(s).id,{priority:'people'}),false);deliver(s);
  assert.equal(army(s).ap,start);
  for(let i=0;i<20;i++)A.appointmentStep(s,hooks);
  assert.equal(army(s).ap,0);assert.equal(item(s).history.filter(h=>h.ap>0).reduce((n,h)=>n+h.ap,0),8);
});

test('travel uses initial shared map and observations, and explains an unknown route',()=>{
  const hidden=fixture({fog:true});appoint(hidden);deliver(hidden);
  const result=A.appointmentStep(hidden,hooks)[0];assert.equal(result.outcome,'inability');assert.match(result.reason,/known map/);assert.equal(army(hidden).x,1);assert.equal(army(hidden).ap,7);
  const s=fixture();appoint(s);deliver(s);A.appointmentStep(s,hooks);assert.deepEqual([army(s).x,army(s).y],[2,2]);
  // The observer never acquires distant global exploration discovered by another banner later.
  hidden.explored=hidden.map.map(t=>`${t.x},${t.y}`);assert.equal(item(hidden).known.includes('5,5'),false);
});

test('local threats invoke shared battle hooks; distant threats and treaties do not',()=>{
  const s=fixture();appoint(s);deliver(s);enemy(s,{hp:60});
  const r=A.appointmentStep(s,hooks)[0];assert.equal(r.action,'defend');assert.equal(s.enemies[0].hp,20);assert.equal(army(s).ap,6);
  const peace=fixture();appoint(peace);deliver(peace);enemy(peace,{faction:'cedar'});peace.rivals=[{id:'cedar',truceUntil:2}];A.appointmentStep(peace,hooks);assert.equal(peace.enemies[0].hp,60);
  const far=fixture();appoint(far);deliver(far);enemy(far,{x:6,y:6,hp:1});A.appointmentStep(far,hooks);assert.equal(far.enemies[0].hp,1);
});

test('traits, training and resentment give deterministic concrete judgement',()=>{
  const cautious=fixture();appoint(cautious,{risk:'balanced'});deliver(cautious);enemy(cautious,{hp:95});
  assert.equal(A.appointmentStep(cautious,hooks)[0].action,'retreat');
  const trained=fixture();relative(trained).attrs={martial:12,leadership:12};appoint(trained);deliver(trained);enemy(trained,{hp:95});assert.equal(A.appointmentStep(trained,hooks)[0].action,'defend');
  const refusing=fixture();relative(refusing).resentment=80;relative(refusing).bonds.ruler=-20;appoint(refusing,{risk:'bold'});deliver(refusing);enemy(refusing,{hp:200});
  const before=structuredClone(refusing),r=A.appointmentStep(refusing,hooks)[0];assert.equal(r.outcome,'refusal');assert.match(r.reason,/resentment 80, bond -20/);assert.deepEqual(A.appointmentStep(before,hooks)[0],r);
});

test('wounded commanders seek actual care and respect rest availability',()=>{
  const s=fixture();appoint(s);deliver(s);relative(s).injury=2;
  const r=A.appointmentStep(s,hooks)[0];assert.equal(r.action,'rest');assert.equal(relative(s).injury,1);assert.equal(army(s).ap,6);
  relative(s).injury=2;const second=A.appointmentStep(s,hooks)[0];assert.equal(second.action,'wait');assert.match(second.reason,/no further rest/);
});

test('reinforcement spends reserved resources and revisions preserve the lifetime ledger',()=>{
  const s=fixture();appoint(s,{budget:30});deliver(s);army(s).hp=30;
  A.appointmentStep(s,hooks);assert.equal(item(s).spent,15);assert.equal(item(s).funds,15);assert.equal(s.gold,70);
  assert.equal(A.reviseAppointment(s,item(s).id,{priority:'people'}),true);deliver(s);assert.equal(item(s).spent,15);assert.equal(item(s).funds,15);
  assert.equal(A.reviseAppointment(s,item(s).id,{budget:45,arrivalYear:2}),true);assert.equal(s.gold,55);assert.equal(item(s).budget,30);
  A.ensureAppointments(s,{validate:true});s.year=2;deliver(s);assert.equal(item(s).budget,45);assert.equal(item(s).funds,30);
  assert.equal(A.reviseAppointment(s,item(s).id,{budget:10}),false);
  assert.equal(A.reviseAppointment(s,item(s).id,{budget:15}),true);deliver(s);assert.equal(s.gold,85);assert.equal(item(s).spent,15);assert.equal(item(s).funds,0);
  assert.equal(A.reviseAppointment(s,item(s).id,{budget:15}),false);
});

test('escrow requires real treasury; lack of authority leads to recovery instead',()=>{
  const s=fixture();s.gold=10;assert.equal(A.appointDefender(s,'relative','post',{budget:15}),false);assert.equal(s.appointments,undefined);
  appoint(s,{budget:0});deliver(s);army(s).hp=30;A.appointmentStep(s,hooks);assert.equal(item(s).spent,0);assert.equal(s.gold,10);assert.equal(item(s).history.at(-1).action,'rest');
  assert.equal(A.reviseAppointment(s,item(s).id,{budget:15}),false);
});

test('removal holds position and refunds authority; recall releases only beside the ruler',()=>{
  const s=fixture();appoint(s);deliver(s);army(s).x=4;army(s).y=4;
  assert.equal(A.endAppointment(s,item(s).id),true);deliver(s);assert.equal(item(s).status,'holding');assert.equal(s.gold,100);
  A.appointmentStep(s,hooks);assert.deepEqual([army(s).x,army(s).y],[4,4]);assert.ok(A.appointmentFor(s,army(s).id));
  assert.equal(A.endAppointment(s,item(s).id,true),true);deliver(s);assert.equal(item(s).status,'recalling');
  for(let i=0;i<6;i++)A.appointmentStep(s,hooks);
  assert.equal(item(s).status,'ended');assert.equal(A.appointmentFor(s,army(s).id),null);assert.ok(Math.max(army(s).x,army(s).y)<=1);
});

test('shared mortality ends an appointment and succession stops further friendly decisions',()=>{
  const s=fixture();appoint(s);deliver(s);enemy(s,{hp:10});
  A.appointmentStep(s,{...hooks,battle(s,a){a.ap-=2;relative(s).role='Deceased';s.armies=s.armies.filter(x=>x.id!==a.id);return true;}});
  assert.equal(item(s).status,'ended');A.ensureAppointments(s,{validate:true});
  const ended=fixture();appoint(ended);deliver(ended);ended.campaign.ended=true;const before=structuredClone(ended);assert.deepEqual(A.appointmentStep(ended,hooks),[]);assert.deepEqual(ended,before);
});

test('views are pure and every nested malformed record is rejected without repair',()=>{
  const good=fixture();appoint(good);deliver(good);A.appointmentStep(good,hooks);A.ensureAppointments(good,{validate:true});
  const before=structuredClone(good);for(let i=0;i<10;i++)A.appointmentsView(good);assert.deepEqual(good,before);
  const bads=[s=>s.appointments=null,s=>item(s).risk='wild',s=>item(s).personId='missing',s=>item(s).armyId='missing',s=>item(s).funds=-1,s=>item(s).spent=31,s=>item(s).known=['999,999'],s=>item(s).towns=[{id:'post',owner:'imaginary'}],s=>item(s).history[0].year=999,s=>item(s).history[0].ap=-1,s=>item(s).history[0].outcome='obedience',s=>s.appointments.orders[0].source='missing',s=>s.appointments.orders[0].arrivalYear=20,s=>s.appointments.orders[0].direction=null,s=>s.appointments.orders.push(structuredClone(s.appointments.orders[0]))];
  for(const modify of bads){const s=structuredClone(good);modify(s);const original=structuredClone(s);assert.throws(()=>A.ensureAppointments(s,{validate:true}),/appointments/i);assert.deepEqual(s,original);}
});

test('history and delivery receipts remain bounded under repeated years and revisions',()=>{
  const s=fixture();appoint(s);deliver(s);army(s).x=5;army(s).y=5;
  for(let i=0;i<150;i++){s.year++;army(s).ap=8;A.reviseAppointment(s,item(s).id,{risk:i%2?'bold':'cautious'});deliver(s);A.appointmentStep(s,hooks);}
  assert.equal(item(s).history.length,40);assert.equal(s.appointments.orders.length,100);A.ensureAppointments(s,{validate:true});assert.equal(s.gold,70);
});


test('distant captures do not leak into a commander’s local judgement',()=>{
  const s=fixture();appoint(s);deliver(s);s.cities.find(c=>c.id==='post').owner='bandits';
  const first=A.appointmentStep(s,hooks)[0];assert.equal(first.action,'travel');assert.equal(item(s).towns.find(t=>t.id==='post').owner,'you');
  army(s).x=4;army(s).y=4;const arrived=A.appointmentStep(s,hooks)[0];assert.equal(arrived.outcome,'inability');assert.match(arrived.reason,/no longer friendly/);assert.equal(item(s).towns.find(t=>t.id==='post').owner,'bandits');
});


test('order and action observation hooks bracket their actual mutations',()=>{
  const s=fixture();appoint(s);const phases=[];
  A.appointmentStep(s,{...hooks,
    beforeOrder(s,o,a){assert.equal(a.status,'pending');phases.push('before order');return 'order token';},
    afterOrder(s,o,a,token,applied){assert.equal(token,'order token');assert.equal(applied,true);assert.equal(a.status,'active');phases.push('after order');},
    beforeAction(s,a){assert.equal(army(s).ap,8);phases.push('before action');return 'action token';},
    onAction(s,r,a,token){assert.equal(token,'action token');assert.equal(army(s).ap,7);phases.push('after action');}});
  assert.deepEqual(phases,['before order','after order','before action','after action']);
});

test('defence travel does not invade neutral towns or plan around unseen friendly armies',()=>{
  const s=fixture();s.cities.push({id:'neutral',name:'Neutral market',owner:'neutral',x:2,y:2});appoint(s);deliver(s);A.appointmentStep(s,hooks);
  assert.notDeepEqual([army(s).x,army(s).y],[2,2],'Defence travel must not turn into an unrequested capture');
  const corridor=fixture(),open=new Set(['0,0','1,1','2,2','3,3','4,4','5,5','2,1','3,1','4,2','5,3','5,4']);
  for(const t of corridor.map)t.terrain=open.has(`${t.x},${t.y}`)?'plain':'mountain';
  appoint(corridor);deliver(corridor);const other=structuredClone(corridor);
  other.armies.push({id:'unseen',leaderId:'other',x:4,y:4,hp:100,ap:0});
  A.appointmentStep(corridor,hooks);A.appointmentStep(other,hooks);
  assert.deepEqual([army(other).x,army(other).y],[army(corridor).x,army(corridor).y]);
});
