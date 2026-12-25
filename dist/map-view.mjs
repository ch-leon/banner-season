import {missionsView} from './missions.mjs';
import {knowledgeLabel} from './knowledge.mjs';
import {holdsGround,movementOverlay} from './movement-overlay.mjs';
/* Original SVG tabletop art. Rendering has no side effects or game rules. */
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const key = (x, y) => `${x},${y}`;
const point = (x, y) => ({ x: 450 + (x - y) * 38, y: 64 + (x + y) * 24 });
const boardScale = s => Math.min(1, 11 / (s.mapSize || 11));
export function projectMapPoint(s, x, y) {
  const p=point(x,y),scale=boardScale(s);
  return {x:450+(p.x-450)*scale,y:64+(p.y-64)*scale};
}
const diamond = (p, inset = 0) => `M${p.x} ${p.y - 24 + inset}L${p.x + 38 - inset} ${p.y}L${p.x} ${p.y + 24 - inset}L${p.x - 38 + inset} ${p.y}Z`;
const ownerColor = owner => owner === 'you' ? '#387e79' : owner === 'neutral' ? '#a69468' : owner === 'reed' ? '#6f7fb3' : String(owner).startsWith('rebel') ? '#9b6385' : '#b56851';
export const settlementColor = ownerColor;
export function settlementOwnerLabel(s, owner) {
  return owner === 'you' ? 'House Willow' : owner === 'neutral' ? 'Independent' : String(owner).startsWith('rebel') ? 'Claimant' : (s.rivals || []).find(r => r.id === owner)?.name || 'Rival house';
}
/** A visual neighbourhood around discovered settlements, not territorial ownership. */
export function settlementInfluence(s, isVisible = null) {
  const explored = new Set(s.explored || []);
  const visible = isVisible || ((x,y) => !s.settings?.fog || explored.has(key(x,y)));
  const cities = (s.cities || []).filter(c => visible(c.x,c.y)).sort((a,b) => a.id.localeCompare(b.id));
  const tiles = [], index = new Map();
  for (const tile of s.map || []) {
    if (!visible(tile.x,tile.y) || tile.terrain === 'water' || tile.terrain === 'mountain') continue;
    let nearest = null, best = 3;
    for (const city of cities) {
      const d = Math.max(Math.abs(tile.x-city.x),Math.abs(tile.y-city.y));
      if (d < best) {nearest = city;best = d;}
    }
    if (nearest) {const entry={x:tile.x,y:tile.y,owner:nearest.owner,cityId:nearest.id};tiles.push(entry);index.set(key(tile.x,tile.y),entry);}
  }
  const edges=[];
  for (const tile of tiles) for (const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    const neighbour=index.get(key(tile.x+dx,tile.y+dy));
    if (neighbour?.owner === tile.owner) continue;
    // Each edge lies entirely on a discovered tile. Hidden settlements and
    // terrain cannot change the visible outline or its ownership colour.
    const cx=tile.x+dx*.5,cy=tile.y+dy*.5;
    edges.push({owner:tile.owner,cityId:tile.cityId,a:{x:cx-dy*.5,y:cy+dx*.5},b:{x:cx+dy*.5,y:cy-dx*.5}});
  }
  return {tiles,edges};
}

function pine(x, y, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M-2 0v7h4V0" fill="#8d7855"/><path d="M0-35-11-15h6L-15 0h30L5-15h6Z" fill="#557d60"/><path d="M0-35V0h15L5-15h6Z" fill="#3e654e"/><path d="M-7-15h6" stroke="#719271" stroke-width="1.2"/></g>`;
}

function mountain(p, variant) {
  const height = variant ? 48 : 42;
  return `<g><path d="M${p.x-27} ${p.y+6}L${p.x-2} ${p.y-height}L${p.x+27} ${p.y+6}Z" fill="#9aab92"/><path d="M${p.x-2} ${p.y-height}L${p.x+27} ${p.y+6}L${p.x-2} ${p.y-3}Z" fill="#7f9585"/><path d="M${p.x-2} ${p.y-height}l10 19-10-4-9 5Z" fill="#f1efdc"/><path d="M${p.x-18} ${p.y+9}l12-23 14 23Z" fill="#a8b69a"/></g>`;
}

