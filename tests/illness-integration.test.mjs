import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {illnessFixture,advanceIllnessYear,resolveIllnessEvent,delayedIllnessOutcomePair,earlyCareOutcomePair,reconciledRestFixture,mourningIllnessFixture,successorDeathDirectionFixture,partialDeathDirectionFixture} from './illness-fixtures.mjs';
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
  const s=illnessFixture({stage:'ill'});if(kind==='minor'){local(s,()=>{if(h(s,'aki').initiative?.status==='active')assert.equal(E.manageInitiative(s,'aki','pause'),true);h(s,'aki').age=16;E.chooseHeir(s,'aki');});}if(kind==='absent'){local(s,()=>{E.chooseHeir(s,'ren');E.recruitArmy(s,'ren','willow-home');Object.assign(army(s,'ren'),{x:9,y:2});});}s.rng=1;advanceIllnessYear(s);assert.equal(s.campaign.ended,true,kind);assert.equal(s.campaign.defeated,true);assert.equal(s.ruler,'hana');valid(s);assert.equal(E.endYear(s),false);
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
  const s=cause==='illness'?illnessFixture({stage:'ill'}):E.fresh({fog:false});s.enemies=[];resolveIllnessEvent(s);local(s,()=>{if(h(s,'aki').initiative?.status==='active')assert.equal(E.manageInitiative(s,'aki','pause'),true);h(s,'aki').age=beforeAge;E.chooseHeir(s,'aki');if(cause==='wounds')h(s).injury=3;});const skill=h(s,'aki').attrs[h(s,'aki').education];s.rng=1;assert.equal(E.endYear(s),true);assert.equal(h(s,'aki').age,beforeAge+1,`${cause}/${beforeAge}`);assert.equal(s.campaign.ended,beforeAge<17);assert.equal(s.ruler,beforeAge===17?'aki':'hana');if(beforeAge===17){assert.ok(h(s,'aki').quirks.includes('Coming of age'));assert.ok(h(s,'aki').attrs[h(s,'aki').education]>skill);}valid(s);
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

test('unreceived remote death cannot change ruler stress illness or care eligibility; receipt mourns once through reload',()=>{
 const base=mourningIllnessFixture(),pair=[1,614923].map(seed=>{const s=copy(base);s.rng=seed;assert.equal(E.endYear(s),true);return E.migrate(s);});
 assert.equal(h(pair[0],'ren').role,'Deceased');assert.equal(h(pair[1],'ren').illness.stage,'recovered');
 for(const s of pair){assert.equal(s.year,4);assert.equal(h(E.knowledgeView(s),'ren').role,'Commander');assert.equal(h(s).stress,61);assert.equal(h(s).illness,undefined);assert.equal(E.familyActionInfo(s,'recover','hana','care').allowed,false);valid(s);}
 assert.deepEqual(h(E.knowledgeView(pair[0])),h(E.knowledgeView(pair[1])));assert.deepEqual(E.familyActionInfo(pair[0],'recover','hana','care'),E.familyActionInfo(pair[1],'recover','hana','care'));
 const fatal=pair[0];advanceIllnessYear(fatal);assert.equal(fatal.year,5);assert.equal(h(E.knowledgeView(fatal),'ren').role,'Deceased');assert.equal(h(fatal).stress,70);assert.equal(h(fatal).illness,undefined,'late-year receipt must not create a retroactive illness check');const received=E.migrate(fatal),before=h(received).stress;E.deliverReports(received);E.deliverReports(received);assert.equal(h(received).stress,before);valid(received);advanceIllnessYear(received);assert.equal(h(received).illness.stage,'exposed');assert.equal(h(received).illness.onsetYear,6);valid(received);
});

