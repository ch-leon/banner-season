import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitiative,validInitiative,initiativeAction,applyInitiativeAction,resetInitiativeYear,
  grantInitiativeFunds,refundInitiativeFunds,pauseInitiative,resumeInitiative,recallInitiative,rejectInitiativeAction
} from '../dist/initiatives.mjs';

const copy=structuredClone;
const start={x:1,y:1};
function evidence({trait='Thoughtful',attribute='martial'}={}) {
  return {self:{id:'ren',trait,education:attribute,attrs:{leadership:5,martial:5,stewardship:5,diplomacy:5}},people:[{id:'hana',role:'Ruler',x:3,y:1,present:true}],towns:[{id:'willow-home',owner:'you',governorId:null,x:1,y:1}],terrain:Array.from({length:5},(_,y)=>Array.from({length:5},(_,x)=>({x,y,terrain:'plain',road:true}))).flat()};
}
const fresh=attribute=>createInitiative(1,start,{attribute:attribute||'martial'});
const plan=(r,known=evidence(),selfGoal)=>initiativeAction(r,{year:r.actor.year,known,selfGoal});
const act=(r,known=evidence(),selfGoal)=>applyInitiativeAction(r,plan(r,known,selfGoal),r.actor.year);
const valid=r=>assert.equal(validInitiative(r,r.actor.year,{mapSize:11,peopleIds:['ren','hana'],townIds:['willow-home'],personId:'ren'}),true);

test('new actors have zero allowance four finite annual AP and strict legacy absence',()=>{
 const r=fresh();assert.deepEqual(r.actor,{x:1,y:1,ap:4,year:1});assert.equal(r.budget,0);assert.equal(r.spent,0);assert.equal(r.funds,0);valid(r);assert.equal(validInitiative(undefined,1),true);for(const value of [null,{},[],false])assert.equal(validInitiative(value,1),false);assert.equal(createInitiative(0,start),null);assert.equal(createInitiative(1,{x:-1,y:1}),null);assert.equal(createInitiative(1,start,{attribute:'magic'}),null);
});

test('free practice needs two AP and real repeated work earns one capped skill point',()=>{
 const r=fresh(),known=evidence();let gains=0;
 for(let year=1;year<=10;year++){
  if(year>1)assert.equal(resetInitiativeYear(r,year),true);
  for(let step=0;step<4;step++){const result=act(r,known);gains+=result.skill?.amount||0;assert.equal(r.spent,0);valid(r);}
 }
 assert.equal(gains,4);assert.equal(r.experience,4);assert.ok(r.practice<4);assert.equal(plan(r,known),null);
});

test('five reserved gold speeds practice without reaching into a treasury',()=>{
 const free=fresh(),paid=fresh(),known=evidence();assert.equal(grantInitiativeFunds(paid,5,1),true);const action=plan(paid,known);assert.equal(action.kind,'lesson');assert.equal(action.cost,5);assert.equal(action.ap,2);assert.equal(applyInitiativeAction(paid,action,1).changed,true);assert.equal(paid.practice,2);assert.equal(paid.spent,5);assert.equal(paid.funds,0);assert.equal(plan(paid,known).kind,'practice');act(free,known);assert.equal(free.practice,1);valid(paid);valid(free);
});

test('finite allowance conserves budget and refund reduces authority to already spent money',()=>{
 const r=fresh();assert.equal(grantInitiativeFunds(r,13,1),true);act(r);assert.deepEqual([r.budget,r.spent,r.funds],[13,5,8]);assert.equal(refundInitiativeFunds(r,1),8);assert.deepEqual([r.budget,r.spent,r.funds],[5,5,0]);const before=copy(r);assert.equal(refundInitiativeFunds(r,1),0);assert.deepEqual(r,before);assert.equal(grantInitiativeFunds(r,7,1),true);assert.deepEqual([r.budget,r.spent,r.funds],[12,5,7]);assert.equal(r.actor.ap,2);valid(r);
});

