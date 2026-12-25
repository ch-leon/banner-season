// Town plots: where buildings stand and what their neighbours are worth.
// Pure rules only. Balance lives in BUILDINGS and LEVELS; no other file holds numbers.
export const PLOT_SIZE=5;
export const HALL=Object.freeze({x:2,y:2});
export const REPEAT_COST=5;
// Buildings needed for each town level, and what the level opens.
export const LEVELS=Object.freeze([
  {level:1,needs:0,opens:'the land around the hall'},
  {level:2,needs:3,opens:'the front and back rows'},
  {level:3,needs:7,opens:'the rest of the town'},
  {level:4,needs:12,opens:null}
].map(Object.freeze));
// gold/healing/defense/garrison are yearly town effects. near.on names a
// neighbouring building or nature tile; each one adds near.gold or near.healing.
// years is only the time a delegated governor needs. Your own orders are immediate.
export const BUILDINGS=Object.freeze([
  {id:'house',name:'House',icon:'⌂',cost:10,years:1,gold:1,near:{on:'garden',gold:1},description:'A family moves in. Earns 1 gold a year, and 1 more for each garden next door.'},
  {id:'field',name:'Rice Field',icon:'❦',cost:12,years:1,gold:2,near:{on:'pond',gold:1},description:'Earns 2 gold a year, and 1 more beside the pond.'},
  {id:'garden',name:'Garden',icon:'✿',cost:10,years:1,description:'Earns nothing alone. Each house next door earns 1 more, and an infirmary heals 2 more.'},
  {id:'market',name:'Market Hall',icon:'▥',cost:30,years:2,gold:4,near:{on:'house',gold:2},description:'Earns 4 gold a year, and 2 more for each house next door.'},
  {id:'workshop',name:'Workshop',icon:'⚒',cost:25,years:2,gold:3,near:{on:'trees',gold:1},description:'Earns 3 gold a year, and 1 more for each woodland next door.'},
  {id:'granary',name:'Granary',icon:'◒',cost:20,years:2,gold:2,climateShield:true,near:{on:'field',gold:1},description:'Earns 2 gold a year, and 1 more for each rice field next door. Protects this town from drought and winter losses.'},
  {id:'infirmary',name:'Infirmary',icon:'✚',cost:30,years:2,healing:6,near:{on:'garden',healing:2},description:'Armies in or beside this town heal 6 more each year, plus 2 for each garden next door. A second one adds nothing.'},
  {id:'watchpost',name:'Watchpost',icon:'⚑',cost:25,years:2,defense:4,garrison:4,description:'Adds 4 defence to your armies here, softens sieges by 4 and restores 4 more garrison each year. A second one adds nothing.'}
].map(b=>Object.freeze({...b,near:b.near?Object.freeze(b.near):null})));
const kinds=new Map(BUILDINGS.map(b=>[b.id,b]));
export const buildingKind=id=>kinds.get(id)||null;
export const tileKey=(x,y)=>`${x},${y}`;
const point=tile=>{const m=/^([0-4]),([0-4])$/.exec(tile);return m?{x:Number(m[1]),y:Number(m[2])}:null;};
export function neighbourTiles(tile){
  const p=point(tile);if(!p)return [];
  return [[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy])=>tileKey(p.x+dx,p.y+dy)).filter(t=>point(t));
}
// Tile level: 1 around the hall, 2 front and back, 3 the remaining sides.
export function tileLevel(tile){
  const p=point(tile);if(!p)return Infinity;
  if(p.x>=1&&p.x<=3)return p.y>=1&&p.y<=3?1:2;
  return 3;
}
// One pond and one wood stand near the hall; two more woods stand further out.
// The layout depends only on the town, so it never moves between visits or saves.
const natureCache=new Map();
export function townNature(cityId){
  if(natureCache.has(cityId))return natureCache.get(cityId);
  let n=2166136261;for(const c of String(cityId))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;
  const next=max=>{n=(Math.imul(n^n>>>15,2246822507)+1013904223)>>>0;return (n>>>8)%max;};
  const inner=['1,1','2,1','3,1','3,2','3,3','2,3','1,3','1,2'],rows=['1,0','2,0','3,0','1,4','2,4','3,4'],sides=['0,0','0,1','0,3','0,4','4,0','4,1','4,3','4,4'];
  const pond=next(8),wood=(pond+3+next(3))%8;
  const nature=Object.freeze({[inner[pond]]:'pond',[inner[wood]]:'trees',[rows[next(6)]]:'trees',[sides[next(8)]]:'trees'});
  natureCache.set(cityId,nature);return nature;
}
export const levelFor=count=>LEVELS.filter(l=>count>=l.needs).at(-1).level;
export function buildableTiles(cityId,level=3){
  const nature=townNature(cityId),tiles=[];
  for(let y=0;y<PLOT_SIZE;y++)for(let x=0;x<PLOT_SIZE;x++){
    const tile=tileKey(x,y);if(x===HALL.x&&y===HALL.y||nature[tile]||tileLevel(tile)>level)continue;tiles.push(tile);
  }
  return tiles;
}
/** What the building on one tile gives, with the neighbours that raised it. */
export function plotYield(cityId,plots,plot){
  const kind=kinds.get(plot.kind),nature=townNature(cityId),near=kind.near;
  const count=near?neighbourTiles(plot.tile).filter(t=>nature[t]===near.on||plots.some(p=>p.tile===t&&p.kind===near.on)).length:0;
  return {gold:(kind.gold||0)+count*(near?.gold||0),healing:(kind.healing||0)+count*(near?.healing||0),defense:kind.defense||0,garrison:kind.garrison||0,climateShield:Boolean(kind.climateShield),neighbours:count,near:near?.on||null};
}
/** Totals for a town. Income adds up; protection and healing use the best building. */
export function plotEffects(cityId,plots){
  const total={gold:0,climateShield:false,healing:0,defense:0,garrison:0};
  for(const plot of plots){
    const y=plotYield(cityId,plots,plot);total.gold+=y.gold;total.climateShield||=y.climateShield;
    for(const k of ['healing','defense','garrison'])total[k]=Math.max(total[k],y[k]);
  }
  return total;
}
/** The change to the whole town from one new building, including its neighbours. */
export function placementGain(cityId,plots,kind,tile){
  const before=plotEffects(cityId,plots),after=plotEffects(cityId,[...plots,{tile,kind}]);
  return {gold:after.gold-before.gold,healing:after.healing-before.healing,defense:after.defense-before.defense,garrison:after.garrison-before.garrison,climateShield:after.climateShield&&!before.climateShield};
}
export const buildingCost=(plots,kind)=>(kinds.get(kind)?.cost||0)+REPEAT_COST*plots.filter(p=>p.kind===kind).length;
/** Best open tile by income, then healing; ties keep the reading order. */
export function bestTile(cityId,plots,kind,level=levelFor(plots.length)){
  let best=null,score=-Infinity;
  for(const tile of buildableTiles(cityId,level)){
    if(plots.some(p=>p.tile===tile))continue;
    const gain=placementGain(cityId,plots,kind,tile),value=gain.gold*10+gain.healing;
    if(value>score){score=value;best=tile;}
  }
  return best;
}
/**
 * Every building with its tile. Saves from before town plots know only which
 * kinds were built, so any kind without a tile is seated on the best open one.
 */
export function seatedPlots(cityId,town){
  const plots=(town?.plots||[]).map(p=>({...p}));
  for(const kind of town?.built||[]){
    if(!kinds.has(kind)||plots.some(p=>p.kind===kind))continue;
    const tile=bestTile(cityId,plots,kind,3);if(tile)plots.push({tile,kind,year:1});
  }
  return plots;
}
export function validPlots(cityId,plots,year){
  if(!Array.isArray(plots))return false;
  const open=new Set(buildableTiles(cityId)),seen=new Set();
  return plots.every(p=>{
    if(p===null||typeof p!=='object'||!open.has(p.tile)||seen.has(p.tile)||!kinds.has(p.kind)||!Number.isInteger(p.year)||p.year<1||p.year>year)return false;
    seen.add(p.tile);return true;
  });
}