test('local witnesses mourn immediately but distant bonded relatives wait for their own received evidence',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.person(s,'aki').age=18;assert.equal(E.recruitArmy(s,'ren','willow-home'),true);assert.equal(E.recruitArmy(s,'aki','willow-home'),true);Object.assign(army(s,'ren'),{x:9,y:2});Object.assign(army(s,'aki'),{x:8,y:2});E.startKnowledge(s);local(s,()=>{h(s).bonds.ren=50;h(s,'aki').bonds.ren=50;h(s).stress=10;h(s,'aki').stress=10;});
 assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(h(s,'aki').stress,22);assert.equal(h(s).stress,10);assert.equal(h(E.knowledgeView(s),'ren').role,'Commander');const loaded=E.migrate(s);assert.equal(E.resolveDeath(loaded,'ren','battle'),false);E.observeCharacterKnowledge(loaded,'aki');E.observeCharacterKnowledge(loaded,'aki');E.deliverReports(loaded);assert.equal(h(loaded,'aki').stress,22);assert.equal(h(loaded).stress,10);valid(loaded);
 const court=E.fresh({fog:false,seed:614923});E.startKnowledge(court);local(court,()=>{h(court).bonds.ren=50;h(court).stress=10;});assert.equal(E.resolveDeath(court,'ren','battle'),true);assert.equal(h(court).stress,22);const again=E.migrate(court);E.deliverReports(again);E.witnessKnowledge(again);assert.equal(h(again).stress,22);valid(again);
});

test('duplicate death accounts arriving out of causal order never repeat grief after reload or report pruning',()=>{
 const s=mourningIllnessFixture();s.rng=1;assert.equal(E.endYear(s),true);const death=s.knowledge.reports.find(r=>r.eventYear===4&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='ren'&&(p.path[2]==='role'&&p.value==='Deceased'||p.path.length===2&&p.value?.role==='Deceased')));assert.ok(death);assert.equal(death.received,false);
 // Both envelopes contain an identical real death transaction. The earlier
 // observation's slow courier arrives after the repeated account's courier.
 death.arrivalYear=6;const repeated={...copy(death),id:`repeat-death-${++s.knowledge.sequence}`,seq:s.knowledge.sequence,arrivalYear:5};s.knowledge.reports.push(repeated);valid(s);
 let loaded=E.migrate(s);advanceIllnessYear(loaded);assert.equal(h(E.knowledgeView(loaded),'ren').role,'Deceased');assert.equal(h(loaded).stress,70);assert.equal(loaded.knowledge.reports.find(r=>r.id===death.id).received,false);loaded=E.migrate(loaded);const control=copy(loaded);control.knowledge.reports=control.knowledge.reports.filter(r=>r.id!==death.id);advanceIllnessYear(loaded);advanceIllnessYear(control);assert.equal(loaded.knowledge.reports.find(r=>r.id===death.id).received,true);assert.equal(h(loaded).stress,h(control).stress);assert.deepEqual(h(loaded).illness,h(control).illness);assert.equal(h(loaded).illness.onsetYear,6);valid(loaded);
 const pruned=E.migrate(loaded);pruned.knowledge.reports=pruned.knowledge.reports.filter(r=>!r.received);const before=h(pruned).stress;E.witnessKnowledge(pruned);E.deliverReports(pruned);assert.equal(h(pruned).stress,before);valid(pruned);
});

test('old saves without grief acknowledgements do not replay historical stress or rebuild unreceived death knowledge',()=>{
 const s=mourningIllnessFixture();s.rng=1;E.endYear(s);delete s.grief;const before=copy(h(s)),knownBefore=copy(h(E.knowledgeView(s),'ren')),rng=s.rng;const loaded=E.migrate(s);assert.deepEqual(h(loaded),before);assert.deepEqual(h(E.knowledgeView(loaded),'ren'),knownBefore);assert.equal(loaded.rng,rng);assert.equal(h(E.knowledgeView(loaded),'ren').role,'Commander');
 assert.equal(E.captureCharacterDispatch(loaded,'hana').deaths?.ren,undefined,'a migration acknowledgement is not source-known evidence');
 const untouched=copy(loaded);untouched.knowledge.reports=untouched.knowledge.reports.filter(r=>!r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='ren'&&(p.path[2]==='role'&&p.value==='Deceased'||p.path.length===2&&p.value?.role==='Deceased')));advanceIllnessYear(loaded);advanceIllnessYear(untouched);assert.equal(h(loaded).stress,h(untouched).stress,'old mourning must not replay at receipt');assert.equal(h(E.knowledgeView(loaded),'ren').role,'Deceased');assert.ok(E.captureCharacterDispatch(loaded,'hana').deaths?.ren,'actually received evidence can subsequently be forwarded');valid(loaded);
});

