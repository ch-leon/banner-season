import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';
import * as E from '../dist/engine.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const item = s => s.appointments.items[0];
const pending = s => s.appointments.orders.find(o => o.status === 'pending');
const banner = s => s.armies.find(a => a.leaderId === 'ren');
const hooks = {reinforce(s, army) { army.hp += 35; army.ap -= 2; return true; }};

function fixture() {
  const s = {year:1,nextId:1,ruler:'ruler',generation:1,gold:100,settings:{fog:false},
    people:[{id:'ruler',name:'Ruler',age:40,role:'Ruler'}, {id:'ren',name:'Ren',age:25,role:'Commander'}],
    armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8}, {id:'ren-army',leaderId:'ren',x:3,y:3,hp:100,ap:8}],
    cities:[{id:'post',name:'Post',owner:'you',x:3,y:3}],map:[],enemies:[],rivals:[]};
  for(let y=0;y<5;y++)for(let x=0;x<5;x++)s.map.push({x,y,terrain:'plain'});
  assert.equal(A.appointDefender(s,'ren','post',{budget:30}),true);
  assert.equal(A.applyAppointmentOrder(s,pending(s)),true);
  return s;
}

// The lifetime ledger includes consumed/lost cash. Extra funds reserved for an
// in-flight increase remain central until delivery; a reduction reserves nothing.
function conserved(s, previousSpent=0) {
  const a=item(s);
  assert.ok(a.spent>=previousSpent,'Consumed authority never decreases.');
  assert.ok(a.funds>=0);
  assert.equal(a.spent+a.funds,a.budget);
  assert.equal(s.gold+a.spent+a.funds+s.appointments.orders.reduce((n,o)=>n+o.reserved,0),100);
  const saved=clone(s),before=clone(saved);
  A.ensureAppointments(saved,{validate:true});
  assert.deepEqual(saved,before,'Validation does not repair the saved ledger.');
  return a.spent;
}
function spend(s) {
  banner(s).hp=30;
  assert.equal(A.appointmentStep(s,hooks)[0].action,'reinforce');
}
function deliver(s) {
  const order=pending(s);s.year=order.arrivalYear;
  assert.equal(A.applyAppointmentOrder(s,order),true);
  const after=clone(s);
  assert.equal(A.applyAppointmentOrder(s,order),false);
  assert.deepEqual(s,after,'Delivery is idempotent.');
}

for(const requested of [0,5,15,20,30])for(const consumed of [0,15,30]) {
  test(`delayed budget ${requested} after ${consumed} consumed refunds only remaining authority`,()=>{
    const s=fixture(),a=item(s),gold=s.gold;
    assert.equal(A.reviseAppointment(s,a.id,{budget:requested,risk:'bold',arrivalYear:3}),true);
    conserved(s);assert.equal(s.gold,gold);assert.equal(a.budget,30);
    for(let n=0;n<consumed;n+=15){spend(s);conserved(s,n);}
    assert.equal(a.budget,30,'Original authority remains usable until delivery.');
    assert.equal(s.gold,gold,'Sending or spending under a reduction cannot refund money.');
    s.year=2;assert.equal(A.applyAppointmentOrder(s,pending(s)),false);conserved(s,consumed);
    deliver(s);conserved(s,consumed);
    assert.equal(a.spent,consumed);
    assert.equal(a.budget,Math.max(requested,consumed));
    assert.equal(a.funds,Math.max(0,requested-consumed));
    assert.equal(s.gold,gold+30-Math.max(requested,consumed));
    if(consumed>requested)assert.match(a.history.at(-1).result,/already consumed/);
  });
}

test('successive reductions and increases reserve real cash once and preserve consumed authority',()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.reviseAppointment(s,a.id,{budget:0,arrivalYear:2}),true);
  spend(s);conserved(s);deliver(s);conserved(s,15);
  assert.equal(A.reviseAppointment(s,a.id,{budget:0}),false,'New directions cannot erase known past spending.');
  assert.equal(A.reviseAppointment(s,a.id,{budget:60,arrivalYear:3}),true);
  assert.equal(pending(s).reserved,45);assert.equal(s.gold,40);conserved(s,15);
  const unchanged=clone(s);
  assert.equal(A.reviseAppointment(s,a.id,{budget:75}),false);
  assert.equal(A.endAppointment(s,a.id),false);assert.deepEqual(s,unchanged);
  deliver(s);conserved(s,15);assert.equal(a.funds,45);
  assert.equal(A.reviseAppointment(s,a.id,{budget:15,arrivalYear:4}),true);
  spend(s);conserved(s,15);spend(s);conserved(s,30);
  deliver(s);conserved(s,45);assert.deepEqual([a.budget,a.spent,a.funds,s.gold],[45,45,0,55]);
  assert.equal(A.reviseAppointment(s,a.id,{budget:75,arrivalYear:5}),true);
  conserved(s,45);deliver(s);conserved(s,45);
  assert.equal(A.endAppointment(s,a.id,false,{arrivalYear:6}),true);
  banner(s).ap=8;spend(s);conserved(s,45);
  deliver(s);conserved(s,60);assert.equal(a.status,'holding');assert.equal(s.gold,40);
});

