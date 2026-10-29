import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {campaignFixture,campaigner,campaignArmy,pulse,until} from './campaigners-fixtures.mjs';
const clone=structuredClone;
const objective=s=>s.cities.find(c=>c.id===campaigner(s).cityId);
const knownObjective=s=>E.knowledgeView(s).cities.find(c=>c.id===campaigner(s).cityId);
const advance=s=>{if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});assert.equal(E.endYear(s),true);};

 test('a real campaign spends army AP and escrow, captures only its objective and reloads before dated receipt',()=>{
 let s=campaignFixture(),a=campaigner(s),initial=clone(campaignArmy(s)),gold=s.gold,count=s.armies.length;
 assert.equal(a.status,'pending');for(let n=0;n<12&&objective(s).owner!=='you';n++){pulse(s);s=E.migrate(s);}
 a=campaigner(s);assert.equal(objective(s).owner,'you');assert.equal(knownObjective(s).owner,'cedar');assert.equal(s.armies.length,count);assert.equal(a.spent,5);assert.equal(a.funds,55);assert.ok(campaignArmy(s).ap<=initial.ap-2);assert.equal(s.gold,gold+15);assert.equal(E.knowledgeView(s).gold,gold);
 assert.ok(s.cities.filter(c=>c.owner==='you').every(c=>['willow-home','cedar-keep'].includes(c.id)));
 const report=s.knowledge.reports.find(r=>!r.received&&r.patches.some(p=>p.path.join('/')==='cities/cedar-keep/owner'&&p.value==='you'));assert.ok(report);assert.equal(report.eventYear,1);assert.equal(report.arrivalYear,2);const sealed=clone(report);
 advance(s);assert.equal(knownObjective(s).owner,'you');assert.deepEqual(s.knowledge.reports.find(r=>r.id===sealed.id).patches,sealed.patches);assert.ok(E.reportsView(s).some(r=>r.id===sealed.id));E.migrate(s);
 });

 test('unreceived distant ownership, guards, terrain and equipment cannot change dispatch or early campaign decisions',()=>{
 const a=campaignFixture({issue:false}),b=clone(a);
 E.observe(b,()=>{b.cities.find(c=>c.id==='cedar-keep').owner='bandits';b.cities.find(c=>c.id==='cedar-keep').guard=99;b.map.find(t=>t.x===10&&t.y===0).terrain='forest';b.pois[1].done=true;b.pois[1].name='SECRET DISTANT FIND';},{source:'Unobserved patrol',location:{x:10,y:0},report:false});
 const options={priority:'advance',risk:'balanced',budget:60,urgent:true};assert.equal(E.issueCampaign(a,'ren','cedar-keep',options),true);assert.equal(E.issueCampaign(b,'ren','cedar-keep',options),true);assert.deepEqual(a.appointments,b.appointments);
 for(let n=0;n<4;n++){pulse(a);pulse(b);assert.deepEqual(campaignArmy(a),campaignArmy(b));assert.deepEqual(campaigner(a).history,campaigner(b).history);assert.deepEqual(E.knowledgeView(a),E.knowledgeView(b));}E.migrate(a);E.migrate(b);
 });

 test('only local observation of an obsolete neutral objective changes the mission response',()=>{
 const s=campaignFixture({away:true});E.observe(s,()=>{objective(s).owner='neutral';},{source:'Unreceived change',location:objective(s),report:false});const funds=campaigner(s).funds,ap=campaignArmy(s).ap;
 pulse(s);assert.equal(objective(s).owner,'neutral');assert.equal(campaigner(s).funds,funds);assert.equal(campaignArmy(s).ap,ap-1);assert.match(campaigner(s).history.at(-1).reason,/neutral/);assert.equal(knownObjective(s).owner,'cedar');E.migrate(s);
 });

 test('actual treaty law prevents an assault before its knowledge arrives and refunds the prepaid attempt',()=>{
 for(const field of ['truceUntil','allianceUntil','allied','alliance']){
 const s=campaignFixture({away:true});E.observe(s,()=>{s.rivals.find(r=>r.id==='cedar')[field]=field.endsWith('Until')?99:true;},{source:'Unreceived treaty',location:{x:9,y:1},report:false});const funds=campaigner(s).funds,ap=campaignArmy(s).ap,gold=s.gold;
 assert.equal(E.characterKnowledgeView(s,'ren').rivals.find(r=>r.id==='cedar')?.[field]??0,0);E.migrate(s);pulse(s);assert.equal(campaigner(s).funds,funds);assert.equal(campaigner(s).spent,0);assert.equal(campaignArmy(s).ap,ap-1);assert.equal(s.gold,gold);assert.equal(objective(s).owner,'cedar');assert.equal(campaigner(s).history.at(-1).outcome,'inability');assert.ok(!campaigner(s).history.at(-1).reason.includes('99'));E.migrate(s);
 }
 });

 test('a received treaty guides a bounded wait and expiry restores the named assault authority',()=>{
 const s=campaignFixture({issue:false,away:true});E.observe(s,()=>{s.rivals.find(r=>r.id==='cedar').truceUntil=1;},{remote:false});assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);pulse(s);assert.match(campaigner(s).history.at(-1).reason,/received peace/);assert.equal(campaigner(s).spent,0);
 advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});until(s,x=>objective(x).owner==='you');assert.equal(campaigner(s).spent,5);E.migrate(s);
 });

 test('local self-defence cannot capture an intervening town outside the named objective',()=>{
 const s=campaignFixture({issue:false});E.observe(s,()=>{Object.assign(campaignArmy(s),{x:3,y:4});Object.assign(s.cities.find(c=>c.id==='mossfield'),{owner:'bandits',guard:0});s.enemies.push({id:'town-screen',name:'Town screen',faction:'bandits',x:3,y:3,hp:1,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'ren',location:{x:3,y:4},report:false});assert.equal(E.issueCampaign(s,'ren','cedar-keep',{risk:'bold',budget:60,urgent:true}),true);
 pulse(s);assert.equal(s.cities.find(c=>c.id==='mossfield').owner,'bandits');assert.equal(s.enemies.find(e=>e.id==='town-screen').hp,1);assert.equal(campaigner(s).spent,0);assert.match(campaigner(s).history.at(-1).reason,/intervening nonfriendly town/);E.migrate(s);
 });

 test('a hostile objective screen and its garrison require separate real paid assaults',()=>{
 const s=campaignFixture({away:true});E.observe(s,()=>{s.enemies.push({id:'objective-screen',name:'Objective screen',faction:'cedar',x:9,y:1,hp:1,ap:0,troops:{spear:34,bow:33,horse:33}});},{source:'ren',location:campaignArmy(s),report:false});const ap=campaignArmy(s).ap;
 pulse(s);assert.equal(s.enemies.length,0);assert.equal(objective(s).owner,'cedar');assert.equal(campaigner(s).spent,5);assert.equal(campaignArmy(s).ap,ap-2);E.migrate(s);
 pulse(s);assert.equal(objective(s).owner,'you');assert.equal(campaigner(s).spent,10);assert.equal(campaignArmy(s).ap,ap-4);E.migrate(s);
 });

 test('fatal assault consumes its prepaid supplies and remaining field purse once without poisoning the save',()=>{
 const s=campaignFixture({away:true,risk:'bold',guard:30});E.observe(s,()=>{campaignArmy(s).hp=30;E.person(s,'ren').trait='Spirited';},{source:'ren',location:campaignArmy(s),report:false});s.rng=0;pulse(s);
 assert.equal(E.person(s,'ren').role,'Deceased');assert.equal(campaignArmy(s),undefined);assert.equal(campaigner(s).status,'ended');assert.equal(campaigner(s).budget,60);assert.equal(campaigner(s).spent,60);assert.equal(campaigner(s).funds,0);assert.equal(campaigner(s).history.filter(h=>h.action==='end').length,1);assert.equal(campaigner(s).history.find(h=>h.action==='assault').cost,5);const before=clone(s);assert.equal(E.endUnavailableCommand(s,campaigner(s)),false);assert.deepEqual(s,before);E.migrate(s);
 });

 test('fatal field loss never refunds a separately reserved in-flight increase more than once',()=>{
 const s=campaignFixture({away:true,risk:'bold',guard:30});E.observe(s,()=>{campaignArmy(s).hp=30;E.person(s,'ren').trait='Spirited';},{source:'ren',location:campaignArmy(s),report:false});const a=campaigner(s);
 assert.equal(E.applyAppointmentOrder(s,s.appointments.orders[0]),true);assert.equal(E.reviseDefence(s,a.id,{budget:80}),true);const order=s.appointments.orders.at(-1),gold=s.gold;assert.equal(order.reserved,20);s.rng=0;pulse(s);assert.equal(a.status,'ended');assert.equal(a.spent,60);assert.equal(a.funds,0);assert.equal(s.gold,gold);E.migrate(s);
 s.year=order.arrivalYear;assert.equal(E.observe(s,()=>E.applyAppointmentOrder(s,order),{source:'Courier',location:{x:9,y:1}}),true);assert.equal(order.status,'cancelled');assert.equal(s.gold,gold+20);assert.equal(E.applyAppointmentOrder(s,order),false);assert.equal(s.gold,gold+20);E.migrate(s);
 });

 test('an in-flight budget reduction cannot erase intervening assault spending or refund spent money',()=>{
 const s=campaignFixture();until(s,x=>E.distance(campaignArmy(x),x.armies.find(a=>a.leaderId===x.ruler))>2);assert.equal(E.reviseDefence(s,campaigner(s).id,{budget:0}),true);const order=s.appointments.orders.at(-1);assert.equal(order.arrivalYear,2);until(s,x=>objective(x).owner==='you');assert.equal(campaigner(s).spent,5);E.migrate(s);const gold=s.gold;
 s.year=order.arrivalYear;assert.equal(E.observe(s,()=>E.applyAppointmentOrder(s,order),{source:'ren',location:campaignArmy(s)}),true);assert.equal(campaigner(s).budget,5);assert.equal(campaigner(s).funds,0);assert.equal(campaigner(s).spent,5);assert.equal(s.gold,gold+55);E.migrate(s);
 });

 test('a paid account repeats the travelling commander’s dated target memory, not a later hidden capture',()=>{
 const s=campaignFixture();until(s,x=>objective(x).owner==='you');advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});assert.equal(E.removeDefence(s,campaigner(s).id,true,{urgent:true}),true);until(s,x=>E.distance(campaignArmy(x),objective(x))>2);E.observe(s,()=>{objective(s).owner='bandits';objective(s).history.push('SECRET LATER CAPTURE');},{source:'Unobserved party',location:objective(s),report:false});
 assert.equal(E.requestAccount(s,campaigner(s).id,true),true);E.processAccounts(s);assert.equal(knownObjective(s).owner,'you');assert.ok(!knownObjective(s).history.includes('SECRET LATER CAPTURE'));assert.equal(objective(s).owner,'bandits');E.migrate(s);
 });

 test('campaign authority blocks every immediate army and manual expedition entry point atomically',()=>{
 const s=campaignFixture(),army=campaignArmy(s),before=clone(s);
 assert.equal(E.act(s,army.x+1,army.y,army.id),false);assert.deepEqual(E.pathTo(s,9,1,army.id),[]);assert.equal(E.preview(s,9,1,army.id),null);assert.equal(E.scout(s,army.id),false);assert.equal(E.restArmy(s,army.id),false);assert.equal(E.reinforce(s,army.id),false);assert.equal(E.setTroops(s,army.id,'bow'),false);assert.equal(E.setRetreat(s,army.id,0),false);assert.equal(E.startExpedition(s,'campaign-court-ruin',['hana'],army.id),false);assert.equal(E.assignRole(s,'ren','Child'),false);assert.deepEqual(s,before);E.migrate(s);
 });

 test('a supporting household expedition reserves the entire army against campaign dispatch',()=>{
 const s=campaignFixture({issue:false}),army=campaignArmy(s);assert.equal(E.observe(s,()=>E.startExpedition(s,'campaign-court-ruin',['hana'],army.id),{remote:false}),true);const before=clone(s);
 assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),false);assert.equal(E.appointCampaign(s,'ren','cedar-keep',{budget:60}),false);assert.deepEqual(s,before);assert.equal(E.observe(s,()=>E.expeditionChoice(s,'return'),{remote:false}),true);assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);E.migrate(s);
 });

 test('older one-expedition army overlaps stay loadable and cannot spend campaign or manual-push AP until return',()=>{
 let s=campaignFixture({issue:false}),army=campaignArmy(s);assert.equal(E.observe(s,()=>E.startExpedition(s,'campaign-court-ruin',['hana'],army.id),{remote:false}),true);const ex=clone(s.expedition);s.expedition=null;assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);E.observe(s,()=>{s.expedition=ex;},{remote:false});s=E.migrate(s);const before=clone(s),ap=campaignArmy(s).ap;
 assert.equal(E.campaignActionInfo(s,'push').allowed,false);assert.equal(E.expeditionChoice(s,'push'),false);assert.deepEqual(s,before);pulse(s);assert.equal(campaignArmy(s).ap,ap);assert.equal(campaigner(s).spent,0);E.migrate(s);assert.equal(E.observe(s,()=>E.expeditionChoice(s,'return'),{remote:false}),true);pulse(s);assert.ok(campaignArmy(s).ap<ap);E.migrate(s);
 });

 test('newly received court ownership and personal facts form a pure issuer view without reading later world truth',()=>{
 const s=campaignFixture({issue:false}),target=s.cities.find(c=>c.id==='cedar-keep');E.observe(s,()=>{target.owner='you';},{remote:false});E.observe(s,()=>{target.owner='cedar';},{source:'Cedar watch',location:target,remote:true});s.year=s.knowledge.reports.at(-1).arrivalYear;E.deliverReports(s);assert.equal(E.knowledgeView(s).cities.find(c=>c.id===target.id).owner,'cedar');assert.equal(s.characterKnowledge.records.hana.towns[target.id].facts.owner,'you');
 E.observe(s,()=>{target.owner='neutral';target.guard=999;},{source:'Unobserved party',location:target,report:false});const before=clone(s),view=E.issuerKnowledgeView(s);assert.equal(view.towns.find(c=>c.id===target.id).owner,'cedar');for(let n=0;n<4;n++)assert.deepEqual(E.issuerKnowledgeView(s),view);assert.deepEqual(s,before);assert.equal(E.issueCampaign(s,'ren',target.id,{budget:60,urgent:true}),true);E.migrate(s);
 });

 test('missing issuer evidence is not reconstructed from the current distant settlement',()=>{
 const s=campaignFixture({issue:false}),id='cedar-keep';delete s.characterKnowledge.records.hana.towns[id];delete s.knowledge.state.cities[id];const before=clone(s);assert.equal(E.issuerKnowledgeView(s).towns.some(c=>c.id===id),false);assert.equal(E.issueCampaign(s,'ren',id,{budget:60,urgent:true}),false);assert.deepEqual(s,before);
 });

 test('malformed pending campaign values reject atomically, including stale suppressed payloads',()=>{
 const s=campaignFixture({away:true});pulse(s);const report=s.knowledge.reports.find(r=>!r.received);assert.ok(report);const id=campaigner(s).id;
 for(const [field,value] of [['allianceUntil','99'],['allianceUntil',-1],['allianceUntil',null],['allied','true'],['alliance',{}]]){const bad=clone(s);bad.rivals.find(r=>r.id==='cedar')[field]=value;const before=clone(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);}
 for(const patch of [{path:['appointments','items',id,'kind'],present:true,value:'unknown-command'},{path:['appointments','items',id,'priority'],present:true,value:'conquer-everything'},{path:['appointments','items',id,'risk'],present:true,value:'immortal'},{path:['appointments','items',id,'cityId'],present:true,value:null},{path:['appointments','items',id,'funds'],present:true,value:-5},{path:['cities','cedar-keep','guard'],present:true,value:null},{path:['rivals','cedar','allied'],present:true,value:'yes'}]){
  const bad=clone(s);bad.knowledge.reports.find(r=>r.id===report.id).patches=[patch];const before=clone(bad);assert.throws(()=>E.migrate(bad));assert.deepEqual(bad,before);
  const stale=clone(bad);stale.knowledge.stamps.push({path:patch.path,seq:stale.knowledge.sequence});assert.throws(()=>E.migrate(stale));
 }
 });

 test('a secured objective remains revisable and removal refunds unused authority without moving the company',()=>{
 const s=campaignFixture();until(s,x=>objective(x).owner==='you');advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});const a=campaigner(s);assert.equal(E.reviseDefence(s,a.id,{priority:'preserve',budget:40,urgent:true}),true);pulse(s);assert.equal(a.priority,'preserve');assert.equal(a.budget,40);const before=clone(campaignArmy(s)),gold=s.gold,refund=a.funds;
 assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);pulse(s);assert.equal(a.status,'holding');assert.equal(a.funds,0);assert.equal(s.gold,gold-10+refund);assert.equal(campaignArmy(s).x,before.x);assert.equal(campaignArmy(s).y,before.y);E.migrate(s);
 });

 test('a physically present campaigning heir inherits without free AP, duplicated authority or revived pending directions',()=>{
 const s=campaignFixture({issue:false});assert.equal(E.observe(s,()=>E.chooseHeir(s,'ren'),{remote:false}),true);assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60}),true);const ap=campaignArmy(s).ap,gold=s.gold;assert.equal(E.observe(s,()=>E.resolveDeath(s,'hana','battle'),{remote:false}),true);assert.equal(s.ruler,'ren');assert.equal(campaigner(s).status,'ended');assert.equal(campaigner(s).funds,0);assert.equal(s.gold,gold+60);assert.equal(campaignArmy(s).ap,ap);assert.equal(s.appointments.orders[0].status,'cancelled');E.migrate(s);
 });

 test('an absent campaigning heir cannot teleport into office on a ruler’s actual fatal battle',()=>{
 const s=campaignFixture({issue:false,away:true});assert.equal(E.observe(s,()=>E.chooseHeir(s,'ren'),{remote:false}),true);assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);E.observe(s,()=>{s.armies.find(a=>a.leaderId==='hana').hp=1;s.enemies.push({id:'fatal-raiders',name:'Fatal raiders',faction:'bandits',x:2,y:8,hp:100,ap:2,troops:{spear:34,bow:33,horse:33}});},{remote:false});pulse(s);assert.equal(E.person(s,'hana').role,'Deceased');assert.equal(s.campaign.ended,true);assert.equal(s.campaign.defeated,true);assert.notEqual(s.ruler,'ren');E.migrate(s);
 });

 test('an unseen final conquest cannot present victory or stop the ruler before its report is received',()=>{
 const s=campaignFixture({issue:false});E.observe(s,()=>{s.settings.ambition='unify';s.cities.find(c=>c.id==='mossfield').owner='you';s.cities.find(c=>c.id==='rivergate').owner='you';},{remote:false});assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);until(s,x=>objective(x).owner==='you');assert.equal(s.campaign.won,false);assert.equal(s.campaign.ended,false);assert.ok(s.knowledge.achievement);assert.equal(E.objectiveProgress(E.knowledgeView(s)).current,3);E.migrate(s);advance(s);assert.equal(s.campaign.won,true);assert.equal(s.campaign.achievement.eventYear,1);assert.equal(s.campaign.achievement.confirmedYear,2);E.migrate(s);
 });

 test('twenty seeded four-year campaign traces retain 400 reloadable pending, partial and annual states',()=>{
 let snapshots=0,captures=0;const checkpoint=s=>{const loaded=E.migrate(s);assert.deepEqual(loaded.appointments,s.appointments);assert.deepEqual(loaded.characterKnowledge,s.characterKnowledge);assert.ok(Buffer.byteLength(JSON.stringify(loaded))<=2*1024*1024);snapshots++;return loaded;};
 for(let i=0;i<20;i++){
  let s=campaignFixture({seed:614923+i*31,guard:[20,80,120][i%3],budget:[0,5,30,60][i%4],priority:i%2?'preserve':'advance',risk:['cautious','balanced','bold'][i%3]});
  for(let year=0;year<4;year++){
   if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});const a=campaigner(s);
   if(year===1&&a.status==='active'&&!s.appointments.orders.some(o=>o.appointmentId===a.id&&o.status==='pending'))assert.equal(E.reviseDefence(s,a.id,{budget:Math.max(90,a.spent),urgent:true}),true);
   if(year===2&&a.status==='active'&&!s.appointments.orders.some(o=>o.appointmentId===a.id&&o.status==='pending'))assert.equal(E.removeDefence(s,a.id,false,{urgent:true}),true);
   if(year===3&&a.status==='holding'&&!s.appointments.orders.some(o=>o.appointmentId===a.id&&o.status==='pending'))assert.equal(E.removeDefence(s,a.id,true,{urgent:true}),true);
   s=checkpoint(s);for(let n=0;n<3;n++){pulse(s);s=checkpoint(s);}advance(s);s=checkpoint(s);
  }
  if(objective(s).owner==='you')captures++;
 }
 assert.equal(snapshots,400);assert.ok(captures>0);
 });

 test('campaign faction transitions retain a coherent stale projection and reload through later receipts',()=>{
 const s=campaignFixture();E.observe(s,()=>Object.assign(E.person(s,'ren'),{resentment:100,warned:true,warningYear:1,grievances:[{year:1,reason:'Previously warned claimant',resolved:false}]}),{source:'ren',location:campaignArmy(s),report:false});s.rng=10000;advance(s);assert.equal(E.person(s,'ren').role,'Rebel');assert.equal(E.remotePerson(s,'ren'),true);E.migrate(s);pulse(s);assert.equal(campaigner(s).status,'ended');assert.equal(campaigner(s).funds,0);assert.equal(campaigner(s).spent,campaigner(s).budget);E.migrate(s);advance(s);E.migrate(s);
 });

 test('armed roles can cycle through campaigning, defence and exploration while historical orders and spent authority stay reloadable',()=>{
 let s=campaignFixture();pulse(s);assert.equal(E.removeDefence(s,campaigner(s).id,true,{urgent:true}),true);pulse(s);assert.equal(campaigner(s).status,'ended');advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});
 const army=campaignArmy(s),id=s.appointments.items[0].id;
 assert.equal(E.issueDefence(s,'ren','willow-home',{budget:30,urgent:true}),true);pulse(s);s=E.migrate(s);assert.equal(E.removeDefence(s,id,true,{urgent:true}),true);pulse(s);s=E.migrate(s);
 assert.equal(E.issueExploration(s,'ren','willow-home',{objective:{x:2,y:8,radius:2},budget:30,urgent:true}),true);pulse(s);s=E.migrate(s);assert.equal(s.appointments.items[0].spent,5);advance(s);if(s.event)E.observe(s,()=>E.resolveEvent(s,s.event.choices[0].id),{remote:false});assert.equal(E.removeDefence(s,id,true,{urgent:true}),true);pulse(s);s=E.migrate(s);
 const ap=campaignArmy(s).ap;assert.equal(E.issueCampaign(s,'ren','cedar-keep',{budget:60,urgent:true}),true);assert.equal(campaignArmy(s).id,army.id);assert.equal(campaignArmy(s).ap,ap);assert.equal(campaigner(s).spent,5);assert.equal(campaigner(s).funds,55);assert.match(s.last,/lifetime authority 60 gold, 55 newly reserved, 10 courier gold/);s=E.migrate(s);assert.ok(s.appointments.orders.some(o=>o.direction.objective));assert.ok(s.appointments.orders.some(o=>o.direction.priority==='advance'));assert.equal(s.appointments.items.length,1);
 });
