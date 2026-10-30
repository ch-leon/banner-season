import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {mentoringFixture,mentoringYear} from './mentoring-fixtures.mjs';
import {reconcileMentoring,deliverMentoringNotices,stopAdultInitiative} from '../dist/adult-initiative.mjs';
import {roleTime} from '../dist/action-time.mjs';
const copy=structuredClone,p=E.person,r=(s,id)=>p(s,id).initiative;
const local=(s,fn)=>E.observe(s,fn,{remote:false});
const round=s=>{const before=copy(s),loaded=E.migrate(s);assert.deepEqual(s,before);assert.doesNotThrow(()=>E.migrate(loaded));return loaded;};
// Declared separation only: no age, time, gold or earned development is injected.
function fixture({remote='aki',actions=12,both=false}={}){
 const s=mentoringFixture({appointed:true,actions});
 const move=(id,x,y)=>E.observe(s,()=>Object.assign(r(s,id).actor,{x,y}),{source:id,location:{x,y},report:false});
 move(remote,0,5);if(both)move(remote==='aki'?'hana':'aki',9,2);
 return round(s);
}
const publicView=s=>{const v=E.knowledgeView(s);delete v.rng;delete v.nextId;delete v.knowledge;return v;};
for(const victim of ['aki','hana'])for(const actions of [4,8,12])test(`${actions} actions: remote ${victim} death closes only witnessed personal accounts before receipt`,()=>{
 let s=fixture({remote:victim,actions}),survivor=victim==='aki'?'hana':'aki',old=copy(r(s,survivor)),before=E.knowledgeView(s),fatal=copy(s);
 assert.equal(E.resolveDeath(fatal,victim,'battle'),true);s=round(fatal);
 assert.equal(r(s,victim).status,'ended');assert.deepEqual(r(s,survivor),old);
 assert.deepEqual(E.knowledgeView(s).people,E.knowledgeView(fixture({remote:victim,actions})).people);
 assert.deepEqual(p(E.knowledgeView(s),victim).initiative,p(before,victim).initiative);assert.equal(E.knowledgeView(s).gold,before.gold);
 assert.equal(s.mentoringNotices[survivor].sourceId,victim);assert.equal(s.mentoringNotices[survivor].arrivalYear,2);
 assert.equal(s.gold,before.gold+(victim==='aki'?10:0));
 const pupilBefore=copy(r(s,'aki'));E.scheduleStep(s);s=round(s);assert.deepEqual(r(s,'aki'),pupilBefore);
 mentoringYear(s);s=round(s);assert.deepEqual(s.mentoringNotices,{});assert.equal(r(s,survivor).status,'paused');assert.equal(r(s,'aki').funds,0);assert.equal(p(E.knowledgeView(s),victim).role,'Deceased');
 const after=copy(s);deliverMentoringNotices(s);deliverMentoringNotices(s);assert.deepEqual(s,after);
});
for(const victim of ['aki','hana'])test(`fatal and surviving remote ${victim} worlds retain identical received facts and local decisions`,()=>{
 const alive=fixture({remote:victim}),dead=copy(alive);E.resolveDeath(dead,victim,'battle');
 const check=()=>{
  assert.deepEqual(publicView(dead),publicView(alive));
  for(const s of [alive,dead])round(s);
 };
 check();for(let i=0;i<4;i++){E.scheduleStep(alive);E.scheduleStep(dead);check();}
});
test('different unseen pupil histories and positions are never attributed to the local mentor',()=>{
 const a=fixture(),b=copy(a);E.observe(b,()=>{r(b,'aki').actor.y=4;},{source:'aki',location:{x:0,y:4},report:false});
 for(const s of [a,b])E.resolveDeath(s,'aki','battle');
 assert.deepEqual(publicView(a),publicView(b));
 for(const s of [a,b]){
  assert.ok(s.knowledge.reports.filter(q=>!q.received&&q.patches.some(x=>x.path[0]==='people'&&x.path[1]==='aki')).every(q=>q.source==='aki'));
  assert.equal(JSON.stringify(E.knowledgeView(s)).includes('mentoringNotices'),false);round(s);
 }
});
for(const victim of ['aki','hana'])test(`both distant participants: ${victim} notice receipt generates a separately dated survivor account`,()=>{
 const s=fixture({remote:victim,both:true}),other=victim==='aki'?'hana':'aki';E.resolveDeath(s,victim,'battle');round(s);mentoringYear(s);round(s);
 assert.equal(r(s,other).status,'paused');assert.equal(r(s,'aki').funds,0);
 const reports=s.knowledge.reports.filter(q=>q.source===other&&q.text.includes('arrangement has ended'));
 assert.ok(reports.length);assert.ok(reports.every(q=>q.eventYear===2&&q.arrivalYear===3&&!q.received));
 assert.equal(p(E.knowledgeView(s),other).initiative.status,'active');
 mentoringYear(s);round(s);assert.equal(p(E.knowledgeView(s),other).initiative.status,'paused');
});
for(const actions of [4,8,12])test(`${actions} actions: an unaware mentor's explicit governor handoff settles own record once`,()=>{
 const s=fixture({actions});E.scheduleStep(s);E.resolveDeath(s,'aki','battle');const spent=roleTime(s,p(s,'hana')).spent;
 local(s,()=>s.court=3);assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);round(s);
 assert.equal(s.mentoringNotices.hana,undefined);assert.equal(r(s,'hana').tutoring.status,'ended');assert.equal(s.appointments.items.at(-1).actor.ap,actions-spent);
 const before=copy(s);deliverMentoringNotices(s);assert.deepEqual(s,before);mentoringYear(s);round(s);
});
test('an unaware pupil becoming adult settles their own reserve without inventing a second allowance',()=>{
 const s=fixture({remote:'hana'});E.resolveDeath(s,'hana','battle');const before=s.gold;
 // Controlled age boundary, preserving all time, funds and earned history.
 local(s,()=>{p(s,'aki').age=18;reconcileMentoring(s);});round(s);
 assert.equal(s.mentoringNotices.aki,undefined);assert.equal(r(s,'aki').status,'active');assert.equal(r(s,'aki').actor.ap,4);assert.equal(s.gold,before+10);
 const settled=copy(s);reconcileMentoring(s);assert.deepEqual(s,settled);
});
for(const victim of ['aki','hana'])test(`death of both separated participants settles each reserve only once (${victim} first)`,()=>{
 const s=fixture({remote:victim}),other=victim==='aki'?'hana':'aki',before=s.gold;
 E.resolveDeath(s,victim,'battle');round(s);E.resolveDeath(s,other,'battle');round(s);
 assert.deepEqual(s.mentoringNotices,{});assert.equal(s.gold,before+10);assert.equal(r(s,'aki').status,'ended');assert.equal(r(s,'hana').status,'ended');
 const old=copy(s);deliverMentoringNotices(s);assert.deepEqual(s,old);
});
test('local role changes report only each participant account, retaining a distant pupil reserve until receipt',()=>{
 const s=fixture(),before=s.gold;local(s,()=>{s.court=3;});assert.equal(local(s,()=>E.assignRole(s,'hana','Child')),true);round(s);
 assert.equal(r(s,'aki').status,'active');assert.equal(r(s,'aki').funds,10);assert.equal(s.gold,before);assert.equal(s.mentoringNotices.aki.sourceId,'hana');
 assert.equal(p(E.knowledgeView(s),'aki').initiative.actor.y,8);mentoringYear(s);round(s);assert.equal(r(s,'aki').status,'paused');assert.equal(r(s,'aki').funds,0);
});
test('closure receipt and reordered normal reports remain immutable, repeatable and loadable',()=>{
 const s=fixture();E.resolveDeath(s,'aki','battle');const queued=copy(s.knowledge.reports);s.knowledge.reports.reverse();round(s);mentoringYear(s);round(s);
 for(const old of queued){const now=s.knowledge.reports.find(q=>q.id===old.id);assert.deepEqual(now.patches,old.patches);assert.equal(now.eventYear,old.eventYear);}
 const before=publicView(s);E.deliverReports(s);E.deliverReports(s);assert.deepEqual(publicView(s),before);round(s);
});
for(const [label,change] of [
 ['unknown recipient',s=>{s.mentoringNotices.missing=s.mentoringNotices.hana;delete s.mentoringNotices.hana;}],
 ['self delivery',s=>s.mentoringNotices.hana.sourceId='hana'],
 ['unrelated source',s=>s.mentoringNotices.hana.sourceId='ren'],
 ['future event',s=>s.mentoringNotices.hana.eventYear=2],
 ['instant courier',s=>s.mentoringNotices.hana.arrivalYear=1],
 ['late courier',s=>s.mentoringNotices.hana.arrivalYear=4],
 ['private payload',s=>s.mentoringNotices.hana.history=[]],
 ['wrong pupil',s=>s.mentoringNotices.hana.pupilId='yui'],
 ['private received field',s=>s.knowledge.state.mentoringNotices=copy(s.mentoringNotices)],
 ['private report field',s=>s.knowledge.reports.at(-1).patches.push({path:['mentoringNotices'],present:true,value:copy(s.mentoringNotices)})],
])test(`malformed termination ${label} rejects without mutating its input or previous campaign`,()=>{
 const s=fixture();E.resolveDeath(s,'aki','battle');const previous=copy(s),bad=copy(s);change(bad);const input=copy(bad);
 assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,input);assert.deepEqual(s,previous);round(s);
});
test('legacy save without notice ledger migrates without creating activity, notices or rewards',()=>{
 const s=mentoringFixture({appointed:true}),before=copy(s);assert.equal(s.mentoringNotices,undefined);const loaded=round(s);assert.equal(loaded.mentoringNotices,undefined);assert.deepEqual(s,before);
});

test('a forged notice from a different former actor cannot cancel a live pair at the next year',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.startKnowledge(s);E.scheduleStep(s,{wait:true});E.chooseHeir(s,'ren');E.succeed(s);E.appointMentor(s,'hana','aki',{budget:10});round(s);
 const original=copy(s);s.mentoringNotices={aki:{mentorId:'ren',pupilId:'aki',sourceId:'ren',eventYear:1,arrivalYear:2}};const bad=copy(s);assert.throws(()=>E.migrate(s),/mentoring termination notice/);assert.deepEqual(s,bad);
 assert.equal(E.endYear(original),true);round(original);
});
test('reappointment consumes a prior notice before creating a new pair, without a later stale cancellation',()=>{
 const s=fixture();local(s,()=>{s.court=3;});assert.equal(E.appointMentor(s,'hana','yui',{budget:0}),true);round(s);assert.equal(s.mentoringNotices.aki.sourceId,'hana');assert.equal(r(s,'hana').tutoring.pupilId,'yui');
 mentoringYear(s);round(s);assert.equal(r(s,'aki').status,'paused');assert.equal(r(s,'hana').tutoring.pupilId,'yui');assert.equal(r(s,'hana').tutoring.status,'active');
});
