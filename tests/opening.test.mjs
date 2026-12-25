import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import {currentGoal,guideStep} from '../dist/guide.mjs';

const seeds=Array.from({length:60},(_,i)=>(i*2654435761+7)>>>0);
const opening=(seed=5,extra={})=>{const s=E.fresh({guided:true,autoHeir:true,graceYears:3,freshMap:true,seed,...extra});E.startKnowledge(s);return s;};
const passYear=s=>{while(s.event)E.resolveEvent(s,s.event.choices.at(-1).id);return E.endYear(s);};

test('fresh maps vary, never stack places and spread landmarks across the realm',()=>{
  const layouts=new Set();let spread=0;
  for(const seed of seeds){
    const s=opening(seed),places=[...s.cities,...s.pois,...s.enemies].map(p=>`${p.x},${p.y}`);
    assert.equal(new Set(places).size,places.length);
    layouts.add(s.cities.map(c=>`${c.x},${c.y}`).join('|'));
    const xs=s.pois.map(p=>p.x);if(Math.max(...xs)-Math.min(...xs)>=4)spread++;
  }
  assert.ok(layouts.size>40);assert.ok(spread>=57,`${spread} of 60 maps spread their landmarks`);
});
test('the same seed rebuilds the same realm and the classic map is unchanged',()=>{
  assert.deepEqual(opening(9),opening(9));
  assert.deepEqual(E.fresh().cities.map(c=>[c.x,c.y]),[[1,9],[3,3],[5,5],[9,1]]);
  assert.equal(E.fresh().heir,null);
});
test('Mossfield can be captured in the first year of every guided map',()=>{
  for(const seed of seeds){
    const s=opening(seed),goal=s.cities.find(c=>c.id==='mossfield');
    assert.ok(s.explored.includes(`${goal.x},${goal.y}`));
    const beside=E.reachable(s).filter(t=>E.distance(t,goal)===1).map(t=>E.preview(s,t.x,t.y)).filter(Boolean);
    assert.ok(Math.min(...beside.map(p=>p.cost))+2<=s.armies[0].ap,`seed ${seed}`);
  }
});
test('an idle guided household survives its quiet years with every town',()=>{
  for(const seed of seeds.slice(0,20)){
    const s=opening(seed);for(let i=0;i<3;i++)assert.ok(passYear(s));
    assert.equal(s.year,4);assert.equal(s.campaign.ended,false);
    assert.equal(s.cities.find(c=>c.id==='willow-home').owner,'you');
  }
});
test('striking a rival first ends its opening peace',()=>{
  const s=opening(),army=s.armies[0],enemy=s.enemies[0];
  army.x=enemy.x-1;army.y=enemy.y;E.act(s,enemy.x,enemy.y,army.id);
  assert.equal(enemy.provoked,true);assert.ok(!s.enemies[1].provoked);
});
test('an automatic heir inherits, even from another town, and never replaces a ready choice',()=>{
  const s=opening();assert.ok(s.heir);const first=s.heir;
  assert.equal(E.keepHeir(s),false);assert.equal(s.heir,first);
  s.armies[0].x=5;s.armies[0].y=9;assert.equal(E.successionReadiness(s).ready,true);
  E.resolveDeath(s,s.ruler,'battle');
  assert.equal(s.campaign.ended,false);assert.equal(s.ruler,first);
  const strict=E.fresh();E.resolveDeath(strict,strict.ruler,'battle');assert.equal(strict.campaign.ended,true);
});
test('the guide leads from the first village to the ambition',()=>{
  const s=opening();assert.equal(guideStep(s).id,'mossfield');
  s.cities.find(c=>c.id==='mossfield').owner='you';assert.equal(guideStep(s).id,'market');
  assert.ok(E.buildProject(s,'willow-home','market'));assert.equal(guideStep(s).id,'landmark');
  s.pois.find(p=>p.type==='shrine').done=true;assert.equal(guideStep(s).id,'rivergate');
  s.cities.find(c=>c.id==='rivergate').owner='you';assert.equal(guideStep(s),null);
  assert.equal(currentGoal(s).title,E.objectiveProgress(s).title);
  assert.equal(guideStep(E.fresh()),null);
});
test('the guide never names or points at a place the ruler has not discovered',()=>{
  const s=opening();s.cities.find(c=>c.id==='mossfield').owner='you';E.buildProject(s,'willow-home','market');
  s.explored=s.explored.filter(k=>!s.pois.some(p=>`${p.x},${p.y}`===k));
  const step=guideStep(s);assert.equal(step.target,null);assert.ok(!s.pois.some(p=>step.title.includes(p.name)));
});
test('opening aids survive a save and are never added to an older one',()=>{
  const s=opening();passYear(s);const loaded=E.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(loaded.settings.autoHeir,true);assert.equal(loaded.settings.graceYears,3);
  const old=JSON.parse(JSON.stringify(E.fresh()));for(const k of ['autoHeir','guided','graceYears','freshMap'])delete old.settings[k];
  const migrated=E.migrate(old);assert.equal(migrated.settings.autoHeir,false);assert.equal(migrated.settings.graceYears,0);
});
