import {objectiveProgress,projectInfo} from './engine.mjs';

const near=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const at=place=>({x:place.x,y:place.y});

/** The next thing worth doing in a guided campaign, or null once the player
 * has the measure of the realm. Reads only the ruler-visible state it is given. */
export function guideStep(s){
  if(!s?.settings?.guided||s.campaign?.ended)return null;
  const known=place=>!s.settings.fog||s.explored.includes(`${place.x},${place.y}`);
  const town=id=>s.cities.find(c=>c.id===id);
  const mossfield=town('mossfield'),rivergate=town('rivergate');
  const visited=s.pois.some(p=>p.done&&p.type!=='ruin');
  const built=Object.values(s.realm?.towns||{}).some(t=>t.project||t.built?.length);
  const total=4,held=s.cities.filter(c=>c.owner==='you').length;
  if(held<2&&mossfield&&mossfield.owner!=='you')return {id:'mossfield',number:1,total,title:'Take Mossfield',
    detail:'March your banner beside the village, then attack. A second town means more gold every year.',target:at(mossfield)};
  if(!built){
    const home=s.cities.filter(c=>c.owner==='you').sort((a,b)=>Number(b.id==='willow-home')-Number(a.id==='willow-home'))[0];
    if(home){const info=projectInfo(s,home.id,'market');return {id:'market',number:2,total,title:'Build a Market Hall',
      detail:info.allowed?`Enter ${home.name} and place a Market Hall. It earns 4 gold every year, and more beside houses.`:`${info.reason} End the year, then place it in ${home.name}.`,target:at(home),city:home.id};}
  }
  if(!visited){
    const army=s.armies.find(a=>a.id===s.selectedArmy)||s.armies[0];
    const place=s.pois.filter(p=>!p.done&&p.type!=='ruin'&&known(p)).sort((a,b)=>army?near(a,army)-near(b,army):0)[0];
    return place?{id:'landmark',number:3,total,title:`Visit ${place.name}`,detail:'Move beside it, then visit. Landmarks reward the first banner to arrive.',target:at(place)}
      :{id:'landmark',number:3,total,title:'Find a landmark',detail:'March into the clouds or scout to uncover a shrine, watchtower or caravan.',target:null};
  }
  if(held<3&&rivergate&&rivergate.owner!=='you')return {id:'rivergate',number:4,total,title:'Take Rivergate',
    detail:'Its walls are stronger. Reinforce near one of your towns before you strike.',target:known(rivergate)?at(rivergate):null};
  return null;
}

/** One line for the goal chip: the guide while it lasts, then the ambition. */
export function currentGoal(s){
  const step=guideStep(s),ambition=objectiveProgress(s);
  return {step,ambition,title:step?.title||ambition.title,detail:step?.detail||ambition.detail};
}