test('unaffordable lessons and false cost or progress payloads reject atomically',()=>{
 const r=fresh();grantInitiativeFunds(r,4,1);assert.equal(plan(r).kind,'practice');const lesson={...plan(r),kind:'lesson',cost:5,progress:2};const before=copy(r);assert.equal(applyInitiativeAction(r,lesson,1).changed,false);assert.deepEqual(r,before);
 for(const change of [a=>a.cost=0,a=>a.ap=1,a=>a.progress=4,a=>a.attribute='diplomacy']){const x=fresh();grantInitiativeFunds(x,5,1);const a=plan(x);change(a);const saved=copy(x);assert.equal(applyInitiativeAction(x,a,1).changed,false);assert.deepEqual(x,saved);}
});

test('repeated planning menus inputs and same-year reset cannot generate additional time',()=>{
 const r=fresh(),before=copy(r);for(let i=0;i<100;i++){assert.equal(plan(r).kind,'practice');assert.equal(resetInitiativeYear(r,1),false);}assert.deepEqual(r,before);act(r);act(r);assert.equal(r.actor.ap,0);const exhausted=copy(r);for(let i=0;i<20;i++){assert.equal(plan(r),null);assert.equal(applyInitiativeAction(r,{kind:'practice',ap:2,cost:0,attribute:'martial',progress:1,reason:'Practice.'},1).changed,false);assert.equal(resetInitiativeYear(r,1),false);}assert.deepEqual(r,exhausted);
});

test('pause resume and responsibility handoff preserve remaining AP and physical position',()=>{
 const r=fresh();act(r);assert.equal(pauseInitiative(r,1),true);assert.equal(plan(r),null);assert.equal(r.actor.ap,2);assert.equal(resetInitiativeYear(r,1),false);assert.equal(resumeInitiative(r,1),true);assert.equal(r.actor.ap,2);assert.deepEqual({x:r.actor.x,y:r.actor.y},start);assert.equal(resumeInitiative(r,1),false);act(r);assert.equal(r.actor.ap,0);pauseInitiative(r,1);resetInitiativeYear(r,2);assert.equal(r.status,'paused');assert.equal(r.actor.ap,4);assert.equal(plan(r),null);resumeInitiative(r,2);assert.equal(r.actor.ap,4);valid(r);
});

test('a partial annual AP balance permits travel but never a discounted practice action',()=>{
 const r=fresh();applyInitiativeAction(r,{kind:'proposal',ap:1,cost:0,townId:'willow-home',reason:'A concrete service request.'},1);act(r);assert.equal(r.actor.ap,1);assert.equal(plan(r),null);const before=copy(r);assert.equal(applyInitiativeAction(r,{kind:'practice',ap:1,cost:0,attribute:'martial',progress:1,reason:'Attempt discounted practice.'},1).changed,false);assert.deepEqual(r,before);valid(r);
});

test('social initiative follows only known physical routes and earns a visit on actual co-location',()=>{
 const r=fresh(),known=evidence({trait:'Steadfast'});let a=plan(r,known);assert.equal(a.kind,'travel');assert.equal(a.ap,1);assert.equal(applyInitiativeAction(r,a,1).bond,null);assert.equal(r.activity,'visit');assert.equal(r.targetId,'hana');a=plan(r,known);assert.equal(a.kind,'travel');assert.equal(applyInitiativeAction(r,a,1).bond,null);assert.deepEqual({x:r.actor.x,y:r.actor.y},{x:3,y:1});a=plan(r,known);assert.equal(a.kind,'visit');const result=applyInitiativeAction(r,a,1);assert.deepEqual(result.bond,{personId:'hana',amount:5});assert.match(result.deed,/Visited hana/);assert.equal(r.lastVisitYear,1);assert.equal(r.actor.ap,1);assert.equal(r.activity,'return');assert.equal(plan(r,known).kind,'travel');valid(r);
});

