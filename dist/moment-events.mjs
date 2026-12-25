import {BUILDINGS} from './realm.mjs';

export const IMPORTANT_MOMENTS=new Set(['capture','succession','revolt']);
export const MOMENT_TITLES=Object.freeze({battle:'Banners meet',capture:'A town changes hands',learning:'A lesson for the next generation',succession:'The banner passes on',birth:'A new branch of the family',revolt:'A divided household',construction:'A town grows',ambition:'A promise fulfilled'});
export function shouldShowMoment(event,preference){return Boolean(event&&MOMENT_TITLES[event.kind]&&preference!=='off'&&(preference==='all'||IMPORTANT_MOMENTS.has(event.kind)));}

/** Detect resolved changes only. Opening a menu or reloading cannot create an event. */
export function detectMoment(before,after,{logHead=before.log?.[0],learning=null}={}){
  const person=id=>after.people.find(p=>p.id===id);
  if(before.ruler!==after.ruler)return {kind:'succession',faction:'you',title:`${person(after.ruler)?.name||'Your heir'} inherits the banner`,description:`A new ruler leads the household into generation ${after.generation}. The succession has already been settled.`};
  const rebel=after.people.find(p=>p.claim?.stage==='revolt'&&before.people.find(q=>q.id===p.id)?.claim?.stage!=='revolt');
  if(rebel)return {kind:'revolt',faction:'enemy',title:`${rebel.name} raises a rival banner`,description:'A family claim has become an open revolt. Review their demands and the realm before choosing your response.'};
  const city=after.cities.find(c=>{const old=before.cities.find(x=>x.id===c.id);return old&&old.owner!==c.owner&&(old.owner==='you'||c.owner==='you');});
  if(city)return {kind:'capture',faction:city.owner==='you'?'you':'enemy',title:city.owner==='you'?`${city.name} joins your realm`:`${city.name} has been taken`,description:city.owner==='you'?'Your banner now flies over this settlement.':'Another banner flies above the town. Your dynasty can still reclaim it.'};
  const child=after.people.find(p=>p.age<=1&&!before.people.some(q=>q.id===p.id));
  if(child)return {kind:'birth',faction:'you',title:`Welcome, ${child.name}`,description:'A child joins the household. Their education, relationships and future place in the dynasty are still unwritten.'};
  for(const c of after.cities.filter(c=>c.owner==='you')){
    const built=after.realm?.towns?.[c.id]?.built||[],old=before.realm?.towns?.[c.id]?.built||[];
    const id=built.find(x=>!old.includes(x)&&before.realm?.towns?.[c.id]?.project?.id===x),building=BUILDINGS.find(b=>b.id===id);
    if(building)return {kind:'construction',building:id,faction:'you',title:`${c.name}: ${building.name} completed`,description:building.description};
  }
  const goal=after.personalGoals?.goals?.find(g=>g.claimedYear!=null&&before.personalGoals?.goals?.find(b=>b.personId===g.personId)?.claimedYear==null);
  if(goal)return {kind:'ambition',faction:'you',child:person(goal.personId)?.age<16,title:`${person(goal.personId)?.name||'A relative'} fulfils an ambition`,description:'Their personal goal is complete and its reward has been received. A new deed becomes part of their story.'};
  let index=after.log.indexOf(logHead);
  if(index<0&&logHead)index=after.log.findIndex(e=>JSON.stringify(e)===JSON.stringify(logHead));
  const recent=index<0?after.log.slice(0,24):after.log.slice(0,index),battle=recent.find(e=>e.type==='battle');
  if(battle)return {kind:'battle',title:'Banners meet in the valley',description:battle.text};
  if(learning)return learning;
  const pupil=after.people.find(p=>p.age<18&&before.people.some(q=>q.id===p.id&&['martial','leadership','stewardship','diplomacy'].some(k=>(p.attrs?.[k]||0)>(q.attrs?.[k]||0))));
  return pupil?{kind:'learning',faction:'you',title:`${pupil.name} learns something new`,description:'Another year of learning has strengthened their abilities.'}:null;
}
