import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';
import * as K from '../dist/knowledge.mjs';
import * as E from '../dist/engine.mjs';

const clone=structuredClone;
const item=s=>s.appointments.items[0];
const commander=s=>s.armies.find(a=>a.leaderId==='relative');
const pending=s=>s.appointments.orders.find(o=>o.status==='pending');
function fixture({gold=100,knowledge=true,enemy=false,configure}={}){
  const s={year:1,nextId:10,mapSize:7,ruler:'ruler',generation:1,gold,settings:{actions:8,fog:false},campaign:{ended:false},people:[
    {id:'ruler',name:'Ruler',age:40,role:'Ruler'},
    {id:'relative',name:'Relative',age:25,role:'Commander',trait:'Steadfast',attrs:{martial:3,leadership:3},bonds:{ruler:10},resentment:0,injury:0,stress:0}],
    armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8},{id:'relative-army',leaderId:'relative',x:5,y:5,hp:100,ap:8}],
    enemies:enemy?[{id:'enemy',name:'Cedar patrol',faction:'cedar',x:6,y:5,hp:40,ap:0}]:[],
    rivals:[{id:'cedar',name:'House Cedar',relation:-10,truceUntil:0,allianceUntil:0,tradeUntil:0}],
    cities:[{id:'home',name:'Home',owner:'you',x:0,y:0},{id:'post',name:'Post',owner:'you',x:5,y:5}],map:[],explored:[],log:[]};
  for(let y=0;y<7;y++)for(let x=0;x<7;x++)s.map.push({x,y,terrain:'plain',road:false});
  s.explored=s.map.map(t=>`${t.x},${t.y}`);
  configure?.(s);
  if(knowledge)K.initializeCharacterKnowledge(s,{newCampaign:true});
  assert.equal(A.appointDefender(s,'relative','post',{budget:30}),true);
  assert.equal(A.applyAppointmentOrder(s,pending(s)),true);
  return s;
}
const hooks={
  move(s,a,x,y){a.x=x;a.y=y;a.ap--;return true;},
  battle(s,a,e){a.ap-=2;e.hp-=10;return true;},
  reinforce(s,a){a.ap-=2;a.hp=Math.min(100,a.hp+35);return true;}
};
function validate(s){const saved=clone(s),before=clone(saved);A.ensureAppointments(saved,{validate:true});assert.deepEqual(saved,before);return saved;}
function conservation(s,total){
  const a=item(s);
  assert.ok(Number.isInteger(s.gold)&&s.gold>=0);assert.ok(a.funds>=0);
  assert.equal(a.spent+a.funds,a.budget);
  assert.equal(s.gold+a.spent+a.funds+s.appointments.orders.reduce((n,o)=>n+o.reserved+(o.courierCost||0),0),total);
  validate(s);
}

test('unreceived treaty differences cannot change a commander decision or local action',()=>{
  const original=fixture({enemy:true}),changed=clone(original);
  changed.rivals[0].truceUntil=5;changed.rivals[0].allianceUntil=5;
  const left=A.appointmentStep(original,hooks),right=A.appointmentStep(changed,hooks);
  assert.equal(left[0].action,'defend');assert.deepEqual(right,left);
  assert.deepEqual(commander(changed),commander(original));
  assert.deepEqual(K.characterKnowledgeView(changed,'relative'),K.characterKnowledgeView(original,'relative'));
});

