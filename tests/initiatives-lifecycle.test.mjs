import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
const copy=structuredClone,p=(s,id='ren')=>E.person(s,id),local=(s,f)=>E.observe(s,f,{remote:false});
function fresh(){const s=E.fresh({fog:false,actions:12,seed:614923});s.enemies=[];for(const t of s.map){t.terrain='plain';t.road=true;}for(const r of s.rivals)r.truceUntil=1000;E.startKnowledge(s);return s;}
const valid=s=>assert.doesNotThrow(()=>E.migrate(s));
function walk(s,x,y){for(const t of E.pathTo(s,x,y,'willow'))assert.equal(E.act(s,t.x,t.y,'willow'),true);}
function year(s){if(s.event)local(s,()=>E.resolveEvent(s,s.event.choices[0].id));assert.equal(E.endYear(s),true);valid(s);}

test('a newly independent adult cannot teleport to a distant recruiting town',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);local(s,()=>s.cities.find(c=>c.id==='mossfield').owner='you');const before=copy(s);assert.equal(E.recruitArmy(s,'ren','mossfield'),false);assert.deepEqual(s,before);assert.equal(E.recruitArmy(s,'ren','willow-home'),true);valid(s);
});
test('a physically absent independent adult rejects all local funding role care and recruitment menus atomically',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);walk(s,8,2);assert.equal(E.remotePerson(s,'ren'),true);const before=copy(s);
 for(const fn of [()=>E.manageInitiative(s,'ren','fund10'),()=>E.manageInitiative(s,'ren','pause'),()=>E.assignRole(s,'ren','Commander'),()=>E.recruitArmy(s,'ren','willow-home'),()=>E.recover(s,'ren','rest'),()=>E.issueGovernor(s,'ren','willow-home',{budget:0,urgent:true})]){assert.equal(fn(),false);assert.deepEqual(s,before);}valid(s);
});
test('court ward and expedition handoffs pause personal activity and return unused authority once',()=>{
 for(const kind of ['hostage','expedition']){
  const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);E.scheduleStep(s,{wait:false});const before=s.gold,remaining=p(s).initiative.funds,ap=p(s).initiative.actor.ap;
  if(kind==='hostage'){local(s,()=>s.rivals[0].relation=80);assert.equal(E.diplomacy(s,s.rivals[0].id,'hostage'),true);}else{local(s,()=>s.pois.push({id:'personal-party-ruin',name:'Nearby ruin',type:'ruin',x:1,y:8,done:false}));assert.equal(E.startExpedition(s,'personal-party-ruin',['ren'],'willow'),true);}
  assert.equal(p(s).initiative.status,'paused');assert.equal(p(s).initiative.actor.ap,ap);assert.equal(p(s).initiative.funds,0);assert.equal(s.gold,before+remaining);valid(s);const activity=copy(p(s).initiative);E.scheduleStep(s,{wait:false});assert.deepEqual(p(s).initiative,activity);valid(s);
 }
});
test('alternative succession office grant closes personal spending authority',()=>{
 const s=fresh();assert.equal(E.chooseHeir(s,'aki'),true);assert.equal(E.manageInitiative(s,'ren','fund10'),true);assert.equal(E.offerSettlement(s,'ren','office','willow-home'),true);assert.equal(p(s).initiative.status,'paused');assert.equal(p(s).initiative.funds,0);assert.equal(p(s).role,'Governor');valid(s);
});
test('local death command replacement preserves already spent personal time and funds',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);E.scheduleStep(s,{wait:false});const ap=p(s).initiative.actor.ap;assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(s.armies.find(a=>a.leaderId==='ren').ap,10);assert.equal(p(s).initiative.actor.ap,ap);assert.equal(p(s).initiative.status,'paused');assert.equal(p(s).initiative.funds,0);valid(s);
});
test('ordinary paid governor cancellation cannot restore personal AP or duplicate the allowance',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);E.scheduleStep(s,{wait:false});const ap=p(s).initiative.actor.ap;assert.equal(E.issueGovernor(s,'ren','willow-home',{budget:0,urgent:false}),true);const task=s.appointments.items[0];assert.equal(p(s).initiative.status,'paused');assert.equal(task.actor.ap,10);assert.equal(E.manageInitiative(s,'ren','resume'),false);valid(s);const pending=copy(s);assert.equal(E.removeDefence(s,task.id),false);assert.deepEqual(s,pending);E.scheduleStep(s,{wait:false});assert.equal(E.removeDefence(s,task.id),true);assert.equal(p(s).initiative.actor.ap,ap);assert.equal(p(s).initiative.funds,0);valid(s);
});
test('out-of-order sealed activity reports never restore spent funds or erase earned experience',()=>{
 const s=fresh();assert.equal(E.manageInitiative(s,'ren','fund10'),true);walk(s,8,2);E.scheduleStep(s,{wait:false});const old=s.knowledge.reports.find(r=>!r.received&&r.patches.some(q=>q.path.join('.')==='people.ren.initiative'&&q.value?.spent===5));assert.ok(old);old.arrivalYear=3;const sealed=copy(old.patches);E.scheduleStep(s,{wait:false});assert.equal(p(s).initiative.experience,1);assert.equal(p(E.knowledgeView(s)).initiative.experience,0);valid(s);
 year(s);assert.equal(p(E.knowledgeView(s)).initiative.spent,10);assert.equal(p(E.knowledgeView(s)).initiative.experience,1);const loaded=E.migrate(s);year(loaded);assert.deepEqual(loaded.knowledge.reports.find(r=>r.id===old.id).patches,sealed);assert.ok(p(E.knowledgeView(loaded)).initiative.experience>=1);assert.equal(p(E.knowledgeView(loaded)).initiative.spent,10);valid(loaded);
});
