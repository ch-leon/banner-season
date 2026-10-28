// Independent acceptance tests. Run: node tests/qa-simulation.test.mjs
// Direct Node invocation avoids restricted-environment child-process test isolation.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const current = s => s.armies.find(a => a.id === s.selectedArmy) || s.armies[0];
const ruler = s => s.people.find(p => p.id === s.ruler);
const adult = s => s.people.find(p => p.id === 'ren');
const child = s => s.people.find(p => p.id === 'yui');
const living = p => p.role !== 'Deceased' && p.role !== 'Rebel' && p.role !== 'Exiled';
const key = p => `${p.x},${p.y}`;
const ages = s => Object.fromEntries(s.people.filter(p => p.role !== 'Deceased').map(p => [p.id, p.age]));
const resources = s => ({year:s.year,gold:s.gold,court:s.court,ap:s.armies.map(a=>a.ap)});
function peaceful(settings={}) {
  const s = E.fresh({difficulty:'gentle',fog:false,...settings});
  s.enemies=[];
  for(const r of s.rivals) {r.truceUntil=1000;r.relation=80;}
  return s;
}
function resolveAnnualEvent(s) {
  if(!s.event) return;
  const eventId=s.event.id;
  for(const c of [...s.event.choices]) {
    if(E.resolveEvent(s,c.id)) return;
  }
  assert.fail(`No affordable annual-event option: ${eventId}`);
}
function year(s) {
  resolveAnnualEvent(s);
  if(s.campaign.ended && s.campaign.won) assert.equal(E.continueCampaign(s),true);
  assert.equal(E.endYear(s),true,`Year ${s.year} could not advance: ${s.last}`);
}
function assertFiniteState(s) {
  const visit=(v,path='state')=>{
    if(typeof v==='number')assert.ok(Number.isFinite(v),`${path} is not finite`);
    if(v&&typeof v==='object')for(const[k,n]of Object.entries(v))visit(n,`${path}.${k}`);
  };
  visit(s);
  assert.equal(new Set(s.people.map(p=>p.id)).size,s.people.length,'Person IDs duplicate');
  assert.equal(new Set(s.armies.map(a=>a.id)).size,s.armies.length,'Army IDs duplicate');
  for(const a of [...s.armies,...s.enemies]) {
    assert.ok(a.ap>=0&&a.ap<=Math.max(s.settings.actions,12),`Invalid AP on ${a.id}: ${a.ap}`);
    assert.ok(a.hp>=0&&a.hp<=100,`Invalid HP on ${a.id}: ${a.hp}`);
    assert.ok(a.x>=0&&a.y>=0&&a.x<s.mapSize&&a.y<s.mapSize,`Out-of-map army ${a.id}`);
    assert.ok(!['water','mountain'].includes(E.terrain(s,a.x,a.y)),`Army ${a.id} is on impassable terrain`);
  }
  for(const a of s.armies)assert.ok(s.people.some(p=>p.id===a.leaderId&&living(p)),`Invalid leader for army ${a.id}: ${a.leaderId}`);
  const governors=s.cities.filter(c=>c.governorId).map(c=>c.governorId);
  assert.equal(new Set(governors).size,governors.length,'One governor assigned to multiple towns');
  for(const id of governors)assert.ok(s.people.some(p=>p.id===id&&living(p)),`Invalid governor ${id}`);
  for(const p of s.people) {
    assert.ok(p.resentment>=0&&p.resentment<=100,`${p.id} resentment outside range`);
    assert.ok(p.stress>=0&&p.stress<=100,`${p.id} stress outside range`);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(s)),s,'State is not JSON-safe');
}
function openNeighbour(s,a=current(s)) {
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
    const x=a.x+dx,y=a.y+dy;
    if((dx||dy)&&E.legal(s,x,y,a.id)&&!s.cities.some(c=>c.x===x&&c.y===y)&&!s.enemies.some(e=>e.x===x&&e.y===y))return{x,y};
  }
  assert.fail('No legal neighbouring tile in initial map');
}

test('facade exposes the promised playable systems',()=>{
  for(const name of ['fresh','migrate','terrain','tileCost','legal','actionCost','pathTo','reachable','preview','act','npc','endYear','selectArmy','recruitArmy','reinforce','setTroops','setRetreat','specialize','scout','restArmy','children','chooseHeir','honor','birth','succeed','educate','assignRole','promise','resolveClaim','marry','recover','transferHeirloom','memorial','resolveEvent','visit','startExpedition','expeditionChoice','diplomacy','continueCampaign','objectiveProgress','campaignSummary'])assert.equal(typeof E[name],'function',`Missing ${name}`);
});