test('an existing bond goal chooses its person while a steadfast default chooses a feasible known contact',()=>{
 const r=fresh(),known=evidence({trait:'Thoughtful'});let called=0;const callback=id=>{assert.equal(id,'ren');called++;return {kind:'bond',bondId:'hana',claimedYear:null};};assert.equal(plan(r,known,callback).kind,'travel');assert.equal(called,1);assert.equal(r.proposal,null);
 const absent=evidence({trait:'Steadfast'});absent.people[0].present=false;assert.equal(plan(fresh(),absent).kind,'practice');const blocked=evidence({trait:'Steadfast'});blocked.terrain=[];assert.equal(plan(fresh(),blocked).kind,'practice');
});

test('lifelong goals are read only and never chosen replaced progressed or rewarded by this model',()=>{
 const r=fresh(),known=evidence(),goal={kind:'study',attribute:'martial',progress:0,chosenYear:1,claimedYear:null};const before=copy(goal);act(r,known,()=>goal);assert.deepEqual(goal,before);assert.equal(r.practice,1);assert.equal(Object.hasOwn(r,'lifelongGoal'),false);assert.equal(Object.hasOwn(r,'reward'),false);
});

test('a real visit gives diplomacy practice only for the matching activity counter and remains capped',()=>{
 for(const attribute of ['diplomacy','martial']){const r=fresh(attribute),known=evidence({trait:'Steadfast',attribute});known.towns=[];known.people[0]={...known.people[0],...start};let gains=0;for(let year=1;year<=20;year++){if(year>1)resetInitiativeYear(r,year);const out=act(r,known);assert.deepEqual(out.bond,{personId:'hana',amount:5});gains+=out.skill?.amount||0;assert.equal(r.lastVisitYear,year);valid(r);}assert.equal(gains,attribute==='diplomacy'?4:0);assert.equal(r.experience,gains);}
});

test('forest travel has a real two-AP cost while known roads reduce it to one',()=>{
 for(const road of [false,true]){const r=fresh(),known=evidence({trait:'Steadfast'});known.people[0]={...known.people[0],x:2,y:1};known.terrain=[{...start,terrain:'plain',road:true},{x:2,y:1,terrain:'forest',road}];const a=plan(r,known);assert.equal(a.kind,'travel');assert.equal(a.ap,road?1:2);applyInitiativeAction(r,a,1);assert.equal(r.actor.ap,road?3:2);valid(r);}
});

test('unknown terrain water mountains and unreachable people do not create cosmetic movement',()=>{
 for(const terrain of [undefined,'water','mountain']){const r=fresh(),known=evidence({trait:'Steadfast'});known.terrain=[{...start,terrain:'plain',road:true},...(terrain?[{x:2,y:1,terrain,road:true}]:[])];const before=copy(r),a=plan(r,known);assert.equal(a.kind,'practice');assert.deepEqual(r,before);}
});

test('decisions are invariant when unrelated hidden worlds differ from the supplied evidence',()=>{
 const r=fresh(),known=evidence({trait:'Steadfast'}),snapshot=copy(known),actor=copy(r);const a=plan(r,known),b=plan(copy(r),copy(known));assert.deepEqual(a,b);assert.deepEqual(known,snapshot);assert.deepEqual(r,actor);for(let i=0;i<50;i++)assert.deepEqual(plan(r,known),a);
});

test('ambitious lifelong service goals and earned experience make descriptive proposals without authority',()=>{
 const r=fresh(),known=evidence({trait:'Ambitious'}),goal={kind:'governor'};const a=plan(r,known,()=>goal);assert.equal(a.kind,'proposal');assert.equal(a.townId,'willow-home');const out=applyInitiativeAction(r,a,1);assert.deepEqual(out.proposal,{kind:'govern',year:1,townId:'willow-home',status:'pending'});assert.equal(r.actor.ap,3);assert.equal(known.towns[0].governorId,null);assert.equal(known.self.role,undefined);assert.notEqual(plan(r,known,()=>goal)?.kind,'proposal');valid(r);
 const earned=fresh();for(let year=1;year<=4;year++){if(year>1)resetInitiativeYear(earned,year);act(earned);act(earned);}resetInitiativeYear(earned,5);assert.equal(earned.experience,2);assert.equal(plan(earned).kind,'proposal');
});