test('grief acknowledgements and dated death notices reject corruption atomically and remain private',()=>{
 const s=mourningIllnessFixture();s.rng=1;E.endYear(s);advanceIllnessYear(s);assert.equal(h(E.knowledgeView(s),'ren').role,'Deceased');assert.equal(E.knowledgeView(s).grief,undefined);assert.ok(s.grief.acknowledged.hana.includes('ren'));assert.ok(s.grief.notices.hana.ren);valid(s);
 const corrupt=[g=>g.version=2,g=>g.extra=true,g=>g.acknowledged.hana.push('ren'),g=>g.acknowledged.hana.push('unknown'),g=>g.acknowledged.hana.push('aki'),g=>g.acknowledged.unknown=[],g=>g.acknowledged.hana=null,g=>g.notices.hana.ren.year=s.year+1,g=>g.notices.hana.ren.receivedYear=0,g=>g.notices.hana.ren.source='unknown',g=>g.notices.hana.ren.extra=true,g=>g.notices.hana.aki=copy(g.notices.hana.ren)];
 for(const change of corrupt){const bad=copy(s);change(bad.grief);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}const bad=copy(s);bad.grief=null;assert.throws(()=>E.migrate(bad));
 const pending=copy(s),seq=++pending.knowledge.sequence;pending.knowledge.reports.push({id:`private-grief-${seq}`,seq,eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+1,source:'hana',text:'Invalid private account.',patches:[{path:['grief'],present:true,value:copy(s.grief)}],entries:[],received:false});assert.throws(()=>E.migrate(pending),'private acknowledgements are never a ruler-report target');
});

test('courier death evidence is sealed source knowledge and malformed pending notices cannot replace a campaign',()=>{
 const s=mourningIllnessFixture();s.rng=1;E.endYear(s);advanceIllnessYear(s);const payload=E.captureCharacterDispatch(s,'hana');assert.ok(payload.deaths.ren);assert.equal(E.validateCharacterDispatch(s,payload),true);const sealed=copy(payload);E.observeCharacterKnowledge(s,'hana');assert.deepEqual(payload,sealed);
 const changes=[p=>p.deaths.ren.year=s.year+1,p=>p.deaths.ren=null,p=>p.deaths.ren.extra=true,p=>p.deaths.unknown=copy(p.deaths.ren),p=>p.deaths.aki=copy(p.deaths.ren),p=>p.deaths=[]];
 for(const change of changes){const bad=copy(s),message={id:'grief-payload-fixture',recipient:'aki',source:'hana',eventYear:s.year,dispatchYear:s.year,arrivalYear:s.year+1,payload:copy(payload)};change(message.payload);bad.characterKnowledge.messages=[message];const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
});

test('a distant bonded relative mourns only when their own immutable court courier arrives',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];for(const r of s.rivals)r.truceUntil=1000;h(s,'aki').age=18;assert.equal(E.recruitArmy(s,'aki','willow-home'),true);Object.assign(army(s,'aki'),{x:9,y:2});E.startKnowledge(s);local(s,()=>{h(s,'aki').bonds.ren=50;h(s,'aki').stress=10;});assert.equal(E.resolveDeath(s,'ren','battle'),true);assert.equal(h(s,'aki').stress,10);E.syncCharacterMessages(s,{dispatch:true});const courier=s.characterKnowledge.messages.find(m=>m.recipient==='aki'&&m.payload.deaths?.ren);assert.ok(courier);assert.equal(courier.arrivalYear,2);const sealed=copy(courier.payload);valid(s);
 const loaded=E.migrate(s);assert.equal(h(loaded,'aki').stress,10);assert.deepEqual(loaded.characterKnowledge.messages.find(m=>m.id===courier.id).payload,sealed);assert.equal(E.endYear(loaded),true);assert.equal(h(loaded,'aki').stress,19);assert.equal(loaded.grief.notices.aki.ren.year,1);assert.equal(loaded.grief.notices.aki.ren.receivedYear,2);const arrived=E.migrate(loaded);E.syncCharacterMessages(arrived);E.syncCharacterMessages(arrived);assert.equal(h(arrived,'aki').stress,19);valid(arrived);
});