test('all three scenario maps have connected settlements and accessible points of interest',()=>{
  const fingerprints=new Set();
  for(const scenario of ['valley','highlands','crossroads']) {
    const s=E.fresh({scenario,fog:false});
    assert.equal(s.version,2);assert.equal(s.map.length,s.mapSize*s.mapSize);
    fingerprints.add(JSON.stringify(s.map));
    const origin=s.cities.find(c=>c.owner==='you'),queue=[origin],seen=new Set([key(origin)]);
    for(let i=0;i<queue.length;i++) {
      const a=queue[i];
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        const b={x:a.x+dx,y:a.y+dy};
        if((dx||dy)&&b.x>=0&&b.y>=0&&b.x<s.mapSize&&b.y<s.mapSize&&!['water','mountain'].includes(E.terrain(s,b.x,b.y))&&!seen.has(key(b))){seen.add(key(b));queue.push(b);}
      }
    }
    for(const c of s.cities)assert.ok(seen.has(key(c)),`${scenario}: ${c.name} unreachable`);
    for(const poi of s.pois)assert.ok(queue.some(p=>E.distance(p,poi)<=1),`${scenario}: ${poi.name} inaccessible`);
    assertFiniteState(s);
  }
  assert.equal(fingerprints.size,3,'Scenarios should actually change maps');
});

test('map movement spends AP but never lifespan; previews are side-effect free',()=>{
  const s=peaceful(),a=current(s),p=openNeighbour(s),before=clone(s),years=ages(s);
  const preview=E.preview(s,p.x,p.y,a.id);
  assert.ok(preview&&preview.kind==='move');assert.deepEqual(s,before,'Preview changed state');
  const cost=E.actionCost(s,p.x,p.y,a.id),ap=a.ap;
  assert.equal(E.act(s,p.x,p.y,a.id),true);assert.equal(a.ap,ap-cost);
  assert.deepEqual(ages(s),years);assert.equal(s.year,before.year);
  const spent=resources(s);assert.equal(E.act(s,-1,-1,a.id),false);assert.deepEqual(resources(s),spent);
  a.ap=0;const blocked=resources(s);assert.equal(E.act(s,a.x+1,a.y,a.id),false);assert.deepEqual(resources(s),blocked);
});

test('reachable path costs agree with step costs and never cross blocked cells',()=>{
  const s=peaceful(),a=current(s);
  for(const destination of E.reachable(s,a.id)) {
    const path=E.pathTo(s,destination.x,destination.y,a.id);let previous=a,total=0;
    for(const step of path){assert.equal(E.distance(previous,step),1);assert.ok(!['water','mountain'].includes(E.terrain(s,step.x,step.y)));assert.ok(step.cost>0);total+=step.cost;previous=step;}
    if(path.length){assert.equal(key(previous),key(destination));assert.ok(total<=a.ap,`Reachable route costs ${total} > ${a.ap}`);}
  }
});

test('NPC movement is bounded by AP and does not age anyone',()=>{
  const s=E.fresh({fog:false}),before=ages(s),initial=new Map(s.enemies.map(e=>[e.id,e.ap]));
  for(let i=0;i<20;i++){E.npc(s);for(const e of s.enemies){assert.ok(e.ap>=0);assert.ok(e.ap<=initial.get(e.id));initial.set(e.id,e.ap);}}
  assert.deepEqual(ages(s),before);assert.equal(s.year,1);
  const positions=s.enemies.map(e=>[e.id,e.x,e.y,e.hp]);E.npc(s);assert.deepEqual(s.enemies.map(e=>[e.id,e.x,e.y,e.hp]),positions,'Exhausted NPCs still act');
});

test('combat previews match actual damage in an isolated full-strength exchange',()=>{
  const s=peaceful(),a=current(s),p=openNeighbour(s);a.hp=100;a.retreatAt=0;
  const enemy={id:'qa-defender',faction:'raiders',name:'QA defenders',...p,hp:100,ap:8,troops:{spear:34,bow:33,horse:33},veteran:0,retreatAt:0};s.enemies=[enemy];
  const preview=E.preview(s,p.x,p.y,a.id);assert.equal(preview?.kind,'attack');
  assert.ok(preview.dealt>0);assert.ok(preview.received>=0);
  assert.equal(E.act(s,p.x,p.y,a.id),true);
  assert.equal(100-enemy.hp,preview.dealt,'Damage dealt differs from preview');
  assert.equal(100-a.hp,preview.received,'Damage received differs from preview');
});