test('route choice uses remembered terrain until the changed obstacle is physically observed',()=>{
  const original=fixture({configure(s){
    commander(s).x=0;commander(s).y=3;
    s.cities.find(c=>c.id==='post').x=6;s.cities.find(c=>c.id==='post').y=3;
    for(const tile of s.map)tile.terrain=tile.y===3?'plain':'mountain';
  }}),changed=clone(original);
  changed.map.find(t=>t.x===4&&t.y===3).terrain='mountain';
  for(let n=0;n<2;n++){
    const first=A.appointmentStep(original,hooks),second=A.appointmentStep(changed,hooks);
    assert.equal(first[0].action,'travel');assert.deepEqual(second,first);
    assert.deepEqual(commander(changed),commander(original));
  }
  assert.equal(A.appointmentStep(original,hooks)[0].action,'travel');
  const learned=A.appointmentStep(changed,hooks)[0];assert.equal(learned.outcome,'inability');
  assert.match(learned.reason,/known map/);assert.equal(commander(changed).x,2);
  validate(changed);
});

test('unreceived distant town loss cannot change eligibility or payload of a sent direction',()=>{
  const original=fixture(),changed=clone(original);changed.cities.find(c=>c.id==='post').owner='cedar';
  assert.equal(A.reviseAppointment(original,item(original).id,{risk:'bold',arrivalYear:2}),true);
  assert.equal(A.reviseAppointment(changed,item(changed).id,{risk:'bold',arrivalYear:2}),true);
  assert.deepEqual(pending(changed),pending(original));
  assert.equal(pending(changed).intelligence.towns.post.facts.owner,'you');
});

test('an independent received town account updates the next decision before physical arrival',()=>{
  const s=fixture({configure(s){commander(s).x=0;commander(s).y=1;}});
  const post=s.cities.find(c=>c.id==='post'),ruler=s.armies[0],before={x:ruler.x,y:ruler.y};
  post.owner='cedar';ruler.x=post.x;ruler.y=post.y;
  K.observeCharacterKnowledge(s,'ruler');const payload=K.captureCharacterDispatch(s,'ruler');
  Object.assign(ruler,before);
  K.receiveCharacterDirection(s,'relative',{...s.appointments.orders[0],id:'independent-account',intelligence:payload});
  assert.equal(item(s).towns.find(c=>c.id==='post').owner,'you','The compatibility cache has not yet been synchronized by a pulse.');
  const action=A.appointmentStep(s,hooks)[0];assert.equal(action.action,'wait');assert.equal(action.outcome,'inability');
  assert.match(action.reason,/no longer friendly/);assert.equal(item(s).towns.find(c=>c.id==='post').owner,'cedar');
  validate(s);
});

test('immutable dispatched treaty facts change a response only when the direction is received',()=>{
  const s=fixture({enemy:true});s.rivals[0].truceUntil=5;
  K.observeCharacterKnowledge(s,'ruler',{politics:true});
  assert.equal(A.reviseAppointment(s,item(s).id,{priority:'people',arrivalYear:2}),true);
  const dispatched=clone(pending(s).intelligence);
  s.rivals[0].truceUntil=0;
  assert.equal(A.appointmentStep(s,hooks)[0].action,'defend');
  assert.deepEqual(pending(s).intelligence,dispatched,'Payload remains truthful to dispatch, despite later treaty changes.');
  let loaded=validate(s);loaded.year=2;
  assert.equal(A.appointmentStep(loaded,hooks)[0].action,'wait');
  assert.match(item(loaded).history.at(-1).reason,/treaty/);
  assert.equal(K.characterKnowledgeView(loaded,'relative').rivals[0].truceUntil,5);
  const received=loaded.appointments.orders.at(-1);assert.equal(received.receivedYear,2);
  const directions=K.characterKnowledgeView(loaded,'relative').directions;
  assert.ok(directions.some(d=>d.id===received.id));
  const before=clone(loaded);assert.equal(A.applyAppointmentOrder(loaded,received),false);assert.deepEqual(loaded,before);
  validate(loaded);
});