test('proposal acknowledgements stay once-only and unavailable towns cannot be proposed',()=>{
 for(const status of ['pending','declined','accepted']){const r=fresh(),known=evidence({trait:'Ambitious'});act(r,known,()=>({kind:'governor'}));r.proposal.status=status;assert.notEqual(plan(r,known,()=>({kind:'governor'}))?.kind,'proposal');valid(r);}
 for(const owner of ['neutral','rival']){const r=fresh(),known=evidence({trait:'Ambitious'});known.towns[0].owner=owner;assert.notEqual(plan(r,known,()=>({kind:'governor'}))?.kind,'proposal');}const known=evidence({trait:'Ambitious'});known.towns[0].governorId='hana';assert.notEqual(plan(fresh(),known,()=>({kind:'governor'}))?.kind,'proposal');
});

test('physical return walks its known route and continues with remaining time at arrival',()=>{
 const r=fresh(),known=evidence();assert.equal(recallInitiative(r,{x:3,y:1},1),true);assert.equal(recallInitiative(r,{x:3,y:1},1),false);let out=act(r,known);assert.equal(out.arrived,false);assert.equal(r.status,'active');out=act(r,known);assert.equal(out.arrived,true);assert.equal(r.status,'active');assert.equal(r.activity,'study');assert.equal(r.actor.ap,2);assert.equal(plan(r,known).kind,'practice');act(r,known);assert.equal(r.actor.ap,0);assert.equal(plan(r,known),null);valid(r);
 const home=fresh();assert.equal(recallInitiative(home,start,1),true);assert.equal(home.status,'paused');assert.equal(home.actor.ap,4);assert.equal(recallInitiative(home,start,1),false);
});

test('a blocked recall stays physically away and never spends AP on an invented path',()=>{
 const r=fresh(),known=evidence();recallInitiative(r,{x:9,y:9},1);const before=copy(r);assert.equal(plan(r,known),null);assert.deepEqual(r,before);assert.deepEqual({x:r.actor.x,y:r.actor.y},start);valid(r);
});

test('malformed actions cannot teleport borrow funds exceed AP or repeatedly visit',()=>{
 const actions=[{kind:'travel',x:4,y:1,ap:1,cost:0,activity:'visit',targetId:'hana'}, {kind:'travel',x:2,y:1,ap:0,cost:0,activity:'visit',targetId:'hana'}, {kind:'practice',ap:5,cost:0,attribute:'martial',progress:1},{kind:'practice',ap:2,cost:-1,attribute:'martial',progress:1},{kind:'visit',ap:0,cost:0,targetId:'hana'},{kind:'proposal',ap:1,cost:1,townId:'willow-home'}];
 for(const a of actions){const r=fresh(),before=copy(r);assert.equal(applyInitiativeAction(r,{...a,reason:'An invalid action.'},1).changed,false);assert.deepEqual(r,before);}
 const r=fresh(),known=evidence({trait:'Steadfast'});known.people[0]={...known.people[0],...start};const a=plan(r,known);assert.equal(applyInitiativeAction(r,a,1).changed,true);const before=copy(r);assert.equal(applyInitiativeAction(r,a,1).changed,false);assert.deepEqual(r,before);
});

test('history stays bounded and ordered while every completed action survives JSON reload',()=>{
 let r=fresh(),known=evidence();for(let year=1;year<=15;year++){if(year>1)resetInitiativeYear(r,year);grantInitiativeFunds(r,5,year);act(r,known);refundInitiativeFunds(r,year);pauseInitiative(r,year);resumeInitiative(r,year);const before=copy(r);r=JSON.parse(JSON.stringify(r));assert.deepEqual(r,before);valid(r);assert.ok(r.history.length<=20);}assert.equal(r.history.length,20);
});