test('recruitment rejects children, does not duplicate a commander, and keeps leaders valid',()=>{
  const s=peaceful(),city=s.cities.find(c=>c.owner==='you');s.gold=500;s.court=10;
  const before=resources(s);assert.equal(E.recruitArmy(s,child(s).id,city.id),false);assert.deepEqual(resources(s),before);
  assert.equal(E.recruitArmy(s,adult(s).id,city.id),true);const count=s.armies.length;
  assert.equal(E.recruitArmy(s,adult(s).id,city.id),false);assert.equal(s.armies.length,count);
  assertFiniteState(s);
});

test('a year ages each living hero once and regenerates finite movement budgets',()=>{
  const s=peaceful(),before=ages(s);year(s);
  assert.equal(s.year,2);for(const[id,age]of Object.entries(before))assert.equal(s.people.find(p=>p.id===id).age,age+1,`${id} aged incorrectly`);
  for(const a of s.armies)assert.ok(a.ap>0&&a.ap<=s.settings.actions);
  assertFiniteState(s);
});

test('heir eligibility and rejected family actions preserve resources',()=>{
  const s=peaceful();const before=resources(s);
  assert.equal(E.chooseHeir(s,child(s).id),false);assert.equal(E.chooseHeir(s,'nonexistent'),false);assert.deepEqual(resources(s),before);
  assert.equal(E.chooseHeir(s,'aki'),true);assert.equal(s.heir,'aki');const post=resources(s);
  assert.equal(E.succeed(s),false,'A sixteen-year-old inherited before adulthood');assert.deepEqual(resources(s),post);
  s.court=0;const empty=resources(s);assert.equal(E.honor(s,'ren'),false);assert.deepEqual(resources(s),empty);
});

test('succession retains kinship, creates a new generation, and permits descendants',()=>{
  const s=peaceful();s.gold=200;
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
  assert.equal(s.ruler,'ren');assert.equal(s.generation,2);assert.equal(s.people.find(p=>p.id==='hana').role,'Mentor');
  assert.equal(s.people.find(p=>p.id==='ren').parent,'hana');
  s.court=10;
  // The compact marriage system may be required before birth. Try it first.
  E.marry(s,'ren','cedar');s.court=10;
  assert.equal(E.birth(s),true,`New ruler could not have a child: ${s.last}`);
  const offspring=E.children(s);assert.ok(offspring.length>=1);assert.ok(offspring.every(p=>p.parent==='ren'));
  const count=s.people.length;assert.equal(E.birth(s),false);assert.equal(s.people.length,count,'Repeated birth bypassed cooldown');
  assertFiniteState(s);
});

test('rebellion gives a warning and recognition can avert the immediate uprising',()=>{
  const base=peaceful();base.gold=300;base.court=10;E.chooseHeir(base,'aki');
  const ren=adult(base);ren.resentment=85;ren.warned=false;
  year(base);assert.notEqual(ren.role,'Rebel','Rebellion occurred without a warning year');assert.equal(ren.warned,true);
  const diverted=clone(base);diverted.court=10;assert.equal(E.honor(diverted,'ren'),true);year(diverted);
  assert.notEqual(adult(diverted).role,'Rebel','Recognition did not avert immediate uprising');
  base.court=10;ren.resentment=100;year(base);
  assert.equal(ren.role,'Rebel');assert.ok(base.enemies.some(e=>e.faction==='rebel-ren'));
  base.court=10;base.gold=500;assert.equal(E.resolveClaim(base,'ren','pardon'),true);
  assert.notEqual(ren.role,'Rebel');assert.ok(!base.enemies.some(e=>e.faction==='rebel-ren'),'Pardoned rebel army remains hostile');
  assertFiniteState(base);
});

test('governor assignments never leave duplicate or stale city ownership links',()=>{
  const s=peaceful();s.court=20;s.gold=200;const cities=s.cities.slice(0,2);cities.forEach(c=>c.owner='you');
  assert.equal(E.assignRole(s,'ren','Governor',cities[0].id),true);
  assert.equal(E.assignRole(s,'ren','Governor',cities[1].id),true);
  assert.equal(s.cities.filter(c=>c.governorId==='ren').length,1);
  adult(s).age=35; // Mentorship requires experience, rather than mere adulthood.
  assert.equal(E.assignRole(s,'ren','Mentor'),true);
  assert.equal(s.cities.filter(c=>c.governorId==='ren').length,0,'Former governor still governs a town');
  assertFiniteState(s);
});

