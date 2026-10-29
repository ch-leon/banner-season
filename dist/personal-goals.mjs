import {beginObservation,endObservation,personLocation,remotePerson} from './knowledge.mjs';
import {canPlay, clamp, note, person} from './core.mjs';

const ATTRIBUTES = ['leadership', 'martial', 'stewardship', 'diplomacy'];
const CATALOG = Object.freeze({
  governor: {title:'A town to care for', description:'Become governor of a friendly town after choosing this goal.', attribute:'stewardship'},
  study: {title:'Master a new lesson', description:'Improve your chosen education skill by two points after choosing this goal.', attribute:'leadership'},
  explorer: {title:'Bring a story home', description:'Join a ruin expedition, explore at least two chambers, and return with the party.', attribute:'martial'},
  bond: {title:'A closer household', description:'Strengthen your bond with the current ruler by twenty points after choosing this goal.', attribute:'diplomacy'}
});
const alive = p => p && !['Deceased','Rebel','Exiled'].includes(p.role) && !p.exiled;
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const records = s => Array.isArray(s.personalGoals?.goals) ? s.personalGoals.goals : [];
const goalFor = (s,id) => records(s).find(g=>g.personId===id);
const rewardText = kind => `${CATALOG[kind].attribute[0].toUpperCase()+CATALOG[kind].attribute.slice(1)} +1 (up to 12), resentment −8, and a permanent family memory.`;

/** New fields are optional on older saves; malformed present data is rejected. */
export function ensurePersonalGoals(s, {validate=false}={}) {
  if(s.personalGoals===undefined){s.personalGoals={version:1,goals:[]};return s.personalGoals;}
  const data=s.personalGoals;
  if(!data||typeof data!=='object'||Array.isArray(data)||data.version!==1||!Array.isArray(data.goals)||data.goals.length>(s.people?.length||0))throw new Error('Saved personal goals are invalid.');
  const ids=new Set();
  for(const g of data.goals){
    if(!g||typeof g!=='object'||Array.isArray(g)||typeof g.personId!=='string'||!person(s,g.personId)||ids.has(g.personId)||!Object.hasOwn(CATALOG,g.kind))throw new Error('Saved personal goal identity is invalid.');
    ids.add(g.personId);
    if(!integer(g.chosenYear,1,s.year)||!integer(g.progress,0,g.target)||!integer(g.baseline,-100,100)||!integer(g.target,1,20))throw new Error('Saved personal goal progress is invalid.');
    if(g.readyYear!==null&&!integer(g.readyYear,g.chosenYear,s.year)||g.claimedYear!==null&&(g.readyYear===null||!integer(g.claimedYear,g.readyYear,s.year)))throw new Error('Saved personal goal reward history is invalid.');
    if((g.readyYear!==null||g.claimedYear!==null)&&g.progress!==g.target)throw new Error('Saved personal goal completion is invalid.');
    if(g.kind==='governor'&&(g.baseline!==0||g.target!==1||g.attribute!==null||g.bondId!==null||g.expeditionPoiId!==null))throw new Error('Saved governorship goal is invalid.');
    if(g.kind==='study'&&(!ATTRIBUTES.includes(g.attribute)||!integer(g.baseline,0,10)||g.target!==2||g.bondId!==null||g.expeditionPoiId!==null))throw new Error('Saved study goal is invalid.');
    if(g.kind==='bond'&&(!person(s,g.bondId)||g.bondId===g.personId||g.attribute!==null||g.baseline>80||g.target!==20||g.expeditionPoiId!==null))throw new Error('Saved family bond goal is invalid.');
    if(g.kind==='explorer'&&(g.baseline!==0||g.target!==1||g.attribute!==null||g.bondId!==null||g.expeditionPoiId!==null&&!s.pois?.some(p=>p.id===g.expeditionPoiId&&p.type==='ruin')||g.progress===1&&g.expeditionPoiId===null))throw new Error('Saved exploration goal is invalid.');
  }
  return data;
}

