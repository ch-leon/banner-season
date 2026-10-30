import {remainingRoleActions,remainingPersonalActions,checkpointRoleTime,bindRoleTime} from './action-time.mjs';
export {remainingRoleActions} from './action-time.mjs';
// Integration boundary: personal evidence chooses an action; actual authority
// validates execution. This module never renders live remote information.
import {person,distance,clamp,note,canPlay} from './core.mjs';
import {createInitiative,validInitiative,initiativeAction,applyInitiativeAction,rejectInitiativeAction,resetInitiativeYear,grantInitiativeFunds,refundInitiativeFunds,pauseInitiative,resumeInitiative} from './initiatives.mjs';
import {personLocation,remotePerson,observe,beginObservation,endObservation,observeCharacterKnowledge,characterKnowledgeView,ordinaryReportDelay} from './knowledge.mjs';
import {activeIllness} from './illness.mjs';

const living=p=>p&&!['Deceased','Rebel','Exiled'].includes(p.role)&&!p.exiled;
import {adultInitiativeEligible,personalActivityEligible,personalAccountRetained,mentorEligible,pupilEligible,activeTutor,assignedTutor,hasTutoringAuthority} from './personal-activity.mjs';
export {adultInitiativeEligible} from './personal-activity.mjs';
function remainingPersonalTime(s,p){return Math.min(p.initiative?.actor.year===s.year?p.initiative.actor.ap:4,remainingPersonalActions(s,p));}
/** A real local course may be the first action after interrupted annual work. */
export function refreshPersonalActivityTime(s,p){
  const r=p?.initiative;if(!r||r.status==='ended'||r.actor.year>=s.year)return false;
  checkpointRoleTime(s,p);resetInitiativeYear(r,s.year);
  r.actor.ap=Math.min(r.actor.ap,remainingPersonalActions(s,p));
  bindRoleTime(s,p,'personal',p.id,r.actor);return true;
}
export function anchorPersonalActivity(s,p,location){
  if(!location)return false;
  checkpointRoleTime(s,p);
  if(!p.initiative){p.initiative=createInitiative(s.year,location,{attribute:p.education||'leadership'});p.initiative.status='paused';}
  const r=p.initiative;r.actor.x=location.x;r.actor.y=location.y;
  if(r.status==='ended'&&living(p))r.status='paused';
  if(r.actor.year<s.year)resetInitiativeYear(r,s.year);
  r.actor.ap=remainingPersonalTime(s,p);bindRoleTime(s,p,'personal',p.id,r.actor);return true;
}
export function startPersonalActivity(s,p){
  if(!personalActivityEligible(s,p)&&!pupilEligible(s,p))return false;
  const location=personLocation(s,p.id);if(!location)return false;
  checkpointRoleTime(s,p);
  if(!p.initiative)p.initiative=createInitiative(s.year,location,{attribute:p.education||'leadership'});
  else if(p.initiative.status==='ended')p.initiative.status='paused';
  const r=p.initiative;
  if(r.actor.year<s.year)resetInitiativeYear(r,s.year);
  r.actor.ap=remainingPersonalTime(s,p);
  if(r.status==='paused')resumeInitiative(r,s.year);
  bindRoleTime(s,p,'personal',p.id,r.actor);return true;
}
function start(s,p){if(p.initiative||!adultInitiativeEligible(s,p))return false;return startPersonalActivity(s,p);}
/** Called only at creation or BEFORE a real action, never during migration/read. */
export function initializeAdultInitiatives(s){
  for(const p of s.people)if(!p.initiative&&adultInitiativeEligible(s,p)){
    const t=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});try{start(s,p);}finally{endObservation(s,t,'An adult begins a bounded independent activity.');}
  }
}
export function refreshAdultInitiatives(s){
  for(const p of s.people)if(p.initiative&&p.initiative.status!=='ended'){
    const t=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});try{
      if(p.initiative.actor.year<s.year){checkpointRoleTime(s,p);resetInitiativeYear(p.initiative,s.year);p.initiative.actor.ap=remainingPersonalTime(s,p);if(personalAccountRetained(s,p))bindRoleTime(s,p,'personal',p.id,p.initiative.actor);}
    }finally{endObservation(s,t,'Annual personal activity time account.');}
  }
  initializeAdultInitiatives(s);
}
/** Local handoff/terminal cleanup preserves position and never refills time. */
export function stopAdultInitiative(s,p,{ended=false,pair=true}={}){
  if(pair)endPersonalPair(s,p);
  const r=p?.initiative;if(!r||r.status==='ended')return 0;
  if(r.actor.year<s.year){if(s.actionTime?.[p.id]?.pool?.kind==='personal')checkpointRoleTime(s,p);r.actor.year=s.year;}
  if(r.status==='active')pauseInitiative(r,s.year);
  const returned=refundInitiativeFunds(r,s.year);s.gold+=returned;if(ended)r.status='ended';return returned;
}
/** Execution closes immediately, but a distant partner retains their last-known
 * intention and reserve until the termination message arrives. This private
 * envelope is never part of a received person, report, or treasury projection. */
