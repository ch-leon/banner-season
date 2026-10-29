import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {rnd} from '../dist/core.mjs';
import {explorationFixture,explorer,explorerArmy,pulse,until} from './exploration-fixtures.mjs';
const clone=structuredClone;
const advance=s=>{if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});assert.equal(E.endYear(s),true);};
const receivedPlace=s=>E.knowledgeView(s).pois.find(p=>p.id==='frontier-place');

 test('an explorer uses the actual company and pays AP and escrow for a completed survey',()=>{
 let s=explorationFixture(),a=explorer(s),count=s.armies.length,initialGold=s.gold;
 assert.equal(a.armyId,explorerArmy(s).id);assert.equal(a.status,'pending');assert.equal(s.court,1);
 for(let n=0;n<12&&a.completedYear===undefined;n++){pulse(s);s=E.migrate(s);a=explorer(s);}
 assert.equal(a.completedYear,1);assert.equal(a.status,'active');assert.equal(a.surveyed.length,25);assert.equal(a.spent,5);assert.equal(a.funds,55);assert.equal(s.gold,initialGold);assert.equal(s.armies.length,count);assert.ok(explorerArmy(s).ap<12);
 const before=clone(s);for(let n=0;n<10;n++)E.appointmentsView(s);assert.deepEqual(s,before);
 });

 test('frontier travel uses personal maps while remote chart evidence stays unavailable to ruler route APIs',()=>{
 let s=explorationFixture({objective:{x:9,y:1,radius:2}});until(s,x=>explorer(x).surveyed.length>0);
 assert.equal(s.explored.includes('9,1'),true);assert.equal(E.knowledgeView(s).explored.includes('9,1'),false);assert.deepEqual(E.pathTo(s,9,1,'willow'),[]);
 const report=s.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path[0]==='map'));assert.ok(report);const frozen=clone(report);
 s=E.migrate(s);assert.deepEqual(s.knowledge.reports.find(r=>r.id===report.id),frozen);advance(s);s=E.migrate(s);
 assert.equal(E.knowledgeView(s).explored.includes('9,1'),true);assert.equal(s.knowledge.reports.find(r=>r.id===report.id).eventYear,1);assert.equal(s.knowledge.reports.find(r=>r.id===report.id).arrivalYear,2);
 });

 test('a newly visited watchtower is unknown until dated receipt and charts terrain without conquering',()=>{
 let s=explorationFixture({priority:'discoveries'});const owners=s.cities.map(c=>c.owner),initial=E.knowledgeView(s).explored;
 until(s,x=>x.pois[0].done);assert.equal(receivedPlace(s).done,false);assert.equal(E.knowledgeView(s).explored.includes('8,2'),false);assert.ok(s.explored.length>initial.length);assert.equal(explorer(s).spent,5);
 const report=s.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path[0]==='pois'&&p.path[1]==='frontier-place'));assert.ok(report);s=E.migrate(s);advance(s);s=E.migrate(s);
 assert.equal(receivedPlace(s).done,true);assert.deepEqual(s.cities.map(c=>c.owner),owners);assert.ok(E.knowledgeView(s).log.some(e=>e.text.includes('shines again')&&e.text.includes('event Year 1')));assert.equal(s.knowledge.reports.find(r=>r.id===report.id).received,true);
 });

 test('watchtower cartography does not disclose unobserved remote landmark completion',()=>{
 const s=explorationFixture({priority:'discoveries',away:true});s.pois.push({id:'distant-ruin',name:'Distant ruin',type:'ruin',x:4,y:2,done:false});
 // Establish a past known position, then change a site four tiles from the tower
 // but beyond the visiting commander's two-tile physical observation range.
 E.observe(s,()=>{s.pois[1].done=true;},{source:'Hidden party',location:s.pois[1],report:false});
 until(s,x=>x.pois[0].done);const reveal=s.knowledge.reports.filter(r=>!r.received).flatMap(r=>r.patches);
 assert.ok(!reveal.some(p=>p.path[0]==='pois'&&p.path[1]==='distant-ruin'&&(p.path.length===2?p.value.done:p.path[2]==='done'&&p.value)));
 assert.equal(E.characterKnowledgeView(s,'ren').places.some(p=>p.id==='distant-ruin'),false);E.migrate(s);
 });

 test('paired unseen terrain, ownership, landmarks and ruler loadouts cannot alter exploration decisions or forecasts',()=>{
 const a=explorationFixture({priority:'discoveries'}),b=clone(a);
 E.observe(b,()=>{b.map.find(t=>t.x===10&&t.y===0).terrain='forest';b.pois[0].name='Hidden changed landmark';b.pois[0].done=true;b.cities.find(c=>c.id==='cedar-keep').owner='bandits';},{source:'Unobserved party',location:{x:10,y:0},report:false});
 assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));pulse(a);pulse(b);assert.deepEqual(explorer(a).history,explorer(b).history);assert.deepEqual(explorerArmy(a),explorerArmy(b));assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));
 b.legacy.loadouts[b.ruler]={cards:['ancestor-lantern'],sealed:true,year:1,generation:1,baseline:{...b.legacy.counters},claimed:[],peaceYears:0};
 assert.deepEqual(E.explorationForecast(a,explorer(a)),E.explorationForecast(b,explorer(b)));
 });

 test('an urgent account repeats dated character evidence without refreshing unseen landmark truth',()=>{
 let s=explorationFixture({away:true});pulse(s);const a=explorer(s),place=s.pois[0];assert.ok(E.characterKnowledgeView(s,'ren').places.some(p=>p.id===place.id));
 // Physically move the company away under an unreported fixture circumstance.
 E.observe(s,()=>Object.assign(explorerArmy(s),{x:1,y:9}),{source:'ren',location:{x:8,y:2},report:false});
 E.observe(s,()=>{place.done=true;place.name='Secret later name';},{source:'Hidden party',location:place,report:false});
 assert.equal(E.requestAccount(s,a.id,true),true);E.processAccounts(s);
 assert.equal(receivedPlace(s).done,false);assert.notEqual(receivedPlace(s).name,'Secret later name');s=E.migrate(s);assert.equal(receivedPlace(s).done,false);
 });

 test('old paid terrain accounts cannot overwrite a later ruler sighting',()=>{
 const s=explorationFixture({away:true}),a=explorer(s);pulse(s);const army=explorerArmy(s),coordinate=`${army.x},${army.y}`,old=E.characterKnowledgeView(s,'ren').terrain.find(t=>`${t.x},${t.y}`===coordinate);
 E.observe(s,()=>Object.assign(army,{x:1,y:9}),{source:'ren',location:army,report:false});
 E.observe(s,()=>{const tile=s.map.find(t=>`${t.x},${t.y}`===coordinate);tile.terrain=old.terrain==='forest'?'plain':'forest';Object.assign(s.armies[0],{x:tile.x,y:tile.y});},{remote:false});E.witnessKnowledge(s);
 const truth=E.knowledgeView(s).map.find(t=>`${t.x},${t.y}`===coordinate).terrain;
 assert.equal(E.requestAccount(s,a.id,true),true);E.processAccounts(s);assert.equal(E.knowledgeView(s).map.find(t=>`${t.x},${t.y}`===coordinate).terrain,truth);E.migrate(s);
 });

 test('ruin entry and chambers preserve the ruler expedition and reload with no global context swap',()=>{
 let s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true,risk:'balanced'});s.pois.push({id:'court-ruin',name:'Court ruin',type:'ruin',x:1,y:9,done:false});
 E.observe(s,()=>assert.equal(E.startExpedition(s,'court-ruin',['hana'],'willow'),true),{remote:false});const rulerExpedition=clone(s.expedition),rulerAP=s.armies[0].ap;
 until(s,x=>Boolean(explorer(x).expedition));for(let n=0;n<4&&explorer(s).expedition;n++){pulse(s);s=E.migrate(s);assert.deepEqual(s.expedition,rulerExpedition);assert.equal(s.armies[0].ap,rulerAP);}
 assert.equal(explorer(s).expedition,null);assert.ok(explorer(s).history.some(h=>h.action==='push'));assert.ok(explorer(s).history.some(h=>h.action==='return'));assert.equal(s.pois[0].done,true);assert.equal(s.pois[1].done,false);
 });

 test('public exploration helpers and legacy APIs cannot steer an independently appointed company',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});pulse(s);const a=explorer(s),army=explorerArmy(s),before=clone(s);
 assert.equal(E.act(s,army.x+1,army.y,army.id),false);assert.equal(E.scout(s,army.id),false);assert.equal(E.restArmy(s,army.id),false);assert.equal(E.reinforce(s,army.id),false);assert.equal(E.startExpedition(s,s.pois[0].id,['ren'],army.id),false);assert.equal(E.visitExplorationLandmark(s,a,s.pois[0].id),false);assert.equal(E.enterExplorationRuin(s,a,s.pois[0].id),false);assert.equal(E.explorationRuinChoice(s,a,'push'),false);assert.equal(E.assignRole(s,'ren','Child'),false);assert.deepEqual(s,before);
 });

 test('a ruler party cannot enter a ruin already occupied by an autonomous party',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});until(s,x=>Boolean(explorer(x).expedition));
 E.observe(s,()=>Object.assign(s.armies[0],{x:explorerArmy(s).x,y:explorerArmy(s).y+1}),{remote:false});const before=clone(s);
 assert.equal(E.startExpedition(s,s.pois[0].id,['hana'],'willow'),false);assert.deepEqual(s,before);E.migrate(s);
 });

 test('removal during a ruin exits once, banks only earned loot and holds until physical recall',()=>{
 let s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});until(s,x=>explorer(x).expedition?.depth===1);const a=explorer(s),loot=a.expedition.loot,gold=s.gold;
 assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);pulse(s);assert.equal(a.status,'holding');assert.equal(a.expedition,null);assert.equal(s.gold,gold-10+55+loot);assert.equal(a.funds,0);assert.ok(explorerArmy(s));const same=s.gold;
 pulse(s);assert.equal(s.gold,same);s=E.migrate(s);assert.equal(explorer(s).status,'holding');assert.equal(E.remotePerson(s,'ren'),true);
 });

 test('a fatal autonomous trap loses unbanked finds, preserves unrelated expedition and ends command immediately',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true,risk:'bold'});s.pois.push({id:'court-ruin',name:'Court ruin',type:'ruin',x:1,y:9,done:false});E.observe(s,()=>E.startExpedition(s,'court-ruin',['hana'],'willow'),{remote:false});until(s,x=>explorer(x).expedition?.depth===2);
 const ex=clone(s.expedition),gold=s.gold;let seed=0;for(;seed<10000;seed++){const probe={rng:seed};const first=rnd(probe);rnd(probe);rnd(probe);const fourth=rnd(probe);if(first<.5&&fourth<.25)break;}assert.ok(seed<10000);s.rng=seed;
 pulse(s);assert.equal(E.person(s,'ren').role,'Deceased');assert.equal(explorer(s).status,'ended');assert.equal(explorer(s).expedition,null);assert.equal(explorer(s).funds,0);assert.equal(s.gold,gold);assert.deepEqual(s.expedition,ex);assert.equal(explorerArmy(s),undefined);E.migrate(s);
 });

 test('legitimate delayed expedition children can arrive before context creation without poisoning reload',()=>{
 let s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true,risk:'bold'});until(s,x=>explorer(x).expedition?.depth===1);
 const queued=s.knowledge.reports.filter(r=>!r.received),entry=queued.find(r=>r.patches.some(p=>p.path.at(-1)==='expedition'&&p.present&&p.value?.depth===0)),push=queued.find(r=>r.patches.some(p=>p.path.join('.').endsWith('.expedition.depth')));assert.ok(entry);assert.ok(push);
 entry.arrivalYear=3;push.arrivalYear=2;s=E.migrate(s);s.year=2;E.deliverReports(s);assert.equal(explorer(E.knowledgeView(s)).expedition,null);assert.ok(s.knowledge.fragments.some(f=>f.path.join('.').endsWith('.expedition.depth')));s=E.migrate(s);s.year=3;E.deliverReports(s);assert.equal(explorer(E.knowledgeView(s)).expedition.depth,1);E.migrate(s);
 });

 test('malformed future objectives, parties, depth, loot, discoveries and arrays reject without replacing progress',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});until(s,x=>explorer(x).expedition?.depth===1);const a=explorer(s),before=clone(s);
 const patches=[{path:['appointments','items',a.id,'objective','x'],value:null},{path:['appointments','items',a.id,'objective','radius'],value:99},{path:['appointments','items',a.id,'expedition','depth'],value:null},{path:['appointments','items',a.id,'expedition','depth'],value:5},{path:['appointments','items',a.id,'expedition','loot'],value:1.5},{path:['appointments','items',a.id,'expedition','party'],value:['hana']},{path:['appointments','items',a.id,'expedition','party','0'],value:'hana'},{path:['appointments','items',a.id,'surveyed'],value:['99,99']},{path:['pois','frontier-place','done'],value:null},{path:['pois','frontier-place','type'],value:'teleport'}];
 for(const p of patches){const bad=clone(s);bad.knowledge.reports.at(-1).patches=[{...p,present:true}];assert.throws(()=>E.migrate(bad));assert.deepEqual(s,before);}
 });

 test('migration adds empty landmark memories and preserves old directions without reading distant truth',()=>{
 const s=explorationFixture();for(const p of Object.values(s.characterKnowledge.records))delete p.places;for(const o of s.appointments.orders)if(o.intelligence)delete o.intelligence.places;const original=clone(s);
 const loaded=E.migrate(s);assert.deepEqual(s,original);for(const p of Object.values(loaded.characterKnowledge.records))assert.deepEqual(p.places,{});assert.deepEqual(loaded.appointments,s.appointments);E.migrate(loaded);
 });

 test('newly received terrain is shared by the next immutable direction without using distant world changes',()=>{
 const s=explorationFixture();until(s,x=>explorer(x).surveyed.length>0);const tile=s.map.find(t=>t.x===8&&t.y===2);advance(s);const before=E.knowledgeView(s).map.find(t=>t.x===8&&t.y===2).terrain;
 E.observe(s,()=>tile.terrain=before==='forest'?'plain':'forest',{source:'Unseen party',location:tile,report:false});
 assert.equal(E.reviseDefence(s,explorer(s).id,{risk:'bold'}),true);const sent=s.appointments.orders.at(-1).intelligence.terrain['8,2'];assert.ok(sent);assert.equal(sent.facts.terrain,before);assert.equal(sent.year,1);E.migrate(s);
 });

 test('a legacy removal balance pair arriving before its earlier spend teaches zero remaining field cash',()=>{
 let s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});until(s,x=>explorer(x).expedition?.depth===1);E.removeDefence(s,explorer(s).id,false,{urgent:true});pulse(s);
 const reports=s.knowledge.reports.filter(r=>!r.received),removal=reports.find(r=>r.patches.some(p=>p.path.join('.').endsWith('.status')&&p.value==='holding'));assert.ok(removal);
 for(const r of reports)r.arrivalYear=3;removal.arrivalYear=2;removal.patches=removal.patches.filter(p=>!(p.path[0]==='appointments'&&p.path.at(-1)==='spent'));
 s=E.migrate(s);s.year=2;E.deliverReports(s);let known=explorer(E.knowledgeView(s));assert.deepEqual([known.budget,known.spent,known.funds],[5,5,0]);s=E.migrate(s);
 s.year=3;E.deliverReports(s);known=explorer(E.knowledgeView(s));assert.deepEqual([known.budget,known.spent,known.funds],[5,5,0]);E.migrate(s);
 });

 test('a spending-based budget floor does not suppress a later-arriving genuine authority increase',()=>{
 const s=explorationFixture({away:true});pulse(s);const a=explorer(s),k=s.knowledge,base=k.sequence+10;
 Object.assign(a,{budget:50,spent:20,funds:30});const cached=k.state.appointments.items[a.id];Object.assign(cached,{status:'active',budget:10,spent:0,funds:10});k.state.appointments.orders={};k.reports=[];
 k.sequence=base+100;k.stamps=k.stamps.filter(stamp=>!(stamp.path[0]==='appointments'&&stamp.path[1]==='items'&&stamp.path[2]===a.id));
 k.stamps.push({path:['appointments','items',a.id,'budget'],seq:base+20},{path:['appointments','items',a.id,'spent'],seq:base+10},{path:['appointments','items',a.id,'funds'],seq:base+20});
 const report=(id,seq,arrivalYear,field,value)=>({id,seq,eventYear:1,dispatchYear:1,arrivalYear,source:'ren',text:'Dated authority fact.',patches:[{path:['appointments','items',a.id,field],present:true,value}],entries:[],received:false});
 k.reports.push(report('later-observed-spend',base+40,1,'spent',20),report('earlier-grant-arrives-later',base+30,2,'budget',50));
 E.migrate(s);E.deliverReports(s);let known=explorer(E.knowledgeView(s));assert.deepEqual([known.budget,known.spent,known.funds],[20,20,0]);s.year=2;E.deliverReports(s);known=explorer(E.knowledgeView(s));assert.deepEqual([known.budget,known.spent,known.funds],[50,20,30]);E.migrate(s);
 });

 test('inconsistent immutable authority observations reject before causal suppression or projection derivation',()=>{
 const s=explorationFixture({away:true});pulse(s);const a=explorer(s),before=clone(s);
 for(const values of [{budget:5,funds:10},{budget:5,spent:10},{budget:60,spent:5,funds:0},{funds:0}]){
  const bad=clone(s),report=bad.knowledge.reports.at(-1);report.patches=Object.entries(values).map(([field,value])=>({path:['appointments','items',a.id,field],present:true,value}));assert.throws(()=>E.migrate(bad));assert.deepEqual(s,before);
 }
 });

 test('a physically present exploring heir abandons unbanked ruin finds on immediate accession',()=>{
 const s=explorationFixture({priority:'discoveries',objective:{x:1,y:9,radius:2},placeType:'ruin',issue:false});s.heir='ren';
 assert.equal(E.issueExploration(s,'ren','willow-home',{priority:'discoveries',risk:'balanced',budget:60,objective:{x:1,y:9,radius:2},urgent:true}),true);until(s,x=>explorer(x).expedition?.depth===1);
 const a=explorer(s),gold=s.gold,remaining=a.funds,ap=explorerArmy(s).ap;assert.ok(a.expedition.loot>0);assert.equal(E.resolveDeath(s,'hana','battle'),true);assert.equal(s.ruler,'ren');assert.equal(a.status,'ended');assert.equal(a.expedition,null);assert.equal(s.gold,gold+remaining);assert.equal(s.pois[0].done,false);assert.equal(explorerArmy(s).ap,ap);E.migrate(s);
 const before=explorerArmy(s).ap;pulse(s);assert.equal(explorerArmy(s).ap,before);assert.equal(s.generation,2);
 });

 test('an adult returning explorer contributes witnessed landmark evidence across repeated succession and reload',async()=>{
 const {returnedExplorerHeirFixture}=await import('./exploration-fixtures.mjs');let s=returnedExplorerHeirFixture();
 assert.equal(s.pois[0].done,false);assert.equal(E.knowledgeView(s).pois[0].done,true);assert.equal(E.knowledgeView(s).pois[0].name,'The Unheard Landmark');assert.ok(E.knowledgeView(s).knowledge.memories.places.some(p=>p.id==='frontier-place'&&p.done));
 s=E.migrate(s);advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});assert.equal(E.observe(s,()=>E.chooseHeir(s,'aki'),{remote:false}),true);assert.equal(E.observe(s,()=>E.succeed(s),{remote:false}),true);assert.equal(s.ruler,'aki');assert.equal(E.knowledgeView(s).pois[0].done,true);assert.ok(E.knowledgeView(s).knowledge.memories.places.some(p=>p.id==='frontier-place'&&p.done));s=E.migrate(s);assert.equal(E.knowledgeView(s).pois[0].name,'The Unheard Landmark');
 });

 test('an account requested before a fatal trap never fabricates a reply from the dead explorer',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true,risk:'bold'});until(s,x=>explorer(x).expedition?.depth===2);
 assert.equal(E.requestAccount(s,explorer(s).id,true),true);let seed=0;for(;seed<10000;seed++){const probe={rng:seed};const first=rnd(probe);rnd(probe);rnd(probe);if(first<.5&&rnd(probe)<.25)break;}s.rng=seed;const before=s.knowledge.reports.length;
 pulse(s);assert.equal(E.person(s,'ren').role,'Deceased');assert.equal(s.knowledge.requests.length,0);assert.ok(!s.knowledge.reports.slice(before).some(r=>r.entries.length===0&&r.text.includes('reports ')));E.migrate(s);
 });

 test('twenty seeded four-year exploration traces preserve 400 pending, partial and annual save snapshots',()=>{
 let snapshots=0;
 const checkpoint=s=>{const loaded=E.migrate(s);assert.deepEqual(loaded.appointments,s.appointments);assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);assert.equal(loaded.knowledge.sequence,s.knowledge.sequence);assert.ok(Buffer.byteLength(JSON.stringify(loaded))<=2*1024*1024,'legitimate trace must remain importable within the existing 2 MB save limit');snapshots++;return loaded;};
 for(let i=0;i<20;i++){
  let s=explorationFixture({seed:i===0?614923:10000+i*37,priority:i%2?'survey':'discoveries',risk:['cautious','balanced','bold'][i%3],placeType:i%2?'watchtower':'ruin'});
  for(let year=0;year<4;year++){
   if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});const a=explorer(s);
   if(year===1&&a.status==='active')assert.equal(E.reviseDefence(s,a.id,{objective:{x:6,y:4,radius:2},urgent:true}),true);
   if(year===2&&a.status==='active')assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);
   if(year===3&&a.status==='holding')assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),true);
   s=checkpoint(s);for(let pulseIndex=0;pulseIndex<3;pulseIndex++){pulse(s);s=checkpoint(s);}advance(s);s=checkpoint(s);
  }
 }
 assert.equal(snapshots,400);
 });

 test('a household expedition reserves its supporting army even when its commander is outside the party',()=>{
 for(const kind of ['explore','defend']){
  const s=explorationFixture({issue:false,placeType:'ruin',objective:{x:1,y:8,radius:2}}),army=explorerArmy(s);
  assert.equal(E.observe(s,()=>E.startExpedition(s,'frontier-place',['hana'],army.id),{remote:false}),true);
  assert.deepEqual(s.expedition.party,['hana']);const before=clone(s);
  const issue=kind==='explore'?()=>E.issueExploration(s,'ren','willow-home',{objective:{x:1,y:8,radius:2},priority:'discoveries',budget:60,urgent:true}):()=>E.issueDefence(s,'ren','willow-home',{budget:60,urgent:true});
  assert.equal(issue(),false);assert.deepEqual(s,before,'failed dispatch must preserve treasury, court, AP, messages and context');
  assert.equal(E.appointExplorer(s,'ren','willow-home',{objective:{x:1,y:8,radius:2},budget:60}),false);assert.equal(E.appointDefender(s,'ren','willow-home',{budget:60}),false);assert.deepEqual(s,before);
  assert.equal(E.observe(s,()=>E.expeditionChoice(s,'return'),{remote:false}),true);assert.equal(issue(),true);E.migrate(s);
 }
 });

 test('appointed armies reject the reverse manual expedition path and visits cannot borrow an occupied army',()=>{
 for(const kind of ['explore','defend']){
  const s=explorationFixture({issue:false,placeType:'ruin',objective:{x:1,y:8,radius:2}}),army=explorerArmy(s);
  const ok=kind==='explore'?E.issueExploration(s,'ren','willow-home',{objective:{x:1,y:8,radius:2},budget:60,urgent:true}):E.issueDefence(s,'ren','willow-home',{budget:60,urgent:true});assert.equal(ok,true);
  const before=clone(s);assert.equal(E.campaignActionInfo(s,'expedition',{armyId:army.id,poiId:'frontier-place',partyIds:['hana']}).allowed,false);assert.equal(E.startExpedition(s,'frontier-place',['hana'],army.id),false);assert.deepEqual(s,before);
 }
 const s=explorationFixture({issue:false,placeType:'ruin',objective:{x:1,y:8,radius:2}}),army=explorerArmy(s);s.pois.push({id:'near-shrine',name:'Nearby shrine',type:'shrine',x:2,y:8,done:false});
 assert.equal(E.observe(s,()=>E.startExpedition(s,'frontier-place',['hana'],army.id),{remote:false}),true);const before=clone(s);assert.equal(E.campaignActionInfo(s,'visit',{armyId:army.id,poiId:'near-shrine'}).allowed,false);assert.equal(E.visit(s,'near-shrine',army.id),false);assert.deepEqual(s,before);
 });

 test('legacy overlapping army authority is loadable but pauses both AP owners until the household expedition returns',()=>{
 for(const kind of ['explore','defend']){
  let s=explorationFixture({issue:false,placeType:'ruin',objective:{x:1,y:8,radius:2}}),army=explorerArmy(s);
  assert.equal(E.observe(s,()=>E.startExpedition(s,'frontier-place',['hana'],army.id),{remote:false}),true);
  const ex=clone(s.expedition);s.expedition=null;
  assert.equal(kind==='explore'?E.issueExploration(s,'ren','willow-home',{objective:{x:1,y:8,radius:2},priority:'discoveries',budget:60,urgent:true}):E.issueDefence(s,'ren','willow-home',{budget:60,urgent:true}),true);
  E.observe(s,()=>{s.expedition=clone(ex);},{remote:false});s=E.migrate(s);const before=clone(s),ap=explorerArmy(s).ap;
  assert.equal(E.campaignActionInfo(s,'push').allowed,false);assert.match(E.campaignActionInfo(s,'push').reason,/Return this household expedition/);assert.equal(E.expeditionChoice(s,'push'),false);assert.deepEqual(s,before);
  pulse(s);assert.equal(explorerArmy(s).ap,ap);assert.equal(s.appointments.items[0].expedition??null,null);s=E.migrate(s);
  assert.equal(E.observe(s,()=>E.expeditionChoice(s,'return'),{remote:false}),true);pulse(s);assert.ok(explorerArmy(s).ap<ap);E.migrate(s);
 }
 });

 test('save validation rejects dual actual expedition ownership atomically while preserving stale causal context evidence',()=>{
 const s=explorationFixture({priority:'discoveries',placeType:'ruin',away:true});until(s,x=>Boolean(explorer(x).expedition));
 for(const duplicate of ['army','ruin','party']){
  const bad=clone(s),ex=explorer(bad).expedition;
  bad.pois.push({id:'another-ruin',name:'Another ruin',type:'ruin',x:1,y:9,done:false});
  bad.expedition={poiId:duplicate==='army'?'another-ruin':ex.poiId,armyId:duplicate==='army'?ex.armyId:'willow',party:[duplicate==='party'?'ren':'hana'],depth:0,loot:0,risk:10,findings:[]};if(duplicate==='party')bad.expedition.poiId='another-ruin';const before=clone(bad);
  assert.throws(()=>E.migrate(bad),/Saved expeditions share/);assert.deepEqual(bad,before);
 }
 const known=clone(s);known.knowledge.state.expedition={poiId:'frontier-place',armyId:explorerArmy(known).id,party:['hana'],depth:0,loot:0,risk:10,findings:[]};
 assert.doesNotThrow(()=>E.migrate(known),'incomplete causal projections are not simultaneous actual resource ownership');
 });
