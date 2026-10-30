// Private execution accounting. Received reports retain their own dated AP;
// this ledger is never copied into ruler or character knowledge.
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
const historySpent=(rows,year)=>(rows||[]).filter(r=>r.year===year).reduce((n,r)=>n+(r.ap||0),0);
function actor(s,p,pool,year=s.year){
  if(!pool)return null;
  if(pool.kind==='personal')return pool.id===p.id&&p.initiative?.actor.year===year?p.initiative.actor:null;
  if(pool.kind==='governor')return s.appointments?.items.find(a=>a.id===pool.id&&a.kind==='govern'&&a.personId===p.id&&a.actor?.year===year)?.actor;
  return s.armies.find(a=>a.id===pool.id&&a.leaderId===p.id);
}
function legacy(s,p){
  const cap=s.settings.actions,personal=p.initiative?.actor.year===s.year?p.initiative:null;
  const governors=(s.appointments?.items||[]).filter(a=>a.personId===p.id&&a.kind==='govern'&&a.actor.year===s.year);
  const army=s.armies.find(a=>a.leaderId===p.id);
  // Old histories describe actual expenditure; remaining pools also preserve
  // transferred ceilings. Take a maximum, never add those ceilings as costs.
  const personalSpent=Math.min(4,historySpent(personal?.history,s.year));
  const spent=Math.min(cap,Math.max(personalSpent+governors.reduce((n,a)=>n+historySpent(a.history,s.year),0),personal?4-personal.actor.ap:0,...governors.map(a=>cap-a.actor.ap),army?cap-army.ap:0));
  const governor=governors.find(a=>a.status!=='ended');
  const pool=army?{kind:'army',id:army.id,ap:army.ap}:governor?{kind:'governor',id:governor.id,ap:governor.actor.ap}:personal?{kind:'personal',id:p.id,ap:personal.actor.ap}:null;
  return {year:s.year,spent,personalSpent,pool};
}
export function roleTime(s,p){
  const saved=s.actionTime?.[p.id];
  if(!saved)return legacy(s,p);
  if(saved.year!==s.year)return {year:s.year,spent:0,personalSpent:0,pool:null};
  const current=actor(s,p,saved.pool),used=current?Math.max(0,saved.pool.ap-current.ap):0;
  return {...saved,spent:Math.min(s.settings.actions,saved.spent+used),personalSpent:Math.min(4,saved.personalSpent+(saved.pool?.kind==='personal'?used:0))};
}
export function remainingRoleActions(s,p){return Math.max(0,s.settings.actions-roleTime(s,p).spent);}
export function remainingPersonalActions(s,p){const r=roleTime(s,p);return Math.max(0,Math.min(4-r.personalSpent,s.settings.actions-r.spent));}
// Call before replacing/removing/resetting an actor, then bind its successor.
export function checkpointRoleTime(s,p){
  const r=roleTime(s,p);s.actionTime??={};s.actionTime[p.id]={...r,pool:null};return r;
}
export function bindRoleTime(s,p,kind,id,unit){
  const r=s.actionTime?.[p.id];
  if(!r||r.year!==s.year)checkpointRoleTime(s,p);
  s.actionTime[p.id].pool={kind,id,ap:unit.ap};
}
export function beginRoleYear(s,p){
  if(!s.actionTime?.[p.id]||s.actionTime[p.id].year<s.year){s.actionTime??={};s.actionTime[p.id]={year:s.year,spent:0,personalSpent:0,pool:null};}
}
export function validateRoleTime(s){
  if(s.actionTime===undefined)return;
  const fail=()=>{throw Error('Saved action time is invalid.');};
  if(!object(s.actionTime)||Object.keys(s.actionTime).length>s.people.length)fail();
  for(const [id,r] of Object.entries(s.actionTime)){
    const p=s.people.find(p=>p.id===id),cap=s.settings.actions;
    if(!p||!object(r)||Object.keys(r).length!==4||Object.keys(r).some(k=>!['year','spent','personalSpent','pool'].includes(k))||!integer(r.year,s.year)||r.year<1||!integer(r.spent,cap)||!integer(r.personalSpent,4)||r.personalSpent>r.spent)fail();
    {
      const army=s.armies.find(a=>a.leaderId===id);
      const governor=(s.appointments?.items||[]).find(a=>a.personId===id&&a.kind==='govern'&&a.status!=='ended');
      const expected=army?{kind:'army',id:army.id}:governor?{kind:'governor',id:governor.id}:p.initiative?.status==='active'?{kind:'personal',id}:null;
      if(expected&&(!r.pool||r.pool.kind!==expected.kind||r.pool.id!==expected.id))fail();
    }
    let used=0;
    if(r.pool!==null){
      const pool=r.pool;
      if(!object(pool)||Object.keys(pool).length!==3||!['personal','governor','army'].includes(pool.kind)||typeof pool.id!=='string'||!pool.id||!integer(pool.ap,pool.kind==='personal'?4:cap))fail();
      // A pool is an owned, existing actor at the account's recorded year, not
      // a reference that may silently resolve to no actor and forgive its cost.
      const current=actor(s,p,pool,r.year);
      if(!current||!Number.isFinite(current.ap)||current.ap<0||current.ap>pool.ap||r.spent+pool.ap>cap||pool.kind==='personal'&&r.personalSpent+pool.ap>4)fail();
      used=pool.ap-current.ap;
    }
    const total=r.spent+used,personal=r.personalSpent+(r.pool?.kind==='personal'?used:0);
    const recordedPersonal=historySpent(p.initiative?.history,r.year);
    const recordedGovernance=(s.appointments?.items||[]).filter(a=>a.personId===id&&a.kind==='govern').reduce((n,a)=>n+historySpent(a.history,r.year),0);
    // Pruned narratives are only a lower bound. Retained facts must never
    // contradict the ledger, including a forged low baseline or null pool.
    // Ledgerless older builds could overspend; those histories exhaust the
    // allowance rather than making the next legitimate handoff unloadable.
    if(total>cap||personal>4||personal<recordedPersonal||total<Math.min(cap,recordedPersonal+recordedGovernance))fail();
  }
}