test('urgent directions atomically charge courier and reserve, queue without AP, then arrive on a pulse',()=>{
  const s=fixture(),a=item(s),army=clone(commander(s));
  assert.equal(A.reviseAppointment(s,a.id,{budget:45,urgent:true,arrivalYear:3}),true);
  assert.equal(s.gold,45);assert.equal(a.budget,30);assert.deepEqual(commander(s),army);
  assert.deepEqual([pending(s).urgent,pending(s).courierCost,pending(s).arrivalYear],[true,10,1]);
  conservation(s,100);
  const unchanged=clone(s);
  for(let n=0;n<20;n++){
    assert.equal(A.reviseAppointment(s,a.id,{budget:60,urgent:true}),false);
    assert.equal(A.endAppointment(s,a.id,true,{urgent:true}),false);
  }
  assert.deepEqual(s,unchanged);
  const loaded=validate(s);assert.equal(A.appointmentStep(loaded,hooks)[0].action,'wait');
  assert.deepEqual([item(loaded).budget,item(loaded).funds,commander(loaded).ap],[45,45,7]);
  assert.equal(loaded.appointments.orders.at(-1).receivedYear,1);conservation(loaded,100);
});

test('insufficient or non-finite treasury rejects urgent dispatch without partial fees, reservation or orders',()=>{
  for(const gold of [9,NaN,Infinity]){
    const s=fixture();s.gold=gold;const before=clone(s);
    assert.equal(A.reviseAppointment(s,item(s).id,{budget:31,urgent:true}),false);
    assert.equal(A.endAppointment(s,item(s).id,false,{urgent:true}),false);
    assert.deepEqual(s,before);
  }
  const initial=fixture();assert.equal(A.endAppointment(initial,item(initial).id),true);
  assert.equal(A.applyAppointmentOrder(initial,pending(initial)),true);
  assert.equal(A.endAppointment(initial,item(initial).id,true),true);assert.equal(A.applyAppointmentOrder(initial,pending(initial)),true);
  commander(initial).x=1;commander(initial).y=1;A.appointmentStep(initial,hooks);
  initial.gold=39;const before=clone(initial);
  assert.equal(A.appointDefender(initial,'relative','post',{budget:30,urgent:true}),false);
  assert.deepEqual(initial,before);
});

test('urgent removal refunds unused authority only on receipt and recall still requires physical return',()=>{
  const s=fixture(),a=item(s);commander(s).hp=30;
  assert.equal(A.endAppointment(s,a.id,false,{urgent:true}),true);
  assert.equal(s.gold,60);assert.equal(a.status,'active');
  assert.equal(A.appointmentStep(s,hooks)[0].action,'wait');
  assert.equal(a.status,'holding');assert.equal(s.gold,90);assert.equal(a.funds,0);
  const removed=clone(s);assert.equal(A.applyAppointmentOrder(s,s.appointments.orders.at(-1)),false);assert.deepEqual(s,removed);
  assert.equal(A.endAppointment(s,a.id,true,{urgent:true}),true);assert.equal(s.gold,80);
  A.appointmentStep(s,hooks);assert.equal(a.status,'recalling');assert.ok(A.appointmentFor(s,commander(s).id));
  for(let n=0;n<8&&a.status!=='ended';n++)A.appointmentStep(s,hooks);
  assert.equal(a.status,'ended');assert.ok(E.distance(commander(s),s.armies[0])<=1);assert.equal(s.gold,80);
  conservation(s,100);
});

test('bounded actions reject invalid AP and clamp hook overspending or attempted replenishment',()=>{
  for(const ap of [NaN,Infinity,-1,.5]){
    const s=fixture();commander(s).ap=ap;const before=clone(s);
    assert.deepEqual(A.appointmentStep(s,hooks),[]);assert.deepEqual(s,before);
  }
  for(const changedAP of [-10,Infinity,100]){
    const s=fixture();commander(s).hp=30;
    const actions=A.appointmentStep(s,{...hooks,reinforce(s,a){a.ap=changedAP;a.hp+=35;return true;}});
    assert.ok(commander(s).ap>=0&&commander(s).ap<8);assert.equal(actions[0].ap,8-commander(s).ap);
    conservation(s,100);
  }
});

