// Supervised childhood uses the same personal actor and annual action account
// as later adult initiative. No second time pool or remote court authority.
import {person,distance,clamp,note,canPlay} from './core.mjs';
import {mentorEligible,pupilEligible,activeTutor,hasTutoringAuthority,receivedActivityView,receivedTutoring} from './personal-activity.mjs';
import {startPersonalActivity,stopAdultInitiative,deliverMentoringNotices,receiveMentoringNotice} from './adult-initiative.mjs';
import {applyInitiativeAction,grantInitiativeFunds} from './initiatives.mjs';
import {personLocation,remotePerson,observe,beginObservation,endObservation,observeCharacterKnowledge,characterKnowledgeView} from './knowledge.mjs';
import {activeIllness} from './illness.mjs';

const copy=structuredClone;
const pair=p=>p?.initiative?.tutoring;
const active=p=>pair(p)?.status==='active';
const position=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y);
const together=(a,b)=>position(a)&&position(b)&&distance(a,b)===0;
const friendlyTown=(towns,at)=>(towns||[]).find(t=>t.owner==='you'&&position(t)&&distance(t,at)<=1);
const otherMentor=(s,pupilId,mentorId)=>receivedActivityView(s)?[activeTutor(s,pupilId)].find(p=>p&&p.id!==mentorId):s.people.find(p=>p.id!==mentorId&&pair(p)?.pupilId===pupilId&&hasTutoringAuthority(s,p));
const well=p=>p&&!p.injury&&!activeIllness(p);

/** Read-only. UI callers pass their received projection, never the world. */
export function mentoringInfo(s,mentorId,pupilId,{priority='lessons',budget=10}={}){
  const mentor=person(s,mentorId),pupil=person(s,pupilId),cost={court:1,gold:budget};
  const deny=reason=>({allowed:false,reason,cost});
  if(!canPlay(s))return deny('This campaign has ended.');
  if(!mentorEligible(s,mentor))return deny('Choose an available mentor aged 35 or older, without an army, office or expedition.');
  if(!pupilEligible(s,pupil))return deny('Choose an available child aged 6–17 without adult authority.');
  if(!['lessons','bonds'].includes(priority)||![0,10,20].includes(budget))return deny('Choose lessons or local visits, and a reserve of 0, 10 or 20 gold.');
  if(remotePerson(s,mentor.id)||remotePerson(s,pupil.id))return deny('Both mentor and child must be physically present at court to agree or revise this activity.');
  const at=personLocation(s,mentor.id),childAt=personLocation(s,pupil.id);
  if(!together(at,childAt)||!friendlyTown(s.cities,at))return deny('Mentor and child must be together at the same friendly settlement.');
  const evidence=receivedActivityView(s)?receivedTutoring(s,pupil.id):null;
  const confirmation=!Object.hasOwn(pupil.initiative||{},'tutorId')&&active(mentor)&&pair(mentor).pupilId===pupil.id&&(evidence?.ambiguous?evidence.records.some(p=>p.id===mentorId):activeTutor(s,pupil.id)?.id===mentorId);
  if(evidence?.ambiguous&&!confirmation)return deny('The received mentoring accounts conflict. Confirm an existing recorded agreement with its mentor and pupil at court first.');
  if(otherMentor(s,pupil.id,mentor.id))return deny('This child already has an active mentor. End that arrangement first.');
  if(s.court<1)return deny('Requires 1 court decision.');
  if(!Number.isFinite(s.gold)||s.gold<budget)return deny(`Requires ${budget} actual gold and 1 court decision.`);
  if((pupil.initiative?.funds||0)+budget>40)return deny('A child may hold at most 40 unspent lesson gold.');
  if(!confirmation&&activeTutor(s,pupil.id)?.id===mentor.id&&pair(mentor).priority===priority&&budget===0)return deny('This arrangement is already active; revising it must change the priority or reserve funds.');
  return {allowed:true,cost,confirmation,reason:`${confirmation?'Confirm the recorded agreement together at court. ':''}1 court decision; ${budget} gold reserved for ${pupil.name}. Lessons use 2 personal AP each and 5 reserved gold, or free practice when unfunded. Local visits use 1 AP each. No new annual time.`};
}

function install(s,mentorId,pupilId,priority,budget){
  const mentor=person(s,mentorId),pupil=person(s,pupilId);
  const existing=pair(mentor),samePair=activeTutor(s,pupilId)?.id===mentorId;
  if(existing?.status==='active'&&!samePair)stopAdultInitiative(s,mentor);
  receiveMentoringNotice(s,mentor);receiveMentoringNotice(s,pupil);
  startPersonalActivity(s,mentor);startPersonalActivity(s,pupil);
  if(mentor.initiative?.status!=='active'||pupil.initiative?.status!=='active')return false;
  mentor.initiative.tutoring={pupilId,priority,startedYear:samePair?existing.startedYear:s.year,status:'active'};
  pupil.initiative.tutorId=mentorId;
  if(budget&&!grantInitiativeFunds(pupil.initiative,budget,s.year))return false;
  s.gold-=budget;s.court--;return true;
}