test('returning successor promotes their witnessed death before issuing any role direction and remains loadable',()=>{
 const base=successorDeathDirectionFixture({supportArmy:true});assert.equal(base.year,4);assert.equal(h(base,'ren').role,'Deceased');assert.equal(h(E.knowledgeView(base),'ren').role,'Commander');assert.equal(E.characterKnowledgeView(base,'aki').people.find(p=>p.id==='ren').role,'Deceased');const sealed=copy(base.knowledge.reports.filter(r=>!r.received));
 for(const kind of ['govern','defend','explore','campaign']){const s=copy(base);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);assert.equal(s.ruler,'aki');assert.equal(s.year,4);assert.equal(h(E.knowledgeView(s),'aki').role,'Ruler','the successor must not inherit their own older Commander role');const known=h(E.knowledgeView(s),'ren');assert.equal(known.role,'Deceased');assert.equal(known.deathCause,'illness');assert.equal(known.diedYear,4);assert.equal(known.illness.stage,'fatal');assert.ok(!E.knowledgeView(s).armies.some(a=>a.leaderId==='ren'));assert.deepEqual(s.knowledge.reports.filter(r=>!r.received),sealed);assert.deepEqual(E.captureCharacterDispatch(s,'aki').deaths.ren,{year:4});valid(s);
  const ok=kind==='govern'?E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}):kind==='defend'?E.issueDefence(s,'yui','willow-home',{budget:0,urgent:true}):kind==='explore'?E.issueExploration(s,'yui','willow-home',{objective:{x:0,y:9,radius:2},priority:'survey',risk:'balanced',budget:0,urgent:true}):E.issueCampaign(s,'yui','cedar-keep',{priority:'advance',risk:'balanced',budget:0,urgent:true});assert.equal(ok,true,kind);assert.deepEqual(s.appointments.orders.at(-1).intelligence.deaths.ren,{year:4});const loaded=E.migrate(s);assert.equal(h(E.knowledgeView(loaded),'ren').role,'Deceased');E.scheduleStep(loaded,{wait:false});valid(loaded);
 }
});

test('legacy identity-only death evidence promotes no invented cause or date and later death reports remain valid',()=>{
 const s=successorDeathDirectionFixture(),memory=s.characterKnowledge.records.aki.people.ren;
 for(const field of ['diedYear','deathCause','deathLocation','illness']){delete memory.facts[field];if(memory.rulerSeqs)delete memory.rulerSeqs[field];if(memory.fieldEvidence)delete memory.fieldEvidence[field];}
 valid(s);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);const known=h(E.knowledgeView(s),'ren');assert.equal(known.role,'Deceased');assert.equal(Object.hasOwn(known,'deathCause'),false);assert.equal(Object.hasOwn(known,'diedYear'),false);assert.notEqual(known.illness?.stage,'fatal');assert.ok(!E.knowledgeView(s).armies.some(a=>a.leaderId==='ren'));assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);valid(s);const loaded=E.migrate(s);advanceIllnessYear(loaded);valid(loaded);assert.equal(h(E.knowledgeView(loaded),'ren').role,'Deceased');
});

