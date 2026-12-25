/** True where the player already holds the ground: their town or their banner. */
export const holdsGround=(s,tile)=>Boolean(tile&&[...(s.cities||[]).filter(c=>c.owner==='you'),...(s.armies||[]).filter(a=>a.id===s.selectedArmy)].some(p=>p.x===tile.x&&p.y===tile.y));
/** Shared, presentation-only route ink. Project into either map's coordinates. */
export function movementOverlay({army,selected,route=[],preview,friendly=false,known=()=>true,project}) {
  if(!selected)return '';
  const attack=known(selected.x,selected.y)&&preview?.kind==='attack';
  const calm=!preview&&friendly;
  const color=preview?(attack?'#a33e35':'#126b73'):calm?'#126b73':'#9a493d';
  let art='',markers='';
  let previous=army&&known(army.x,army.y)?project(army.x,army.y):null;
  for(const [i,t] of route.entries()) {
    if(!known(t.x,t.y)){previous=null;continue;}
    const p=project(t.x,t.y);
    if(previous)art+=`<path class="movement-route-line" d="M${previous.x} ${previous.y}L${p.x} ${p.y}" fill="none" stroke="#fffbee" stroke-width="8" stroke-linecap="round"/><path d="M${previous.x} ${previous.y}L${p.x} ${p.y}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`;
    previous=p;
    markers+=`<g class="movement-step" data-step="${i+1}"><circle cx="${p.x}" cy="${p.y}" r="10" fill="${color}" stroke="#fffbee" stroke-width="2"/><text x="${p.x}" y="${p.y+3.5}" text-anchor="middle" fill="white" font-size="10" font-weight="700">${i+1}</text></g>`;
  }
  art+=markers;
  const p=project(selected.x,selected.y);
  // Your own town, or the tile you stand on, is a place to act and not a failed route.
  if(calm)return `<g class="movement-guide" pointer-events="none">${art}<g class="movement-destination" data-x="${selected.x}" data-y="${selected.y}"><circle cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="#fffbee" stroke-width="6"/><circle cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="${color}" stroke-width="3"/></g></g>`;
  const label=preview?`${!known(selected.x,selected.y)?'Explore':attack?'Attack':'Destination'} · ${Number(preview.cost)||0} AP`:'No route';
  const w=label.length*6.5+20;
  art+=`<g class="movement-destination" data-x="${selected.x}" data-y="${selected.y}"><circle cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="#fffbee" stroke-width="6"/><circle cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="${color}" stroke-width="3"/><path d="M${p.x} ${p.y-18}v-12" stroke="${color}" stroke-width="3"/><rect x="${p.x-w/2}" y="${p.y-54}" width="${w}" height="24" rx="7" fill="${color}" stroke="#fffbee" stroke-width="2"/><text x="${p.x}" y="${p.y-38}" text-anchor="middle" fill="white" font-size="11" font-weight="700">${label}</text>${!preview?`<path d="M${p.x-5} ${p.y-5}l10 10m0-10-10 10" stroke="${color}" stroke-width="3"/>`:''}</g>`;
  return `<g class="movement-guide" pointer-events="none" font-family="Arial,sans-serif">${art}</g>`;
}