test('a ruin expedition can return safely; abandoned actions do not mint rewards',()=>{
  const s=peaceful();const poi=s.pois.find(p=>p.type==='ruin');assert.ok(poi,'No ruin provided');
  const a=current(s);a.x=poi.x;a.y=poi.y;a.ap=8;s.gold=100;
  assert.equal(E.startExpedition(s,poi.id,[s.ruler],a.id),true,`Expedition refused: ${s.last}`);
  assert.ok(s.expedition);assert.equal(E.expeditionChoice(s,'push'),true);
  assert.equal(E.expeditionChoice(s,'return'),true);assert.equal(s.expedition,null);
  const gold=s.gold;assert.equal(E.expeditionChoice(s,'return'),false);assert.equal(s.gold,gold,'Repeated return minted loot');
  assertFiniteState(s);
});

test('invalid explicit army IDs cannot act through the selected army',()=>{
  const s=peaceful(),a=current(s),poi=s.pois.find(p=>p.type==='ruin');a.x=poi.x;a.y=poi.y;
  const before=resources(s);
  assert.equal(E.startExpedition(s,poi.id,[s.ruler],'missing-army'),false);
  assert.equal(s.expedition,null);assert.deepEqual(resources(s),before);
  const shrine=s.pois.find(p=>p.type==='shrine');a.x=shrine.x;a.y=shrine.y;
  assert.equal(E.visit(s,shrine.id,'missing-army'),false);assert.deepEqual(resources(s),before);
  assert.equal(shrine.done,false);
});

test('diplomatic truces actually stop that faction attacking during NPC actions',()=>{
  const s=E.fresh({fog:false});s.gold=500;s.court=10;const rival=s.rivals[0];rival.relation=60;
  assert.equal(E.diplomacy(s,rival.id,'truce'),true);assert.ok(rival.truceUntil>=s.year);
  const a=current(s),p=openNeighbour({...s,enemies:[]},a);s.enemies=s.enemies.filter(e=>e.faction===rival.id);
  assert.ok(s.enemies.length);s.enemies[0].x=p.x;s.enemies[0].y=p.y;
  const hp=a.hp;for(let i=0;i<4;i++)E.npc(s);assert.equal(a.hp,hp,'Truced rival attacked');
});

test('campaign completion offers continuation and preserves the household',()=>{
  const s=peaceful({ambition:'unify'});for(const c of s.cities)c.owner='you';year(s);
  assert.equal(s.campaign.won,true);assert.equal(s.campaign.ended,true);
  const household=clone(s.people),before=s.year;assert.equal(E.continueCampaign(s),true);
  assert.equal(s.campaign.ended,false);assert.deepEqual(s.people,household);year(s);assert.equal(s.year,before+1);
  assert.ok(E.campaignSummary(s).length>40);assert.ok(E.objectiveProgress(s).title);
});

test('save validation rejects malformed worlds without mutating the original save',()=>{
  const original=E.fresh(),snapshot=clone(original);E.migrate(original);assert.deepEqual(original,snapshot);
  const cases=[
    s=>{delete s.rivals},
    s=>{delete s.pois},
    s=>{s.gold='Infinity'},
    s=>{s.map[1]={...s.map[0]}},
    s=>{s.armies[0].leaderId='missing-person'},
    s=>{s.people.push(clone(s.people[0]))}
  ];
  for(const corrupt of cases){const s=clone(original);corrupt(s);assert.throws(()=>E.migrate(s),'Malformed save was accepted');}
});

test('the previous prototype save preserves family, year, heir and treasury',()=>{
  const old={version:1,year:12,generation:2,gold:143,ruler:'ren',heir:'yui',nextId:8,lastBirth:10,
    people:[{id:'hana',name:'Hana',age:53,trait:'Steadfast',skill:5,parent:null,resentment:0,role:'Mentor'},
      {id:'ren',name:'Ren',age:30,trait:'Ambitious',skill:6,parent:'hana',resentment:0,role:'Ruler'},
      {id:'yui',name:'Yui',age:21,trait:'Spirited',skill:4,parent:'hana',resentment:20,role:'Child'}],
    army:{x:1,y:7,hp:74,ap:5},log:[{year:11,text:'Ren inherited the banner.'}]};
  const s=E.migrate(old);assert.equal(s.version,2);assert.equal(s.year,12);assert.equal(s.generation,2);assert.equal(s.gold,143);assert.equal(s.ruler,'ren');assert.equal(s.heir,'yui');assert.equal(ruler(s).age,30);assert.equal(current(s).hp,74);assertFiniteState(s);
});

