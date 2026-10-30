// A fictional, local claimant plot. This never rolls for generic resentment,
// stress or healthy peaceful life: inception requires a witnessed political act.
import {distance, note, rnd} from './core.mjs';
import {ruthless} from './mortality.mjs';

const ACTIVE = new Set(['warned', 'guarded']);
const STAGES = new Set([...ACTIVE, 'averted', 'escaped', 'survived', 'wounded', 'fatal']);
const FIELDS = ['stage', 'sourceId', 'cause', 'onsetYear', 'changedYear', 'resolveYear', 'plan', 'location'];
const PLANS = new Set(['none', 'guard', 'conciliate']);
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const fields = (x, keys) => object(x) && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x, k));
const text = x => typeof x === 'string' && x.length > 0 && x.length <= 300;
const eligible = p => !!p && p.age >= 18 && !['Deceased', 'Rebel', 'Exiled'].includes(p.role) && !p.exiled;
const physicalPosition = (p, mapSize) => object(p) && integer(p.x, 0, mapSize - 1) && integer(p.y, 0, mapSize - 1);
const position = (p, mapSize) => fields(p, ['x', 'y']) && physicalPosition(p, mapSize);
const unchanged = () => ({changed:false, death:false, injury:0});

export const activePoliticalThreat = p => ACTIVE.has(p?.politicalThreat?.stage);

/** Unknown/legacy absence is valid; all persisted episode fields are exact. */
export function validPoliticalThreat(t, year, mapSize = 17) {
  if (t === undefined) return true;
  if (!integer(year, 1, 10000) || !integer(mapSize, 1, 1000) || !fields(t, FIELDS)
    || !STAGES.has(t.stage) || !PLANS.has(t.plan) || !text(t.sourceId)
    || !fields(t.cause, ['kind', 'year', 'reason']) || t.cause.kind !== 'unresolved-claim'
    || !text(t.cause.reason) || !integer(t.onsetYear, 1, year)
    || !integer(t.cause.year, 1, t.onsetYear) || !integer(t.changedYear, t.onsetYear, year)
    || t.resolveYear !== t.onsetYear + 2 || t.resolveYear > 10002
    || !position(t.location, mapSize)) return false;
  if (t.stage === 'warned') return t.plan === 'none' && t.changedYear === t.onsetYear;
  if (t.stage === 'guarded') return t.plan === 'guard' && t.changedYear < t.resolveYear;
  if (t.stage === 'averted') return t.plan === 'conciliate' && t.changedYear < t.resolveYear;
  if (t.changedYear < t.resolveYear || t.plan === 'conciliate') return false;
  return t.stage !== 'fatal' || t.plan === 'none';
}

/** Forecast for the recorded plot at its fixed opportunity, without world reads. */
export function politicalThreatRisk(s, p) {
  if (!activePoliticalThreat(p) || !eligible(p) || s.year > p.politicalThreat.resolveYear) return {death:0, injury:0};
  return p.politicalThreat.plan === 'guard' ? {death:0, injury:20}
    : {death:ruthless(s) ? 20 : 0, injury:40};
}

export function politicalThreatOutlook(s, p) {
  const t = p?.politicalThreat, active = activePoliticalThreat(p), overdue = active && s.year >= t.resolveYear;
  const risk = politicalThreatRisk(s, p);
  let description;
  if (!t) description = 'No political threat is recorded. A local adult claimant with an active claim and unresolved grievance can threaten the ruler; there is no arbitrary annual political death roll.';
  else if (overdue) description = `Dated political threat from Year ${t.changedYear}; its opportunity was due Year ${t.resolveYear}. The outcome awaits an updated account. This record does not confirm present safety or survival.`;
  else if (active) description = `A local faction supporting ${t.sourceId} threatened this person in Year ${t.onsetYear} after an unresolved claim: ${t.cause.reason}. The opportunity is due Year ${t.resolveYear} within two tiles of (${t.location.x}, ${t.location.y}). ${t.plan === 'guard' ? 'Protection is arranged.' : 'No protection is arranged.'} At that recorded opportunity: ${risk.death}% fatal risk and ${risk.injury}% risk of one nonfatal injury. Local conciliation before Year ${t.resolveYear} ends this plot; leaving beyond two tiles prevents its opportunity. The named claimant moving, dying or rebelling does not alone remove the local faction.`;
  else if (t.stage === 'averted') description = `Local conciliation averted this political threat in Year ${t.changedYear}. The original claimant's distant grievances are separate.`;
  else if (t.stage === 'escaped') description = `This political threat ended without an attack in Year ${t.changedYear}; the local opportunity was absent or its interrupted deadline had passed.`;
  else if (t.stage === 'wounded') description = `The local political attack in Year ${t.changedYear} caused one nonfatal injury. This is a dated outcome, not a report of current health.`;
  else if (t.stage === 'survived') description = `The political attack was survived without injury in Year ${t.changedYear}.`;
  else description = `The warned political attack was fatal in Year ${t.changedYear}. Death is permanent.`;
  return {active, overdue, stage:t?.stage || 'none', risk, outcomeYear:t?.resolveYear || null, resolveYear:t?.resolveYear || null, description};
}

