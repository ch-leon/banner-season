import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dist/appointments.mjs';
import {initializeCharacterKnowledge,characterKnowledgeView} from '../dist/knowledge.mjs';

const clone=structuredClone,army=s=>s.armies.find(a=>a.leaderId==='relative'),item=s=>s.appointments.items[0],hero=s=>s.people.find(p=>p.id==='relative'),target=s=>s.cities.find(c=>c.id==='target');
function fixture({at={x:4,y:4},goal={x:5,y:4},fog=false,knowledge=false}={}){
 const s={mapSize:9,year:1,nextId:1,ruler:'ruler',generation:1,gold:200,court:3,rng:123,settings:{fog,actions:8},campaign:{ended:false},log:[],last:'',
  people:[{id:'ruler',name:'Ruler',age:40,role:'Ruler',attrs:{martial:3,leadership:3,stewardship:3,diplomacy:3}},{id:'relative',name:'Relative',age:25,role:'Commander',trait:'Steadfast',attrs:{martial:4,leadership:4,stewardship:3,diplomacy:3},bonds:{ruler:10},resentment:0,injury:0,stress:0}],
  armies:[{id:'ruler-army',leaderId:'ruler',x:0,y:0,hp:100,ap:8},{id:'relative-army',leaderId:'relative',...at,hp:100,ap:8}],enemies:[],
  rivals:[{id:'cedar',name:'Cedar',relation:-30,truceUntil:0,allianceUntil:0}],
  cities:[{id:'base',name:'Base',x:0,y:0,owner:'you',guard:35,specialty:'balanced',governorId:null,history:[]},{id:'target',name:'Target',...goal,owner:'cedar',guard:30,specialty:'balanced',governorId:null,history:[]}],map:[],explored:[],pois:[],heirlooms:[],quests:[],expedition:null};
 for(let y=0;y<9;y++)for(let x=0;x<9;x++)s.map.push({x,y,terrain:'plain',road:false});s.explored=fog?['0,0','1,1']:s.map.map(t=>`${t.x},${t.y}`);
 if(knowledge)initializeCharacterKnowledge(s,{newCampaign:true});return s;
}
const hooks={
 move(s,a,x,y){const t=s.map.find(t=>t.x===x&&t.y===y),cost=t.terrain==='forest'&&!t.road?2:1;if(a.ap<cost)return false;a.ap-=cost;a.x=x;a.y=y;return true;},
 rest(s,a){a.ap-=2;a.restedYear=s.year;a.hp=Math.min(100,a.hp+12);hero(s).injury=Math.max(0,hero(s).injury-1);hero(s).stress=Math.max(0,hero(s).stress-15);return true;},
 reinforce(s,a){a.ap-=2;a.hp=Math.min(100,a.hp+35);return true;},
 battle(s,a,e){a.ap-=2;s.enemies.find(n=>n.id===e.id).hp=Math.max(0,e.hp-30);a.hp-=5;return true;},
 attackTown(s,a,c){a.ap-=2;const actual=s.cities.find(t=>t.id===c.id);actual.guard=Math.max(0,actual.guard-20);if(!actual.guard)actual.owner='you';return true;}
};
function appoint(s,options={}){assert.equal(A.appointCampaign(s,'relative','target',options),true);return item(s);}
function deliver(s){const o=s.appointments.orders.find(o=>o.status==='pending');s.year=Math.max(s.year,o.arrivalYear);assert.equal(A.applyAppointmentOrder(s,o),true);return o;}
function ready(s,options={}){const a=appoint(s,options);deliver(s);return a;}
function step(s,more={}){return A.appointmentStep(s,{...hooks,...more})[0];}
function valid(s){const before=clone(s);A.ensureAppointments(s,{validate:true});assert.deepEqual(s,before);}

test('campaign delegates the existing adult company and reserves its lifetime purse without actions',()=>{
 const s=fixture(),count=s.armies.length,a=appoint(s,{budget:30,arrivalYear:2});assert.equal(a.kind,'campaign');assert.equal(a.cityId,'target');assert.equal(a.priority,'advance');assert.equal(a.status,'pending');assert.equal(s.gold,170);assert.equal(army(s).ap,8);assert.equal(s.armies.length,count);assert.equal(A.appointmentFor(s,a.armyId),a);assert.equal(step(s),undefined);const before=clone(s);for(let n=0;n<10;n++)A.appointmentsView(s);assert.deepEqual(s,before);deliver(s);assert.equal(army(s).ap,8);valid(s);
});