export function appointMentor(s,mentorId,pupilId,options={}){
  const priority=options.priority??'lessons',budget=options.budget??10;
  if(!mentoringInfo(s,mentorId,pupilId,{priority,budget}).allowed)return false;
  // Preflight both participants before any time, treasury or record mutation.
  // A rejected handoff cannot leave one half of an arrangement behind.
  if(!install(copy(s),mentorId,pupilId,priority,budget))return false;
  return observe(s,()=>{
    if(!install(s,mentorId,pupilId,priority,budget))return false;
    const mentor=person(s,mentorId),pupil=person(s,pupilId);
    note(s,`${mentor.name} will mentor ${pupil.name} in ${pupil.initiative.attribute}, prioritizing ${priority==='bonds'?'supervised local community visits':'lessons'}. ${budget} gold reserved; both retain their remaining personal time.`,'initiative');
    observeCharacterKnowledge(s,mentorId);observeCharacterKnowledge(s,pupilId);return true;
  },{remote:false});
}

export function endMentoringInfo(s,mentorId){
  const mentor=person(s,mentorId),pupil=person(s,pair(mentor)?.pupilId),cost={court:1,gold:0};
  const deny=reason=>({allowed:false,reason,cost});
  if(!canPlay(s)||!active(mentor))return deny('There is no active mentoring arrangement.');
  if(receivedActivityView(s)&&pupil?.initiative&&!Object.hasOwn(pupil.initiative,'tutorId')&&activeTutor(s,pupil.id)?.id!==mentorId)return deny('This older or ambiguous account does not establish the current agreement. Confirm the existing pair together at court first.');
  if(pupil?.initiative&&Object.hasOwn(pupil.initiative,'tutorId')&&pupil.initiative.tutorId!==mentorId)return deny('The pupil’s latest agreement no longer names this mentor.');
  if(!mentorEligible(s,mentor)||!pupilEligible(s,pupil))return deny('This arrangement is no longer available.');
  if(remotePerson(s,mentorId)||remotePerson(s,pupil.id))return deny('Both participants must return to court before changing their arrangement.');
  if(s.court<1)return deny('Requires 1 court decision.');
  return {allowed:true,cost,reason:'1 court decision. End in place and return unused lesson funds; history, position and spent time remain.'};
}

export function endMentoring(s,mentorId){
  if(!endMentoringInfo(s,mentorId).allowed)return false;
  return observe(s,()=>{
    const mentor=person(s,mentorId),pupil=person(s,pair(mentor).pupilId);
    stopAdultInitiative(s,mentor);s.court--;
    note(s,`${mentor.name} and ${pupil.name} end their supervised activity in place. Unspent lesson funds return to the court; earned experience and consumed time remain.`,'initiative');
    observeCharacterKnowledge(s,mentorId);observeCharacterKnowledge(s,pupil.id);return true;
  },{remote:false});
}

export function mentoringView(s,mentorId){
  const mentor=person(s,mentorId),record=pair(mentor),pupilId=record?.pupilId||null;
  return {record:record?copy(record):null,pupilId,pupil:person(s,pupilId)?copy(person(s,pupilId)):null,eligible:mentorEligible(s,mentor),
    candidates:s.people.filter(p=>pupilEligible(s,p)).map(p=>({id:p.id,name:p.name,age:p.age})),actions:{end:endMentoringInfo(s,mentorId)}};
}

/** Pure decision boundary. Only the mentor's witnessed/received people and town
 * facts enter here; execution separately checks real presence and affordability. */
export function mentoringDecision(record,{year,known={}}={}){
  if(record?.status!=='active'||record.actor?.year!==year||record.actor.ap<1||record.tutoring?.status!=='active')return null;
  const child=(known.people||[]).find(p=>p.id===record.tutoring.pupilId),self=known.self;
  const waiting=reason=>({kind:'wait',ap:1,cost:0,reason});
  if(!self||!well(self))return waiting('The mentor rests while unwell; there is no lesson or reward.');
  if(!child||child.present===false||child.role!=='Child'||child.age<6||child.age>=18||!together(record.actor,child)||!friendlyTown(known.towns||known.cities,record.actor))return waiting('Current personal evidence does not establish a child together with the mentor at a friendly settlement.');
  const r=child.initiative;
  if(!r||r.status!=='active'||r.actor.year!==year||r.actor.ap<1||!well(child))return waiting('The pupil has no available supervised time or needs rest.');
  if(record.tutoring.priority==='bonds'&&r.lastVisitYear!==year)return {kind:'visit',ap:1,cost:0,targetId:self.id,reason:'A supervised local community visit at the shared settlement strengthens the pupil–mentor relationship.'};
  if(record.actor.ap<2||r.actor.ap<2||r.experience>=4||!(child.attrs?.[r.attribute]<12))return waiting('Remaining time or recorded progress does not support another complete lesson.');
  const paid=r.funds>=5;
  return {kind:paid?'lesson':'practice',ap:2,cost:paid?5:0,attribute:r.attribute,progress:paid?2:1,
    reason:paid?'A supervised lesson uses the child’s reserved funds and two personal actions from both participants.':'Unfunded supervised practice uses two personal actions from both participants without taking treasury gold.'};
}

