import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {illnessFixture,advanceIllnessYear,resolveIllnessEvent,delayedIllnessOutcomePair,earlyCareOutcomePair,reconciledRestFixture} from './illness-fixtures.mjs';
const local=(s,f)=>E.observe(s,f,{remote:false});
const h=(s,id='hana')=>E.person(s,id);
const copy=s=>structuredClone(s);
const valid=s=>assert.doesNotThrow(()=>E.migrate(s));
const campaign=s=>s.appointments.items[0];
const army=(s,id)=>s.armies.find(a=>a.leaderId===id);

test('real stress warning grants a complete nonfatal decision year, then illness resolves within two transitions',()=>{
 const s=illnessFixture();assert.equal(s.year,2);assert.equal(h(s).illness.stage,'exposed');assert.equal(E.illnessDeathRisk(s,h(s)),0);valid(s);
 advanceIllnessYear(s);assert.equal(h(s).illness.stage,'ill');assert.equal(E.illnessDeathRisk(s,h(s)),20);valid(s);
 s.rng=100000;advanceIllnessYear(s);assert.ok(['fatal','recovered'].includes(h(s).illness.stage));valid(s);
});
test('paid care consumes actual gold/court and existing army AP, with no duplicate plan or RNG',()=>{
 const s=illnessFixture({stage:'ill'}),before=copy(s);assert.deepEqual(E.familyActionInfo(s,'recover','hana','care').cost,{court:1,gold:12,ap:2});
 assert.equal(local(s,()=>E.recover(s,'hana','care')),true);assert.equal(s.gold,before.gold-12);assert.equal(s.court,before.court-1);assert.equal(army(s,'hana').ap,army(before,'hana').ap-2);assert.equal(s.rng,before.rng);assert.equal(h(s).illness.stage,'treated');
 const paid=copy(s);assert.equal(local(s,()=>E.recover(s,'hana','care')),false);assert.deepEqual(s,paid);valid(s);advanceIllnessYear(s);assert.equal(h(s).illness.stage,'recovered');valid(s);
});
test('court rest has real time cost and care upgrade pays its own full price',()=>{
 const s=illnessFixture({stage:'ill'}),before=copy(s);assert.equal(local(s,()=>E.recover(s,'hana','rest')),true);assert.equal(s.court,before.court-1);assert.equal(s.gold,before.gold);assert.equal(army(s,'hana').ap,army(before,'hana').ap-2);assert.equal(E.illnessDeathRisk(s,h(s)),5);
 assert.equal(local(s,()=>E.recover(s,'hana','care')),true);assert.equal(s.gold,before.gold-12);assert.equal(s.court,before.court-2);assert.equal(army(s,'hana').ap,army(before,'hana').ap-4);valid(s);
});
test('early local rest prevents progression without free health or court actions',()=>{
 const s=illnessFixture(),before=copy(s);assert.equal(local(s,()=>E.restArmy(s,'willow')),true);assert.equal(army(s,'hana').ap,army(before,'hana').ap-2);assert.equal(s.court,before.court);assert.equal(h(s).illness.plan,'rest');const paid=copy(s);assert.equal(E.restArmy(s,'willow'),false);assert.deepEqual(s,paid);advanceIllnessYear(s);assert.equal(h(s).illness.stage,'recovered');valid(s);
});
test('gold, AP, court, expedition support and appointment guards reject care atomically',()=>{
 for(const change of [s=>s.gold=11,s=>s.court=0,s=>army(s,'hana').ap=1,s=>s.expedition={poiId:s.pois.find(p=>p.type==='ruin').id,armyId:'willow',party:['ren'],depth:0,loot:0,risk:0,findings:[]}]){
  const s=illnessFixture({stage:'ill'});change(s);const before=copy(s);assert.equal(E.familyActionInfo(s,'recover','hana','care').allowed,false);assert.equal(E.recover(s,'hana','care'),false);assert.deepEqual(s,before);
 }
 const s=illnessFixture({personId:'ren'});local(s,()=>E.recruitArmy(s,'ren','willow-home'));assert.equal(E.issueDefence(s,'ren','willow-home',{budget:0,urgent:true}),true);const before=copy(s);assert.equal(E.recover(s,'ren','care'),false);assert.deepEqual(s,before);
});
test('remote unappointed personal menus and direct army rest cannot grant unseen care',()=>{
 const s=illnessFixture({personId:'ren',remote:true}),before=copy(s);for(const fn of [()=>E.recover(s,'ren','rest'),()=>E.recover(s,'ren','care'),()=>E.recover(s,'ren','festival'),()=>E.restArmy(s,army(s,'ren').id)])assert.equal(fn(),false);assert.deepEqual(s,before);valid(s);
});
test('unreceived remote health produces identical ruler knowledge and forecasts in paired worlds',()=>{
 const a=illnessFixture({personId:'ren',remote:true}),b=copy(a);E.observe(b,()=>{h(b,'ren').illness={...h(b,'ren').illness,stage:'treated',plan:'care'};},{source:'ren',location:army(b,'ren'),report:false});
 assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));assert.deepEqual(E.illnessOutlook(E.knowledgeView(a),h(E.knowledgeView(a),'ren')),E.illnessOutlook(E.knowledgeView(b),h(E.knowledgeView(b),'ren')));assert.deepEqual(E.issuerKnowledgeView(a),E.issuerKnowledgeView(b));valid(a);valid(b);
});
test('remote warnings and care plans are sealed whole, dated, immutable and reload before receipt',()=>{
 const s=illnessFixture({personId:'ren',remote:true});assert.equal(h(E.knowledgeView(s),'ren').illness,undefined);const report=s.knowledge.reports.find(r=>r.patches.some(p=>p.path.join('.')==='people.ren.illness'));assert.ok(report);assert.equal(report.eventYear,2);assert.equal(report.dispatchYear,2);assert.equal(report.arrivalYear,3);const sealed=copy(report);
 assert.deepEqual(E.migrate(s).knowledge.reports.find(r=>r.id===report.id),report);advanceIllnessYear(s);assert.equal(h(s,'ren').illness.stage,'ill');assert.equal(h(E.knowledgeView(s),'ren').illness.stage,'exposed');assert.deepEqual(s.knowledge.reports.find(r=>r.id===report.id).patches,sealed.patches);valid(s);
});
test('fatal illness uses designated physically present adult and stops annual refresh/income',()=>{
 const s=illnessFixture({stage:'ill'});assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);army(s,'hana').ap=3;const gold=s.gold;s.rng=1;advanceIllnessYear(s);assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(h(s).deathCause,'illness');assert.equal(h(s).illness.stage,'fatal');assert.equal(army(s,'ren').ap,3);assert.equal(s.gold,gold);assert.equal(s.event,null);assert.equal(s.campaign.ended,false);valid(s);
});
test('unprepared, minor and absent adult heirs cannot rescue fatal illness',()=>{
 for(const kind of ['none','minor','absent']){
  const s=illnessFixture({stage:'ill'});if(kind==='minor'){local(s,()=>{h(s,'aki').age=16;E.chooseHeir(s,'aki');});}if(kind==='absent'){local(s,()=>{E.chooseHeir(s,'ren');E.recruitArmy(s,'ren','willow-home');Object.assign(army(s,'ren'),{x:9,y:2});});}s.rng=1;advanceIllnessYear(s);assert.equal(s.campaign.ended,true,kind);assert.equal(s.campaign.defeated,true);assert.equal(s.ruler,'hana');valid(s);assert.equal(E.endYear(s),false);
 }
});
test('remote illness death remains unreceived, cleans command and stays loadable through arrival',()=>{
 const s=illnessFixture({personId:'ren',stage:'ill',remote:true});s.rng=1;advanceIllnessYear(s);assert.equal(h(s,'ren').role,'Deceased');assert.equal(h(s,'ren').deathCause,'illness');assert.notEqual(h(E.knowledgeView(s),'ren').role,'Deceased');assert.ok(!s.armies.some(a=>a.leaderId==='ren'));assert.ok(!s.armies.some(a=>a.leaderId==='aki'),'no replacement is teleported to a remote post');valid(s);
 const reports=s.knowledge.reports.filter(r=>!r.received&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='ren'));assert.ok(reports.length);for(const r of reports)for(const p of r.patches)if(p.path[2]==='illness')assert.equal(p.path.length,3);
 advanceIllnessYear(s);assert.equal(h(E.knowledgeView(s),'ren').role,'Deceased');assert.equal(h(E.knowledgeView(s),'ren').illness.stage,'fatal');valid(s);
});
test('each independently appointed role spends existing AP on local illness rest',()=>{
 for(const kind of ['defend','explore','campaign','govern']){
  const s=illnessFixture({personId:'ren'});resolveIllnessEvent(s);s.gold=200;
  if(kind!=='govern')local(s,()=>E.recruitArmy(s,'ren','willow-home'));
  const issue=kind==='defend'?()=>E.issueDefence(s,'ren','willow-home',{budget:0,urgent:true}):kind==='explore'?()=>E.issueExploration(s,'ren','willow-home',{objective:{x:1,y:9,radius:2},budget:0,urgent:true}):kind==='campaign'?()=>E.issueCampaign(s,'ren','cedar-keep',{budget:0,urgent:true}):()=>E.issueGovernor(s,'ren','willow-home',{budget:0,urgent:true});
  assert.equal(issue(),true,kind);const a=campaign(s),ap=E.appointmentActor(s,a).ap;E.scheduleStep(s,{wait:false});assert.equal(h(s,'ren').illness.plan,'rest',kind);assert.equal(E.appointmentActor(s,a).ap,ap-2,kind);assert.ok(a.history.some(row=>row.action==='rest'));valid(s);
 }
});
test('a personally witnessed illness crosses accession without distant truth reconstruction',()=>{
 const s=illnessFixture({personId:'ren',remote:true});local(s,()=>E.chooseHeir(s,'ren'));assert.equal(h(E.knowledgeView(s),'ren').illness,undefined);E.observeCharacterKnowledge(s,'ren');E.observe(s,()=>Object.assign(army(s,'ren'),{x:1,y:8}),{source:'ren',location:{x:9,y:2},report:false});assert.equal(local(s,()=>E.succeed(s)),true);assert.equal(h(E.knowledgeView(s),'ren').illness.stage,'exposed');valid(s);assert.deepEqual(h(E.migrate(s),'ren').illness,h(s,'ren').illness);
});
test('old saves gain no illness, no fabricated personal health and retain legacy rules',()=>{
 const s=E.fresh({fog:false,mortality:'legacy'});E.startKnowledge(s);const records=copy(s.characterKnowledge);const migrated=E.migrate(s);assert.ok(migrated.people.every(p=>p.illness===undefined));assert.deepEqual(migrated.characterKnowledge,records);assert.equal(migrated.settings.mortality,'legacy');
 const ill=illnessFixture({stage:'ill',mortality:'legacy'});ill.rng=1;advanceIllnessYear(ill);assert.equal(h(ill).illness.stage,'recovered');assert.equal(h(ill).role,'Ruler');valid(ill);
});
test('all malformed actual health, causal snapshots and nested future writes reject without mutating source',()=>{
 const s=illnessFixture({personId:'ren',remote:true}),r=s.knowledge.reports.find(r=>r.patches.some(p=>p.path.join('.')==='people.ren.illness'));
 for(const value of [null,{},'ill',{...h(s,'ren').illness,onsetYear:-1},{...h(s,'ren').illness,plan:'magic'},{...h(s,'ren').illness,stage:'fatal'},{...h(s,'ren').illness,resolveYear:200},{...h(s,'ren').illness,extra:true}]){
  const actual=copy(s);h(actual,'ren').illness=value;const unchanged=copy(actual);assert.throws(()=>E.migrate(actual));assert.deepEqual(actual,unchanged);
  const future=copy(s);future.knowledge.reports.find(x=>x.id===r.id).patches=[{path:['people','ren','illness'],present:true,value}];assert.throws(()=>E.migrate(future));
 }
 for(const path of [['people','ren','illness','stage'],['people','ren','illness','resolveYear']]){const bad=copy(s);bad.knowledge.reports.find(x=>x.id===r.id).patches=[{path,present:true,value:path.at(-1)==='stage'?'ill':4}];assert.throws(()=>E.migrate(bad));}
 const memory=copy(s);memory.characterKnowledge.records.ren.people.ren.facts.illness=null;assert.throws(()=>E.migrate(memory));
});
test('multi-year seeded illness/care traces remain bounded and reload-equivalent at every stage',()=>{
 let snapshots=0;for(let seed=1;seed<=12;seed++){
  let s=illnessFixture({seed,personId:seed%2?'hana':'ren',remote:seed%2===0}),id=seed%2?'hana':'ren';
  for(let year=0;year<5&&!s.campaign.ended;year++){
   if(seed%3===0&&!E.remotePerson(s,id)&&E.familyActionInfo(s,'recover',id,'care').allowed)local(s,()=>E.recover(s,id,'care'));
   const loaded=E.migrate(s),a=copy(s),b=copy(loaded);advanceIllnessYear(a);advanceIllnessYear(b);assert.deepEqual(a,b,`seed${seed} year${s.year}`);s=b;valid(s);snapshots++;
  }
 }
 assert.ok(snapshots>=48);console.log(`Illness bounded traces: ${snapshots} reload-equivalent snapshots across 12 five-year traces.`);
});