test('repeated revision/delivery/spending/reload interleavings preserve lifetime authority and finite AP',()=>{
  let s=fixture({gold:10000});let spent=0,apConsumed=0;
  for(let year=1;year<=40;year++){
    s.year=year;commander(s).ap=8;
    const a=item(s),budget=a.spent+(year%2?30:0),urgent=year%3===0;
    assert.equal(A.reviseAppointment(s,a.id,{risk:year%2?'bold':'cautious',budget,urgent}),true);
    const afterDispatch=clone(s);
    assert.equal(A.reviseAppointment(s,a.id,{budget:budget+15}),false);assert.deepEqual(s,afterDispatch);
    s=validate(s);
    if(year%2)commander(s).hp=30;
    const before=commander(s).ap,actions=A.appointmentStep(s,hooks);
    assert.equal(actions.length,1);apConsumed+=actions[0].ap;
    assert.equal(before-commander(s).ap,actions[0].ap);assert.ok(item(s).spent>=spent);spent=item(s).spent;
    const after=clone(s);assert.equal(A.applyAppointmentOrder(s,s.appointments.orders.at(-1)),false);assert.deepEqual(s,after);
    conservation(s,10000);
  }
  assert.ok(apConsumed>=40);assert.equal(item(s).history.length,40);assert.equal(s.appointments.orders.length,41);
});

test('corrupt courier/receipt/dispatch records reject without repairing old or new saves',()=>{
  const s=fixture();assert.equal(A.reviseAppointment(s,item(s).id,{risk:'bold',urgent:true}),true);
  for(const change of [
    o=>o.urgent='yes',o=>o.courierCost=0,o=>o.arrivalYear=2,o=>o.receivedYear=1,
    o=>o.intelligence.source='unknown',o=>o.intelligence.dispatchYear=0,
    o=>{o.intelligence.politics.cedar.facts.truceUntil=Infinity;}
  ]){
    const bad=clone(s);change(pending(bad));const before=clone(bad);
    assert.throws(()=>A.ensureAppointments(bad,{validate:true}));assert.deepEqual(bad,before);
  }
  const legacy=fixture({knowledge:false});
  for(const order of legacy.appointments.orders){delete order.urgent;delete order.courierCost;delete order.receivedYear;}
  assert.doesNotThrow(()=>A.ensureAppointments(legacy,{validate:true}));
});

for(const urgent of [false,true])test(`inheriting the command truthfully cancels its ${urgent?'urgent':'ordinary'} increase without refunding courier fees`,()=>{
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);
  s.armies.find(a=>a.leaderId==='ren').hp=100;
  assert.equal(E.issueDefence(s,'ren','willow-home',{budget:30}),true);
  assert.equal(E.scheduleStep(s),true);
  E.observe(s,()=>{
    assert.equal(A.reviseAppointment(s,item(s).id,{budget:60,arrivalYear:3,urgent}),true);
    s.heir='ren';s.court=3;
  },{remote:false});
  const order=pending(s),original=clone(order),before=s.gold;
  assert.equal(E.succeed(s),true);
  assert.equal(item(s).status,'ended');assert.equal(s.gold,before+60);
  assert.equal(s.gold,475-(urgent?10:0),'The real courier fee remains consumed.');
  assert.equal(order.status,'cancelled');assert.equal(order.reserved,0);
  assert.equal(order.cancelledYear,s.year);assert.match(order.cancelReason,/inherited/);
  assert.equal(order.receivedYear,undefined);
  for(const field of ['source','eventYear','dispatchYear','arrivalYear','intelligence','direction','urgent','courierCost'])assert.deepEqual(order[field],original[field]);
  if(!urgent)assert.ok(order.arrivalYear>s.year,'Cancellation preserves a still-future estimate.');
  assert.ok(!K.characterKnowledgeView(s,'ren').directions.some(d=>d.id===order.id));
  let loaded=E.migrate(clone(s));const after=clone(loaded);
  assert.equal(A.cancelPendingAppointmentOrders(loaded,item(loaded).id),0);
  assert.equal(A.applyAppointmentOrder(loaded,order),false);assert.deepEqual(loaded,after);
  loaded=E.migrate(clone(loaded));assert.equal(loaded.appointments.orders.at(-1).status,'cancelled');
  for(const change of [o=>o.reserved=1,o=>o.cancelledYear=0,o=>o.cancelledYear=s.year+1,o=>o.cancelReason='',o=>o.cancelReason='x'.repeat(1001),o=>o.receivedYear=s.year]){
    const bad=clone(s);change(bad.appointments.orders.at(-1));const input=clone(bad);
    assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,input);
  }
});

