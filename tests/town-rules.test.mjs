// Town plots: placement, neighbours, levels, income and save compatibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../dist/engine.mjs';
import * as T from '../dist/town-rules.mjs';

const clone=v=>JSON.parse(JSON.stringify(v));
const HOME='willow-home';
function fresh(){const s=E.fresh({fog:false,difficulty:'gentle'});s.enemies=[];for(const r of s.rivals)r.truceUntil=1000;s.gold=1000;return s;}
function next(s){if(s.event)assert.ok(s.event.choices.some(c=>E.resolveEvent(s,c.id)));assert.equal(E.endYear(s),true,s.last);}
const total=plots=>T.plotEffects(HOME,plots);

test('every town has a stable plot with a pond, woods and room for each level',()=>{
  for(const id of [HOME,'mossfield','rivergate','cedar-keep','a-new-town','x']){
    const nature=T.townNature(id);
    assert.equal(Object.values(nature).filter(n=>n==='pond').length,1,id);assert.equal(Object.values(nature).filter(n=>n==='trees').length,3,id);
    assert.equal(nature['2,2'],undefined);assert.deepEqual(T.townNature(id),nature);
    let open=0;for(const {level,needs} of T.LEVELS){assert.ok(open>=needs,`${id} cannot reach level ${level}`);open=T.buildableTiles(id,level).length;}
    assert.equal(open,20);
  }
});

test('neighbours raise income across shared edges only',()=>{
  const free=T.buildableTiles(HOME),pair=free.flatMap(a=>T.neighbourTiles(a).filter(b=>free.includes(b)).map(b=>[a,b]))[0];
  const [a,b]=pair,far=free.find(t=>t!==a&&!T.neighbourTiles(a).includes(t));
  assert.equal(total([{tile:a,kind:'market'},{tile:b,kind:'house'}]).gold,4+1+2);
  assert.equal(total([{tile:a,kind:'market'},{tile:far,kind:'house'}]).gold,4+1);
  assert.equal(total([{tile:a,kind:'house'},{tile:b,kind:'garden'}]).gold,1+1);
  assert.equal(total([{tile:a,kind:'granary'},{tile:b,kind:'field'}]).gold-total([{tile:b,kind:'field'}]).gold,2+1);
  assert.equal(total([{tile:a,kind:'infirmary'},{tile:b,kind:'garden'}]).healing,8);
  assert.equal(total([{tile:a,kind:'infirmary'},{tile:far,kind:'infirmary'}]).healing,6);
  const pond=Object.entries(T.townNature(HOME)).find(([,n])=>n==='pond')[0],shore=T.neighbourTiles(pond).find(t=>free.includes(t));
  assert.equal(total([{tile:shore,kind:'field'}]).gold,3);
});

test('the forecast on a tile is exactly what the town is then paid',()=>{
  const s=fresh();
  for(const kind of ['market','house','garden','house','field','granary','workshop','house']){
    const view=E.townView(s,HOME);
    for(const tile of view.open.filter(t=>!view.buildings.some(b=>b.tile===t))){
      const trial=clone(s),info=E.placementInfo(trial,HOME,kind,tile),before=E.townView(trial,HOME).effects.gold;
      assert.equal(E.placeBuilding(trial,HOME,kind,tile),true,info.reason);
      assert.equal(E.townView(trial,HOME).effects.gold-before,info.gain.gold);assert.equal(s.gold-trial.gold,info.cost);
    }
    E.buildProject(s,HOME,kind);
  }
  const bare=clone(s);bare.realm.towns[HOME]={built:[],plots:[],project:null};
  const expected=E.townView(s,HOME).effects.gold;next(s);next(bare);assert.equal(s.gold-bare.gold,expected);
});

test('building is immediate, costs gold only and never spends time or court decisions',()=>{
  const s=fresh();s.court=0;const before=clone(s),tile=E.townView(s,HOME).open[0];
  assert.equal(E.placeBuilding(s,HOME,'market',tile),true);
  assert.equal(before.gold-s.gold,30);assert.equal(s.court,0);assert.equal(s.year,before.year);assert.deepEqual(s.armies,before.armies);assert.deepEqual(s.people,before.people);
  assert.deepEqual(s.realm.towns[HOME],{built:['market'],plots:[{tile,kind:'market',year:1}],project:null});
  assert.equal(E.projectInfo(s,HOME,'market').cost,35,'A second market costs more');
});