function progress(s,g) {
  if(g.readyYear!==null)return g.target;
  const p=person(s,g.personId);if(!p)return g.progress;
  let now=0;
  if(g.kind==='governor')now=p.role==='Governor'&&s.cities?.some(c=>c.owner==='you'&&c.governorId===p.id)?1:0;
  if(g.kind==='study')now=(p.attrs?.[g.attribute]||0)-g.baseline;
  if(g.kind==='bond')now=(p.bonds?.[g.bondId]||0)-g.baseline;
  if(g.kind==='explorer')now=g.expeditionPoiId?1:0;
  return Math.min(g.target,Math.max(g.progress,Math.floor(now),0));
}
function availability(s,p) {
  if(!canPlay(s))return 'Continue the campaign before guiding a personal goal.';
  if(!alive(p))return 'Choose a living, loyal member of the household.';
  if(p.awayUntil>=s.year)return `${p.name} must return from the other court first.`;
  if(s.expedition?.party?.includes(p.id))return `${p.name} must return from the expedition first.`;
  return '';
}
export function personalGoalActionInfo(s,id,kind) {
  const p=person(s,id),g=goalFor(s,id),cost={court:kind==='claim'?0:1,gold:0};
  const deny=reason=>({allowed:false,reason,cost});
  if(p&&remotePerson(s,p.id))return deny('Recall this relative before personal court decisions.');
  const unavailable=availability(s,p);if(unavailable)return deny(unavailable);
  if(kind==='claim'){
    if(!g)return deny('Choose a personal goal first.');
    if(g.claimedYear!==null)return deny('This personal goal has already been celebrated.');
    if(progress(s,g)<g.target)return deny('Complete the personal goal before celebrating.');
    return {allowed:true,reason:'Free. Celebrate this achievement once.',cost};
  }
  if(!Object.hasOwn(CATALOG,kind))return deny('Choose a known personal goal.');
  if(g)return deny('Each person may choose one lifelong goal; it cannot be replaced.');
  if(p.age<6)return deny('Personal goals begin at age 6.');
  if(s.court<1)return deny('Choosing a personal goal requires 1 court decision.');
  if(kind==='governor'){
    if(p.age<18)return deny('An adult aged 18 or older can seek a governorship.');
    if(p.id===s.ruler)return deny('The ruler already governs the realm.');
    if(p.role==='Governor'||s.cities?.some(c=>c.governorId===p.id))return deny('Choose this goal before receiving a governorship.');
    if(s.armies?.some(a=>a.leaderId===p.id))return deny('An active commander cannot also become governor.');
  }
  if(kind==='study'&&(!ATTRIBUTES.includes(p.education)||!integer(p.attrs?.[p.education],0,10)))return deny('Choose a study goal while the education skill is 10 or lower.');
  if(kind==='explorer'&&p.age<18)return deny('Ruin expeditions require an adult aged 18 or older.');
  if(kind==='bond'){
    if(p.id===s.ruler)return deny('Choose a relative who can strengthen their bond with the ruler.');
    if(!alive(person(s,s.ruler)))return deny('A living ruler is needed for this goal.');
    if((p.bonds?.[s.ruler]||0)>80)return deny('This bond is already too close for a twenty-point goal.');
  }
  return {allowed:true,reason:'1 court decision. One lifelong goal; rewards are earned after choosing.',cost};
}
export function choosePersonalGoal(s,id,kind) {
  if(!Object.hasOwn(CATALOG,kind))return false;
  if(!personalGoalActionInfo(s,id,kind).allowed)return false;
  const p=person(s,id),data=ensurePersonalGoals(s);
  data.goals.push({personId:id,kind,chosenYear:s.year,baseline:kind==='study'?p.attrs[p.education]:kind==='bond'?(p.bonds?.[s.ruler]||0):0,target:kind==='study'?2:kind==='bond'?20:1,attribute:kind==='study'?p.education:null,bondId:kind==='bond'?s.ruler:null,progress:0,readyYear:null,claimedYear:null,expeditionPoiId:null});
  s.court--;note(s,`${p.name} chooses a personal goal: ${CATALOG[kind].title}.`, 'personal-goal');return true;
}

/** Call after successful simulation actions and year transitions, never during render. */
export function evaluatePersonalGoals(s) {
  ensurePersonalGoals(s);let completed=0;
  for(const g of records(s)){
    if(g.readyYear!==null||!alive(person(s,g.personId)))continue;
    const observation=beginObservation(s,{source:g.personId,location:personLocation(s,g.personId)});
    g.progress=progress(s,g);
    if(g.progress===g.target){g.readyYear=s.year;completed++;note(s,`${person(s,g.personId).name} fulfils a personal goal: ${CATALOG[g.kind].title}. Celebrate it from their character page.`, 'personal-goal');}
    endObservation(s,observation);
  }
  return completed;
}

/** Structured expedition hook: only party members who chose this goal beforehand qualify. */
export function recordPersonalExpedition(s,{partyIds,poiId,depth}={}) {
  if(!Array.isArray(partyIds)||!integer(depth,2,4)||!s.pois?.some(p=>p.id===poiId&&p.type==='ruin'))return false;
  let changed=false;
  for(const id of new Set(partyIds)){
    const g=goalFor(s,id);
    if(g?.kind==='explorer'&&g.readyYear===null&&alive(person(s,id))){g.expeditionPoiId=poiId;g.progress=1;changed=true;}
  }
  if(changed)evaluatePersonalGoals(s);return changed;
}

export function claimPersonalGoal(s,id) {
  if(!personalGoalActionInfo(s,id,'claim').allowed)return false;
  const p=person(s,id),g=goalFor(s,id);g.progress=g.target;g.readyYear??=s.year;g.claimedYear=s.year;
  const attribute=CATALOG[g.kind].attribute;
  if(p.attrs[attribute]<12)p.attrs[attribute]=Math.min(12,p.attrs[attribute]+1);
  p.resentment=clamp(p.resentment-8);
  p.deeds??=[];p.deeds.push(`Fulfilled ${CATALOG[g.kind].title} in year ${s.year}`);
  note(s,`${p.name} celebrates ${CATALOG[g.kind].title}. Their ${attribute} and confidence become part of the family story.`, 'personal-goal');
  return true;
}

/** Read-only view: evaluation and rewards belong to simulation actions. */
export function personalGoalsView(s,id) {
  const g=goalFor(s,id),p=person(s,id);
  const options=Object.entries(CATALOG).map(([kind,c])=>({kind,title:c.title,description:c.description,reward:rewardText(kind),...personalGoalActionInfo(s,id,kind)}));
  let goal=null;
  if(g){
    const current=progress(s,g),catalog=CATALOG[g.kind];
    const description=g.kind==='study'?`Improve ${g.attribute} from ${g.baseline} to ${g.baseline+2}. Later lessons and lived experience count.`:g.kind==='bond'?`Improve the bond with ${person(s,g.bondId)?.name||'the chosen ruler'} from ${g.baseline} to ${g.baseline+20}. Succession does not change this person.`:catalog.description;
    goal={...g,title:catalog.title,description,progress:current,status:g.claimedYear!==null?'claimed':current>=g.target?'ready':'active',reward:rewardText(g.kind)};
  }
  return {personId:p?.id||id,goal,options,claim:personalGoalActionInfo(s,id,'claim')};
}