function banner(x, y, color, scale = 1, emblem = '✣') {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M0 3v-43" stroke="#6d7051" stroke-width="2"/><path d="M1-41h18v21l-9-3-9 3Z" fill="${color}"/><path d="M1-41h18" stroke="#f6e8bd" stroke-width="1.2"/><text x="10" y="-27" text-anchor="middle" fill="#f3e2b4" font-size="12">${emblem}</text><circle cy="-44" r="2" fill="#c7aa64"/></g>`;
}

function cityArt(city, p) {
  const color = ownerColor(city.owner);
  const fortress = city.specialty === 'fortress';
  let art = `<ellipse cx="${p.x}" cy="${p.y+5}" rx="27" ry="12" fill="#7c896531"/>`;
  if (fortress) art += `<path d="M${p.x-28} ${p.y-9}v18l28 13 28-13v-18l-28 13Z" fill="#aeb59b" stroke="#8f9b82" stroke-width="1"/><path d="M${p.x-28} ${p.y-9}l28 13 28-13" stroke="#d8d9be" stroke-width="5" stroke-dasharray="6 4"/>`;
  art += `<path d="M${p.x-18} ${p.y-17}h36v23h-36Z" fill="#e7d8b4"/><path d="M${p.x} ${p.y-17}h18v23h-18Z" fill="#d7c7a1"/><path d="M${p.x-25} ${p.y-17}l25-16 25 16-7 5h-36Z" fill="${color}"/><path d="M${p.x-25} ${p.y-17}l25-16 25 16" fill="none" stroke="#e7d7ac" stroke-width="1.5"/><path d="M${p.x-5} ${p.y-4}h10V${p.y+6}h-10Z" fill="#8c8060"/><path d="M${p.x-13} ${p.y-7}h4m18 0h4" stroke="#a39570" stroke-width="4"/>`;
  if (city.specialty === 'trade') art += `<path d="M${p.x-27} ${p.y+1}h14v12h-14Z" fill="#c8ac7b"/><path d="M${p.x-30} ${p.y+1}h20l-3-8h-14Z" fill="#e1c47e"/><path d="M${p.x-26} ${p.y-7}v8m6-8v8m6-8v8" stroke="#b48357" stroke-width="3"/>`;
  if (city.specialty === 'training') art += `<path d="M${p.x-28} ${p.y-12}v24m-5-16h10" stroke="#8b7755" stroke-width="2"/><circle cx="${p.x-28}" cy="${p.y-15}" r="4" fill="#b99662"/>`;
  art += banner(p.x+25,p.y-2,color,0.8);
  return art;
}

function poiArt(poi, p) {
  const faint = poi.done ? ' opacity=".55"' : '';
  if (poi.type === 'ruin') return `<g${faint}><path d="M${p.x-19} ${p.y+6}h38v5h-38Z" fill="#a0a98a"/><path d="M${p.x-13} ${p.y-19}v25m26-25v25" stroke="#b9bea2" stroke-width="7"/><path d="M${p.x-18} ${p.y-22}h15m7 0h14" stroke="#ccd0b0" stroke-width="7"/><path d="M${p.x-3} ${p.y+5}l7-12 8 12" fill="#899d78"/></g>`;
  if (poi.type === 'shrine') return `<g${faint}><path d="M${p.x-12} ${p.y-18}v27m24-27v27" stroke="#a46e52" stroke-width="4"/><path d="M${p.x-20} ${p.y-21}q20 6 40 0m-35 8h30" stroke="#9a634a" stroke-width="5" fill="none"/><path d="M${p.x-5} ${p.y+7}v-9h10v9" fill="#d3c5a0"/><circle cx="${p.x}" cy="${p.y-7}" r="3" fill="#c8a655"/></g>`;
  if (poi.type === 'watchtower') return `<g${faint}><path d="M${p.x-12} ${p.y+10}l5-35h14l5 35m-22-12h20m-18-12h16" stroke="#8f805a" stroke-width="3" fill="none"/><path d="M${p.x-16} ${p.y-25}l16-12 16 12-4 4h-24Z" fill="#718968"/><path d="M${p.x-5} ${p.y-20}v10h10v-10" fill="#d6c7a2"/></g>`;
  return `<g${faint}><circle cx="${p.x-10}" cy="${p.y+8}" r="5" fill="#7b7758"/><circle cx="${p.x+11}" cy="${p.y+8}" r="5" fill="#7b7758"/><path d="M${p.x-16} ${p.y-5}h32v11h-32Z" fill="#af9166"/><path d="M${p.x-15} ${p.y-5}q0-21 15-21t15 21Z" fill="#e4d6b5"/><path d="M${p.x} ${p.y-26}v20" stroke="#c7b890" stroke-width="2"/></g>`;
}