test('strict sealed records reject corrupt shape identity accounting future dates and annual time',()=>{
 const base=fresh();grantInitiativeFunds(base,8,1);act(base);const mutations=[r=>r.extra=true,r=>delete r.home,r=>r.version=2,r=>r.status='travelling',r=>r.actor.ap=5,r=>r.actor.ap=4,r=>r.actor.year=2,r=>r.actor.extra=true,r=>r.home={x:11,y:1},r=>r.activity='visit',r=>{r.activity='visit';r.targetId='unknown';},r=>{r.activity='visit';r.targetId='ren';},r=>r.experience=5,r=>r.practice=4,r=>r.funds++,r=>r.spent=-1,r=>r.budget=Infinity,r=>r.lastVisitYear=2,r=>r.proposal={kind:'govern',year:2,townId:'willow-home',status:'pending'},r=>r.proposal={kind:'govern',year:1,townId:'unknown',status:'pending'},r=>r.history[0].extra=true,r=>r.history[0].year=2,r=>r.history[1].ap=1,r=>r.history[1].cost=0,r=>r.history=Array(21).fill(copy(r.history[0]))];
 for(const change of mutations){const bad=copy(base);change(bad);const before=copy(bad);assert.equal(validInitiative(bad,1,{mapSize:11,peopleIds:['ren','hana'],townIds:['willow-home'],personId:'ren'}),false);assert.deepEqual(bad,before);}
});

test('ended actors cannot reset resume receive funds plan or spend remaining time',()=>{
 const r=fresh();r.status='ended';const before=copy(r);assert.equal(resetInitiativeYear(r,2),false);assert.equal(resumeInitiative(r,1),false);assert.equal(grantInitiativeFunds(r,5,1),false);assert.equal(recallInitiative(r,{x:2,y:1},1),false);assert.equal(plan(r),null);assert.equal(applyInitiativeAction(r,{kind:'practice',ap:2,cost:0,attribute:'martial',progress:1,reason:'Forbidden practice.'},1).changed,false);assert.deepEqual(r,before);
});

test('a completed remote visit returns physically then continues without ruler approval or extra AP',()=>{
 const r=fresh(),known=evidence({trait:'Steadfast'});act(r,known);act(r,known);assert.ok(act(r,known).bond);assert.equal(r.activity,'return');act(r,known);assert.equal(r.actor.ap,0);assert.equal(r.status,'active');resetInitiativeYear(r,2);const result=act(r,known);assert.equal(result.arrived,true);assert.deepEqual({x:r.actor.x,y:r.actor.y},start);assert.equal(r.status,'active');assert.equal(r.activity,'study');assert.equal(r.targetId,null);assert.equal(r.actor.ap,3);assert.equal(plan(r,known).kind,'travel');valid(r);
});

test('blocked actual travel spends attempted AP once without moving or exposing another path',()=>{
 const r=fresh(),known=evidence({trait:'Steadfast'}),a=plan(r,known);const result=rejectInitiativeAction(r,a,1,'The route is blocked by a locally encountered obstacle.');assert.equal(result.changed,true);assert.equal(result.arrived,true);assert.equal(r.actor.ap,3);assert.deepEqual({x:r.actor.x,y:r.actor.y},start);assert.equal(r.status,'paused');assert.match(r.history.at(-1).result,/Unable to travel/);const before=copy(r);assert.equal(rejectInitiativeAction(r,a,1,'Repeat.').changed,false);assert.deepEqual(r,before);valid(r);
});

test('own injuries and active illness pause planning rather than granting free care or training',()=>{
 for(const self of [{injury:1},{illness:{stage:'exposed'}},{illness:{stage:'ill'}},{illness:{stage:'treated'}}]){const r=fresh(),known=evidence({trait:'Steadfast'});Object.assign(known.self,self);const before=copy(r);assert.equal(plan(r,known),null);assert.deepEqual(r,before);}
 const r=fresh(),known=evidence();known.self.illness={stage:'recovered'};assert.equal(plan(r,known).kind,'practice');
});

test('ended initiative must refund unspent authority before its sealed record is valid',()=>{
 const r=fresh();grantInitiativeFunds(r,5,1);r.status='ended';assert.equal(validInitiative(r,1),false);r.status='paused';assert.equal(refundInitiativeFunds(r,1),5);r.status='ended';assert.equal(validInitiative(r,1),true);
});