test('paid illness care leaves established wound mortality unchanged',()=>{
 const s=illnessFixture({stage:'ill'});local(s,()=>h(s).injury=3);const risk=E.woundDeathRisk(s,h(s));assert.equal(risk,30);assert.equal(local(s,()=>E.recover(s,'hana','care')),true);assert.equal(E.illnessDeathRisk(s,h(s)),0);assert.equal(E.woundDeathRisk(s,h(s)),risk);assert.equal(h(s).injury,3);valid(s);
});
test('unassigned local care consumes court and money without charging someone else’s army',()=>{
 const s=illnessFixture({personId:'ren'}),before=copy(s);assert.equal(local(s,()=>E.recover(s,'ren','care')),true);assert.equal(s.gold,before.gold-12);assert.equal(s.court,before.court-1);assert.deepEqual(s.armies,before.armies);valid(s);
});
test('a battle death during illness remains a battle death without invented illness outcome',()=>{
 const s=illnessFixture({personId:'ren',stage:'ill'}),prior=copy(h(s,'ren').illness);assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(h(s,'ren').deathCause,'battle');assert.deepEqual(h(s,'ren').illness,prior);valid(s);advanceIllnessYear(s);assert.deepEqual(h(s,'ren').illness,prior);valid(s);
});
test('malformed full-person fatal snapshots reject even if stale and superseded',()=>{
 const s=illnessFixture({personId:'ren',remote:true}),r=s.knowledge.reports.find(r=>r.patches.some(p=>p.path.join('.')==='people.ren.illness'));const body=copy(h(s,'ren'));body.illness={stage:'fatal',onsetYear:1,changedYear:3,resolveYear:3,plan:'none'};
 // Use a valid global year for the payload, then supersede its clock locally.
 s.year=3;s.knowledge.state.year=3;r.patches=[{path:['people','ren'],present:true,value:body}];r.arrivalYear=3;E.observe(s,()=>h(s,'ren').stress=1,{remote:false});const before=copy(s);assert.throws(()=>E.migrate(s));assert.deepEqual(s,before);
});