test('kept and broken promises lead to meaningfully different family outcomes',()=>{
  const kept=peaceful();kept.court=10;adult(kept).resentment=45;
  assert.equal(E.promise(kept,'ren','estate'),true);
  const broken=clone(kept);
  assert.equal(E.assignRole(kept,'ren','Governor',kept.cities.find(c=>c.owner==='you').id),true);
  assert.equal(adult(kept).promise.fulfilled,true);
  for(let i=0;i<4;i++)year(broken);
  assert.equal(adult(broken).promise.broken,true);
  assert.ok(adult(broken).resentment>adult(kept).resentment);
  assert.ok(adult(broken).grievances.some(g=>String(g.reason).includes('promised')));
});

test('negotiating with a serving commander cannot duplicate military and civic roles',()=>{
  const s=peaceful();s.court=10;s.gold=300;const home=s.cities.find(c=>c.owner==='you');
  assert.equal(E.recruitArmy(s,'ren',home.id),true);adult(s).resentment=80;
  const before=resources(s);assert.equal(E.resolveClaim(s,'ren','grant'),false);assert.deepEqual(resources(s),before);
  assert.equal(E.resolveClaim(s,'ren','pardon'),true);assert.equal(adult(s).role,'Commander');
  assert.ok(s.armies.some(a=>a.leaderId==='ren'));assert.equal(home.governorId,null);
});

test('an heir with an army inherits without duplicating their command',()=>{
  const s=peaceful();s.court=10;s.gold=300;
  assert.equal(E.recruitArmy(s,'ren',s.cities.find(c=>c.owner==='you').id),true);
  assert.equal(E.chooseHeir(s,'ren'),true);assert.equal(E.succeed(s),true);
  assert.equal(s.armies.filter(a=>a.leaderId==='ren').length,1);
  assert.equal(s.armies.filter(a=>a.leaderId==='hana').length,0);
  assert.ok(s.armies.some(a=>a.id===s.selectedArmy));assertFiniteState(s);
});

test('defeated armies regroup at friendly towns without creating duplicate occupants',()=>{
  const s=peaceful();s.court=10;s.gold=300;
  E.recruitArmy(s,'ren',s.cities.find(c=>c.owner==='you').id);
  for(const a of s.armies)a.hp=0;
  year(s);
  assert.ok(s.armies.every(a=>a.hp>0));
  assert.equal(new Set(s.armies.map(key)).size,s.armies.length,'Regrouped armies overlap');assertFiniteState(s);
});

test('rival rulers age and their heirs take over with a new policy',()=>{
  const s=peaceful(),r=s.rivals[0];r.ruler.age=s.settings.lifespan-1;
  const expected=r.heir.name,beforeAge=r.heir.age;
  year(s);assert.equal(r.ruler.name,expected);assert.equal(r.ruler.age,beforeAge+1);assert.ok(r.heir.name);assert.ok(r.goal);
  assert.ok(s.log.some(e=>e.type==='diplomacy'&&e.text.includes('inherits')));
});

test('rival personality changes actual military policy on the map',()=>{
  const positions={};
  for(const trait of ['Ambitious','Thoughtful','Steadfast']) {
    const s=E.fresh({difficulty:'standard',fog:false});
    const rival=s.rivals.find(r=>r.id==='cedar');rival.ruler.trait=trait;rival.truceUntil=0;
    s.enemies=s.enemies.filter(e=>e.faction==='cedar');const e=s.enemies[0];e.x=9;e.y=2;
    E.npc(s);positions[trait]={x:e.x,y:e.y};
  }
  assert.deepEqual(positions.Thoughtful,{x:9,y:2},'Diplomatic house should hold its homeland without a threat');
  assert.deepEqual(positions.Steadfast,{x:9,y:2},'Defensive house should hold its homeland without a threat');
  assert.notDeepEqual(positions.Ambitious,{x:9,y:2},'Ambitious house should begin expansion');
});

