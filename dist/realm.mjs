import {governorTownReserved} from './appointments.mjs';
import {beginObservation,endObservation,personLocation} from './knowledge.mjs';
import {clamp, note, canPlay, ownedCities} from './core.mjs';

export const BUILDINGS=Object.freeze([
  {id:'market',name:'Market Hall',description:'Adds 4 gold to this town’s annual income.',cost:30,years:2,icon:'▥'},
  {id:'granary',name:'Granary',description:'Adds 2 gold each year and shields this town from drought and winter income losses.',cost:20,years:2,icon:'◒'},
  {id:'infirmary',name:'Infirmary',description:'Friendly armies within one tile heal 6 extra strength each year. Nearby infirmaries do not stack.',cost:30,years:2,icon:'✚'},
  {id:'watchpost',name:'Watchpost',description:'Adds 4 defence to friendly armies in this town, reduces siege damage by 4, and restores 4 extra garrison strength each year.',cost:25,years:2,icon:'⚑'}
].map(Object.freeze));
export const EDICTS=Object.freeze([
  {id:'prosperity',name:'Encourage Prosperity',description:'At the next year transition, each friendly town earns 3 extra gold. Costs 1 court decision.',cost:0,icon:'◈'},
  {id:'defence',name:'Strengthen Defence',description:'At the next year transition, friendly towns restore 8 extra garrison strength and gain 8 temporary garrison capacity for that incoming year. Costs 1 court decision.',cost:0,icon:'⬡'},
  {id:'care',name:'Care for the Realm',description:'At the next year transition, loyal family members lose 8 stress and surviving armies heal 5 extra strength. Costs 1 court decision.',cost:0,icon:'✿'}
].map(Object.freeze));
export const CONDITIONS=Object.freeze([
  {id:'fair',name:'Fair Skies',description:'A steady year. Town income and army recovery follow their usual rules.',icon:'☀'},
  {id:'harvest',name:'Abundant Harvest',description:'Towns each earn 3 extra gold.',icon:'❧'},
  {id:'drought',name:'Drought Year',description:'Towns each earn 3 less gold. A granary shields its own town.',icon:'◌'},
  {id:'winter',name:'Long Winter',description:'Towns each earn 2 less gold. A granary shields its own town. Movement and army strength are unaffected.',icon:'❄'}
].map(Object.freeze));
const buildings=new Map(BUILDINGS.map(b=>[b.id,b]));
const conditions=new Map(CONDITIONS.map(c=>[c.id,c]));
const edicts=new Map(EDICTS.map(e=>[e.id,e]));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=(n,min=0,max=10000)=>Number.isInteger(n)&&n>=min&&n<=max;
const unsafeKey=id=>['__proto__','constructor','prototype'].includes(id);
const emptyTown=()=>({built:[],project:null});
function conditionFor(seed,year){
  // Opening years are calm. Later forecasts depend only on the saved seed and
  // calendar: inspecting, loading or changing unrelated RNG cannot reroll them.
  if(year<=2)return 'fair';
  let n=(seed^Math.imul(year,2654435761))>>>0;n^=n>>>16;n=Math.imul(n,2246822507)>>>0;n^=n>>>13;
  return ['fair','harvest','fair','drought','fair','winter'][(n>>>0)%6];
}
function initialRealm(s){
  const seed=(s.rng>>>0)||614923;
  return {version:1,towns:Object.fromEntries(s.cities.map(c=>[c.id,emptyTown()])),condition:'fair',forecast:conditionFor(seed,s.year+1),edict:null,activeEdict:null,lastAppliedYear:s.year,lastEnactedYear:0,seed};
}
export function normalizeRealm(s){
  const raw=s.realm;
  if(raw===undefined){s.realm=initialRealm(s);return s.realm;}
  if(!object(raw)||raw.version!==1||!object(raw.towns)||!conditions.has(raw.condition)||!conditions.has(raw.forecast)||!integer(raw.lastAppliedYear,0,s.year)||!integer(raw.seed,0,4294967295)||!integer(raw.lastEnactedYear??0,0,s.year))throw new Error('Saved realm projects or annual outlook are invalid.');
  const cityIds=new Set(s.cities.map(c=>c.id)),towns={};
  if(Object.keys(raw.towns).length>s.cities.length)throw new Error('Saved realm contains unknown towns.');
  for(const [id,t]of Object.entries(raw.towns)){
    if(!cityIds.has(id)||unsafeKey(id)||!object(t)||!Array.isArray(t.built)||t.built.length>2||new Set(t.built).size!==t.built.length||t.built.some(id=>!buildings.has(id)))throw new Error('A saved town’s completed projects are invalid.');
    if(t.project!==null&&t.project!==undefined){const p=t.project;if(!object(p)||!buildings.has(p.id)||t.built.includes(p.id)||t.built.length>=2||!integer(p.remaining,1,2)||!integer(p.started,1,s.year))throw new Error('A saved construction project is invalid.');}
    towns[id]={built:[...t.built],project:t.project?{id:t.project.id,remaining:t.project.remaining,started:t.project.started}:null};
  }
  for(const id of cityIds){if(unsafeKey(id))throw new Error('A town identifier is invalid.');if(!Object.hasOwn(towns,id))towns[id]=emptyTown();}
  const validateEdict=(value,active)=>{
    if(value===null||value===undefined)return null;
    if(!object(value)||!edicts.has(value.id)||!integer(value.year,1,s.year))throw new Error('A saved council edict is invalid.');
    if(!active&&value.year!==(raw.lastEnactedYear??value.year))throw new Error('A saved council edict has an invalid year.');
    if(active&&value.year>raw.lastAppliedYear)throw new Error('A saved active council edict has an invalid year.');
    return {id:value.id,year:value.year};
  };
  s.realm={version:1,towns,condition:raw.condition,forecast:raw.forecast,edict:validateEdict(raw.edict,false),activeEdict:validateEdict(raw.activeEdict,true),lastAppliedYear:raw.lastAppliedYear,lastEnactedYear:raw.lastEnactedYear??0,seed:raw.seed};
  return s.realm;
}
export function ensureRealm(s){return normalizeRealm(s);}
function townState(s,cityId){return Object.hasOwn(s.realm?.towns||{},cityId)?s.realm.towns[cityId]:null;}
export function projectInfo(s,cityId,buildingId){
  const c=s.cities.find(c=>c.id===cityId),b=buildings.get(buildingId),t=townState(s,cityId)||emptyTown();
  let reason='';
  if(!b)reason='Choose a known town project.';
  else if(!canPlay(s))reason='Continue or start a campaign before ordering construction.';
  else if(!c||c.owner!=='you')reason='Construction requires a town under your banner.';
  else if(governorTownReserved(s,cityId))reason='Revise the governor’s budget and priorities; construction uses their personal actions and reserved funds.';
  else if(t.built.includes(buildingId))reason='This project is already complete.';
  else if(t.project)reason=t.project.id===buildingId?'This project is already under construction.':'Finish the current project before starting another.';
  else if(t.built.length>=2)reason='Both town project slots are occupied.';
  else if(s.court<1)reason='Requires 1 court decision.';
  else if(s.gold<b.cost)reason=`Requires ${b.cost} gold.`;
  return {allowed:!reason,reason,cost:b?.cost||0,years:b?.years||2,court:1};
}
export function buildProject(s,cityId,buildingId){
  if(!projectInfo(s,cityId,buildingId).allowed)return false;
  ensureRealm(s);const b=buildings.get(buildingId),c=s.cities.find(c=>c.id===cityId);
  s.gold-=b.cost;s.court--;s.realm.towns[cityId].project={id:buildingId,remaining:b.years,started:s.year};
  note(s,`${c.name} begins its ${b.name}. It will complete after two yearly transitions under your banner; the project passes to your heirs.`,'project');return true;
}
export function edictInfo(s,id){
  const e=edicts.get(id);let reason='';
  if(!e)reason='Choose a known council edict.';
  else if(!canPlay(s))reason='Continue or start a campaign before convening the council.';
  else if(s.realm?.edict?.year===s.year||s.realm?.lastEnactedYear===s.year)reason='The council has already chosen this year’s edict.';
  else if(s.court<1)reason='Requires 1 court decision.';
  return {allowed:!reason,reason,cost:0,court:1};
}
export function enactEdict(s,id){
  if(!edictInfo(s,id).allowed)return false;
  ensureRealm(s);s.court--;s.realm.edict={id,year:s.year};s.realm.lastEnactedYear=s.year;
  note(s,`The council chooses ${edicts.get(id).name}. Its benefits apply when year ${s.year+1} begins.`,'edict');return true;
}
export function realmOutlook(s){
  const realm=s.realm||initialRealm(s);
  const pending=realm.edict&&realm.edict.year===s.year?edicts.get(realm.edict.id):null;
  return {current:conditions.get(realm.condition)||conditions.get('fair'),next:conditions.get(realm.forecast)||conditions.get('fair'),edict:pending||null,activeEdict:realm.activeEdict?.year===s.year?edicts.get(realm.activeEdict.id)||null:null,pendingYear:pending?s.year+1:null,year:s.year,nextYear:s.year+1};
}
export function realmTownEffects(s,cityId){
  const effects={gold:0,climateShield:false,healing:0,defense:0,garrison:0};
  if(!s.cities.some(c=>c.id===cityId&&c.owner==='you'))return effects;
  for(const id of townState(s,cityId)?.built||[])switch(id){
    case 'market':effects.gold+=4;break;
    case 'granary':effects.gold+=2;effects.climateShield=true;break;
    case 'infirmary':effects.healing+=6;break;
    case 'watchpost':effects.defense+=4;effects.garrison+=4;break;
  }
  return effects;
}
export function realmYearEffects(s,cityId=null){
  const active=s.realm?.activeEdict?.year===s.year?s.realm.activeEdict.id:null;
  const effects={income:0,healing:cityId===null&&active==='care'?5:0,garrison:0,guardCap:0};
  const city=s.cities.find(c=>c.id===cityId&&c.owner==='you');if(!city)return effects;
  effects.healing=active==='care'?5:0;
  const building=realmTownEffects(s,cityId);
  let condition={harvest:3,drought:-3,winter:-2}[s.realm?.condition]||0;
  if(condition<0&&building.climateShield)condition=0;
  effects.income=building.gold+condition+(active==='prosperity'?3:0);
  effects.garrison=building.garrison+(active==='defence'?8:0);
  effects.guardCap=active==='defence'?8:0;
  return effects;
}
export function applyRealmYear(s){
  if(!canPlay(s))return false;
  ensureRealm(s);const r=s.realm;if(s.year<=r.lastAppliedYear)return false;
  r.lastAppliedYear=s.year;
  r.condition=r.forecast;r.forecast=conditionFor(r.seed,s.year+1);
  r.activeEdict=r.edict?.year===s.year-1?{id:r.edict.id,year:s.year}:null;r.edict=null;
  for(const city of ownedCities(s)){
    const t=r.towns[city.id],project=t?.project;if(!project||project.started>=s.year)continue;
    const observation=beginObservation(s,{source:city.name,location:city});
    project.remaining--;
    if(project.remaining<=0){t.built.push(project.id);t.project=null;city.history.push(`Completed ${buildings.get(project.id).name} in Year ${s.year}.`);note(s,`${city.name} completes its ${buildings.get(project.id).name}. Its benefits begin this year.`,'project');}
    endObservation(s,observation,`${city.name} reports on its building project.`);
  }
  if(r.activeEdict?.id==='care')for(const p of s.people)if(!p.exiled&&!['Deceased','Rebel','Exiled'].includes(p.role)){const observation=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});p.stress=clamp(p.stress-8);endObservation(s,observation);}
  note(s,`Year ${s.year} brings ${conditions.get(r.condition).name.toLowerCase()}.${r.activeEdict?' The council’s '+edicts.get(r.activeEdict.id).name+' edict now takes effect.':''} Next year: ${conditions.get(r.forecast).name}.`,'outlook');
  return true;
}