test('a later observed health snapshot arriving first cannot be overwritten by an older warning',()=>{
 const s=illnessFixture({personId:'ren',remote:true}),old=s.knowledge.reports.find(r=>r.patches.some(p=>p.path.join('.')==='people.ren.illness'));
 // Declared courier-interleaving fixture: retain sealed content, use the supported
 // two-year disruption for the old envelope, then observe a newer local plan.
 old.arrivalYear=4;
 E.observe(s,()=>{army(s,'ren').ap-=2;h(s,'ren').illness={...h(s,'ren').illness,plan:'rest'};},{source:'ren',location:army(s,'ren')});const sealed=copy(old.patches);valid(s);
 advanceIllnessYear(s);assert.equal(h(E.knowledgeView(s),'ren').illness.plan,'rest');assert.equal(h(E.knowledgeView(s),'ren').illness.stage,'exposed');valid(s);
 advanceIllnessYear(s);assert.deepEqual(old.patches,sealed);assert.equal(h(E.knowledgeView(s),'ren').illness.stage,'recovered');assert.equal(h(E.knowledgeView(s),'ren').illness.plan,'rest');valid(s);
});

test('backdated reports or personal evidence cannot claim health facts from their future',()=>{
 const s=illnessFixture({personId:'ren',remote:true,stage:'ill'}),report=s.knowledge.reports.find(r=>r.eventYear===2&&r.patches.some(p=>p.path.join('.')==='people.ren.illness'));assert.ok(report);
 const bad=copy(s);bad.knowledge.reports.find(r=>r.id===report.id).patches=[{path:['people','ren','illness'],present:true,value:copy(h(s,'ren').illness)}];assert.throws(()=>E.migrate(bad));
 const badMemory=copy(s),m=badMemory.characterKnowledge.records.ren.people.ren;assert.equal(m.facts.illness.stage,'ill');m.year=2;if(m.fieldEvidence?.illness)m.fieldEvidence.illness.year=2;assert.throws(()=>E.migrate(badMemory));valid(s);
});