function settlePairMember(s,member,closure){
  const observation=beginObservation(s,{source:member.id,location:personLocation(s,member.id)});
  try{
    delete s.mentoringNotices?.[member.id];
    const r=member.initiative;if(!r)return;
    if(member.id===closure.mentorId&&r.tutoring?.pupilId===closure.pupilId)r.tutoring.status='ended';
    if(member.id===closure.pupilId)r.tutorId=null;
    checkpointRoleTime(s,member);
    if(r.actor.year<s.year){resetInitiativeYear(r,s.year);r.actor.ap=Math.min(r.actor.ap,remainingPersonalActions(s,member));}
    stopAdultInitiative(s,member,{pair:false});
    bindRoleTime(s,member,'personal',member.id,r.actor);
    note(s,`${member.name} settles their own supervised activity account; unused personal funds return, with time, position and earned history retained.`,'initiative');
  }finally{endObservation(s,observation,`${member.name}'s own supervised activity account closes after learning that the arrangement has ended.`);}
}
export function receiveMentoringNotice(s,p){
  const pending=s.mentoringNotices?.[p?.id];if(!pending)return false;
  settlePairMember(s,p,pending);return true;
}
export function deliverMentoringNotices(s){
  for(const [id,notice] of Object.entries(s.mentoringNotices||{}))if(notice.arrivalYear<=s.year){
    const p=person(s,id);if(p)receiveMentoringNotice(s,p);
  }
}
function endPersonalPair(s,p){
  // An explicit new duty or terminal transition settles this person's own old
  // intention once, even if the earlier notice has not yet reached them.
  receiveMentoringNotice(s,p);
  const mentor=p?.initiative?.tutoring?.status==='active'?p:assignedTutor(s,p?.id);
  if(!mentor||s.mentoringNotices?.[mentor.id])return;
  const pupil=person(s,mentor.initiative.tutoring.pupilId);
  if(!pupil)return;
  const closure={mentorId:mentor.id,pupilId:pupil.id,sourceId:p.id,eventYear:s.year,
    arrivalYear:s.year+ordinaryReportDelay(s,personLocation(s,p.id),p.id)};
  const sourceAt=personLocation(s,p.id);
  for(const member of [mentor,pupil]){
    const at=personLocation(s,member.id);
    if(member.id===p.id||sourceAt&&at&&distance(sourceAt,at)<=2)settlePairMember(s,member,closure);
    else {s.mentoringNotices??={};s.mentoringNotices[member.id]=closure;}
  }
}
export function reconcileMentoring(s){
  deliverMentoringNotices(s);
  for(const [id,notice] of Object.entries(s.mentoringNotices||{})){
    const p=person(s,id);
    if(notice.pupilId===id&&!pupilEligible(s,p)||notice.mentorId===id&&!mentorEligible(s,p)){
      receiveMentoringNotice(s,p);
      if(adultInitiativeEligible(s,p)){
        const t=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});
        try{startPersonalActivity(s,p);}finally{endObservation(s,t,'An adult retains their own account after leaving supervised childhood.');}
      }
    }
  }
  for(const mentor of s.people)if(mentor.initiative?.tutoring?.status==='active'&&!s.mentoringNotices?.[mentor.id]){
    const pupil=person(s,mentor.initiative.tutoring.pupilId);
    if(!mentorEligible(s,mentor)||!pupilEligible(s,pupil)){
      // The person whose circumstances changed is the originating witness.
      endPersonalPair(s,!mentorEligible(s,mentor)?mentor:pupil);
      if(adultInitiativeEligible(s,pupil)&&pupil.initiative?.status==='paused'){
        const t=beginObservation(s,{source:pupil.id,location:personLocation(s,pupil.id)});
        try{startPersonalActivity(s,pupil);}finally{endObservation(s,t,'An adult continues with the same personal account and remaining time.');}
      }
    }
  }
}
function validateMentoringNotices(s){
  const notices=s.mentoringNotices;if(notices===undefined)return;
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const fail=()=>{throw Error('Saved mentoring termination notice is invalid.');};
  if(!object(notices)||Object.keys(notices).length>s.people.length)fail();
  for(const [id,n] of Object.entries(notices)){
    if(!object(n)||Object.keys(n).length!==5||Object.keys(n).some(k=>!['mentorId','pupilId','sourceId','eventYear','arrivalYear'].includes(k)))fail();
    const recipient=person(s,id),mentor=person(s,n.mentorId),pupil=person(s,n.pupilId),source=person(s,n.sourceId);
    if(!recipient||!mentor||!pupil||!source||mentor===pupil||id===n.sourceId||![n.mentorId,n.pupilId].includes(id)||![n.mentorId,n.pupilId].includes(n.sourceId)||!Number.isInteger(n.eventYear)||n.eventYear<1||n.eventYear>s.year||!Number.isInteger(n.arrivalYear)||n.arrivalYear<n.eventYear+1||n.arrivalYear>n.eventYear+2)fail();
    if(!living(recipient)||recipient.id===s.ruler||recipient.initiative?.status!=='active'||!source.initiative)fail();
    if(id===n.mentorId){
      if(!mentorEligible(s,mentor)||mentor.initiative.tutoring?.status!=='active'||mentor.initiative.tutoring.pupilId!==n.pupilId||pupilEligible(s,pupil)&&pupil.initiative.status==='active'&&!activeTutor(s,pupil.id)&&!s.mentoringNotices?.[pupil.id])fail();
    }else if(!pupilEligible(s,pupil)||!mentor.initiative.tutoring||activeTutor(s,id)||Object.hasOwn(pupil.initiative,'tutorId')&&pupil.initiative.tutorId!==mentor.id||mentor.initiative.tutoring.status==='active'&&mentor.initiative.tutoring.pupilId===id)fail();
  }
  // Every termination has an originating settled participant. An actor consumes
  // their own notice before sending another, so recipient -> source chains can
  // never cycle. Per-envelope checks alone let forged pairs justify each other.
  const done=new Set();
  for(const id of Object.keys(notices)){
    const path=new Set();let cursor=id;
    while(notices[cursor]&&!done.has(cursor)){
      if(path.has(cursor))fail();path.add(cursor);
      const n=notices[cursor],next=notices[n.sourceId];
      if(next&&next.eventYear<n.eventYear)fail();
      cursor=n.sourceId;
    }
    for(const visited of path)done.add(visited);
  }
}
/** Paid reconciliation or explicit recovery reopens the same record, never a new allowance.
 * Rebel banners receive the annual army pool; any time they used before the
 * agreement also belongs to this person's shared annual account. */