test('assaults use only the named target and prepay five gold before actual two-AP combat',()=>{
 const s=fixture(),a=ready(s),gold=s.gold;let calls=0;const attackTown=(s,unit,c)=>{calls++;assert.equal(c.id,'target');assert.equal(a.funds,30-calls*5);assert.equal(a.spent,calls*5);return hooks.attackTown(s,unit,c);};
 const first=step(s,{attackTown});assert.equal(first.action,'assault');assert.equal(first.cost,5);assert.equal(first.ap,2);assert.equal(army(s).ap,6);assert.equal(a.funds,25);assert.equal(target(s).guard,10);assert.equal(s.gold,gold);assert.equal(step(s,{attackTown}).action,'assault');assert.equal(target(s).owner,'you');assert.equal(step(s).action,'wait');assert.equal(a.spent,10);assert.match(a.history.at(-1).reason,/friendly/);valid(s);
});

test('insufficient assault authority or AP cannot be bypassed through repeated steps',()=>{
 for(const budget of [0,4]){const s=fixture(),a=ready(s,{budget});const r=step(s);assert.equal(r.outcome,'inability');assert.equal(r.action,'wait');assert.equal(a.spent,0);assert.equal(target(s).guard,30);assert.equal(army(s).ap,7);}
 const s=fixture(),a=ready(s);army(s).ap=1;assert.equal(step(s).outcome,'inability');assert.equal(army(s).ap,0);assert.equal(a.spent,0);assert.equal(step(s),undefined);valid(s);
});

test('an atomically failed legal assault returns its prepayment but consumes bounded time',()=>{
 const s=fixture(),a=ready(s),funds=a.funds,spent=a.spent;assert.equal(step(s,{attackTown:()=>false}).outcome,'inability');assert.equal(a.funds,funds);assert.equal(a.spent,spent);assert.equal(army(s).ap,7);assert.equal(target(s).guard,30);valid(s);
});

test('fatal assault resolves carried authority exactly once after prepayment',()=>{
 const s=fixture(),a=ready(s);const result=step(s,{attackTown(s,unit){assert.equal(a.spent,5);assert.equal(a.funds,25);unit.ap-=2;hero(s).role='Deceased';s.armies=s.armies.filter(b=>b!==unit);assert.equal(A.endUnavailableCommand(s,a),true);assert.equal(a.spent,30);return true;}});
 assert.equal(result.action,'assault');assert.equal(result.cost,5);assert.equal(a.status,'ended');assert.equal(a.funds,0);assert.equal(a.spent,30);assert.equal(a.budget,30);assert.equal(a.history.filter(h=>h.action==='end').length,1);const after=clone(s);assert.equal(A.endUnavailableCommand(s,a),false);assert.deepEqual(s,after);valid(s);
});

test('travel consumes real terrain costs and no unearned campaign strength',()=>{
 const s=fixture({at:{x:1,y:1},goal:{x:7,y:7}}),a=ready(s);for(const tile of s.map)if(tile.x===2&&tile.y===2)tile.terrain='forest';const before=army(s).hp,r=step(s);assert.equal(r.action,'travel');assert.ok(r.ap>=1&&r.ap<=2);assert.equal(army(s).hp,before);assert.equal(a.spent,0);assert.equal(s.armies.length,2);valid(s);
});

test('neutral and friendly targets cannot receive new offensive mandates',()=>{
 for(const owner of ['you','neutral']){const s=fixture();target(s).owner=owner;const before=clone(s);assert.equal(A.appointCampaign(s,'relative','target'),false);assert.deepEqual(s,before);}
 const hidden=fixture({fog:true,goal:{x:8,y:8}}),before=clone(hidden);assert.equal(A.appointCampaign(hidden,'relative','target'),false);assert.deepEqual(hidden,before);
});

test('only issuer-known hostility authorizes dispatch despite hidden actual ownership changes',()=>{
 const a=fixture({knowledge:true}),b=clone(a);target(b).owner='neutral';assert.equal(A.appointCampaign(a,'relative','target'),true);assert.equal(A.appointCampaign(b,'relative','target'),true);assert.deepEqual(item(a),item(b));
 const unknown=fixture({knowledge:true});delete unknown.characterKnowledge.records.ruler.towns.target;const before=clone(unknown);assert.equal(A.appointCampaign(unknown,'relative','target'),false);assert.deepEqual(unknown,before);
});