/** Kernel supplies actual physical evidence; the module never locates anyone. */
export function beginPoliticalThreat(s, target, {source, grievance, location, sourceLocation} = {}) {
  const mapSize = s.mapSize || 17, old = target?.politicalThreat;
  if (s.campaign?.ended || !integer(s.year, 1, 10000) || target?.id !== s.ruler
    || !eligible(target) || !eligible(source) || !text(target.id) || !text(source.id) || source.id === target.id
    || !s.people?.includes(target) || !s.people.includes(source)
    || !validPoliticalThreat(old, s.year, mapSize) || activePoliticalThreat(target)
    || !(source.resentment >= 70) || !['petition', 'ultimatum'].includes(source.claim?.stage)
    || !object(grievance) || grievance.resolved !== false || !text(grievance.reason)
    || !integer(grievance.year, 1, s.year)
    || !source.grievances?.some(g => object(g) && g.year === grievance.year && g.reason === grievance.reason && g.resolved === false)
    || !physicalPosition(location, mapSize) || !physicalPosition(sourceLocation, mapSize) || distance(location, sourceLocation) > 2
    || old?.stage === 'fatal' || old && (s.year - old.changedYear < 3 || grievance.year <= old.onsetYear)) return false;
  target.politicalThreat = {stage:'warned', sourceId:source.id,
    cause:{kind:'unresolved-claim', year:grievance.year, reason:grievance.reason},
    onsetYear:s.year, changedYear:s.year, resolveYear:s.year + 2, plan:'none', location:{x:location.x,y:location.y}};
  note(s, `${target.name} receives a concrete political warning: a local faction backing ${source.name}'s claim threatens violence after ${grievance.reason}. No immediate attack occurs. The opportunity is due Year ${s.year + 2}; protection, local conciliation or leaving the threatened area can change the outcome.`, 'warning');
  return true;
}

/** Caller enforces presence, authority and pays real costs before arranging it. */
export function planPoliticalProtection(s, p, kind) {
  const t = p?.politicalThreat;
  if (s.campaign?.ended || !eligible(p) || !activePoliticalThreat(p)
    || !validPoliticalThreat(t, s.year, s.mapSize || 17) || s.year >= t.resolveYear
    || !['guard', 'conciliate'].includes(kind) || kind === 'guard' && t.plan !== 'none') return false;
  p.politicalThreat = {...t, stage:kind === 'guard' ? 'guarded' : 'averted', plan:kind, changedYear:s.year};
  return true;
}

/**
 * One seeded draw only at the warned due-year opportunity. The kernel commits
 * the returned injury or common death in the same observed transaction. A fatal
 * snapshot makes retries inert; restore it before nested death just as illness.
 * The fixed local faction persists independently of its named claimant's fate.
 */
export function advancePoliticalThreat(s, p, {location} = {}) {
  const t = p?.politicalThreat;
  if (s.campaign?.ended || !eligible(p) || !integer(s.year, 1, 10000)
    || !validPoliticalThreat(t, s.year, s.mapSize || 17) || !activePoliticalThreat(p)
    || s.year < t.resolveYear) return unchanged();
  if (s.year > t.resolveYear || !physicalPosition(location, s.mapSize || 17) || distance(location, t.location) > 2) {
    p.politicalThreat = {...t, stage:'escaped', changedYear:s.year};
    note(s, `${p.name}'s warned political threat ends without an attack: ${s.year > t.resolveYear ? 'the interrupted deadline has passed' : 'the local opportunity is absent'}.`, 'politics');
    return {changed:true, death:false, injury:0};
  }
  const risk = politicalThreatRisk(s, p), roll = rnd(s) * 100;
  const death = roll < risk.death, injury = !death && roll < risk.death + risk.injury ? 1 : 0;
  p.politicalThreat = {...t, stage:death ? 'fatal' : injury ? 'wounded' : 'survived', changedYear:s.year};
  if (!death) note(s, `${p.name} survives the warned political attack${injury ? ' with one nonfatal injury' : ' without injury'}${t.plan === 'guard' ? ' after arranging protection' : ''}.`, 'politics');
  return {changed:true, death, injury};
}
