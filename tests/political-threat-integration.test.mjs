import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {politicalFixture,advancePoliticalYear,resolvePoliticalEvent,remotePoliticalFixture,walkPoliticalArmy} from './political-threat-fixtures.mjs';
const copy=structuredClone,p=(s,id='hana')=>E.person(s,id),army=(s,id='hana')=>s.armies.find(a=>a.leaderId===id);
const local=(s,fn)=>E.observe(s,fn,{remote:false});
function due(options){const s=politicalFixture(options);advancePoliticalYear(s);resolvePoliticalEvent(s);return s;}
function finish(seed=1,options){const s=due(options);s.rng=seed;assert.equal(advancePoliticalYear(s),true);return s;}

test('a real passed-over grievance becomes a named local warning and leaves a full decision year',()=>{
 const s=politicalFixture(),t=p(s).politicalThreat;assert.equal(t.sourceId,'ren');assert.match(t.cause.reason,/Passed over when Aki/);assert.equal(t.onsetYear,2);assert.equal(t.resolveYear,4);assert.equal(t.location.x,1);assert.deepEqual(p(E.knowledgeView(s)).politicalThreat,t);assert.doesNotThrow(()=>E.migrate(s));advancePoliticalYear(s);assert.equal(p(s).politicalThreat.stage,'warned');assert.equal(p(s).role,'Ruler');
});
test('unobserved remote claimants cannot initiate a ruler threat',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];E.recruitArmy(s,'ren','willow-home');Object.assign(army(s,'ren'),{x:9,y:2});E.startKnowledge(s);local(s,()=>E.chooseHeir(s,'aki'));E.observe(s,()=>{p(s,'ren').resentment=72;},{source:'ren',location:army(s,'ren'),report:false});advancePoliticalYear(s);assert.equal(p(s).politicalThreat,undefined);assert.doesNotThrow(()=>E.migrate(s));
});
test('protection pays actual gold court and AP once; conciliation upgrade pays separately',()=>{
 const s=politicalFixture(),before=copy(s),source=copy(p(s,'ren'));assert.equal(local(s,()=>E.respondPoliticalThreat(s,'hana','guard')),true);assert.equal(s.gold,before.gold-12);assert.equal(s.court,before.court-1);assert.equal(army(s).ap,army(before).ap-2);assert.deepEqual(p(s,'ren'),source);assert.equal(p(s).politicalThreat.stage,'guarded');const guarded=copy(s);assert.equal(E.respondPoliticalThreat(s,'hana','guard'),false);assert.deepEqual(s,guarded);assert.equal(local(s,()=>E.respondPoliticalThreat(s,'hana','conciliate')),true);assert.equal(s.gold,before.gold-32);assert.equal(s.court,before.court-2);assert.equal(army(s).ap,army(before).ap-2);assert.equal(p(s).politicalThreat.stage,'averted');assert.doesNotThrow(()=>E.migrate(s));
});
test('unaffordable unavailable duplicate and malformed choices reject atomically',()=>{
 for(const change of [s=>s.gold=11,s=>s.court=0,s=>army(s).ap=1,s=>p(s).awayUntil=s.year,s=>p(s).role='Deceased']){
  const s=politicalFixture();change(s);const before=copy(s);assert.equal(E.respondPoliticalThreat(s,'hana','guard'),false);assert.deepEqual(s,before);
 }
 for(const kind of ['invalid',null,{},'care']){const s=politicalFixture(),before=copy(s);assert.equal(E.respondPoliticalThreat(s,'hana',kind),false);assert.deepEqual(s,before);}
 const s=politicalFixture();E.respondPoliticalThreat(s,'hana','conciliate');const before=copy(s);for(const k of ['guard','conciliate'])assert.equal(E.respondPoliticalThreat(s,'hana',k),false);assert.deepEqual(s,before);
});
test('protection and local conciliation preserve legacy survival independently of difficulty',()=>{
 for(const plan of ['guard','conciliate'])for(const difficulty of ['gentle','standard','hard']){const s=politicalFixture();s.settings.difficulty=difficulty;local(s,()=>E.respondPoliticalThreat(s,'hana',plan));advancePoliticalYear(s);s.rng=1;advancePoliticalYear(s);assert.notEqual(p(s).role,'Deceased');assert.equal(p(s).politicalThreat.stage,plan==='guard'?'wounded':'averted');assert.doesNotThrow(()=>E.migrate(s));}
 const s=finish(1,{mortality:'legacy'});assert.notEqual(p(s).role,'Deceased');assert.equal(p(s).politicalThreat.stage,'wounded');assert.equal(s.settings.mortality,'legacy');
});
test('one nonfatal political injury survives this transition without passive healing or wound reroll',()=>{
 const s=finish(10000);assert.equal(p(s).politicalThreat.stage,'wounded');assert.equal(p(s).injury,1);assert.equal(s.ruler,'hana');assert.equal(s.campaign.ended,false);assert.doesNotThrow(()=>E.migrate(s));
});
test('a fatal political attack immediately inherits through the designated physically present adult',()=>{
 const s=due(),gold=s.gold,ap=army(s).ap;s.rng=1;advancePoliticalYear(s);assert.equal(s.ruler,'aki');assert.equal(s.generation,2);assert.equal(p(s).deathCause,'politics');assert.equal(p(s).diedYear,4);assert.equal(p(s).politicalThreat.stage,'fatal');assert.equal(s.gold,gold);assert.equal(army(s,'aki').ap,ap);assert.doesNotThrow(()=>E.migrate(s));
});
test('no eligible adult and absent adult heirs end the dynasty permanently',()=>{
 for(const kind of ['missing','minor','absent']){const s=due();if(kind==='missing')s.heir=null;if(kind==='minor'){if(p(s,'aki').initiative?.status==='active')assert.equal(E.manageInitiative(s,'aki','pause'),true);p(s,'aki').age=16;}if(kind==='absent'){assert.equal(E.recruitArmy(s,'aki','willow-home'),true);Object.assign(army(s,'aki'),{x:9,y:2});}s.rng=1;advancePoliticalYear(s);assert.equal(s.campaign.ended,true,kind);assert.equal(s.campaign.defeated,true);assert.equal(p(s).deathCause,'politics');const loaded=E.migrate(s),before=copy(loaded);assert.equal(E.endYear(loaded),false);assert.deepEqual(loaded,before);}
});
test('leaving the recorded local opportunity uses real travel and removes its attack',()=>{
 const s=due();walkPoliticalArmy(s,'hana',8,2);const rng=s.rng;s.rng=1;advancePoliticalYear(s);assert.equal(p(s).politicalThreat.stage,'escaped');assert.equal(p(s).role,'Ruler');assert.doesNotThrow(()=>E.migrate(s));assert.ok(rng>=0);
});
test('retirement keeps the original target; new ruler does not inherit the plot',()=>{
 const s=remotePoliticalFixture();assert.equal(s.ruler,'aki');assert.equal(p(s).politicalThreat.stage,'warned');assert.equal(p(s,'aki').politicalThreat,undefined);const before=copy(s);assert.equal(E.respondPoliticalThreat(s,'hana','guard'),false);assert.deepEqual(s,before);assert.match(E.familyActionInfo(E.knowledgeView(s),'respondPoliticalThreat','hana','guard').reason,/absent|Recall/);assert.doesNotThrow(()=>E.migrate(s));
});
test('local claimant reconciliation also averts its still-local threat with no extra payment',()=>{
 const s=politicalFixture(),before=copy(s);assert.equal(local(s,()=>E.resolveClaim(s,'ren','pardon')),true);assert.equal(p(s).politicalThreat.stage,'averted');assert.equal(s.gold,before.gold-20);assert.equal(s.court,before.court-1);assert.doesNotThrow(()=>E.migrate(s));
});
test('remote former-ruler outcome leaves paired ruler views decisions and grief identical before receipt',()=>{
 const base=remotePoliticalFixture(),pair=[1,614923].map(seed=>{const s=copy(base);s.rng=seed;advancePoliticalYear(s);return s;});assert.equal(p(pair[0]).role,'Deceased');assert.equal(p(pair[1]).politicalThreat.stage,'survived');for(const s of pair){assert.equal(p(E.knowledgeView(s)).role,'Commander');assert.equal(p(E.knowledgeView(s)).politicalThreat.stage,'warned');assert.doesNotThrow(()=>E.migrate(s));assert.equal(E.politicalThreatOutlook(E.knowledgeView(s),p(E.knowledgeView(s))).overdue,true);}
 // RNG and causal sequence counters are continuation metadata, never rendered facts.
 const publicView=s=>JSON.parse(JSON.stringify(E.knowledgeView(s),(key,value)=>['rng','nextId','seq'].includes(key)?undefined:value));
 assert.deepEqual(publicView(pair[0]),publicView(pair[1]));assert.equal(p(pair[0],'aki').stress,p(pair[1],'aki').stress);assert.deepEqual(E.familyActionInfo(E.knowledgeView(pair[0]),'respondPoliticalThreat','hana','guard'),E.familyActionInfo(E.knowledgeView(pair[1]),'respondPoliticalThreat','hana','guard'));
});
test('remote death report delivers once through reload without premature mourning',()=>{
 const s=remotePoliticalFixture();s.rng=1;advancePoliticalYear(s);const stress=p(s,'aki').stress;const loaded=E.migrate(s);advancePoliticalYear(loaded);assert.equal(p(E.knowledgeView(loaded)).deathCause,'politics');assert.equal(p(loaded,'aki').stress,Math.max(0,stress-3)+12);const again=E.migrate(loaded),before=p(again,'aki').stress;E.deliverReports(again);E.syncCharacterMessages(again);assert.equal(p(again,'aki').stress,before);assert.doesNotThrow(()=>E.migrate(again));
});
test('warning choice and outcome reloads cannot reroll or grant free actions',()=>{
 for(const plan of [null,'guard','conciliate'])for(const seed of [1,10000,614923]){const s=politicalFixture();if(plan)local(s,()=>E.respondPoliticalThreat(s,'hana',plan));advancePoliticalYear(s);s.rng=seed;const loaded=E.migrate(s);advancePoliticalYear(s);advancePoliticalYear(loaded);assert.deepEqual(loaded,s);assert.doesNotThrow(()=>E.migrate(s));}
});
test('old saves retain missing political records without live threat reconstruction',()=>{
 const s=E.fresh({fog:false});delete s.knowledge;delete s.characterKnowledge;delete s.settings.mortality;const loaded=E.migrate(s);assert.equal(loaded.settings.mortality,'legacy');assert.ok(loaded.people.every(p=>p.politicalThreat===undefined));assert.doesNotThrow(()=>E.migrate(loaded));
});
test('malformed actual memory and pending report threats reject without mutating source progress',()=>{
 const bad=[t=>t.resolveYear++,t=>t.stage='unknown',t=>t.sourceId='missing',t=>t.location.x=-1,t=>t.cause.year=500,t=>t.plan='conciliate',t=>t.extra=true];
 for(const change of bad){const s=politicalFixture();change(p(s).politicalThreat);const before=copy(s);assert.throws(()=>E.migrate(s));assert.deepEqual(s,before);}
 const memory=politicalFixture();memory.characterKnowledge.records.hana.people.hana.facts.politicalThreat=null;assert.throws(()=>E.migrate(memory));
 const s=remotePoliticalFixture();advancePoliticalYear(s);const report=s.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='hana'));assert.ok(report);
 for(const patch of [{path:['people','hana','politicalThreat'],present:true,value:null},{path:['people','hana','politicalThreat','stage'],present:true,value:'fatal'}]){const bad=copy(s);bad.knowledge.reports.find(r=>r.id===report.id).patches=[patch];const before=copy(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
});
test('fatal political records require coherent actual role cause and date; unrelated fatal causes stay strict',()=>{
 const s=finish(1);for(const change of [p=>p.role='Mentor',p=>p.deathCause='battle',p=>delete p.diedYear,p=>p.diedYear--,p=>delete p.politicalThreat]){const bad=copy(s);change(p(bad));assert.throws(()=>E.migrate(bad));}
});