test('received treaties pause the campaign without inventing legal peace expiry or spending',()=>{
 const s=fixture();s.rivals[0].truceUntil=3;initializeCharacterKnowledge(s,{newCampaign:true});const a=ready(s);const r=step(s);assert.equal(r.action,'wait');assert.equal(r.outcome,'adaptation');assert.match(r.reason,/peace or alliance/);assert.equal(a.spent,0);assert.equal(target(s).guard,30);s.year=4;army(s).ap=8;assert.equal(step(s).action,'assault');valid(s);
});

test('hidden distant politics, terrain and target guard do not affect a personally identical march',()=>{
 const a=fixture({knowledge:true,at:{x:1,y:1},goal:{x:7,y:7}}),b=clone(a);ready(a);ready(b);target(b).guard=100;target(b).owner='neutral';b.rivals[0].truceUntil=100;b.map.find(t=>t.x===8&&t.y===8).terrain='water';const first=step(a),second=step(b);assert.deepEqual(first,second);assert.deepEqual(army(a),army(b));assert.deepEqual(item(a).history,item(b).history);assert.equal(characterKnowledgeView(b,'relative').towns.find(t=>t.id==='target').owner,'cedar');
});

test('observed changes to neutral or friendly ownership stop conquest while keeping ordinary revision available',()=>{
 for(const owner of ['you','neutral']){const s=fixture(),a=ready(s);target(s).owner=owner;assert.equal(step(s).action,'wait');assert.equal(target(s).guard,30);assert.equal(a.spent,0);assert.equal(A.reviseAppointment(s,a.id,{risk:'cautious'}),true);deliver(s);assert.equal(a.risk,'cautious');valid(s);}
});

test('a changed objective requires newly known hostility but unchanged objective can retain neutral status',()=>{
 const s=fixture(),a=ready(s);s.cities.push({id:'other',name:'Other',x:7,y:0,owner:'neutral',guard:30});const before=clone(s);assert.equal(A.reviseAppointment(s,a.id,{cityId:'other'}),false);assert.deepEqual(s,before);target(s).owner='neutral';assert.equal(A.reviseAppointment(s,a.id,{budget:40,priority:'preserve'}),true);deliver(s);assert.equal(a.budget,40);assert.equal(a.priority,'preserve');valid(s);
});

test('campaign never traverses or attacks an intervening neutral settlement',()=>{
 const s=fixture({at:{x:0,y:0},goal:{x:6,y:0}});for(const t of s.map)if(t.y>0)t.terrain='mountain';s.cities.push({id:'neutral-block',name:'Neutral block',x:2,y:0,owner:'neutral',guard:10});const a=ready(s);for(let n=0;n<8;n++)step(s);assert.ok(army(s).x<2);assert.equal(s.cities.at(-1).owner,'neutral');assert.equal(target(s).guard,30);assert.equal(a.spent,0);assert.match(a.history.at(-1).reason,/known terrain|frontier/);valid(s);
});

test('a hostile force at the named town is handled by paid assault rather than free field defence',()=>{
 const s=fixture();s.enemies.push({id:'screen',name:'Screen',faction:'cedar',x:5,y:4,hp:20});const a=ready(s);let assault=0,battles=0;const r=step(s,{attackTown(s,unit,c){assault++;return hooks.attackTown(s,unit,c);},battle(){battles++;return true;}});assert.equal(r.action,'assault');assert.equal(a.spent,5);assert.equal(assault,1);assert.equal(battles,0);assert.match(r.reason,/hostile screen 20/);
});

test('an immediate field threat uses existing self-defence costs without authorizing extra towns',()=>{
 const s=fixture();s.enemies.push({id:'field',name:'Field threat',faction:'bandits',x:4,y:5,hp:30});const a=ready(s),r=step(s);assert.equal(r.action,'defend');assert.equal(r.ap,2);assert.equal(r.cost,0);assert.equal(a.spent,0);assert.equal(target(s).guard,30);valid(s);
});

test('risk, skills, traits and preservation priority cause concrete different assault decisions',()=>{
 const s=fixture();target(s).guard=90;hero(s).trait='Thoughtful';const a=ready(s,{risk:'cautious'});assert.notEqual(step(s).action,'assault');assert.equal(a.spent,0);
 const bold=fixture();target(bold).guard=90;hero(bold).trait='Spirited';ready(bold,{risk:'bold'});assert.equal(step(bold).action,'assault');
 const preserved=fixture();target(preserved).guard=90;hero(preserved).trait='Thoughtful';ready(preserved,{risk:'balanced',priority:'preserve'});assert.notEqual(step(preserved).action,'assault');
});