function armyArt(army, p, own, selected, leader, report='') {
  const color = ownerColor(own ? 'you' : army.faction);
  const name = own ? `${leader?.name || 'Willow'}’s banner` : army.name;
  const ap = Number(army.ap) || 0;
  const muted = army.hp <= 0;
  return `<g class="map-army ${own?'own-army':'enemy-army'} ${selected?'selected-army':''}" ${own?`data-army="${escape(army.id)}" role="button" tabindex="0"`:''} data-x="${army.x}" data-y="${army.y}" aria-label="${escape(name)}, strength ${army.hp}${report?`, ${escape(report)}`:''}${own?`, ${ap} action points`:''}" ${muted?'opacity=".45"':''}><title>${escape(name)}${report?` · ${escape(report)}`:''} · ${army.hp} strength${own?` · ${ap} action points`:''}</title>${selected?`<ellipse class="army-selection" cx="${p.x}" cy="${p.y+4}" rx="24" ry="13" fill="#f1d68a44" stroke="#d0a44d" stroke-width="2"/>`:''}<ellipse cx="${p.x}" cy="${p.y+4}" rx="18" ry="8" fill="#31483c30"/><path d="M${p.x-14} ${p.y+1}l7-23h14l8 23Z" fill="${color}"/><path d="M${p.x} ${p.y-22}h7l8 23h-15Z" fill="#263d3926"/><path d="M${p.x-6} ${p.y+2}v5m11-5v5" stroke="#56634b" stroke-width="3"/><circle cx="${p.x}" cy="${p.y-29}" r="7" fill="#dcbb91"/><path d="M${p.x-8} ${p.y-30}q8-18 16 0Z" fill="#385449"/><path d="M${p.x-6} ${p.y-34}h12" stroke="#c8aa63" stroke-width="2"/><path d="M${p.x-11} ${p.y-13}l-10-9m0-8v26" stroke="#72785b" stroke-width="2"/><path d="M${p.x-21} ${p.y-36}l-3 8h6Z" fill="#d9d7b9"/>${banner(p.x+15,p.y+1,color,1,own?'✣':'◆')}<rect x="${p.x-18}" y="${p.y+10}" width="36" height="16" rx="5" fill="${color}"/><text class="map-unit-hp" x="${p.x}" y="${p.y+21}" text-anchor="middle">${army.hp}</text>${own?`<circle cx="${p.x+21}" cy="${p.y+19}" r="7" fill="${ap?'#e8d39e':'#c4c6ae'}"/><text class="map-unit-ap" x="${p.x+21}" y="${p.y+22}" text-anchor="middle">${ap}</text>`:''}</g>`;
}