test('selected remote army stays selected in received knowledge until its loss report arrives',()=>{
 const base=remotePoliticalFixture();assert.equal(E.selectArmy(base,army(base).id),true);const selected=E.knowledgeView(base).selectedArmy;
 for(const seed of [1,614923]){const s=copy(base);s.rng=seed;advancePoliticalYear(s);assert.equal(E.knowledgeView(s).selectedArmy,selected);assert.equal(E.knowledgeView(E.migrate(s)).selectedArmy,selected);}
 const old=copy(base);delete old.knowledge.selection;const expected=old.knowledge.state.selectedArmy;old.rng=1;advancePoliticalYear(old);assert.equal(E.knowledgeView(old).selectedArmy,expected);
});
test('admitted partial political death evidence remains loadable through accession and directions',()=>{
 const base=remotePoliticalFixture({witness:true});base.rng=1;advancePoliticalYear(base);resolvePoliticalEvent(base);
 // Declared witness-position fixture: Ren observes the real fatal outcome,
 // then physically returns to Aki before accession. Only evidence is reduced.
 // Ren’s witness army was paid for before the ruler departed, avoiding remote recruitment.
 assert.ok(army(base,'ren'));
 E.observe(base,()=>{Object.assign(army(base,'ren'),p(base).deathLocation);E.observeCharacterKnowledge(base,'ren');const at=E.personLocation(base,'aki');Object.assign(army(base,'ren'),{x:at.x,y:at.y});},{source:'ren',location:p(base).deathLocation,report:false});
 assert.equal(base.characterKnowledge.records.ren.people.hana.facts.deathCause,'politics');
 for(let mask=0;mask<8;mask++){
  const s=copy(base),m=s.characterKnowledge.records.ren.people.hana;
  for(const [i,field] of ['politicalThreat','diedYear','deathCause'].entries())if(!(mask&(1<<i))){delete m.facts[field];delete m.rulerSeqs?.[field];delete m.fieldEvidence?.[field];}
  const original=copy(m.facts);assert.doesNotThrow(()=>E.migrate(s),`admitted mask ${mask}`);assert.equal(local(s,()=>E.chooseHeir(s,'ren')),true);assert.equal(local(s,()=>E.succeed(s)),true);assert.doesNotThrow(()=>E.migrate(s),`accession mask ${mask}`);assert.deepEqual(s.characterKnowledge.records.ren.people.hana.facts,original);
  s.court=3;assert.equal(E.issueGovernor(s,'aki','willow-home',{budget:0,urgent:true}),true);assert.doesNotThrow(()=>E.migrate(s),`direction mask ${mask}`);
  const known=p(E.knowledgeView(s));assert.equal(known.role,'Deceased');if(mask&1){assert.equal(known.deathCause,'politics');assert.equal(known.diedYear,4);}else if(!(mask&2)){assert.equal(known.diedYear,undefined);assert.equal(known.deathCause,undefined);}
 }
});
test('stale threat reports cannot reopen a newer received terminal outcome',()=>{
 const s=remotePoliticalFixture();s.rng=1;advancePoliticalYear(s);
 const pending=s.knowledge.reports.filter(r=>!r.received&&r.patches.some(p=>p.path[0]==='people'&&p.path[1]==='hana'&&p.path[2]==='politicalThreat'));assert.ok(pending.length);
 const terminal=pending.find(r=>r.patches.some(p=>p.value?.stage==='fatal'));assert.ok(terminal);
 // Supported two-year courier disruption preserves original event and sequence.
 for(const r of pending)r.arrivalYear=r===terminal?5:Math.min(r.dispatchYear+2,5);
 s.year=5;E.deliverReports(s);assert.equal(p(E.knowledgeView(s)).politicalThreat.stage,'fatal');const before=copy(p(E.knowledgeView(s))),evidence=copy(E.knowledgeView(s).knowledge.observed['people:hana']),stress=p(s,'aki').stress;E.deliverReports(s);assert.deepEqual(p(E.knowledgeView(s)),before);assert.deepEqual(E.knowledgeView(s).knowledge.observed['people:hana'],evidence);assert.equal(p(s,'aki').stress,stress);assert.doesNotThrow(()=>E.migrate(s));
});