test('a resentful relative refuses a concretely unsafe bold assault',()=>{
 const s=fixture();target(s).guard=250;hero(s).resentment=90;hero(s).bonds.ruler=-20;ready(s,{risk:'bold'});const r=step(s);assert.equal(r.outcome,'refusal');assert.match(r.reason,/resentment 90, ruler bond -20/);assert.equal(target(s).guard,250);assert.equal(item(s).spent,0);
});

test('wounds seek actual friendly care and affordable replacements conserve authority',()=>{
 const s=fixture({at:{x:1,y:1},goal:{x:7,y:7}}),a=ready(s);hero(s).injury=2;assert.equal(step(s).action,'rest');assert.equal(hero(s).injury,1);assert.equal(a.spent,0);assert.equal(army(s).ap,6);
 const injured=fixture({at:{x:4,y:4},goal:{x:7,y:7}});ready(injured);hero(injured).injury=2;assert.equal(step(injured).action,'retreat');assert.ok(army(injured).x<4||army(injured).y<4);
 const low=fixture({at:{x:1,y:1},goal:{x:7,y:7}}),b=ready(low,{budget:30});army(low).hp=60;assert.equal(step(low).action,'reinforce');assert.equal(b.spent,15);assert.equal(b.funds,15);assert.equal(army(low).hp,95);assert.equal(army(low).ap,6);valid(low);
});

test('removal refunds unused authority and holds the real location without paid campaign actions',()=>{
 const s=fixture(),a=ready(s);assert.equal(A.endAppointment(s,a.id),true);deliver(s);const position=[army(s).x,army(s).y];assert.equal(a.status,'holding');assert.equal(a.funds,0);assert.equal(a.budget,a.spent);assert.equal(step(s).action,'wait');assert.deepEqual([army(s).x,army(s).y],position);assert.equal(target(s).guard,30);valid(s);
});

test('recall follows dispatched coordinates and ends only upon physical reunion',()=>{
 const s=fixture(),a=ready(s);assert.equal(A.endAppointment(s,a.id,true),true);deliver(s);for(let n=0;n<8&&a.status!=='ended';n++)step(s);assert.equal(a.status,'ended');assert.ok(army(s).x<=1&&army(s).y<=1);assert.equal(a.funds,0);assert.equal(A.appointmentFor(s,a.armyId),null);valid(s);
 const moved=fixture({at:{x:1,y:1}}),b=ready(moved);assert.equal(A.endAppointment(moved,b.id,true),true);deliver(moved);moved.armies[0].x=8;moved.armies[0].y=8;assert.equal(step(moved).action,'wait');assert.equal(b.status,'recalling');assert.match(b.history.at(-1).reason,/ruler moved/);
});

test('repeated revisions cannot reset AP, authority or historical role identity',()=>{
 const s=fixture(),a=ready(s);step(s);const ap=army(s).ap,spent=a.spent;assert.equal(A.reviseAppointment(s,a.id,{priority:'preserve',budget:40,arrivalYear:2}),true);assert.equal(A.reviseAppointment(s,a.id,{risk:'bold'}),false);assert.equal(A.appointCampaign(s,'relative','target'),false);assert.equal(army(s).ap,ap);deliver(s);assert.equal(a.spent,spent);assert.equal(a.funds,40-spent);assert.equal(army(s).ap,ap);valid(s);
});

test('ended army responsibilities can change roles without invalidating old campaign or exploration orders',()=>{
 const s=fixture({at:{x:1,y:1}});target(s).owner='you';assert.equal(A.appointDefender(s,'relative','target',{budget:30}),true);deliver(s);let a=item(s);A.endAppointment(s,a.id,true);deliver(s);step(s);assert.equal(a.status,'ended');target(s).owner='cedar';assert.equal(A.appointCampaign(s,'relative','target',{budget:40}),true);deliver(s);A.endAppointment(s,a.id,true);deliver(s);step(s);assert.equal(a.status,'ended');assert.equal(A.appointExplorer(s,'relative','base',{objective:{x:4,y:4,radius:2},budget:50}),true);deliver(s);valid(s);assert.equal(a.kind,'explore');assert.ok(s.appointments.orders.some(o=>o.direction.priority==='advance'));
 A.endAppointment(s,a.id,true);deliver(s);step(s);assert.equal(a.status,'ended');assert.equal(A.appointCampaign(s,'relative','target',{budget:50}),true);deliver(s);valid(s);
});