test('an issuer death does not cancel or forward another living recipient’s pending direction',()=>{
  const s=fixture();assert.equal(A.reviseAppointment(s,item(s).id,{budget:60,arrivalYear:3}),true);
  const order=pending(s),original=clone(order),gold=s.gold;
  s.people[0].role='Deceased';s.people.push({id:'heir',name:'Heir',age:30,role:'Ruler'});
  s.armies[0].leaderId='heir';s.ruler='heir';
  assert.equal(A.cancelPendingAppointmentOrders(s,'unrelated-inherited-command'),0);
  A.appointmentStep(s,hooks);assert.deepEqual(order,original);assert.equal(s.gold,gold);
  assert.equal(order.source,'ruler');assert.equal(order.status,'pending');
  s.year=3;assert.equal(A.applyAppointmentOrder(s,order),true);
  assert.equal(order.source,'ruler');assert.equal(order.status,'delivered');
  assert.equal(order.receivedYear,3);assert.equal(item(s).budget,60);assert.equal(s.gold,gold);
  validate(s);
});

test('a due courier to a dead recipient cancels once without receipt or refunding lost field funds',()=>{
  const s=fixture();assert.equal(A.reviseAppointment(s,item(s).id,{budget:60,arrivalYear:3}),true);
  const order=pending(s),original=clone(order),gold=s.gold;
  s.people[1].role='Deceased';s.armies=s.armies.filter(a=>a.leaderId!=='relative');
  assert.equal(A.applyAppointmentOrder(s,order),false,'An undelivered reserve remains held until the courier is processed.');
  assert.equal(s.gold,gold);s.year=3;
  assert.equal(A.applyAppointmentOrder(s,order),true);assert.equal(item(s).status,'ended');
  assert.deepEqual([item(s).spent,item(s).funds,s.gold],[30,0,gold+30]);
  assert.equal(order.status,'cancelled');assert.equal(order.cancelledYear,3);assert.equal(order.receivedYear,undefined);
  for(const field of ['source','dispatchYear','arrivalYear','intelligence'])assert.deepEqual(order[field],original[field]);
  assert.ok(!K.characterKnowledgeView(s,'relative').directions.some(d=>d.id===order.id));
  const after=clone(s);assert.equal(A.applyAppointmentOrder(s,order),false);assert.deepEqual(s,after);
  assert.equal(A.cancelPendingAppointmentOrders(s,item(s).id),0);conservation(s,100);
});

test('cancelled receipts can be pruned from the bounded order ledger',()=>{
  const s=fixture(),delivered=s.appointments.orders[0];
  s.appointments.orders=Array.from({length:100},(_,n)=>{
    const order={...clone(delivered),id:`cancelled-${n}`,status:'cancelled',reserved:0,cancelledYear:1,cancelReason:'Recipient inherited the banner'};
    delete order.receivedYear;return order;
  });
  validate(s);assert.equal(A.reviseAppointment(s,item(s).id,{risk:'bold'}),true);
  assert.equal(s.appointments.orders.length,100);assert.equal(s.appointments.orders[0].id,'cancelled-1');
  validate(s);
});
