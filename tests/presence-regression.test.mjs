import {checkpointRoleTime} from '../dist/action-time.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
const copy=structuredClone;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const ren=s=>E.person(s,'ren');
const army=s=>s.armies.find(a=>a.leaderId==='ren');
const point=p=>p?{x:p.x,y:p.y}:null;

function fixture(){
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=100;
 for(const tile of s.map){tile.terrain='plain';tile.road=true;}
 E.startKnowledge(s);assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);return s;
}
function recruit(s,x=1,y=8){assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);local(s,()=>Object.assign(army(s),{x,y}));}
const cases=[
 {name:'Commander appointed at court before recruitment',prepare:s=>assert.equal(local(s,()=>E.assignRole(s,'ren','Commander')),true),location:{x:1,y:8},ready:true},
 {name:'Commander with an army at court',prepare:s=>recruit(s),location:{x:1,y:8},ready:true},
 {name:'Commander with an army away',prepare:s=>recruit(s,9,2),location:{x:9,y:2},ready:false},
 {name:'rebel army away',prepare:s=>{recruit(s,9,2);local(s,()=>{checkpointRoleTime(s,ren(s));s.armies=s.armies.filter(a=>a.leaderId!=='ren');ren(s).role='Rebel';s.enemies.push({id:'ren',name:'Ren’s claim',leaderId:'ren',faction:'rebel-ren',x:9,y:2,hp:70,ap:0,troops:{spear:34,bow:33,horse:33}});});},location:{x:9,y:2},ready:false},
 {name:'departed Commander with an explicit away interval',prepare:s=>local(s,()=>Object.assign(ren(s),{role:'Commander',awayUntil:s.year+2})),location:null,ready:false},
 {name:'person held at a foreign court without an invented town position',prepare:s=>local(s,()=>Object.assign(ren(s),{role:'Commander',guestOf:'cedar',awayUntil:s.year+2})),location:null,ready:false},
 {name:'exiled Commander without a located command',prepare:s=>local(s,()=>Object.assign(ren(s),{role:'Commander',exiled:true})),location:null,ready:false},
 {name:'dead heir with a known death location',prepare:s=>assert.equal(E.resolveDeath(s,'ren','battle'),true),location:{x:1,y:8},ready:false},
 {name:'returning heir still travelling',prepare:s=>{recruit(s,9,2);local(s,()=>Object.assign(army(s),{x:7,y:3}));},location:{x:7,y:3},ready:false},
 {name:'heir physically returned to the ruler',prepare:s=>{recruit(s,9,2);local(s,()=>Object.assign(army(s),{x:1,y:8}));},location:{x:1,y:8},ready:true}
];
for(const row of cases)test(`presence matrix: ${row.name}`,()=>{
 const s=fixture();row.prepare(s);
 assert.deepEqual(point(E.personLocation(s,'ren')),row.location);assert.equal(E.successionReadiness(s).ready,row.ready);
 const saved=copy(s),loaded=E.migrate(saved);assert.deepEqual(saved,s);
 assert.deepEqual(point(E.personLocation(loaded,'ren')),row.location);assert.equal(E.successionReadiness(loaded).ready,row.ready);
 assert.equal(E.resolveDeath(loaded,'hana','battle'),true);
 assert.equal(loaded.ruler,row.ready?'ren':'hana');assert.equal(loaded.campaign.ended,!row.ready);
 assert.doesNotThrow(()=>E.migrate(loaded));
});
test('a newly appointed court Commander keeps personal instructions and Return to court available across reload',()=>{
 let s=fixture();assert.equal(local(s,()=>E.assignRole(s,'ren','Commander')),true);
 s=E.migrate(s);assert.equal(E.familyActionInfo(s,'assignRole','ren',{role:'Child'}).allowed,true);
 assert.equal(local(s,()=>E.assignRole(s,'ren','Child')),true);assert.equal(E.successionReadiness(s).ready,true);
 assert.equal(ren(s).role,'Child');assert.doesNotThrow(()=>E.migrate(s));
});
test('a disproved banner position is projection evidence, not a Commander employment rule',()=>{
 const s=fixture();recruit(s,2,8);
 E.observe(s,()=>Object.assign(army(s),{x:9,y:2}),{source:'ren',location:{x:9,y:2},remote:true,report:false});E.witnessKnowledge(s);
 const view=E.knowledgeView(s);assert.equal(E.personLocation(view,'ren'),null);assert.ok(view.knowledge.unlocatedPeople.includes('ren'));
 assert.deepEqual(point(E.personLocation(s,'ren')),{x:9,y:2});assert.equal(E.successionReadiness(s).ready,false);
 assert.equal(s.knowledge.unlocatedPeople,undefined,'Derived view metadata is not persisted into world state.');
 const loaded=E.migrate(s);assert.equal(E.personLocation(E.knowledgeView(loaded),'ren'),null);
 local(loaded,()=>Object.assign(army(loaded),{x:1,y:8}));E.witnessKnowledge(loaded);
 assert.deepEqual(point(E.personLocation(E.knowledgeView(loaded),'ren')),{x:1,y:8});assert.equal(E.successionReadiness(loaded).ready,true);
});