export function renderMap(s, options = {}) {
  const map = Array.isArray(s.map) ? s.map : [];
  const explored = new Set(s.explored || []);
  const visible = (x,y) => !s.settings?.fog || explored.has(key(x,y)) || (s.cities||[]).some(c=>c.owner==='you'&&c.x===x&&c.y===y) || (s.armies||[]).some(a=>a.x===x&&a.y===y);
  const reach = new Map((options.reachable || []).map(t=>[key(t.x,t.y),t.cost]));
  const selected = options.selectedTile;
  const tileMap = new Map(map.map(t=>[key(t.x,t.y),t]));
  const cities = new Map((s.cities||[]).map(c=>[key(c.x,c.y),c]));
  const pois = new Map((s.pois||[]).map(p=>[key(p.x,p.y),p]));
  const missions=new Map(missionsView(s).filter(m=>!m.travelling).map(m=>[key(m.x,m.y),m]));
  const tiles = [...map].sort((a,b)=>(a.x+a.y)-(b.x+b.y)||a.x-b.x);
  const tileShapes = [], objects = [], labels = [];
  const influence=settlementInfluence(s,visible);
  const influenceArt=`<g class="map-settlement-influence" pointer-events="none" aria-label="Settlement influence"><title>Settlement influence · visual neighbourhoods of discovered towns</title>${influence.edges.map(edge=>{const a=point(edge.a.x,edge.a.y),b=point(edge.b.x,edge.b.y);return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${ownerColor(edge.owner)}" stroke-width="2.2" stroke-dasharray="5 3" opacity=".75" fill="none"/>`;}).join('')}</g>`;
  const colors = {plain:['#d2dbae','#c7d3a2'],forest:['#a5bb8e','#a0b487'],mountain:['#b7c2a5','#b2bea1'],water:['#a0c0b8','#98b9b2']};
  for (const tile of tiles) {
    const p = point(tile.x,tile.y), known = visible(tile.x,tile.y), city=cities.get(key(tile.x,tile.y)), poi=pois.get(key(tile.x,tile.y)), mission=missions.get(key(tile.x,tile.y));
    const available = known && reach.has(key(tile.x,tile.y)) && !options.busy;
    const isSelected=selected?.x===tile.x&&selected?.y===tile.y;
    const fill = known ? (colors[tile.terrain]||colors.plain)[(tile.x+tile.y)%2] : ((tile.x+tile.y)%2?'#c6cec0':'#ccd3c5');
    const name = known ? [city?.name||poi?.name||mission?.title||tile.terrain,city?knowledgeLabel(s,'cities',city.id):null,tile.road?'road':null,available?`${reach.get(key(tile.x,tile.y))} action points`:null].filter(Boolean).join(', ') : 'Unexplored land';
    tileShapes.push(`<g class="map-tile ${available?'reachable':''} ${isSelected?'is-selected':''} ${known?'':'fog-tile'}" data-x="${tile.x}" data-y="${tile.y}" role="button" tabindex="${known?'0':'-1'}" aria-label="${escape(name)}, column ${tile.x+1}, row ${tile.y+1}"><title>${escape(name)}</title><path d="M${p.x-38} ${p.y}l38 24 38-24v11l-38 24-38-24Z" fill="${known?(tile.terrain==='water'?'#84a69b':'#a3b18b'):'#aebca9'}"/><path class="tile-face" d="${diamond(p)}" fill="${fill}" stroke="${isSelected?'#b78b35':available?'#d3ab62':known?'#b7c69b':'#bec8b6'}" stroke-width="${isSelected?3:available?1.8:.8}"/>`);
    if (known && tile.road) {
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const other=tileMap.get(key(tile.x+dx,tile.y+dy));
        if (other?.road && visible(other.x,other.y)) {const q=point(other.x,other.y);tileShapes.push(`<path d="M${p.x} ${p.y}L${(p.x+q.x)/2} ${(p.y+q.y)/2}" stroke="#d9c99d" stroke-width="10" fill="none"/>`);}
      }
      tileShapes.push(`<ellipse cx="${p.x}" cy="${p.y}" rx="7" ry="4" fill="#d9c99d"/>`);
    }
    if(known&&tile.terrain==='water') tileShapes.push(`<path d="M${p.x-12} ${p.y-3}l10 5 10-5m-6 11 10 5 8-4" stroke="#d1e3d4" stroke-width="1.6" fill="none" opacity=".7"/>`);
    if(available) tileShapes.push(`<path d="${diamond(p,5)}" fill="none" stroke="#fff8d0" opacity=".48" stroke-width="1"/><circle cx="${p.x}" cy="${p.y+15}" r="2.5" fill="#fbefbf"/>`);
    tileShapes.push('</g>');
    if(!known) {
      if((tile.x*7+tile.y)%5===0) objects.push(`<text class="fog-question" x="${p.x}" y="${p.y+4}" text-anchor="middle" pointer-events="none">·</text>`);
      continue;
    }
    let art='';
    if(city) art=cityArt(city,p);
    else if(poi) art=poiArt(poi,p);
    else if(tile.terrain==='forest') art=pine(p.x-10,p.y,0.85)+pine(p.x+9,p.y+7,1.05);
    else if(tile.terrain==='mountain') art=mountain(p,(tile.x+tile.y)%2);
    else if(tile.terrain==='plain'&&!tile.road&&(tile.x*3+tile.y*7)%9===1) art=`<path d="M${p.x-6} ${p.y+4}l-3-5m3 5 2-7m5 10 2-5" stroke="#92a577" stroke-width="1.5"/>`;
    if(art) objects.push(`<g class="map-decoration" pointer-events="none">${art}</g>`);
    if(mission) labels.push(`<g class="map-location-label" pointer-events="none"><circle cx="${p.x}" cy="${p.y-8}" r="13" fill="#f2b632" stroke="#6b4a08"/><text x="${p.x}" y="${p.y-2}" text-anchor="middle" style="font-size:17px">!</text><text x="${p.x}" y="${p.y+33}" text-anchor="middle">${escape(mission.title)}</text></g>`);
    if(city||poi) {
      const title=city?.name||poi?.name;
      const symbol=poi?({ruin:'◇',shrine:'✣',watchtower:'△',caravan:'▣'}[poi.type]||'◇'):'';
      labels.push(`<g class="map-location-label" pointer-events="none"><text x="${p.x}" y="${p.y+33}" text-anchor="middle">${symbol?`${symbol} `:''}${escape(title)}${poi?.done?' ✓':''}</text>${city?`<text x="${p.x}" y="${p.y+45}" text-anchor="middle" style="font-size:8px;fill:${ownerColor(city.owner)}">${escape(settlementOwnerLabel(s,city.owner))}${s.knowledge?.observed?.[`cities:${city.id}`]?` · Y${s.knowledge.observed[`cities:${city.id}`].year}`:''}</text>`:''}</g>`);
    }
  }
  const route=movementOverlay({army:(s.armies||[]).find(a=>a.id===s.selectedArmy),selected,route:options.preview?.path||[],preview:options.preview,friendly:holdsGround(s,selected),known:visible,project:point});
  const units=[...(s.enemies||[]).filter(a=>a.hp>0&&visible(a.x,a.y)).map(a=>({...a,own:false})),...(s.armies||[]).map(a=>({...a,own:true}))].sort((a,b)=>(a.x+a.y)-(b.x+b.y));
  const armyShapes=units.map(a=>armyArt(a,point(a.x,a.y),a.own,a.id===s.selectedArmy,(s.people||[]).find(p=>p.id===a.leaderId),knowledgeLabel(s,a.own?'armies':'enemies',a.id))).join('');
  let selectedMark='';
  if(selected&&visible(selected.x,selected.y)) {const p=point(selected.x,selected.y);selectedMark=`<path class="selected-tile-ring" d="${diamond(p,2)}" fill="none" stroke="#9e7734" stroke-width="2.5" pointer-events="none"/>`;}
  const north=`<g class="map-compass" transform="translate(825 78)" aria-hidden="true"><path d="M0-20 5 0 0 19-5 0Z" fill="#9ca98f"/><path d="M-19 0 0-5 19 0 0 5Z" fill="#bdc6ad"/><circle r="3" fill="#e9ead7"/><text y="-29" text-anchor="middle">N</text></g>`;
  let battle='';
  if(options.battle&&visible(options.battle.x,options.battle.y)) {
    const b=options.battle,p=point(b.x,b.y);
    battle=`<g class="map-battle" pointer-events="none" aria-hidden="true"><path d="M${p.x} ${p.y-52}l6 18 16-8-10 16 18 5-19 5 10 17-17-10-6 18-4-19-17 9 10-16-18-5 18-4-8-16 16 8Z" fill="#f4df9a" stroke="#c89843" stroke-width="1.5"/><text x="${p.x}" y="${p.y-48}" text-anchor="middle">−${Number(b.dealt)||0}</text></g>`;
  }
  let goal='';
  if(options.goal){const p=point(options.goal.x,options.goal.y);goal=`<g class="map-goal-mark" pointer-events="none" aria-hidden="true" transform="translate(${p.x-15} ${p.y-62}) scale(.84)"><path d="M18 46C7 31 3 25 3 17a15 15 0 0 1 30 0c0 8-4 14-15 29Z" fill="#c8892b" stroke="#fffaf0" stroke-width="2.5"/><circle cx="18" cy="17" r="5.5" fill="#fffaf0"/></g>`;}
  const layers=`<g class="map-ground">${tileShapes.join('')}</g>${influenceArt}<g class="map-route-layer">${selectedMark}</g><g class="map-objects">${objects.join('')}</g><g class="map-labels">${labels.join('')}</g><g class="map-units">${armyShapes}</g>${goal}${route}${battle}`;
  const board=boardScale(s)===1?layers:`<g class="map-board-fit" transform="translate(450 64) scale(${boardScale(s)}) translate(-450 -64)">${layers}</g>`;
  return `<defs><filter id="map-soft-shadow" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="8"/></filter></defs><ellipse cx="450" cy="358" rx="365" ry="217" fill="#788d6c" opacity=".10" filter="url(#map-soft-shadow)"/>${north}${board}`;
}
