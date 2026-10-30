// Eligibility is separate from execution and observed UI. The same personal
// actor/account survives childhood, mentorship and unassigned adult duties.
const living=p=>p&&!['Deceased','Rebel','Exiled'].includes(p.role)&&!p.exiled;
export function freePersonalActor(s,p){
  return Boolean(living(p)&&p.id!==s.ruler&&!(p.awayUntil>=s.year)&&!p.guestOf&&!s.armies.some(a=>a.leaderId===p.id)&&!s.cities.some(c=>c.governorId===p.id)&&!s.appointments?.items.some(a=>a.personId===p.id&&a.status!=='ended')&&!s.expedition?.party?.includes(p.id));
}
export function mentorEligible(s,p){return freePersonalActor(s,p)&&p.age>=35&&p.role==='Mentor';}
export function pupilEligible(s,p){return freePersonalActor(s,p)&&p.age>=6&&p.age<18&&p.role==='Child';}
export function adultInitiativeEligible(s,p){return freePersonalActor(s,p)&&p.age>=18&&['Child','Commander'].includes(p.role);}
// Cleanup can follow an assigned link after an age/role transition has made
// execution ineligible. Already closing intentions never claim a newer pair.
export function assignedTutor(s,id){return s.people.find(p=>!s.mentoringNotices?.[p.id]&&p.initiative?.tutoring?.status==='active'&&p.initiative.tutoring.pupilId===id);}
export function hasTutoringAuthority(s,mentor){
  const pupil=s.people.find(p=>p.id===mentor?.initiative?.tutoring?.pupilId);
  // The pupil's own dated agreement disambiguates a witnessed new appointment
  // from an older mentor's still-unreceived intention. Legacy accounts without
  // this evidence retain their existing pairing; loading never invents it.
  return Boolean(mentorEligible(s,mentor)&&pupilEligible(s,pupil)&&mentor.initiative?.status==='active'&&mentor.initiative.tutoring?.status==='active'&&pupil.initiative?.status==='active'&&(!Object.hasOwn(pupil.initiative,'tutorId')||pupil.initiative.tutorId===mentor.id)&&!s.mentoringNotices?.[mentor.id]&&!s.mentoringNotices?.[pupil.id]);
}
export const receivedActivityView=s=>Boolean(s.knowledge&&!s.knowledge.state);
/** Interpret only supplied received agreements. A newer ended agreement also
 * supersedes an older intention; equal-year legacy accounts remain ambiguous.
 * This inference is never stored by loading and never validates real authority. */
export function receivedTutoring(s,id){
  const pupil=s.people.find(p=>p.id===id);
  if(pupil?.initiative&&Object.hasOwn(pupil.initiative,'tutorId')){
    const mentor=s.people.find(p=>p.id===pupil.initiative.tutorId&&hasTutoringAuthority(s,p));
    return {mentor,ambiguous:false,records:[]};
  }
  const records=s.people.filter(p=>p.initiative?.tutoring?.pupilId===id);
  const latest=Math.max(0,...records.map(p=>p.initiative.tutoring.startedYear));
  const newest=records.filter(p=>p.initiative.tutoring.startedYear===latest);
  const mentor=newest.length===1&&hasTutoringAuthority(s,newest[0])?newest[0]:undefined;
  return {mentor,ambiguous:newest.length>1,records:newest};
}
export function activeTutor(s,id){return receivedActivityView(s)?receivedTutoring(s,id).mentor:s.people.find(p=>p.initiative?.tutoring?.pupilId===id&&hasTutoringAuthority(s,p));}
export function personalActivityEligible(s,p){return adultInitiativeEligible(s,p)||mentorEligible(s,p)||pupilEligible(s,p)&&Boolean(activeTutor(s,p.id));}
// A retained account owns time/reserves while its recipient awaits notice. It
// confers no permission to resume a minor's lessons after a terminal handoff.
export function personalAccountRetained(s,p){return personalActivityEligible(s,p)||pupilEligible(s,p)&&Boolean(s.mentoringNotices?.[p.id]);}