test('successor witnessed rebellion promotes allegiance without inventing an army or moving the rebel to court',()=>{
 const s=successorDeathDirectionFixture({outcome:'revolt'});assert.equal(h(s,'ren').role,'Rebel');assert.equal(h(E.knowledgeView(s),'ren').role,'Commander');assert.equal(E.characterKnowledgeView(s,'aki').people.find(p=>p.id==='ren').role,'Rebel');const personal=copy(s.characterKnowledge.records.aki.people.ren);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);const view=E.knowledgeView(s);assert.equal(h(view,'ren').role,'Rebel');assert.ok(!view.armies.some(a=>a.leaderId==='ren'));assert.equal(E.remotePerson(view,'ren'),true);assert.notDeepEqual(E.personLocation(view,'ren'),E.personLocation(view,'aki'));assert.equal(view.knowledge.memories.people.find(p=>p.id==='ren').role,'Rebel');assert.deepEqual(s.characterKnowledge.records.aki.people.ren,personal);valid(s);assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);valid(s);advanceIllnessYear(s);valid(s);assert.equal(h(E.knowledgeView(s),'ren').role,'Rebel');
});

test('legacy stale projections accept valid outgoing death evidence while actual living identities remain invalid',()=>{
 const s=successorDeathDirectionFixture(),oldPerson=copy(s.knowledge.state.people.ren),oldArmy=copy(Object.values(s.knowledge.state.armies).find(a=>a.leaderId==='ren'));assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);
 // Portable pre-correction projection fixture: the old code retained both the
 // last-known Commander and his army while correctly sealing Aki's death notice.
 s.knowledge.state.people.ren=oldPerson;s.knowledge.state.armies[oldArmy.id]=oldArmy;const before=copy(s.knowledge.state);const loaded=E.migrate(s);assert.deepEqual(loaded.knowledge.state,before,'migration must not rebuild distant truth');assert.equal(h(E.knowledgeView(loaded),'ren').role,'Commander');assert.deepEqual(loaded.appointments.orders.at(-1).intelligence.deaths.ren,{year:4});
 const bad=copy(s);bad.appointments.orders.at(-1).intelligence.deaths.aki={year:4};assert.throws(()=>E.migrate(bad),'actual validation must still reject a death notice about a living person');
});

test('inherited Commander evidence without a known army preserves distant presence and hidden attributes',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];s.gold=200;h(s,'aki').age=18;assert.equal(E.recruitArmy(s,'aki','willow-home'),true);assert.equal(E.chooseHeir(s,'aki'),true);assert.equal(E.endYear(s),true);resolveIllnessEvent(s);E.startKnowledge(s);
 // Declared observation fixture isolates a newly encountered command that has
 // not yet reached court records. It is not an earned-resource travel journey.
 E.observe(s,()=>{assert.equal(E.recruitArmy(s,'ren','willow-home'),true);Object.assign(army(s,'ren'),{x:9,y:2});Object.assign(army(s,'aki'),{x:8,y:2});E.observeCharacterKnowledge(s,'aki');},{source:'aki',location:{x:8,y:2},report:false});E.observe(s,()=>Object.assign(army(s,'aki'),{x:2,y:8}),{source:'aki',location:{x:8,y:2},report:false});assert.equal(h(E.knowledgeView(s),'ren').role,'Child');const pair=[7,11].map(martial=>{const state=copy(s);h(state,'ren').attrs.martial=martial;assert.equal(local(state,()=>E.succeed(state)),true);const view=E.knowledgeView(state);assert.equal(h(view,'ren').role,'Commander');assert.ok(!view.armies.some(a=>a.leaderId==='ren'),'no synthetic army');assert.equal(E.remotePerson(view,'ren'),true);assert.notDeepEqual(E.personLocation(view,'ren'),E.personLocation(view,'aki'));assert.equal(h(view,'ren').attrs.martial,5);assert.equal(h(view,'aki').role,'Ruler');valid(state);return view;});assert.deepEqual(pair[0],pair[1]);
});