test('seeded military play across all scenarios preserves world invariants through defeats',()=>{
  for(const scenario of ['valley','highlands','crossroads'])for(let seed=1;seed<=4;seed++) {
    const s=E.fresh({scenario,difficulty:'standard',fog:false,seed});
    let pick=seed;
    for(let turn=0;turn<12&&!s.campaign.ended;turn++) {
      resolveAnnualEvent(s);
      if(!s.heir&&s.court)E.chooseHeir(s,'ren');
      for(let action=0;action<8&&!s.campaign.ended;action++) {
        const a=current(s);if(!a||a.hp<=0||a.ap<=0)break;
        const choices=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(E.legal(s,a.x+dx,a.y+dy,a.id))choices.push({x:a.x+dx,y:a.y+dy});
        if(!choices.length)break;pick=(pick*1664525+1013904223)>>>0;const p=choices[pick%choices.length];
        E.act(s,p.x,p.y,a.id);E.npc(s);assertFiniteState(s);
      }
      if(!s.campaign.ended)year(s);
      assertFiniteState(s);
    }
  }
});

test('heirlooms transfer their bonus instead of multiplying it, including recovered relics',()=>{
  const s=peaceful();s.court=20;
  const initialTotal=s.people.reduce((n,p)=>n+p.attrs.leadership,0);
  assert.equal(E.transferHeirloom(s,s.heirlooms[0].id,'ren'),true);
  assert.equal(E.transferHeirloom(s,s.heirlooms[0].id,'hana'),true);
  assert.equal(s.people.reduce((n,p)=>n+p.attrs.leadership,0),initialTotal);
  const poi=s.pois.find(p=>p.type==='ruin'),a=current(s);a.x=poi.x;a.y=poi.y;a.ap=8;
  assert.equal(E.startExpedition(s,poi.id,['hana'],a.id),true);
  assert.equal(E.expeditionChoice(s,'push'),true);assert.equal(E.expeditionChoice(s,'push'),true);
  assert.equal(E.expeditionChoice(s,'return'),true);
  const relic=s.heirlooms.at(-1),afterFind=s.people.reduce((n,p)=>n+p.attrs.leadership,0);
  assert.notEqual(relic.id,'willow-standard');s.court=10;
  assert.equal(E.transferHeirloom(s,relic.id,'ren'),true);
  assert.equal(s.people.reduce((n,p)=>n+p.attrs.leadership,0),afterFind,'Recovered heirloom duplicated its leadership bonus');
});

test('a missing adult heir ends the dynasty honestly at its lifespan',()=>{
  const s=peaceful();ruler(s).age=s.settings.lifespan-1;s.heir=null;
  year(s);assert.equal(s.campaign.ended,true);assert.equal(s.campaign.won,false);
  assert.equal(ruler(s).role,'Deceased');assert.equal(E.birth(s),false);assert.equal(E.continueCampaign(s),false);
});

test('an eighty-year dynasty remains playable and serializable across three generations',()=>{
  const s=peaceful({ambition:'legacy'});s.gold=1000;
  let generations=1;
  for(let i=0;i<80&&!s.campaign.ended;i++) {
    resolveAnnualEvent(s);s.enemies=[];s.gold=Math.max(s.gold,300);
    const r=ruler(s);const kids=E.children(s).filter(living).sort((a,b)=>b.age-a.age);
    if(!s.heir&&kids.some(p=>p.age>=16))E.chooseHeir(s,kids.find(p=>p.age>=16).id);
    if(kids.length<2&&r.age<=55){E.marry(s,r.id,'cedar');E.birth(s);}
    for(const p of s.people)if(p.role!=='Rebel'&&p.role!=='Deceased'&&p.resentment>=65)E.honor(s,p.id);
    const heir=s.people.find(p=>p.id===s.heir);
    if(r.age>=50&&heir?.age>=25)E.succeed(s);
    year(s);generations=Math.max(generations,s.generation);
    assertFiniteState(s);
    assert.ok(s.people.some(p=>p.id===s.ruler&&p.role==='Ruler'),'No living ruler');
    // Reloading the JSON save must preserve a complete and actionable state.
    if(i%7===0){const restored=E.migrate(clone(s));assert.equal(restored.version,2);assert.equal(restored.year,s.year);assertFiniteState(restored);}
    if(s.campaign.won)E.continueCampaign(s);
  }
  assert.ok(generations>=3,`Reached only ${generations} generations`);
  assert.ok(s.year>=70,`Dynasty stopped prematurely in year ${s.year}: ${s.campaign.reason}`);
});