test('past retained history cannot assert more than four annual AP after a new year',()=>{
 const r=fresh();act(r);act(r);resetInitiativeYear(r,2);valid(r);r.history.push({...copy(r.history[0]),year:2});r.history.splice(2,0,copy(r.history[0]));assert.equal(validInitiative(r,2),false);
});

test('an explicit zero-cost arrival records the return once without replenishing time',()=>{
 const r=fresh(),known=evidence();act(r,known);r.activity='return';const arrival=plan(r,known);assert.equal(arrival.kind,'arrive');const result=applyInitiativeAction(r,arrival,1);assert.equal(result.arrived,true);assert.equal(r.actor.ap,2);assert.equal(r.status,'active');assert.equal(r.activity,'study');assert.equal(r.history.at(-1).action,'arrive');const before=copy(r);assert.equal(applyInitiativeAction(r,arrival,1).changed,false);assert.deepEqual(r,before);assert.equal(plan(r,known).kind,'practice');valid(r);
});

test('wait spends exactly one AP with no physical financial or experience reward',()=>{
 const r=fresh();grantInitiativeFunds(r,7,1);const wait={kind:'wait',ap:1,cost:0,reason:'A failed local contact leaves no useful action available.'};
 for(let step=0;step<4;step++){
  const before=copy(r),out=applyInitiativeAction(r,wait,1);assert.equal(out.changed,true);assert.equal(out.skill,null);assert.equal(out.bond,null);assert.equal(out.deed,null);assert.equal(out.proposal,null);assert.equal(out.arrived,false);assert.equal(r.actor.ap,before.actor.ap-1);assert.deepEqual({x:r.actor.x,y:r.actor.y},start);assert.equal(r.practice,0);assert.equal(r.experience,0);assert.equal(r.funds,7);assert.equal(r.spent,0);assert.equal(r.history.at(-1).action,'wait');valid(r);
 }
 const before=copy(r);assert.equal(applyInitiativeAction(r,wait,1).changed,false);assert.deepEqual(r,before);
 for(const [ap,cost] of [[0,0],[2,0],[1,1]]){const x=fresh();grantInitiativeFunds(x,5,1);const saved=copy(x);assert.equal(applyInitiativeAction(x,{...wait,ap,cost},1).changed,false);assert.deepEqual(x,saved);}
 const corrupt=fresh();applyInitiativeAction(corrupt,wait,1);corrupt.history[0].ap=0;assert.equal(validInitiative(corrupt,1),false);
});

test('known living enemy locations and nonfriendly towns block personal routes',()=>{
 for(const obstacle of [{enemies:[{id:'patrol',x:2,y:1,hp:40,present:true}]},{towns:[{id:'remote-town',x:2,y:1,owner:'neutral'}]},{cities:[{id:'remote-town',x:2,y:1,owner:'rival'}]}]){
  const r=fresh(),known=evidence({trait:'Steadfast'});known.people[0]={...known.people[0],x:2,y:1};known.terrain=[{...start,terrain:'plain',road:true},{x:2,y:1,terrain:'plain',road:true}];if(obstacle.cities)delete known.towns;Object.assign(known,obstacle);const before=copy(r);assert.equal(plan(r,known).kind,'practice');assert.deepEqual(r,before);
 }
 const r=fresh(),known=evidence({trait:'Steadfast'});known.enemies=[{id:'patrol',x:2,y:1,hp:40,present:true}];const action=plan(r,known);assert.equal(action.kind,'travel');assert.notDeepEqual({x:action.x,y:action.y},{x:2,y:1});
});

test('defeated or explicitly absent contacts do not create fictional blocked terrain',()=>{
 for(const enemy of [{hp:0,present:true},{hp:40,present:false}]){
  const r=fresh(),known=evidence({trait:'Steadfast'});known.people[0]={...known.people[0],x:2,y:1};known.terrain=[{...start,terrain:'plain',road:true},{x:2,y:1,terrain:'plain',road:true}];known.enemies=[{id:'old-patrol',x:2,y:1,...enemy}];const action=plan(r,known);assert.equal(action.kind,'travel');assert.deepEqual({x:action.x,y:action.y},{x:2,y:1});
 }
});