test('prospective witnessed lifecycle metadata rejects impossible roles dates and locations atomically',()=>{
 const s=successorDeathDirectionFixture(),record=s.characterKnowledge.records.aki.people.ren;assert.equal(record.facts.deathCause,'illness');assert.equal(record.facts.diedYear,4);valid(s);
 const changes=[f=>f.role='Commander',f=>{f.role='Commander';delete f.diedYear;delete f.deathCause;delete f.deathLocation;},f=>f.illness.stage='recovered',f=>f.diedYear=0,f=>f.diedYear=5,f=>f.deathCause='unknown',f=>f.deathLocation={x:-1,y:2},f=>f.deathLocation={x:9,y:2,secret:true},f=>f.exiled='yes'];
 for(const change of changes){const bad=copy(s);change(bad.characterKnowledge.records.aki.people.ren.facts);const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
});

test('accepted cause-only death evidence survives accession directions and reload without inventing its date',()=>{
 const s=partialDeathDirectionFixture(),memory=copy(s.characterKnowledge.records.aki.people.ren);assert.equal(memory.facts.deathCause,'battle');assert.equal(memory.facts.diedYear,undefined);valid(s);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);const view=E.knowledgeView(s),partial=view.knowledge.memories.people.find(p=>p.id==='ren');assert.equal(h(view,'ren').role,'Deceased');assert.equal(h(view,'ren').diedYear,undefined);assert.equal(h(view,'ren').deathCause,undefined);assert.equal(partial.deathCause,'battle');assert.equal(partial.diedYear,undefined);assert.deepEqual(s.characterKnowledge.records.aki.people.ren,memory);valid(s);assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);const loaded=E.migrate(s);assert.equal(h(E.knowledgeView(loaded),'ren').diedYear,undefined);assert.equal(E.knowledgeView(loaded).knowledge.memories.people.find(p=>p.id==='ren').deathCause,'battle');valid(loaded);
});

test('every admitted partial death-field combination remains coherent through accession direction and roundtrip',()=>{
 const base=successorDeathDirectionFixture({outcome:'battle'}),stages=[undefined,
  {stage:'exposed',onsetYear:1,changedYear:1,resolveYear:3,plan:'none'},
  {stage:'exposed',onsetYear:1,changedYear:1,resolveYear:3,plan:'rest'},
  {stage:'ill',onsetYear:1,changedYear:2,resolveYear:3,plan:'none'},
  {stage:'ill',onsetYear:1,changedYear:2,resolveYear:3,plan:'rest'},
  {stage:'treated',onsetYear:1,changedYear:2,resolveYear:3,plan:'care'},
  {stage:'recovered',onsetYear:1,changedYear:3,resolveYear:3,plan:'none'},
  {stage:'fatal',onsetYear:1,changedYear:3,resolveYear:3,plan:'none'}];let accepted=0,rejected=0;
 for(const deathCause of [undefined,'battle','expedition','wounds','age','illness'])for(const dated of [false,true])for(const located of [false,true])for(const illness of stages){
  const label=JSON.stringify({deathCause,dated,located,stage:illness?.stage,plan:illness?.plan}),s=copy(base),memory=s.characterKnowledge.records.aki.people.ren;
  for(const [field,value] of Object.entries({deathCause,diedYear:dated?3:undefined,deathLocation:located?{x:9,y:2}:undefined,illness})){
   if(value===undefined){delete memory.facts[field];if(memory.rulerSeqs)delete memory.rulerSeqs[field];if(memory.fieldEvidence)delete memory.fieldEvidence[field];}else memory.facts[field]=copy(value);
  }
  const admitted=!(illness?.stage==='fatal'&&deathCause!==undefined&&deathCause!=='illness'||deathCause==='illness'&&illness!==undefined&&illness.stage!=='fatal');
  if(!admitted){const before=copy(s);assert.throws(()=>E.migrate(s),label);assert.deepEqual(s,before);rejected++;continue;}
  const source=copy(memory),loaded=E.migrate(s);assert.equal(local(loaded,()=>E.chooseHeir(loaded,'aki')),true,label);assert.equal(local(loaded,()=>E.succeed(loaded)),true,label);const view=E.knowledgeView(loaded),known=h(view,'ren'),partial=view.knowledge.memories.people.find(p=>p.id==='ren');assert.equal(known.role,'Deceased',label);assert.equal(partial.deathCause,deathCause,label);assert.equal(partial.diedYear,dated?3:undefined,label);assert.deepEqual(loaded.characterKnowledge.records.aki.people.ren,source,label);
  if(!dated&&illness?.stage!=='fatal')assert.equal(known.diedYear,undefined,label);if(dated)assert.equal(known.diedYear,3,label);if(!dated&&illness?.stage!=='fatal')assert.equal(known.deathCause,undefined,label);if(deathCause==='illness'&&illness===undefined)assert.notEqual(known.deathCause,'illness',label);if(!located)assert.equal(known.deathLocation,undefined,label);
  assert.doesNotThrow(()=>E.migrate(loaded),label);assert.equal(E.issueGovernor(loaded,'hana','willow-home',{budget:0,urgent:true}),true,label);assert.doesNotThrow(()=>E.migrate(loaded),label);accepted++;
 }
 assert.equal(accepted+rejected,192);assert.ok(accepted>100);assert.ok(rejected>0);console.log(`Partial lifecycle matrix: ${accepted} admitted roundtrips, ${rejected} rejected combinations.`);
});

