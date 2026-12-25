import {knowledgeView} from './knowledge.mjs';
import {BUILDINGS} from './realm.mjs';
import {personalGoalsView} from './personal-goals.mjs';
import {isCore} from './rules.mjs';
import {isAlarmed,valleyRace} from './valley.mjs';
import {missionsView} from './missions.mjs';

const LIMIT=80;
const PANELS=new Set(['household','realm','diplomacy','chronicle','journal']);
const KINDS=new Set(['family','learning','appointment','succession','claim','capture','project','decision','year','goal','mission']);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max;
const visible=(s,c)=>c.owner==='you'||!s.settings?.fog||(s.explored||[]).includes(`${c.x},${c.y}`);
const alive=p=>p.role!=='Deceased';
const target=(type,id)=>({type,id});
const place=p=>target('place',`${p.x},${p.y}`);
function validTarget(s,t){return obj(t)&&text(t.id,200)&&(t.type==='panel'?PANELS.has(t.id):t.type==='person'?(s.people||[]).some(p=>p.id===t.id):t.type==='city'?(s.cities||[]).some(c=>c.id===t.id):t.type==='place'?(s.map||[]).some(m=>`${m.x},${m.y}`===t.id):false);}
function valid(s,n){return obj(n)&&text(n.id,200)&&Number.isInteger(n.year)&&n.year>=1&&n.year<=s.year&&KINDS.has(n.kind)&&text(n.title,250)&&typeof n.detail==='string'&&n.detail.length<=1000&&[1,2,3].includes(n.priority)&&typeof n.read==='boolean'&&validTarget(s,n.target);}
export function ensureNotices(s,{validate=false}={}){
  if(s.notices===undefined){s.notices=[];return s.notices;}
  if(!Array.isArray(s.notices)||s.notices.length>LIMIT||s.notices.some(n=>!valid(s,n))||new Set(s.notices.map(n=>n.id)).size!==s.notices.length)throw new Error('Saved household notices are invalid.');
  return s.notices;
}
/** Reading a notice never changes campaign state, rewards, or the RNG. */
export function noticesView(s){return (Array.isArray(s.notices)?s.notices:[]).map(n=>({...n,target:{...n.target}})).sort((a,b)=>Number(a.read)-Number(b.read)||b.priority-a.priority||b.year-a.year);}
export function markNoticeRead(s,id){const n=s.notices?.find(n=>n.id===id);if(!n||n.read)return false;n.read=true;return true;}
function hash(value){let h=2166136261;for(const c of value){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
/** Record observable outcomes after a resolved action; before is its state snapshot. */
export function recordNotices(s,before){
  ensureNotices(s);if(!before)return s.notices;
  if(s.knowledge?.state){const view=knowledgeView(s),old=knowledgeView(before);delete view.knowledge;delete old.knowledge;view.notices=s.notices;recordNotices(view,old);s.notices=view.notices;return s.notices;}
  function add(kind,title,detail,to,priority=2,stamp=''){
    if(!validTarget(s,to))return;
    const id=`notice-${s.year}-${hash(JSON.stringify([kind,to,title,detail,stamp]))}`;
    if(s.notices.some(n=>n.id===id))return;
    s.notices.unshift({id,year:s.year,kind,title:title.slice(0,250),detail:detail.slice(0,1000),priority,target:to,read:false});
  }
  const dismiss=(kind,id,match=()=>true)=>{for(const n of s.notices)if(n.kind===kind&&n.target.id===id&&match(n))n.read=true;};
  if(before.event&&!s.event)for(const n of s.notices)if(n.kind==='decision'&&n.title===before.event.title)n.read=true;
  const oldPeople=new Map((before.people||[]).map(p=>[p.id,p]));
  for(const p of s.people||[]){
    const old=oldPeople.get(p.id),to=target('person',p.id);
    if(!old){if(alive(p))add('family',`${p.name} joins the household`,`A new family member, age ${p.age}. Meet them and guide their future.`,to);continue;}
    if(old.role!=='Deceased'&&p.role==='Deceased'){add('family',`${p.name} is remembered`,`${p.deathCause ? `Died in Year ${p.diedYear}: ${p.deathCause}. ` : ''}Their deeds remain in the family chronicle.`,to,3);continue;}
    if(!alive(p))continue;
    if(p.claim&&['settled','exiled'].includes(p.claim.stage)&&old.claim&&!['settled','exiled'].includes(old.claim.stage))dismiss('claim',p.id,n=>!n.title.includes('rebellion ends'));
    if(p.age>=18&&old.age<18)add('family',`${p.name} comes of age`,'Adult appointments, marriage and inheritance are now possible.',to);
    else if(p.age>=16&&old.age<16)add('family',`${p.name} can be named heir`,'They may be designated now and inherit from age 18.',to);
    const improved=Object.keys(p.attrs||{}).filter(k=>Number(p.attrs[k])>Number(old.attrs?.[k]));
    if(improved.length)add('learning',`${p.name} learns and grows`,improved.map(k=>`${k}: ${old.attrs[k]} → ${p.attrs[k]}`).join(' · '),to,1);
    if(p.role!==old.role&&!['Ruler','Rebel','Deceased'].includes(p.role))add('appointment',`${p.name} has a new responsibility`,`Their role is now ${p.role}.`,to,1);
    if(p.spouse&&!old.spouse)add('family',`${p.name} marries`,`${s.people.find(q=>q.id===p.spouse)?.name||'A new partner'} joins their family story.`,to);
    if(p.role==='Rebel'&&old.role!=='Rebel')add('claim',`${p.name} raises a rival banner`,'Their claim has become an open rebellion. Negotiation is still possible.',to,3);
    else if(p.claim&&p.claim.stage!==old.claim?.stage&&['petition','ultimatum'].includes(p.claim.stage))add('claim',p.claim.stage==='ultimatum'?`${p.name} issues an ultimatum`:`${p.name} makes a demand`,`${p.claim.supporters} supporters. Open their claim to inspect the demand and available responses.`,to,3,p.claim.stage);
    else if(p.warned&&!old.warned)add('claim',`${p.name} gathers supporters`,'Inspect their demands and relationships before the dispute escalates.',to,3);
    else if(old.role==='Rebel'&&p.role!=='Rebel')add('claim',`${p.name}’s rebellion ends`,p.exiled?'The claimant has left the realm.':'Review the settlement and their place in the household.',to,2);
  }
  for(const goal of s.personalGoals?.goals||[]){
    const old=before.personalGoals?.goals?.find(g=>g.personId===goal.personId),p=s.people.find(p=>p.id===goal.personId);if(!p)continue;
    const title=personalGoalsView(s,p.id)?.goal?.title||'Personal ambition';
    if(goal.claimedYear!==null&&goal.claimedYear!==undefined&&old?.claimedYear!==goal.claimedYear){dismiss('goal',p.id,n=>n.title.endsWith('reaches their goal'));add('goal',`${p.name} fulfils an ambition`,`${title}. Their reward and memory have been recorded.`,target('person',p.id),2,'claimed');}
    else if(goal.readyYear!==null&&goal.readyYear!==undefined&&old?.readyYear!==goal.readyYear)add('goal',`${p.name} reaches their goal`,`${title}. Open their character page to claim the reward.`,target('person',p.id),2,'ready');
  }
  if(s.ruler!==before.ruler){const p=s.people.find(p=>p.id===s.ruler);if(p)add('succession',`${p.name} carries the banner`,`Generation ${s.generation} begins. Review the household and the new ruler’s inheritance.`,target('person',p.id),3);}
  const oldCities=new Map((before.cities||[]).map(c=>[c.id,c]));
  for(const c of s.cities||[]){
    const old=oldCities.get(c.id),to=target('city',c.id);
    if(!old||!(visible(s,c)||visible(before,old)))continue;
    if(c.owner!==old.owner)add('capture',c.owner==='you'?`${c.name} joins your realm`:old.owner==='you'?`${c.name} is lost`:`A new banner over ${c.name}`,c.owner==='you'?'Review its governor, projects and defences.':old.owner==='you'?'Your household no longer controls this settlement.':'The settlement has changed hands.',to,3,`${old.owner}:${c.owner}`);
    if(isCore(s)&&c.owner==='you'&&old.owner==='you'&&c.guard<old.guard)add('capture',`${c.name} is under attack`,`${c.guard} garrison left. March a banner there before it falls.`,to,3,c.guard);
    if(c.owner==='you')for(const id of s.realm?.towns?.[c.id]?.built||[]){if(before.realm?.towns?.[c.id]?.project?.id===id&&!(before.realm.towns[c.id].built||[]).includes(id))add('project',`${c.name} completes its ${BUILDINGS.find(b=>b.id===id)?.name||id}`,'The completed project now benefits this town while it remains under your banner.',to,2,id);}
  }
  if(s.event&&(!before.event||s.event.id!==before.event.id||s.year!==before.year))add('decision',s.event.title||'A household decision awaits','Open the Journal to resolve this year’s household event.',target('panel','journal'),2,s.event.id||'event');
  const story=s.stories?.active,oldStory=before.stories?.active;
  if(story&&(!oldStory||story.id!==oldStory.id||story.stage!==oldStory.stage))add('decision','A chapter of your realm unfolds','The Journal contains the next part of this story.',target('panel','journal'),1,`${story.id}:${story.stage}`);
  for(const m of missionsView(s))if(!before.missions?.open?.some(o=>o.id===m.id))add('mission',m.title,`${m.text} Reward: ${m.reward}. ${m.deadline}.`,place(m),2,m.id);
  if(isCore(s))for(const p of s.pois||[])if(p.type==='ruin'&&!p.done&&before.pois?.find(o=>o.id===p.id)?.done&&visible(s,p))add('mission',`${p.name} is open again`,'A new way down, and stronger guards.',place(p),2);
  const race=valleyRace(s);
  if(s.campaign.race&&s.campaign.race.houseId!==before.campaign?.race?.houseId)add('decision',`${race.leader.name} is winning the valley`,`They hold ${race.leader.towns} of ${race.total} towns. At ${race.target} the campaign is lost. Take a town from them.`,target('panel','diplomacy'),3,'race');
  if(isAlarmed(s)&&!isAlarmed(before))add('decision','The other houses are alarmed','They raise banners faster and march on you while you hold 4 towns or more. Buy a truce here, or be ready to fight.',target('panel','diplomacy'),3,'alarm');
  if(s.year!==before.year)add('year',`Year ${s.year}: the realm’s outlook`,`Treasury ${Math.floor(before.gold)} → ${Math.floor(s.gold)} gold. ${s.cities.filter(c=>c.owner==='you').length} friendly settlements. Review projects, weather and the council.`,target('panel','realm'),1);
  s.notices=s.notices.slice(0,LIMIT);
  return s.notices;
}