test('refused orders explain themselves and change nothing',()=>{
  const s=fresh(),view=E.townView(s,HOME),tile=view.open[0],water=Object.keys(view.nature)[0];
  const locked=T.buildableTiles(HOME).find(t=>T.tileLevel(t)===3);
  E.placeBuilding(s,HOME,'house',tile);
  const poor=clone(s);poor.gold=0;
  for(const [state,city,kind,at] of [[s,HOME,'house',tile],[s,HOME,'house','2,2'],[s,HOME,'house',water],[s,HOME,'house',locked],[s,HOME,'house','9,9'],[s,HOME,'castle',view.open[1]],[s,'mossfield','house',T.buildableTiles('mossfield')[0]],[s,'nowhere','house','1,1'],[poor,HOME,'house',view.open[1]]]){
    const before=clone(state);assert.ok(E.placementInfo(state,city,kind,at).reason);assert.equal(E.placeBuilding(state,city,kind,at),false);assert.deepEqual(state,before);
  }
  const before=clone(s);assert.equal(E.removeBuilding(s,HOME,view.open[1]),false);assert.deepEqual(s,before);
});

test('towns grow through four levels and open land as they do',()=>{
  const s=fresh(),seen=[E.townLevel(s,HOME)];let land=E.townView(s,HOME).open.length;
  for(let i=1;i<=12;i++){
    assert.equal(E.buildProject(s,HOME,'house'),true,`building ${i}`);
    const level=E.townLevel(s,HOME);if(level!==seen.at(-1)){seen.push(level);assert.ok([3,7,12].includes(i));assert.ok(E.townView(s,HOME).open.length>=land);land=E.townView(s,HOME).open.length;}
  }
  assert.deepEqual(seen,[1,2,3,4]);
});

test('removing a building refunds half its base price and its neighbours lose the bonus',()=>{
  const s=fresh();E.buildProject(s,HOME,'market');E.buildProject(s,HOME,'house');
  assert.equal(E.townView(s,HOME).effects.gold,7);const market=E.townView(s,HOME).buildings.find(b=>b.kind==='market'),gold=s.gold;
  assert.equal(E.removeBuilding(s,HOME,market.tile),true);assert.equal(s.gold,gold+15);assert.equal(E.townView(s,HOME).effects.gold,1);assert.deepEqual(s.realm.towns[HOME].built,['house']);
  assert.deepEqual(E.migrate(clone(s)).realm.towns[HOME],s.realm.towns[HOME]);
});

test('older saves keep every building on a sensible tile, and reloading never moves one',()=>{
  const s=fresh();s.realm.towns[HOME]={built:['market','granary'],project:{id:'watchpost',remaining:1,started:1}};
  const loaded=E.migrate(clone(s)),town=loaded.realm.towns[HOME];
  assert.deepEqual(town.built,['market','granary']);assert.equal(town.plots.length,2);assert.equal(town.project.id,'watchpost');
  assert.deepEqual(E.migrate(clone(loaded)).realm.towns[HOME],town);
  loaded.year=2;E.applyRealmYear(loaded);assert.deepEqual(loaded.realm.towns[HOME].built,['market','granary','watchpost']);assert.equal(loaded.realm.towns[HOME].project,null);
});

test('saves with impossible plots are rejected',()=>{
  const s=fresh(),[a]=T.buildableTiles(HOME);
  for(const plots of [null,{},[{tile:'2,2',kind:'house',year:1}],[{tile:a,kind:'castle',year:1}],[{tile:a,kind:'house',year:99}],[{tile:a,kind:'house',year:1},{tile:a,kind:'field',year:1}],[null]]){
    const bad=clone(s);bad.realm.towns[HOME].plots=plots;assert.throws(()=>E.migrate(bad));
  }
});

test('a town far from the ruler shows its new buildings at once and survives a reload',()=>{
  const s=E.fresh({guided:true,seed:5});E.startKnowledge(s);
  E.observe(s,()=>{s.cities.find(c=>c.id==='mossfield').owner='you';s.gold=300;return true;},{remote:false});
  for(const kind of ['house','field','market','house'])assert.equal(E.observe(s,()=>E.buildProject(s,'mossfield',kind),{remote:false}),true);
  const seen=E.townView(E.knowledgeView(s),'mossfield').buildings;assert.equal(seen.length,4);
  E.observe(s,()=>E.removeBuilding(s,'mossfield',seen[0].tile),{remote:false});next(s);
  const loaded=E.migrate(clone(s));assert.equal(E.townView(E.knowledgeView(loaded),'mossfield').buildings.length,3);
});