test('partial lifecycle promotion respects newer court dependencies and commits coherent health groups only',()=>{
 const base=successorDeathDirectionFixture({outcome:'battle'}),fatal={stage:'fatal',onsetYear:1,changedYear:3,resolveYear:3,plan:'none'},ill=copy(h(E.knowledgeView(base),'ren').illness);
 const rows=[
  {known:'illness',protect:'illness',cause:'battle',health:undefined,expected:'illness',stage:'fatal'},
  {known:'illness',protect:'illness',cause:'battle',health:ill,expected:'illness',stage:'fatal'},
  {known:'battle',protect:'deathCause',cause:undefined,health:fatal,expected:'battle',stage:ill.stage},
  {known:'battle',protect:null,cause:undefined,health:fatal,expected:'illness',stage:'fatal'},
  {known:'illness',protect:null,cause:'battle',health:ill,expected:'battle',stage:ill.stage},
  {known:'battle',protect:null,cause:'battle',health:undefined,expected:'battle',stage:ill.stage},
 ];
 for(const row of rows){const s=copy(base),k=s.knowledge,known=k.state.people.ren,memory=s.characterKnowledge.records.aki.people.ren,clock=k.sequence+10;k.sequence=clock+1;
  // Declared coherent court records and causal counters isolate independent
  // field ordering. No actual distant lifecycle is changed or consulted.
  Object.assign(known,{role:'Deceased',deathCause:row.known,diedYear:3,illness:copy(row.known==='illness'?fatal:ill)});for(const [id,a] of Object.entries(k.state.armies))if(a.leaderId==='ren')delete k.state.armies[id];
  const fields=['role','deathCause','diedYear','deathLocation','illness'];k.stamps=k.stamps.filter(st=>!(st.path[0]==='people'&&st.path[1]==='ren'&&(st.path.length===2||fields.includes(st.path[2]))));for(const field of fields)k.stamps.push({path:['people','ren',field],seq:field===row.protect?clock+1:clock-1});k.observed['people:ren']={year:4,source:'hana',seq:clock+1};
  for(const [field,value] of Object.entries({deathCause:row.cause,diedYear:undefined,illness:row.health})){if(value===undefined){delete memory.facts[field];delete memory.rulerSeqs?.[field];delete memory.fieldEvidence?.[field];}else memory.facts[field]=copy(value);}for(const field of fields)if(Object.hasOwn(memory.facts,field))memory.rulerSeqs[field]=clock;
  const source=copy(memory);valid(s);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);assert.equal(local(s,()=>E.succeed(s)),true);const view=E.knowledgeView(s);assert.equal(h(view,'ren').deathCause,row.expected,JSON.stringify(row));assert.equal(h(view,'ren').illness.stage,row.stage,JSON.stringify(row));assert.equal(h(view,'ren').diedYear,3);assert.deepEqual(s.characterKnowledge.records.aki.people.ren,source);valid(s);assert.equal(E.issueGovernor(s,'hana','willow-home',{budget:0,urgent:true}),true);valid(s);
 }
});