function wait(record,year,reason,count=1){
  for(let i=0;i<count;i++)if(!applyInitiativeAction(record,{kind:'wait',ap:1,cost:0,reason},year).changed)return false;
  return true;
}

/** Atomic pure pair debit, used only after actual world authority is checked. */
export function applyMentoringPair(mentorRecord,pupilRecord,action,year){
  if(!action||!['lesson','practice','visit'].includes(action.kind)||mentorRecord?.tutoring?.status!=='active'||mentorRecord.actor?.ap<action.ap)return null;
  const m=copy(mentorRecord),p=copy(pupilRecord);
  const outcome=applyInitiativeAction(p,action,year);if(!outcome.changed||!wait(m,year,action.reason,action.ap))return null;
  for(const row of m.history.slice(-action.ap))row.result=action.kind==='visit'?'One personal action spent supervising a local community visit.':'One personal action spent supervising the pupil’s lesson.';
  return {mentor:m,pupil:p,outcome};
}

export function mentoringHaveTime(s){
  return s.people.some(p=>active(p)&&mentorEligible(s,p)&&p.initiative.status==='active'&&(p.initiative.actor.year<s.year||p.initiative.actor.year===s.year&&p.initiative.actor.ap>0));
}

export function mentoringStep(s){
  deliverMentoringNotices(s);
  const rulerId=s.ruler,generation=s.generation;
  for(const mentor of [...s.people].sort((a,b)=>a.id.localeCompare(b.id))){
    if(!canPlay(s)||s.ruler!==rulerId||s.generation!==generation)break;
    if(!active(mentor)||!mentorEligible(s,mentor)||mentor.initiative.status!=='active'||mentor.initiative.actor.year>s.year||mentor.initiative.actor.year===s.year&&mentor.initiative.actor.ap<1)continue;
    const pupil=person(s,pair(mentor).pupilId),t=beginObservation(s,{source:mentor.id,location:personLocation(s,mentor.id)});
    let account='';
    try{
      // A ruler's death interrupts annual processing before ordinary personal
      // refresh. Catch up the existing actors only at the next real step, once
      // for the current year; loading or inspecting never grants time.
      if(mentor.initiative.actor.year<s.year)startPersonalActivity(s,mentor);
      if(pupilEligible(s,pupil)&&pupil.initiative?.status==='active'&&pupil.initiative.actor.year<s.year&&together(personLocation(s,mentor.id),personLocation(s,pupil.id)))startPersonalActivity(s,pupil);
      observeCharacterKnowledge(s,mentor.id);
      const known=characterKnowledgeView(s,mentor.id);known.self=copy(mentor);
      const action=mentoringDecision(mentor.initiative,{year:s.year,known});
      if(!action)continue;
      if(action.kind==='wait'){wait(mentor.initiative,s.year,action.reason);continue;}
      const at=personLocation(s,mentor.id),childAt=pupil&&personLocation(s,pupil.id);
      if(!hasTutoringAuthority(s,mentor)||!together(at,childAt)||!friendlyTown(s.cities,at)||!well(mentor)||!well(pupil)){
        wait(mentor.initiative,s.year,'The attempted supervised activity could not take place; no pupil time, money or reward was spent.');continue;
      }
      const result=applyMentoringPair(mentor.initiative,pupil.initiative,action,s.year);
      if(!result){wait(mentor.initiative,s.year,'The complete paired lesson was unaffordable in current time or funds; no pupil reward was granted.');continue;}
      mentor.initiative=result.mentor;pupil.initiative=result.pupil;
      account=pupil.initiative.history.at(-1).result;
      const outcome=result.outcome;
      if(outcome.skill)pupil.attrs[outcome.skill.attribute]=Math.min(12,pupil.attrs[outcome.skill.attribute]+outcome.skill.amount);
      if(outcome.bond){pupil.bonds[mentor.id]=clamp((pupil.bonds[mentor.id]||0)+outcome.bond.amount,-100,100);mentor.bonds[pupil.id]=clamp((mentor.bonds[pupil.id]||0)+outcome.bond.amount,-100,100);}
      if(outcome.skill||outcome.bond){
        const deed=outcome.skill?`Earned ${outcome.skill.attribute} experience with ${mentor.name} in Year ${s.year}`:`Visited the local community with ${mentor.name} in Year ${s.year}`;
        if(!pupil.deeds.includes(deed))pupil.deeds.push(deed);
        note(s,`${mentor.name} and ${pupil.name}: ${pupil.initiative.history.at(-1).result}`,'initiative');
      }
      observeCharacterKnowledge(s,pupil.id);observeCharacterKnowledge(s,mentor.id);
    }finally{endObservation(s,t,`${mentor.name}’s supervised activity account: ${mentor.initiative.history.at(-1)?.reason||'The pair remained at their recorded settlement.'} ${account||mentor.initiative.history.at(-1)?.result||''}`);}
  }
}