test('ordinary heir choice and ignored grievances can earn a warning without injected resentment or money',()=>{
 const s=E.fresh({fog:false,seed:614923});s.enemies=[];for(const r of s.rivals)r.truceUntil=1000;E.startKnowledge(s);assert.equal(local(s,()=>E.chooseHeir(s,'aki')),true);
 for(let i=0;i<9&&!p(s).politicalThreat;i++){assert.equal(advancePoliticalYear(s),true);assert.doesNotThrow(()=>E.migrate(s));}
 assert.equal(p(s).politicalThreat?.stage,'warned');assert.match(p(s).politicalThreat.cause.reason,/Passed over/);assert.ok(p(s).politicalThreat.onsetYear>2);assert.equal(p(s).deathCause,undefined);
});
test('twelve bounded four-year political traces preserve every reload decision and outcome',()=>{
 let snapshots=0;const canonical=s=>({...copy(s),lastBattle:null,lastNpc:[]});
 for(let i=0;i<12;i++){
  let s=politicalFixture({seed:614923+i*127});const plan=[null,'guard','conciliate'][i%3];if(plan)local(s,()=>E.respondPoliticalThreat(s,'hana',plan));
  for(let year=0;year<4&&!s.campaign.ended;year++){
   resolvePoliticalEvent(s);const loaded=E.migrate(s);assert.deepEqual(canonical(loaded),canonical(s));const actual=E.endYear(s),reloaded=E.endYear(loaded);assert.equal(actual,reloaded);assert.deepEqual(canonical(loaded),canonical(s));assert.doesNotThrow(()=>E.migrate(s));snapshots++;
  }
 }
 assert.ok(snapshots>=24);console.log(`Political bounded traces: ${snapshots} reload-equivalent snapshots across 12 traces of up to four years; migration clears only transient battle animations.`);
});
test('partial older warnings are historical evidence while same-date contradictions and actual corruption reject',()=>{
 for(const field of ['politicalThreat','illness']){
  const s=remotePoliticalFixture();s.rng=1;advancePoliticalYear(s);const record=s.characterKnowledge.records.aki.people.hana;
  record.facts.role='Deceased';record.facts.deathCause=field==='illness'?'illness':'politics';delete record.facts.diedYear;
  if(field==='illness'){delete record.facts.politicalThreat;delete record.rulerSeqs?.politicalThreat;delete record.fieldEvidence?.politicalThreat;record.facts.illness={stage:'ill',onsetYear:2,changedYear:3,resolveYear:4,plan:'none'};}
  const evidence={year:4,seq:record.seq,source:'aki',receivedYear:4};record.fieldEvidence={...record.fieldEvidence,role:evidence,deathCause:evidence,[field]:{...evidence,year:3}};record.receivedYear=4;
  assert.doesNotThrow(()=>E.migrate(s));const same=copy(s);same.characterKnowledge.records.aki.people.hana.fieldEvidence[field].year=4;assert.throws(()=>E.migrate(same));
  const bad=copy(s);p(bad).deathCause=record.facts.deathCause;p(bad)[field]=copy(record.facts[field]);assert.throws(()=>E.migrate(bad));
 }
});