test('an existing illness plan never blocks ordinary paid wound and stress recovery',()=>{
 for(const plan of ['rest','care']){
  const s=illnessFixture({stage:'ill'});local(s,()=>h(s).injury=3);assert.equal(local(s,()=>E.recover(s,'hana',plan)),true);
  // Wounds are separate from illness: care leaves all three injury years;
  // initial rest heals two. A later ordinary rest retains the recorded plan.
  const before=copy(s),priorHealth=copy(h(s).illness);army(s,'hana').ap=0;before.armies[0].ap=0;
  assert.equal(E.familyActionInfo(s,'recover','hana','rest').allowed,true,plan);assert.equal(local(s,()=>E.recover(s,'hana','rest')),true);assert.equal(s.court,before.court-1);assert.equal(s.gold,before.gold);assert.equal(army(s,'hana').ap,0);assert.deepEqual(h(s).illness,priorHealth);assert.equal(h(s).injury,Math.max(0,h(before).injury-2));valid(s);
 }
});


test('illness and wound deaths use the same annual adult-heir boundary and retain coming-of-age changes',()=>{
 for(const cause of ['illness','wounds'])for(const beforeAge of [16,17]){
  const s=cause==='illness'?illnessFixture({stage:'ill'}):E.fresh({fog:false});s.enemies=[];resolveIllnessEvent(s);local(s,()=>{h(s,'aki').age=beforeAge;E.chooseHeir(s,'aki');if(cause==='wounds')h(s).injury=3;});const skill=h(s,'aki').attrs[h(s,'aki').education];s.rng=1;assert.equal(E.endYear(s),true);assert.equal(h(s,'aki').age,beforeAge+1,`${cause}/${beforeAge}`);assert.equal(s.campaign.ended,beforeAge<17);assert.equal(s.ruler,beforeAge===17?'aki':'hana');if(beforeAge===17){assert.ok(h(s,'aki').quirks.includes('Coming of age'));assert.ok(h(s,'aki').attrs[h(s,'aki').education]>skill);}valid(s);
 }
});


