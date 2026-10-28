import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as E from '../dist/engine.mjs';
import {renderMap, projectMapPoint} from '../dist/map-view.mjs';

const clone=s=>JSON.parse(JSON.stringify(s));
const hashMap=s=>createHash('sha256').update(JSON.stringify(s.map)).digest('hex');
const directions=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))).filter(p=>p.x||p.y);
const key=p=>`${p.x},${p.y}`;
const blocked=(s,p)=>['mountain','water'].includes(E.terrain(s,p.x,p.y));
function connected(s){
  const start=s.armies[0],queue=[start],seen=new Set([key(start)]);
  for(let i=0;i<queue.length;i++)for(const d of directions){
    const p={x:queue[i].x+d.x,y:queue[i].y+d.y};
    if(p.x<0||p.y<0||p.x>=s.mapSize||p.y>=s.mapSize||blocked(s,p)||seen.has(key(p)))continue;
    seen.add(key(p));queue.push(p);
  }
  return seen;
}

for(const scenario of ['valley','highlands','crossroads'])test(`17×17 ${scenario} connects settlements, landmarks and all walkable terrain`,()=>{
  const s=E.fresh({mapSize:17,scenario}),seen=connected(s);
  assert.equal(s.map.length,289);assert.equal(s.settings.mapSize,17);
  assert.equal(new Set(s.map.map(key)).size,289);
  for(const p of [...s.cities,...s.pois,...s.map.filter(t=>!blocked(s,t))])assert.ok(seen.has(key(p)),`Unreachable ${p.name||key(p)}`);
  assert.ok(s.cities.some(c=>c.x>10||c.y>10),'Settlements occupy the expanded country');
  const home=s.cities.find(c=>c.owner==='you');assert.ok(s.pois.some(p=>E.distance(home,p)>=12),'Landmarks extend beyond the old distances');
  assert.equal(s.armies[0].ap,8,'A larger country does not silently change yearly action points');
});

test('default 11×11 terrain and roads retain the three original seeded layouts',()=>{
  const expected={valley:'1f23c3b63b80fac9aae2c455405abccac953a702991d46523c7665dbaf4e98c7',highlands:'ab32aef1f1d9cf4d37ccc337b38868cc86698b586782d00e0e18decafe21f7d1',crossroads:'2673e0f11b722fad52f20541b00872d66acc4b1d7a6c08f4ab7a69dc8ff14fda'};
  for(const [scenario,hash]of Object.entries(expected)){const s=E.fresh({scenario});assert.equal(s.mapSize,11);assert.equal(hashMap(s),hash);}
});

test('movement and reachable routes cross the old map boundary without advancing time',()=>{
  // Controlled edge fixture isolates coordinate bounds from terrain and combat.
  const s=E.fresh({mapSize:17,fog:false}),a=s.armies[0];s.enemies=[];
  for(const t of s.map){t.terrain='plain';t.road=false;}
  a.x=10;a.y=16;a.ap=8;const ages=s.people.map(p=>p.age),year=s.year;
  assert.ok(E.reachable(s).some(p=>p.x===16&&p.y===16));
  const path=E.pathTo(s,16,16);assert.equal(path.length,6);
  for(const p of path)assert.equal(E.act(s,p.x,p.y),true);
  assert.deepEqual({x:a.x,y:a.y},{x:16,y:16});assert.equal(a.ap,2);
  assert.equal(s.year,year);assert.deepEqual(s.people.map(p=>p.age),ages);
  const before=clone(s);assert.equal(E.act(s,17,16),false);assert.deepEqual(s,before);
  assert.equal(E.legal(s,16,17),false);assert.deepEqual(E.pathTo(s,17,16),[]);
});

test('NPC actions and yearly turns stay within a large map and remain reloadable',()=>{
  const s=E.fresh({mapSize:17,difficulty:'gentle',fog:false});
  for(let year=0;year<6;year++){
    for(let action=0;action<5;action++)E.npc(s);
    for(const a of [...s.armies,...s.enemies]){assert.ok(a.x>=0&&a.y>=0&&a.x<17&&a.y<17);assert.ok(!blocked(s,a));assert.ok(a.ap>=0&&a.ap<=s.settings.actions);}
    assert.doesNotThrow(()=>E.migrate(clone(s)));
    if(s.event)assert.ok(s.event.choices.some(c=>E.resolveEvent(s,c.id)));
    assert.equal(E.endYear(s),true);
  }
});

test('large campaign save reload preserves map, exploration and entity positions',()=>{
  const s=E.fresh({mapSize:17});E.scout(s);
  const restored=E.migrate(clone(s));
  for(const field of ['map','explored','armies','enemies','cities','pois','year','gold'])assert.deepEqual(restored[field],s[field]);
  assert.equal(restored.mapSize,17);assert.equal(restored.settings.mapSize,17);
});

test('older 11×11 saves without a size setting stay on their existing map',()=>{
  const s=E.fresh();delete s.settings.mapSize;const before=clone(s);
  const restored=E.migrate(s);
  assert.equal(restored.mapSize,11);assert.equal(restored.settings.mapSize,11);
  for(const field of ['map','explored','armies','enemies','cities','pois','year','gold'])assert.deepEqual(restored[field],before[field]);
  assert.deepEqual(s,before,'Migration does not mutate the supplied save');
});

test('save validation rejects unsupported sizes, missing tiles and out-of-bounds coordinates',()=>{
  const valid=E.fresh({mapSize:17});
  const corruptions=[s=>{s.mapSize=18;s.settings.mapSize=18;},s=>{s.settings.mapSize=11;},s=>{s.map.pop();},s=>{s.map[0].x=17;},s=>{s.armies[0].x=17;},s=>{s.cities[0].y=17;},s=>{s.pois[0].x=17;}];
  for(const corrupt of corruptions){const s=clone(valid);corrupt(s);assert.throws(()=>E.migrate(s));}
  assert.equal(E.fresh({mapSize:999}).mapSize,11,'Unsupported new-game size falls back to the standard map');
});

test('SVG fallback fits the entire larger map while preserving tile selection coordinates',()=>{
  const s=E.fresh({mapSize:17}),before=clone(s),svg=renderMap(s);
  assert.equal((svg.match(/class="map-tile /g)||[]).length,289);
  assert.match(svg,/class="map-board-fit"/);assert.match(svg,/data-x="16" data-y="16"/);
  for(const x of [0,16])for(const y of [0,16]){const p=projectMapPoint(s,x,y);assert.ok(p.x>=25&&p.x<=875);assert.ok(p.y>=25&&p.y<=625);}
  assert.deepEqual(projectMapPoint(E.fresh(),10,10),{x:450,y:544});
  assert.doesNotMatch(renderMap(E.fresh()),/class="map-board-fit"/);
  assert.deepEqual(s,before);
});
