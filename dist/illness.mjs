// Fictional strain illness: a warned, bounded game episode, not a disease model.
// All clocks and decisions are persisted; forecasts never consume randomness.
import {rnd, note} from './core.mjs';
import {ruthless} from './mortality.mjs';

const ACTIVE = new Set(['exposed', 'ill', 'treated']);
const STAGES = new Set([...ACTIVE, 'recovered', 'fatal']);
const PLANS = new Set(['none', 'rest', 'care']);
const FIELDS = ['stage', 'onsetYear', 'changedYear', 'resolveYear', 'plan'];
const eligible = p => !!p && !['Deceased', 'Rebel', 'Exiled'].includes(p.role) && !p.exiled;
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

export const activeIllness = p => ACTIVE.has(p?.illness?.stage);

/** Absence is the old-save/unknown state. Never initialize it merely to read. */
export function validIllness(h, year) {
  if (h === undefined) return true;
  if (!h || typeof h !== 'object' || Array.isArray(h) || !integer(year, 1, 10000)
    || Object.keys(h).length !== FIELDS.length || !FIELDS.every(f => Object.hasOwn(h, f))
    || !STAGES.has(h.stage) || !PLANS.has(h.plan)
    || !integer(h.onsetYear, 1, year) || !integer(h.changedYear, h.onsetYear, year)
    || h.resolveYear !== h.onsetYear + 2 || h.resolveYear > 10002) return false;
  if (h.stage === 'exposed') return h.changedYear === h.onsetYear && h.plan !== 'care';
  if (h.stage === 'ill') return h.changedYear === h.onsetYear + 1 && h.plan !== 'care';
  if (h.stage === 'treated') return h.plan === 'care' && h.changedYear < h.resolveYear;
  if (h.stage === 'fatal') return h.plan !== 'care' && h.changedYear >= h.resolveYear;
  return h.changedYear > h.onsetYear && (h.plan !== 'none' || h.changedYear >= h.resolveYear);
}

export function illnessDeathRisk(s, p) {
  if (!ruthless(s) || !eligible(p) || p.illness?.stage !== 'ill' || s.year > p.illness.resolveYear) return 0;
  return p.illness.plan === 'care' ? 0 : p.illness.plan === 'rest' ? 5 : 20;
}

/** Reads the supplied person's recorded condition, never another world's truth. */
export function illnessOutlook(s, p) {
  const h = p?.illness, active = activeIllness(p), overdue = active && s.year > h.resolveYear, risk = illnessDeathRisk(s, p);
  let description;
  if (!h) description = 'No illness is recorded. Stress of 70 or more at an annual transition can begin a warned strain illness; healthy, peaceful people have no arbitrary early-death roll.';
  else if (overdue) description = `Dated illness record from Year ${h.changedYear}; its outcome was due Year ${h.resolveYear}. The outcome awaits an updated account. This record does not confirm present recovery or survival, and does not forecast a new delayed illness death roll.`;
  else if (h.stage === 'exposed') description = `Strain warning since Year ${h.onsetYear}. No illness death risk at the next transition. ${h.plan === 'rest' ? 'Rest is arranged; recovery is expected next year.' : `Without rest or care, illness can develop next year and resolve in Year ${h.resolveYear}, with ${ruthless(s) ? '20%' : '0% under legacy survival'} untreated illness death risk.`} Seek care or rest before ending the year.`;
  else if (h.stage === 'ill') description = `Illness recorded in Year ${h.changedYear}; outcome due Year ${h.resolveYear}. Illness death risk at resolution: ${risk}%. ${h.plan === 'rest' ? 'Rest is arranged.' : 'No care or rest is arranged.'} Local care removes this illness risk; rest reduces it${ruthless(s) ? ' from 20% to 5%' : '; legacy survival remains nonfatal'}. Other dangers remain separate.`;
  else if (h.stage === 'treated') description = `Care arranged in Year ${h.changedYear}. Illness death risk: 0%; recovery is expected at the next annual transition. Other dangers remain separate.`;
  else if (h.stage === 'recovered') description = `Recovered from strain illness in Year ${h.changedYear}. A new warning cannot begin for at least three years.`;
  else description = `The strain illness was fatal in Year ${h.changedYear}. Death is permanent.`;
  return {active, overdue, stage:h?.stage || 'none', risk, resolveYear:h?.resolveYear || null, description};
}

/** Caller enforces physical presence, authority and actual resource/AP payment. */
export function planIllnessCare(s, p, kind) {
  const h = p?.illness;
  if (s.campaign?.ended || !eligible(p) || !activeIllness(p) || !validIllness(h, s.year)
    || !['rest', 'care'].includes(kind) || s.year >= h.resolveYear
    || h.plan === 'care' || kind === 'rest' && h.plan !== 'none') return false;
  p.illness = {...h, plan:kind, ...(kind === 'care' ? {stage:'treated', changedYear:s.year} : {})};
  return true;
}

/**
 * Called once per annual transition, before passive stress relief. The kernel
 * owns observation, payment and the common death/succession path. On death the
 * fatal snapshot makes retries inert; the kernel commits role+snapshot together.
 */
export function advanceIllness(s, p, {stressAtTransition = p?.stress} = {}) {
  const unchanged = {changed:false, death:false};
  if (s.campaign?.ended || !eligible(p) || !integer(s.year, 1, 10000)
    || !validIllness(p.illness, s.year)) return unchanged;
  const h = p.illness;
  if (!activeIllness(p)) {
    if (h?.stage === 'fatal' || h && s.year - h.changedYear < 3 || !(stressAtTransition >= 70)) return unchanged;
    p.illness = {stage:'exposed', onsetYear:s.year, changedYear:s.year, resolveYear:s.year + 2, plan:'none'};
    note(s, `${p.name} shows warning signs of strain illness after sustained stress. There is no immediate illness death risk. Rest or local care before the next year can prevent progression.`, 'warning');
    return {changed:true, death:false};
  }
  if (s.year <= h.changedYear) return unchanged;
  if (h.stage === 'exposed' && h.plan === 'none' && s.year < h.resolveYear) {
    p.illness = {...h, stage:'ill', changedYear:s.year};
    note(s, `${p.name} develops strain illness. Resolution is due in Year ${h.resolveYear}; illness death risk is ${illnessDeathRisk(s, p)}%. Rest or seek local care before ending the year.`, 'warning');
    return {changed:true, death:false};
  }
  // An overdue exposure cannot skip its warned illness phase and suddenly kill.
  // Any episode paused beyond its deadline (for example during rebellion) also
  // recovers without a new, now-uncounterable fatal roll. Ordinary due-year play
  // retains exposed -> ill -> terminal and its documented 20/5/0 risk.
  const overdue = s.year > h.resolveYear, risk = overdue ? 0 : illnessDeathRisk(s, p), fatal = risk > 0 && rnd(s) * 100 < risk;
  p.illness = {...h, stage:fatal ? 'fatal' : 'recovered', changedYear:s.year};
  if (!fatal) note(s, `${p.name} recovers from strain illness${overdue ? ' after an interrupted episode' : h.plan === 'care' ? ' after paid local care' : h.plan === 'rest' ? ' after rest' : ''}.`, 'recovery');
  return {changed:true, death:fatal};
}