test('delayed exposure arriving at the outcome year never presents a new future care window',()=>{
 const [fatal,recovered]=delayedIllnessOutcomePair();assert.equal(h(fatal,'ren').role,'Deceased');assert.equal(h(recovered,'ren').illness.stage,'recovered');
 for(const s of [fatal,recovered]){assert.equal(s.year,4);const view=E.knowledgeView(s),record=h(view,'ren');assert.equal(record.role,'Commander');assert.equal(record.illness.stage,'exposed');const outlook=E.illnessOutlook(view,record);assert.equal(outlook.overdue,true);assert.equal(outlook.outcomeYear,4);assert.match(outlook.description,/outcome awaits an updated account/);assert.ok(!/next year|before ending|arrange care/i.test(outlook.description));valid(s);}
 assert.deepEqual(h(E.knowledgeView(fatal),'ren'),h(E.knowledgeView(recovered),'ren'));assert.deepEqual(E.illnessOutlook(E.knowledgeView(fatal),h(E.knowledgeView(fatal),'ren')),E.illnessOutlook(E.knowledgeView(recovered),h(E.knowledgeView(recovered),'ren')));
});
test('early care and rest use the actual expected recovery year without revealing unreceived survival',()=>{
 for(const plan of ['care','rest']){const [alive,dead]=earlyCareOutcomePair(plan);assert.equal(alive.year,3);assert.equal(h(alive,'ren').illness.stage,'recovered');assert.equal(h(dead,'ren').role,'Deceased');for(const s of [alive,dead]){const view=E.knowledgeView(s),record=h(view,'ren'),outlook=E.illnessOutlook(view,record);assert.equal(record.illness.plan,plan);assert.equal(outlook.outcomeYear,3);assert.equal(outlook.resolveYear,4);assert.equal(outlook.overdue,true);assert.match(outlook.description,/expected outcome year was Year 3/);assert.ok(!/next year|before ending|arrange care/i.test(outlook.description));valid(s);}assert.deepEqual(h(E.knowledgeView(alive),'ren'),h(E.knowledgeView(dead),'ren'));}
});


test('public reconciliation and newly paid late rest retain their actual decision year and recovery date',()=>{
 const s=reconciledRestFixture();assert.equal(s.year,3);assert.equal(h(s,'ren').role,'Rebel');assert.equal(h(s,'ren').illness.stage,'exposed');assert.equal(h(s,'ren').illness.changedYear,2);const gold=s.gold,court=s.court;
 assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assert.equal(s.gold,gold-20);assert.equal(local(s,()=>E.recover(s,'ren','rest')),true);assert.equal(s.court,court-2);assert.equal(h(s,'ren').illness.changedYear,3);const view=E.illnessOutlook(E.knowledgeView(s),h(E.knowledgeView(s),'ren'));assert.equal(view.outcomeYear,4);assert.equal(view.overdue,false);valid(s);
 const loaded=E.migrate(s);assert.equal(h(loaded,'ren').illness.changedYear,3);advanceIllnessYear(loaded);assert.equal(h(loaded,'ren').illness.stage,'recovered');assert.equal(h(loaded,'ren').illness.changedYear,4);valid(loaded);
});