test('the supporting army and individual party members both exclude new campaign authority atomically',()=>{
 for(const expedition of [{armyId:'relative-army',party:['ruler']},{armyId:'ruler-army',party:['relative']}]){const s=fixture();s.expedition=expedition;const before=clone(s);assert.equal(A.appointCampaign(s,'relative','target'),false);assert.deepEqual(s,before);}
 const s=fixture(),a=ready(s);s.expedition={armyId:army(s).id,party:['ruler']};const before=clone(army(s));assert.equal(step(s),undefined);assert.deepEqual(army(s),before);assert.equal(a.spent,0);
});

test('campaign schema rejects invalid role priorities, illicit geometry and conflicting pending orders',()=>{
 const original=fixture();ready(original);for(const mutate of [s=>item(s).priority='town',s=>item(s).objective={x:4,y:4,radius:2},s=>{const a=item(s);s.appointments.orders[0].status='pending';a.status='pending';s.appointments.orders[0].direction.priority='survey';s.appointments.orders[0].direction.objective={x:4,y:4,radius:2};},s=>item(s).funds--]){const bad=clone(original);mutate(bad);assert.throws(()=>A.ensureAppointments(bad,{validate:true}));}
 const old=fixture();A.ensureAppointments(old,{validate:true});assert.deepEqual(old.appointments,{items:[],orders:[]});
});


test('valid long observed labels cannot overflow persisted campaign history',()=>{
 const s=fixture();hero(s).trait='T'.repeat(1000);target(s).name='N'.repeat(300);initializeCharacterKnowledge(s,{newCampaign:true});const a=ready(s);assert.equal(step(s).action,'assault');assert.ok(a.history.at(-1).reason.length<=1000);assert.equal(target(s).name.length,300);valid(s);
});


test('repeated fallen-command cleanup cannot duplicate closure or refund a pending central reserve twice',()=>{
 const s=fixture(),a=ready(s);assert.equal(A.reviseAppointment(s,a.id,{budget:60,arrivalYear:2}),true);const order=s.appointments.orders.find(o=>o.status==='pending');assert.equal(order.reserved,30);hero(s).role='Deceased';s.armies=s.armies.filter(unit=>unit.id!==a.armyId);assert.equal(A.endUnavailableCommand(s,a),true);assert.equal(a.funds,0);assert.equal(a.spent,30);assert.equal(a.history.filter(h=>h.action==='end').length,1);const closed=clone(s);
 for(let n=0;n<3;n++)assert.equal(A.endUnavailableCommand(s,a),false);assert.deepEqual(s,closed);assert.equal(step(s),undefined);assert.deepEqual(s,closed);s.year=2;const gold=s.gold;assert.equal(A.applyAppointmentOrder(s,order),true);assert.equal(order.status,'cancelled');assert.equal(order.reserved,0);assert.equal(s.gold,gold+30);assert.equal(a.status,'ended');assert.equal(a.history.filter(h=>h.action==='end').length,1);const settled=clone(s);assert.equal(A.endUnavailableCommand(s,a),false);assert.equal(A.applyAppointmentOrder(s,order),false);assert.deepEqual(s,settled);valid(s);
});


test('valid zero skills lower assault tolerance instead of inheriting default martial or leadership',()=>{
 for(const [martial,leadership] of [[0,0],[0,3],[3,0]]){
  const s=fixture();target(s).guard=105;Object.assign(hero(s).attrs,{martial,leadership});const a=ready(s),r=step(s);assert.equal(r.outcome,'adaptation');assert.notEqual(r.action,'assault');assert.equal(a.spent,0);assert.equal(target(s).guard,105);assert.ok(r.reason.includes(`martial/leadership ${(martial+leadership)/2}`));valid(s);
 }
 const ordinary=fixture();target(ordinary).guard=105;Object.assign(hero(ordinary).attrs,{martial:3,leadership:3});ready(ordinary);assert.equal(step(ordinary).action,'assault');assert.equal(item(ordinary).spent,5);assert.equal(target(ordinary).guard,85);valid(ordinary);
});