export function restoreAdultInitiative(s,p,{formerBanner=null,activate=false}={}){
  if(!living(p)||p.id===s.ruler)return false;
  const time=checkpointRoleTime(s,p);
  if(formerBanner)s.actionTime[p.id].spent=Math.min(s.settings.actions,time.spent+Math.max(0,s.settings.actions-formerBanner.ap));
  const r=p.initiative;if(!r||r.status!=='ended')return false;
  if(formerBanner){r.actor.x=formerBanner.x;r.actor.y=formerBanner.y;}
  r.status='paused';
  if(r.actor.year<s.year)resetInitiativeYear(r,s.year);
  // Terminal cleanup may have dated an old exhausted actor at the new year.
  // The settled account, not that inactive placeholder, owns current-year time.
  r.actor.ap=formerBanner?remainingPersonalActions(s,p):remainingPersonalTime(s,p);
  if(activate&&personalActivityEligible(s,p))resumeInitiative(r,s.year);
  bindRoleTime(s,p,'personal',p.id,r.actor);
  return true;
}
export function validateAdultInitiatives(s,{knowledgeProjection=false}={}){
  if(!knowledgeProjection)validateMentoringNotices(s);
  const pupils=new Set();
  for(const p of s.people){
    const r=p.initiative;
    if(!validInitiative(r,s.year,{mapSize:s.mapSize,peopleIds:s.people.map(p=>p.id),townIds:s.cities.map(c=>c.id),personId:p.id}))throw Error('Saved adult activity is invalid.');
    if(!knowledgeProjection&&r?.tutorId!=null&&(r.status!=='active'||!pupilEligible(s,p)||!activeTutor(s,p.id)&&s.mentoringNotices?.[p.id]?.mentorId!==r.tutorId))throw Error('Saved mentoring authority is invalid.');
    if(!knowledgeProjection&&r?.tutoring?.status==='active'&&!s.mentoringNotices?.[p.id]){
      const pupil=person(s,r.tutoring.pupilId);
      if(!hasTutoringAuthority(s,p)||pupils.has(pupil.id))throw Error('Saved mentoring authority is invalid.');
      pupils.add(pupil.id);
    }
    if(!knowledgeProjection&&r&&((!living(p)||p.id===s.ruler)&&r.status!=='ended'||r.status==='active'&&!personalAccountRetained(s,p)))throw Error('Saved adult activity authority is invalid.');
  }
}
function actionInfo(s,p,action){
  const r=p?.initiative,cost={court:1,gold:action==='fund10'?10:action==='fund20'?20:0},deny=reason=>({allowed:false,reason,cost});
  if(!canPlay(s)||!adultInitiativeEligible(s,p))return deny('Only an unassigned adult without an army, office or expedition can manage personal activity.');
  if(remotePerson(s,p.id))return deny('This relative is physically away. Their ordinary visit returns home; await a dated account and their return before court decisions.');
  if(s.court<1)return deny('Requires 1 court decision.');
  if(r?.status==='ended'&&action!=='resume')return deny('This activity has ended. Resume it before other activity decisions.');
  if(['fund10','fund20'].includes(action)){
    if(r?.status==='ended')return deny('This activity has ended.');
    if((r?.funds||0)+cost.gold>40)return deny('At most 40 unspent gold may be reserved for this adult.');
    if(s.gold<cost.gold)return deny(`Requires ${cost.gold} actual gold and 1 court decision.`);
  }else if(action==='pause'){
    if(r&&r.status!=='active')return deny('This activity is already paused or ended.');
  }else if(action==='resume'){
    if(!['paused','ended'].includes(r?.status))return deny('Only a paused or previously ended activity can resume.');
  }else if(action==='decline'){
    if(r?.proposal?.status!=='pending')return deny('There is no pending responsibility proposal.');
  }else return deny('Choose a supported activity decision.');
  return {allowed:true,reason:cost.gold?`${cost.gold} gold reserved, 1 court decision. No extra personal AP.`:action==='pause'?'1 court decision. Pause in place and return unused funds.':action==='resume'?'1 court decision. Resume with remaining personal AP.':'1 court decision. Decline once; this creates a dated grievance.',cost};
}
export function initiativeView(s,id){
  const p=person(s,id);return {record:p?.initiative?structuredClone(p.initiative):null,eligible:adultInitiativeEligible(s,p),reason:adultInitiativeEligible(s,p)?'Ordinary adult activity uses finite personal time and only reserved funds.':'Unassigned adults develop their own activities; appointed roles and children are separate.',actions:Object.fromEntries(['fund10','fund20','pause','resume','decline'].map(a=>[a,actionInfo(s,p,a)]))};
}
export function manageInitiative(s,id,action){
  const p=person(s,id),info=actionInfo(s,p,action);if(!info.allowed)return false;
  return observe(s,()=>{
    start(s,p);const r=p.initiative;
    if(action==='resume'&&r.status==='ended')restoreAdultInitiative(s,p);
    if(r.actor.year<s.year){checkpointRoleTime(s,p);resetInitiativeYear(r,s.year);r.actor.ap=remainingPersonalTime(s,p);bindRoleTime(s,p,'personal',p.id,r.actor);}
    if(action.startsWith('fund')){if(!grantInitiativeFunds(r,info.cost.gold,s.year))return false;s.gold-=info.cost.gold;}
    if(action==='pause')stopAdultInitiative(s,p);
    if(action==='resume'){checkpointRoleTime(s,p);r.actor.ap=remainingPersonalTime(s,p);if(!resumeInitiative(r,s.year))return false;bindRoleTime(s,p,'personal',p.id,r.actor);}
    if(action==='decline'){
      r.proposal.status='declined';p.resentment=clamp(p.resentment+8);p.grievances.push({year:s.year,reason:`My request to govern ${s.cities.find(c=>c.id===r.proposal.townId)?.name||'the requested town'} was declined`,resolved:false});p.grievances=p.grievances.slice(-12);
    }
    s.court--;note(s,`${p.name}: ${action.startsWith('fund')?`${info.cost.gold} gold reserved for personal activity`:action==='pause'?'independent activity paused; unused allowance returned':action==='resume'?'independent activity resumed without new time':'responsibility request declined; a concrete grievance recorded'}.`,'initiative');return true;
  },{remote:false});
}
export function adultInitiativesHaveTime(s){return s.people.some(p=>adultInitiativeEligible(s,p)&&p.initiative?.status==='active'&&p.initiative.actor.ap>0);}
function consumeWait(r,year,reason){
  if(r.actor.ap<1)return false;r.actor.ap--;r.history.push({year,action:'wait',reason,result:'One personal action spent without a reward or new authority.',ap:1,cost:0});r.history=r.history.slice(-20);return true;
}
export function adultInitiativeStep(s){
  const rulerId=s.ruler,generation=s.generation;
  initializeAdultInitiatives(s);
  for(const p of [...s.people].sort((a,b)=>a.id.localeCompare(b.id))){
    if(!canPlay(s)||s.ruler!==rulerId||s.generation!==generation)break;
    if(!adultInitiativeEligible(s,p)||p.initiative?.status!=='active'||p.initiative.actor.ap<1)continue;
    const r=p.initiative,t=beginObservation(s,{source:p.id,location:r.actor});
    try{
      observeCharacterKnowledge(s,p.id);const known=characterKnowledgeView(s,p.id);known.self=structuredClone(p);
      const goal=s.personalGoals?.goals.find(g=>g.personId===p.id);
      const action=initiativeAction(r,{year:s.year,known,selfGoal:goal});
      if(activeIllness(p)||p.injury>0||!action){consumeWait(r,s.year,activeIllness(p)||p.injury?'Recovers rather than training or travelling while unwell.':'No useful affordable activity is supported by personal knowledge.');continue;}
      if(action.kind==='travel'){
        const tile=s.map.find(t=>t.x===action.x&&t.y===action.y),hostile=s.enemies.some(e=>e.hp>0&&e.x===action.x&&e.y===action.y),town=s.cities.find(c=>c.x===action.x&&c.y===action.y);
        if(!tile||['water','mountain'].includes(tile.terrain)||hostile||town&&town.owner!=='you'||(tile.terrain==='forest'&&!tile.road?2:1)!==action.ap){rejectInitiativeAction(r,action,s.year,'The attempted route was unavailable; time was spent and the visit adapts toward home.');observeCharacterKnowledge(s,p.id);continue;}
      }
      if(action.kind==='visit'){
        const target=person(s,action.targetId),at=target&&personLocation(s,target.id);
        if(!living(target)||!at||distance(at,r.actor)!==0){consumeWait(r,s.year,'The recorded contact is not physically present; no bond or reward is granted.');r.activity='return';r.targetId=null;observeCharacterKnowledge(s,p.id);continue;}
      }
      const outcome=applyInitiativeAction(r,action,s.year);if(!outcome.changed)continue;
      if(outcome.skill)p.attrs[outcome.skill.attribute]=Math.min(12,p.attrs[outcome.skill.attribute]+outcome.skill.amount);
      if(outcome.bond){const target=person(s,outcome.bond.personId);p.bonds[target.id]=clamp((p.bonds[target.id]||0)+outcome.bond.amount,-100,100);target.bonds[p.id]=clamp((target.bonds[p.id]||0)+outcome.bond.amount,-100,100);}
      if(outcome.deed&&!p.deeds.includes(outcome.deed))p.deeds.push(outcome.deed);
      if(outcome.skill||outcome.bond||outcome.proposal||outcome.arrived)note(s,`${p.name}: ${r.history.at(-1).result}`,'initiative');
      observeCharacterKnowledge(s,p.id);
    }finally{endObservation(s,t,`${p.name}: ${r.history.at(-1)?.reason||'Personal activity account.'} ${r.history.at(-1)?.result||''}`);}
  }
}
