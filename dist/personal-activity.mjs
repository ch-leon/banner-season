// Eligibility is separate from execution and observed UI. The same personal
// actor/account survives childhood, mentorship and unassigned adult duties.
const living=p=>p&&!['Deceased','Rebel','Exiled'].includes(p.role)&&!p.exiled;
export function freePersonalActor(s,p){
  return Boolean(living(p)&&p.id!==s.ruler&&!(p.awayUntil>=s.year)&&!p.guestOf&&!s.armies.some(a=>a.leaderId===p.id)&&!s.cities.some(c=>c.governorId===p.id)&&!s.appointments?.items.some(a=>a.personId===p.id&&a.status!=='ended')&&!s.expedition?.party?.includes(p.id));
}
export function mentorEligible(s,p){return freePersonalActor(s,p)&&p.age>=35&&p.role==='Mentor';}
export function pupilEligible(s,p){return freePersonalActor(s,p)&&p.age>=6&&p.age<18&&p.role==='Child';}
export function adultInitiativeEligible(s,p){return freePersonalActor(s,p)&&p.age>=18&&['Child','Commander'].includes(p.role);}
export function activeTutor(s,id){return s.people.find(p=>p.initiative?.tutoring?.status==='active'&&p.initiative.tutoring.pupilId===id);}
export function personalActivityEligible(s,p){return adultInitiativeEligible(s,p)||mentorEligible(s,p)||pupilEligible(s,p)&&Boolean(activeTutor(s,p.id)||s.mentoringNotices?.[p.id]);}