test('selecting received remote armies after hidden outcomes and reload is paired-world invariant',()=>{
 const base=remotePoliticalFixture(),id=army(base).id;E.selectArmy(base,army(base,'aki').id);
 const views=[];
 for(const seed of [1,614923]){
  let s=copy(base);s.rng=seed;advancePoliticalYear(s);s=E.migrate(s);
  assert.equal(E.selectArmy(s,id),true);assert.equal(E.knowledgeView(s).selectedArmy,id);
  s=E.migrate(s);assert.equal(E.knowledgeView(s).selectedArmy,id);
  const before=copy(s);assert.equal(E.selectArmy(s,'unreported-army'),false);assert.deepEqual(s,before);
  views.push(JSON.parse(JSON.stringify(E.knowledgeView(s),(key,value)=>['rng','nextId','seq'].includes(key)?undefined:value)));
  if(seed===1){advancePoliticalYear(s);assert.equal(E.knowledgeView(s).armies.some(a=>a.id===id),false);const received=copy(s);assert.equal(E.selectArmy(s,id),false);assert.deepEqual(s,received);assert.equal(E.knowledgeView(E.migrate(s)).selectedArmy,army(s,'aki').id);}
 }
 assert.deepEqual(views[0],views[1]);
});
test('received selection never authorizes an absent army or redirects commands to another banner',()=>{
 const s=remotePoliticalFixture(),id=army(s).id;E.selectArmy(s,army(s,'aki').id);s.rng=1;advancePoliticalYear(s);resolvePoliticalEvent(s);assert.equal(E.selectArmy(s,id),true);
 // Put an unfinished landmark beside the surviving army: a fallback would spend its AP.
 const survivor=army(s,'aki');s.pois.push({id:'fallback-landmark',name:'Fallback trap',type:'shrine',x:survivor.x,y:survivor.y,done:false});s.pois.push({id:'fallback-ruin',name:'Fallback ruin',type:'ruin',x:survivor.x,y:survivor.y,done:false});
 for(const selected of [id,survivor.id]){
  // Live cleanup may select a survivor; the user's recorded selection stays remote.
  s.selectedArmy=selected;const before=copy(s);
  for(const explicit of [undefined,id]){
   assert.equal(E.act(s,survivor.x+1,survivor.y,explicit),false);
   assert.equal(E.reinforce(s,explicit),false);assert.equal(E.scout(s,explicit),false);assert.equal(E.restArmy(s,explicit),false);
   assert.equal(E.setTroops(s,explicit,'bow'),false);assert.equal(E.setRetreat(s,explicit,40),false);
   assert.equal(E.visit(s,'fallback-landmark',explicit),false);assert.equal(E.startExpedition(s,'fallback-ruin',['aki'],explicit),false);
   assert.deepEqual(s,before);
  }
 }
 assert.doesNotThrow(()=>E.migrate(s));
});
test('selection cannot discover an actual unreported army and local recruitment records its explicit selection',()=>{
 const s=E.fresh({fog:false});E.startKnowledge(s);const original=s.selectedArmy;
 E.observe(s,()=>{const a=copy(s.armies[0]);a.id='unreported-army';a.x=9;a.y=2;s.armies.push(a);},{source:'distant watch',location:{x:9,y:2},report:false});
 assert.equal(E.selectArmy(s,'unreported-army'),false);assert.equal(E.knowledgeView(s).selectedArmy,original);
 s.armies=s.armies.filter(a=>a.id!=='unreported-army');assert.equal(local(s,()=>E.recruitArmy(s,'ren','willow-home')),true);assert.equal(E.knowledgeView(s).selectedArmy,army(s,'ren').id);
});
test('dead or rebel actual commanders cannot execute army or landmark commands through remembered selection',()=>{
 for(const role of ['Deceased','Rebel','Exiled']){
  const s=E.fresh({fog:false});E.startKnowledge(s);p(s).role=role;s.pois.push({id:'blocked-landmark',name:'Blocked landmark',type:'shrine',x:s.armies[0].x,y:s.armies[0].y,done:false});
  const before=copy(s);assert.equal(E.reinforce(s),false);assert.equal(E.restArmy(s),false);assert.equal(E.setTroops(s,s.selectedArmy,'bow'),false);assert.equal(E.visit(s,'blocked-landmark'),false);assert.deepEqual(s,before);
 }
});