test('an in-flight increase cannot be spent until delivery, while the old allowance remains usable',()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.reviseAppointment(s,a.id,{budget:60,arrivalYear:3}),true);
  assert.equal(s.gold,40);assert.equal(pending(s).reserved,30);conserved(s);
  spend(s);conserved(s);spend(s);conserved(s,15);
  banner(s).hp=30;
  assert.notEqual(A.appointmentStep(s,hooks)[0].action,'reinforce');
  assert.deepEqual([a.budget,a.spent,a.funds],[30,30,0]);conserved(s,30);
  deliver(s);conserved(s,30);
  assert.deepEqual([a.budget,a.spent,a.funds,s.gold],[60,30,30,40]);
  spend(s);conserved(s,30);assert.equal(a.spent,45);
});

for(const kind of ['remove','recall'])test(`${kind} in transit retains authority and delivery settles only unused cash`,()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.endAppointment(s,a.id,kind==='recall',{arrivalYear:2}),true);
  spend(s);conserved(s);assert.equal(s.gold,70);
  deliver(s);conserved(s,15);
  assert.equal(a.status,kind==='remove'?'holding':'recalling');
  assert.equal(s.gold,kind==='remove'?85:70);
  assert.equal(a.funds,kind==='remove'?0:15);
});

for(const budget of [0,60])for(const settleEarly of [false,true])test(`death with pending budget ${budget}, early settlement ${settleEarly}, never refunds lost field cash or revives command`,()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.reviseAppointment(s,a.id,{budget,arrivalYear:3}),true);
  spend(s);conserved(s);
  s.people[1].role='Deceased';s.armies=s.armies.filter(a=>a.leaderId!=='ren');
  if(settleEarly){A.appointmentStep(s,hooks);assert.equal(a.status,'ended');conserved(s,15);}
  deliver(s);conserved(s,30);
  assert.deepEqual([a.status,a.budget,a.spent,a.funds,s.gold],['ended',30,30,0,70]);
});

for(const recall of [false,true])test(`death before ${recall?'recall':'removal'} delivery cannot reactivate or refund the lost command`,()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.endAppointment(s,a.id,recall,{arrivalYear:3}),true);
  s.people[1].role='Deceased';s.armies=s.armies.filter(a=>a.leaderId!=='ren');
  deliver(s);conserved(s,30);
  assert.deepEqual([a.status,a.spent,a.funds,s.gold],['ended',30,0,70]);
});

test('an initial pending appointment also ends on death, without granting authority on late delivery',()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.endAppointment(s,a.id),true);deliver(s);
  // Complete recall locally so the same banner can receive a fresh appointment.
  assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);
  banner(s).x=1;banner(s).y=1;A.appointmentStep(s,hooks);
  assert.equal(a.status,'ended');
  assert.equal(A.appointDefender(s,'ren','post',{budget:30,arrivalYear:3}),true);
  s.people[1].role='Deceased';s.armies=s.armies.filter(a=>a.leaderId!=='ren');
  A.appointmentStep(s,hooks);conserved(s);
  assert.equal(a.status,'ended');assert.equal(a.spent,30);assert.equal(s.gold,70);
  deliver(s);conserved(s,30);assert.equal(a.status,'ended');
});

test('legacy pending orders retain strict reservation checks and survive inheritance settlement',()=>{
  const s=fixture(),a=item(s);
  assert.equal(A.reviseAppointment(s,a.id,{budget:60,arrivalYear:3}),true);
  delete pending(s).budgetAtDispatch;conserved(s);
  for(const mutate of [o=>o.reserved++,o=>o.budgetAtDispatch=29,o=>o.budgetAtDispatch=-1]){
    const bad=clone(s);mutate(pending(bad));const original=clone(bad);
    assert.throws(()=>A.ensureAppointments(bad,{validate:true}),/appointments/i);assert.deepEqual(bad,original);
  }
  s.ruler='ren';A.appointmentStep(s,hooks);conserved(s);
  assert.equal(a.status,'ended');assert.equal(s.gold,70,'Only carried funds return before courier delivery.');
  assert.equal(pending(s).budgetAtDispatch,30);
  s.ruler='ruler';
  assert.equal(A.appointDefender(s,'ren','post'),false,'An old pending order must settle before reappointment.');
  deliver(s);conserved(s);assert.equal(a.status,'ended');assert.equal(s.gold,100);
  assert.equal(A.appointDefender(s,'ren','post'),true);conserved(s);
});

function campaign({heir=false}={}) {
  const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=500;
  for(const t of s.map){t.terrain='plain';t.road=true;}
  const post=s.cities.find(c=>c.id==='mossfield');post.owner='you';
  if(heir)assert.equal(E.chooseHeir(s,'ren'),true);
  assert.equal(E.recruitArmy(s,'ren','willow-home'),true);banner(s).hp=100;s.selectedArmy='willow';
  // Begin knowledge with an actually remote banner so courier estimates use
  // received geography, rather than a hidden fixture relocation after dispatch.
  banner(s).x=post.x;banner(s).y=post.y;
  assert.equal(E.issueDefence(s,'ren','mossfield',{budget:30}),true);
  s.year=pending(s).arrivalYear;
  assert.equal(E.scheduleStep(s),true);
  s.year++;E.deliverReports(s);
  assert.equal(E.knowledgeView(s).appointments.items[0].status,'active');
  E.observe(s,()=>{banner(s).x=post.x;banner(s).y=post.y;banner(s).hp=30;},{source:'ren',location:post});
  s.court=1;
  return s;
}
function roundtrip(s) {
  const saved=clone(s),before=clone(saved),loaded=E.migrate(saved);
  assert.deepEqual(saved,before);assert.deepEqual(loaded.appointments,s.appointments);
  assert.deepEqual(E.knowledgeView(loaded).appointments,E.knowledgeView(s).appointments);
  return loaded;
}

for(const consumed of [15,30])test(`real engine reduction after ${consumed} spent roundtrips through every stage of a remote delivery`,()=>{
  let s=campaign();const a=item(s),central=s.gold;
  assert.equal(E.reviseDefence(s,a.id,{budget:0}),true);assert.equal(pending(s).arrivalYear,s.year+1);
  // Old saves have no snapshot; in-flight spending still must survive migration.
  delete pending(s).budgetAtDispatch;s=roundtrip(s);
  assert.equal(E.scheduleStep(s),true);assert.equal(item(s).spent,15);assert.equal(banner(s).hp,65);
  assert.equal(s.gold,central);assert.equal(item(s).budget,30);s=roundtrip(s);
  if(consumed===30){assert.equal(E.scheduleStep(s),true);assert.equal(item(s).spent,30);s=roundtrip(s);}
  // Zero AP isolates courier delivery from unrelated annual fiscal/mortality events.
  banner(s).ap=0;s.year=pending(s).arrivalYear;
  const actual=s.gold,known=E.knowledgeView(s).gold;
  assert.equal(E.scheduleStep(s),true);
  assert.deepEqual([item(s).budget,item(s).spent,item(s).funds],[consumed,consumed,0]);
  assert.equal(s.gold,actual+30-consumed);assert.equal(E.knowledgeView(s).gold,known);roundtrip(s);
});

test('real succession cancels a pending increase once and leaves its old delivery harmless',()=>{
  const s=campaign({heir:true});
  assert.equal(E.reviseDefence(s,item(s).id,{budget:60}),true);
  const order=pending(s),before=s.gold,arrival=order.arrivalYear;
  // Place the named adult heir within the existing physical succession radius.
  E.observe(s,()=>{const ruler=s.armies.find(a=>a.leaderId===s.ruler);banner(s).x=ruler.x+1;banner(s).y=ruler.y;},{remote:false});
  assert.equal(E.resolveDeath(s,'hana','battle'),true);
  assert.equal(s.ruler,'ren');assert.equal(item(s).status,'ended');assert.equal(s.gold,before+60);
  assert.equal(order.status,'cancelled');assert.equal(order.reserved,0);assert.equal(order.cancelledYear,s.year);assert.equal(order.arrivalYear,arrival);assert.equal(order.receivedYear,undefined);roundtrip(s);
  const after=clone(s);assert.equal(A.applyAppointmentOrder(s,order),false);assert.deepEqual(s,after);
});
