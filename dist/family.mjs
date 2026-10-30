import {checkpointRoleTime,bindRoleTime} from './action-time.mjs';
import {stopAdultInitiative,remainingRoleActions,restoreAdultInitiative,startPersonalActivity,reconcileMentoring,anchorPersonalActivity,refreshPersonalActivityTime} from './adult-initiative.mjs';
import {witnessKnowledge,witnessDeath,inheritRulerKnowledge,beginObservation,endObservation,remotePerson,personLocation,locallyKnown} from './knowledge.mjs';
import {ensureGrief} from './grief.mjs';
import {cancelPendingAppointmentOrders,endUnavailableCommand,appointmentForPerson,appointmentFor} from './appointments.mjs';
import {ensureLegacy, recordCardEvent} from './cards.mjs';
import {woundDeathRisk, ruthless} from './mortality.mjs';
import {activeIllness, advanceIllness, planIllnessCare} from './illness.mjs';
import {activePoliticalThreat, beginPoliticalThreat, advancePoliticalThreat, planPoliticalProtection} from './political-threat.mjs';
import {stewardshipSuccessionSnapshot, recordStewardshipSuccession, invalidateStewardship} from './campaign.mjs';
import {
  clamp, rnd, uid, note, person, ruler, living, ownedCities,
  isBlocked, distance, canPlay, normalizePerson
} from './core.mjs';

const ATTRIBUTES = ['leadership', 'martial', 'stewardship', 'diplomacy'];
const ROLES = ['Commander', 'Governor', 'Diplomat', 'Mentor', 'Child'];
const NAMES = ['Sora', 'Nao', 'Haru', 'Mei', 'Koa', 'Rin', 'Toma', 'Emi', 'Kiri', 'Jun', 'Aya', 'Riku', 'Nori', 'Suzu', 'Kai', 'Fumi'];
const TRAITS = ['Thoughtful', 'Ambitious', 'Spirited', 'Steadfast'];
const AMBITIONS = {
  Ambitious: 'Lead an army', Thoughtful: 'Govern a town',
  Spirited: 'Win renown', Steadfast: 'Keep the family together'
};
const COSTS = {
  chooseHeir: [1, 0], honor: [1, 12], birth: [1, 0], succeed: [1, 0],
  educate: [1, 0], assignRole: [1, 0], promise: [1, 0], marry: [1, 20],
  transferHeirloom: [1, 0], memorial: [1, 20]
};

function newIllnessPlan(s,p,activity) {
  return activeIllness(p) && s.year < p.illness.resolveYear && (activity==='care' && p.illness.plan!=='care' || activity==='rest' && p.illness.plan==='none');
}

function available(p) {
  return !!p && !['Deceased', 'Rebel', 'Exiled'].includes(p.role) && !p.exiled;
}
function away(s, p) { return (p?.awayUntil || 0) >= s.year; }
function leading(s, id) { return (s.armies || []).find(a => a.leaderId === id); }
function onExpedition(s, id) { return s.expedition?.party?.includes(id); }
function grow(p, attr, amount = 1) { p.attrs[attr] = clamp(p.attrs[attr] + amount, 1, 12); }
function deed(p, text) { if (!p.deeds.includes(text)) p.deeds.push(text); }
function addGrievance(s, p, reason, amount) {
  p.resentment = clamp(p.resentment + amount);
  p.stress = clamp(p.stress + Math.ceil(amount / 4));
  p.grievances.push({year: s.year, reason, resolved: false});
  p.grievances = p.grievances.slice(-12);
}
function settleGrievances(p) {
  for (const grievance of p.grievances) {
    if (typeof grievance === 'object') grievance.resolved = true;
  }
  p.warned = false;
  p.warningYear = null;
  if (p.claim && p.claim.stage !== 'exiled') { p.claim.stage = 'settled'; p.claim.supporters = 0; p.supporters = 0; }
}
function occupiedOffice(s, p) {
  return (s.cities || []).find(c => c.governorId === p.id);
}
function clearOffice(s, id) {
  for (const city of s.cities || []) if (city.governorId === id) city.governorId = null;
}
function readyForRule(s, p) {
  return available(p) && p.id !== s.ruler && p.age >= 18 && !away(s, p) && !onExpedition(s, p.id)
    && !remotePerson(s,p.id) && !(ruthless(s) && Object.hasOwn(s.legacy?.loadouts || {}, p.id));
}

export function successionReadiness(s) {
  const heir = person(s, s.heir), ready = readyForRule(s, heir);
  const reason = !heir ? 'No successor is named.' : !available(heir) ? `${heir.name} cannot inherit.`
    : heir.age < 18 ? `${heir.name} cannot inherit until age 18.` : away(s, heir) ? `${heir.name} is away and cannot inherit yet.`
    : onExpedition(s, heir.id) ? `${heir.name} must return from the expedition to inherit.`
    : remotePerson(s,heir.id) ? `${heir.name} is absent. Recall them to the ruler before they can inherit; there is no regency.` : !ready ? `${heir.name} cannot inherit.` : `${heir.name} can carry the banner if the ruler dies.`;
  return {heirId: heir?.id || null, ready, reason, woundRisk: woundDeathRisk(s, ruler(s))};
}

export function children(s, parentId = s.ruler) {
  return living(s).filter(p => p.parent === parentId);
}

export function initFamily(s) {
  s.people = [
    normalizePerson({id: 'hana', name: 'Hana', age: 42, role: 'Ruler', trait: 'Steadfast',
      attrs: {leadership: 5, martial: 4, stewardship: 4, diplomacy: 4},
      ambition: 'Leave a realm worth inheriting', deeds: ['Founder of House Willow']}),
    normalizePerson({id: 'ren', name: 'Ren', age: 19, parent: 'hana', role: 'Child', trait: 'Ambitious',
      attrs: {leadership: 4, martial: 5, stewardship: 2, diplomacy: 2},
      resentment: 12, ambition: 'Lead an army', education: 'martial'}),
    normalizePerson({id: 'aki', name: 'Aki', age: 16, parent: 'hana', role: 'Child', trait: 'Thoughtful',
      attrs: {leadership: 3, martial: 2, stewardship: 5, diplomacy: 4},
      ambition: 'Govern a town', education: 'stewardship'}),
    normalizePerson({id: 'yui', name: 'Yui', age: 10, parent: 'hana', role: 'Child', trait: 'Spirited',
      attrs: {leadership: 2, martial: 3, stewardship: 2, diplomacy: 3},
      ambition: 'Win renown', education: 'leadership'})
  ];
  for (const p of s.people) {
    p.bonds = Object.fromEntries(s.people.filter(q => q.id !== p.id).map(q => [q.id, q.id === p.parent ? 25 : 10]));
  }
  s.ruler = 'hana';
  s.heir = null;
  s.heirlooms = [{id: 'willow-standard', name: 'The Willow Standard', holderId: 'hana',
    bonus: 1, appliedBonus: 1, history: [{year: s.year, text: 'Hana raised it over Willow Home.'}]}];
  grow(s.people[0], 'leadership');
  s.traditions ||= {valor: 0, care: 0, craft: 0};
  s.memorials ||= [];
  s.milestones ||= [];
  ensureSuccession(s);
}

/** UI and tests share the same guards/costs as the mutations. */
export function familyActionInfo(s, action, id = null, arg = null) {
  if (arg == null && action === 'resolveClaim') arg = 'pardon';
  const p = person(s, id);
  const r = ruler(s);
  const [court, gold] = COSTS[action] || [1, 0];
  const info = {allowed: true, cost: {court, gold}, label: action, reason: ''};
  const deny = reason => ({...info, allowed: false, reason});
  if (!canPlay(s)) return deny('This campaign has ended. Continue the dynasty to act again.');
  if (!r || r.role === 'Deceased') return deny('The household has no living ruler.');
  if (action === 'resolveClaim') info.cost.gold = arg === 'pardon' ? 20 : arg === 'grant' ? 30 : 0;
  if (action === 'respondPoliticalThreat') info.cost.gold = arg === 'guard' ? 12 : 20;
  if (action === 'recover') info.cost.gold = arg === 'festival' || arg === 'care' ? 12 : arg === 'training' ? 8 : 0;

  if (!['birth', 'succeed', 'transferHeirloom', 'memorial', 'resolveClaim'].includes(action)) {
    if (!available(p)) return deny('Choose a living member of the household.');
    if (away(s, p)) return deny(`${p.name} is away until after year ${p.awayUntil}.`);
    if (onExpedition(s, p.id)) return deny(`${p.name} must return from the expedition first.`);
  }

  switch (action) {
    case 'chooseHeir':
      info.label = 'Name heir';
      if (ruthless(s)) {
        if (p.id === s.ruler || Object.hasOwn(s.legacy?.loadouts || {}, p.id)) return deny('A current or former ruler cannot be named successor.');
        if (p.parent !== s.ruler && p.age < 18) return deny('Other household members must be adults to be named successor.');
      } else if (p.parent !== s.ruler) return deny('Choose one of the current ruler’s children.');
      if (p.age < 16) return deny('A child can be designated heir at age 16.');
      if (s.heir === id) return deny(`${p.name} is already the designated heir.`);
      info.reason = '1 court decision. Inheritance requires age 18 and availability. Passed-over siblings gain resentment.';
      break;
    case 'honor':
      info.label = 'Recognise at court';
      if (p.id === s.ruler) return deny('The ruler cannot award themselves recognition.');
      info.reason = '12 gold + 1 court decision. Reduce resentment by 28 and improve leadership.';
      break;
    case 'birth': {
      info.label = 'Welcome a child';
      if (away(s, r) || onExpedition(s, r.id)) return deny('The ruler must return home first.');
      if (r.age < 18 || r.age > 55) return deny('Rulers may welcome children from ages 18 to 55.');
      if (s.year - (s.lastBirth ?? -4) < 4) return deny(`Another child can join in ${4 - (s.year - s.lastBirth)} years.`);
      if (children(s).filter(c => !c.exiled).length >= 4) return deny('This household already has four living children.');
      info.reason = r.spouse && available(person(s, r.spouse))
        ? '1 court decision. Welcome a child into the current ruler’s family.'
        : '1 court decision. Adopt a child into the current ruler’s family.';
      break;
    }
    case 'succeed': {
      info.label = 'Pass on the banner';
      const h = person(s, s.heir);
      if (!readyForRule(s, h)) return deny('Designate an available heir aged 18 or older.');
      if (away(s, r) || onExpedition(s, r.id)) return deny('The ruler must return before retiring.');
      info.reason = '1 court decision. The heir inherits; the current ruler becomes a mentor.';
      break;
    }
    case 'educate':
      info.label = 'Choose education';
      if (!ATTRIBUTES.includes(arg)) return deny('Choose leadership, martial, stewardship or diplomacy.');
      if (p.age >= 18) return deny('Adults develop through their roles and training; education is for children.');
      if (p.education === arg) return deny(`${p.name} already studies ${arg}.`);
      info.reason = '1 court decision. Improve this attribute now and through childhood.';
      break;
    case 'assignRole': {
      const role = typeof arg === 'object' ? arg?.role : arg;
      const cityId = typeof arg === 'object' ? arg?.cityId : null;
      info.label = role === 'Child' ? 'Return to court' : `Appoint ${role || 'role'}`;
      if (appointmentForPerson(s,p.id)) return deny('Recall the appointed relative before changing their office.');
      if (!ROLES.includes(role)) return deny('Choose commander, governor, diplomat or mentor.');
      if (p.id === s.ruler) return deny('The ruler already serves as head of the household.');
      if (p.age < 18) return deny('Family members take adult roles at age 18.');
      if (role === 'Mentor' && p.age < 35) return deny('Mentors need at least 35 years of experience.');
      if (leading(s, p.id) && role !== 'Commander') return deny('This hero commands an army and must keep that command.');
      const city = (s.cities || []).find(c => c.id === cityId);
      if (role === 'Governor') {
        if (!city || city.owner !== 'you') return deny('Choose a friendly town.');
        if(s.knowledge&&(!personLocation(s,p.id)||distance(personLocation(s,p.id),city)>1))return deny('Send a governor responsibility so the relative travels to the town.');
        if(s.appointments?.items.some(a=>a.kind==='govern'&&a.cityId===city.id&&a.personId!==p.id&&['pending','active'].includes(a.status)))return deny('This town is reserved for an appointed governor.');
        if (city.governorId && city.governorId !== p.id) return deny(`${city.name} already has a governor.`);
      }
      if (p.role === role && (role !== 'Governor' || occupiedOffice(s, p)?.id === cityId)) return deny(`${p.name} already holds this post.`);
      info.reason = role === 'Governor' ? '1 court decision. Stewardship adds yearly town income.'
        : role === 'Diplomat' ? '1 court decision. Diplomacy improves foreign relations each year.'
        : role === 'Mentor' ? '1 court decision. A mentor can take an explicit, colocated child pupil; lessons spend both participants’ time and reserved funds.'
        : role === 'Commander' ? '1 court decision. This hero becomes available to lead a recruited army.'
        : '1 court decision. Release this hero’s civil appointment.';
      break;
    }
    case 'promise':
      info.label = 'Make a promise';
      if (p.age < 16 || p.id === s.ruler) return deny('Promises are made to family members aged 16 or older.');
      if (!['estate', 'command', 'education'].includes(arg || 'estate')) return deny('Promise an estate, an army command or further education.');
      if (p.promise && !p.promise.fulfilled && !p.promise.broken) return deny('An earlier promise is still outstanding.');
      if ((arg || 'estate') === 'estate' && occupiedOffice(s, p)) return deny(`${p.name} already governs a town; promise something they do not yet have.`);
      if ((arg || 'estate') === 'estate' && leading(s, p.id)) return deny('An active commander cannot also hold a governorship. Offer recognition or education instead.');
      if (arg === 'command' && leading(s, p.id)) return deny(`${p.name} already commands an army.`);
      if (arg === 'education' && p.attrs[p.education] > 10) return deny('This attribute is too advanced to promise two further levels.');
      info.reason = '1 court decision. Reduce resentment now; fulfil within three years or face a grievance.';
      break;
    case 'resolveClaim':
      info.label = arg === 'grant' ? 'Grant an estate' : arg === 'exile' ? 'Send into exile' : 'Offer reconciliation';
      if (!p || p.role === 'Deceased' || p.exiled || p.id === s.ruler) return deny('Choose a living claimant in the realm.');
      if (away(s, p)) return deny('The claimant is abroad and cannot negotiate yet.');
      if (onExpedition(s, p.id)) return deny('The claimant must return from the expedition first.');
      if (p.role !== 'Rebel' && p.resentment < 70) return deny('Negotiation opens when a claimant gathers supporters at 70 resentment.');
      if (!['pardon', 'exile', 'grant'].includes(arg || 'pardon')) return deny('Choose reconciliation, exile or a land grant.');
      if(arg==='grant'&&appointmentForPerson(s,p.id))return deny('Recall this appointed relative before granting an office.');
      if(arg==='grant'&&s.knowledge&&grantCity(s,p)&&(!personLocation(s,p.id)||distance(personLocation(s,p.id),grantCity(s,p))>1))return deny('A distant land grant requires the relative to travel; use a governor responsibility.');
      if (arg === 'grant' && leading(s, p.id)) return deny('An active army commander cannot also become governor. Reconciliation can settle this claim.');
      if (arg === 'grant' && !grantCity(s, p)) return deny('An unassigned friendly or claimant-held town is needed for a land grant.');
      info.reason = arg === 'exile' ? '1 court decision. The claimant leaves permanently, strengthens Cedar, and any rebel towns are ceded.'
        : arg === 'grant' ? '30 gold + 1 court decision. Restore peace and appoint the claimant governor.'
        : '20 gold + 1 court decision. Dismiss rebel forces and reconcile the claimant.';
      break;
    case 'marry':
      info.label = 'Arrange marriage';
      if (p.age < 18) return deny('Marriage is available at age 18.');
      if (p.spouse && person(s, p.spouse)?.role !== 'Deceased') return deny(`${p.name} is already married.`);
      if (!(s.rivals || []).some(v => v.id === (arg || 'cedar'))) return deny('Choose an existing rival household for the alliance.');
      info.reason = '20 gold + 1 court decision. A spouse joins the family, relations improve and a three-year truce begins.';
      break;
    case 'recover':
      info.label = arg === 'care' ? 'Arrange illness care' : arg === 'festival' ? 'Attend a festival' : arg === 'training' ? 'Train together' : 'Rest and recover';
      if (!['rest', 'care', 'festival', 'training'].includes(arg || 'rest')) return deny('Choose rest, illness care, a festival or training.');
      if (arg === 'care' && !activeIllness(p)) return deny('Illness care requires a current illness warning.');
      const illnessPlan = newIllnessPlan(s,p,arg || 'rest');
      if (arg === 'care' && !illnessPlan) return deny('This illness care plan is already recorded or its outcome is due.');
      if (illnessPlan) {
        if (appointmentForPerson(s,p.id)) return deny('Recall this appointed relative for personal court care; their local rest uses their own actions.');
        const army = leading(s,p.id);
        info.cost.ap = army ? 2 : 0;
        if (army && (army.ap < 2 || s.expedition?.armyId === army.id)) return deny('Illness rest or care needs 2 available army AP and return from any expedition.');
      }
      if (arg === 'training' && activeIllness(p)) return deny('Rest or seek care before training while ill.');
      if(arg==='training'&&p.age<18&&(p.initiative?.actor.year===s.year?p.initiative.actor.ap:Math.min(4,remainingRoleActions(s,p)))<2)return deny('Training requires 2 remaining personal AP, shared with mentoring.');
      if (arg === 'training' && p.age < 12) return deny('Formal training begins at age 12.');
      if (arg === 'training' && p.injury > 0) return deny('Recover from injury before training.');
      if ((arg || 'rest') === 'rest' && p.stress === 0 && p.injury === 0 && !illnessPlan) return deny(`${p.name} is already rested and healthy.`);
      info.reason = arg === 'care' ? `12 gold + 1 court decision${leading(s,p.id) ? ' + 2 army AP' : ''}. Arrange illness care and recovery at the next transition; illness fatal risk becomes 0%.`
        : illnessPlan && (arg || 'rest') === 'rest' ? `1 court decision${leading(s,p.id) ? ' + 2 army AP' : ''}. Rest prevents exposed illness, or reduces established illness fatal risk to ${ruthless(s) ? 5 : 0}%.`
        : arg === 'festival' ? '12 gold + 1 court decision. Ease household stress and strengthen family bonds.'
        : arg === 'training' ? `8 gold + 1 court decision${p.age<18?' + 2 personal AP':''}. Improve the chosen attribute and gain confidence; this is a separate court course.`
        : '1 court decision. Reduce stress by 25 and injury recovery time by two years.';
      break;
    case 'respondPoliticalThreat': {
      info.label = arg === 'guard' ? 'Arrange protection' : 'Conciliate local faction';
      if (!['guard','conciliate'].includes(arg)) return deny('Choose protection or local conciliation.');
      if (!activePoliticalThreat(p) || s.year >= p.politicalThreat.resolveYear) return deny('No current political warning is available to answer; request an updated account for an elapsed deadline.');
      if (arg === 'guard' && p.politicalThreat.plan !== 'none') return deny('Protection is already arranged for this threat.');
      if (appointmentForPerson(s,p.id)) return deny('Recall the appointed relative before arranging personal political protection at court.');
      const army=leading(s,p.id);
      info.cost.ap=arg==='guard'&&army?2:0;
      if (army && s.expedition?.armyId===army.id) return deny('Return the supporting army from its expedition first.');
      if (info.cost.ap && army.ap<info.cost.ap) return deny('Protection requires 2 available army AP.');
      info.reason=arg==='guard'?`12 gold + 1 court decision${army?' + 2 army AP':''}. Protection removes this plot’s fatal risk; a 20% chance of one nonfatal injury remains.`
        :'20 gold + 1 court decision. Conciliate the local faction and end this threat. The claimant’s wider claim and distant grievances remain separate.';
      break;
    }
    case 'transferHeirloom': {
      info.label = 'Pass on heirloom';
      const item = (s.heirlooms || []).find(h => h.id === id);
      const recipient = person(s, arg);
      if (!item) return deny('Choose a family heirloom.');
      if (!available(recipient) || recipient.age < 16 || away(s, recipient) || onExpedition(s, recipient.id)) return deny('Choose an available family member aged 16 or older.');
      if(remotePerson(s,recipient.id)||remotePerson(s,item.holderId))return deny('Both people must be present to pass an heirloom.');
      if (item.holderId === arg) return deny(`${recipient.name} already carries this heirloom.`);
      const holder = person(s, item.holderId);
      if (holder?.role === 'Rebel' || holder?.exiled) return deny('Reconcile with the current holder before recovering their heirloom.');
      if (holder && (away(s, holder) || onExpedition(s, holder.id))) return deny('The current holder must return before passing on the heirloom.');
      info.reason = '1 court decision. Transfer the heirloom’s leadership bonus and record its history.';
      break;
    }
    case 'memorial':
      info.label = 'Build a memorial';
      if (!p || (p.role !== 'Deceased' && p.role !== 'Mentor')) return deny('Commemorate a deceased hero or a retired mentor.');
      if ((s.memorials || []).some(m => m.personId === id)) return deny(`${p.name} already has a memorial.`);
      info.reason = '20 gold + 1 court decision. Preserve this life’s story, calm the household and strengthen its traditions.';
      break;
    default: return deny('Unknown family action.');
  }
  if (s.court < info.cost.court) return deny(`Requires ${info.cost.court} court decision; more become available next year.`);
  if(p && remotePerson(s,p.id) && !['chooseHeir','succeed'].includes(action))return deny('Recall this absent relative before giving personal court instructions.');
  if(p && s.armies.some(a=>a.leaderId===p.id&&appointmentFor(s,a.id)) && action==='assignRole')return deny('Recall the appointed defender before changing their office.');
  if (s.gold < info.cost.gold) return deny(`Requires ${info.cost.gold} gold.`);
  return info;
}

function pay(s, action, id, arg) {
  const info = familyActionInfo(s, action, id, arg);
  if (!info.allowed) return false;
  s.court -= info.cost.court;
  s.gold -= info.cost.gold;
  return true;
}

export function respondPoliticalThreat(s,id,kind) {
  const info=familyActionInfo(s,'respondPoliticalThreat',id,kind);
  if(!info.allowed)return false;
  const p=person(s,id);
  if(!planPoliticalProtection(s,p,kind))return false;
  s.gold-=info.cost.gold;s.court-=info.cost.court;
  if(info.cost.ap)leading(s,id).ap-=info.cost.ap;
  note(s,`${p.name} ${kind==='guard'?'arranges protection':'conciliates the local faction'} for ${info.cost.gold} gold and one court decision${info.cost.ap?' plus 2 army AP':''}. ${kind==='guard'?'Fatal risk from this plot is removed; nonfatal injury remains possible.':'This threat is averted; the original claimant’s wider dispute is separate.'}`,'politics');
  return true;
}

function avertLocalPoliticalThreats(s,sourceId) {
  for(const p of living(s))if(p.politicalThreat?.sourceId===sourceId&&!remotePerson(s,p.id)
    &&planPoliticalProtection(s,p,'conciliate'))note(s,`${p.name}’s local political threat is averted by the settlement with its claimant.`,'politics');
}

export function chooseHeir(s, id) {
  if (!pay(s, 'chooseHeir', id)) return false;
  const heir = person(s, id);
  const previous = person(s, s.heir);
  s.heir = id;
  heir.resentment = clamp(heir.resentment - 25);
  heir.bonds[s.ruler] = clamp((heir.bonds[s.ruler] || 0) + 15, -100, 100);
  settleGrievances(heir);
  for (const sibling of children(s)) {
    if (sibling.id === id || sibling.age < 16 || !available(sibling)) continue;
    addGrievance(s, sibling, `Passed over when ${heir.name} was named heir`, sibling.trait === 'Ambitious' ? 22 : 12);
    sibling.bonds[id] = clamp((sibling.bonds[id] || 0) - 15, -100, 100);
  }
  if (previous && previous.id !== id && available(previous)) {
    addGrievance(s, previous, 'The promised inheritance was withdrawn', 12);
  }
  note(s, `${heir.name} is named heir. Their siblings will remember the choice.`, 'family');
  return true;
}

export function honor(s, id) {
  if (!pay(s, 'honor', id)) return false;
  const p = person(s, id);
  p.resentment = clamp(p.resentment - 28);
  p.stress = clamp(p.stress - 10);
  p.recognisedUntil = s.year + 2;
  p.bonds[s.ruler] = clamp((p.bonds[s.ruler] || 0) + 12, -100, 100);
  grow(p, 'leadership');
  if (p.resentment < 70) settleGrievances(p);
  s.traditions.care++;
  note(s, `${p.name} receives public recognition. Resentment falls by 28 and leadership improves.`, 'family');
  return true;
}

export function birth(s) {
  if (!pay(s, 'birth')) return false;
  const r = ruler(s);
  const spouse = person(s, r.spouse);
  const id = uid(s, 'child');
  const trait = TRAITS[Math.floor(rnd(s) * TRAITS.length)];
  let name = NAMES[Math.floor(rnd(s) * NAMES.length)];
  if (living(s).some(p => p.name === name)) name += ` ${s.nextId}`;
  const attrs = {};
  for (const key of ATTRIBUTES) {
    attrs[key] = clamp(Math.floor((r.attrs[key] + (spouse?.attrs[key] || 3)) / 5) + (rnd(s) < .3 ? 1 : 0), 1, 4);
  }
  const child = normalizePerson({id, name, age: 0, parent: r.id, otherParent: available(spouse) ? spouse.id : null,
    trait, attrs, role: 'Child', ambition: AMBITIONS[trait], education: 'leadership', bornYear: s.year});
  child.adopted = !available(spouse);
  child.bonds[r.id] = 35;
  if (available(spouse)) child.bonds[spouse.id] = 35;
  for (const sibling of children(s)) {
    child.bonds[sibling.id] = 15;
    sibling.bonds[id] = 15;
  }
  s.people.push(child);
  s.lastBirth = s.year;
  s.traditions.care++;
  note(s, `${r.name}${available(spouse) ? ` and ${spouse.name} welcome` : ' adopts'} ${name}. A new branch of the family begins.`, 'family');
  return true;
}

export function educate(s, id, attribute) {
  if (!pay(s, 'educate', id, attribute)) return false;
  const p = person(s, id);
  p.education = attribute;
  grow(p, attribute);
  p.bonds[s.ruler] = clamp((p.bonds[s.ruler] || 0) + 5, -100, 100);
  note(s, `${p.name} begins studying ${attribute}. Childhood lessons will shape their adult strengths.`, 'family');
  return true;
}

export function assignRole(s, id, role, cityId = null) {
  if (!pay(s, 'assignRole', id, {role, cityId})) return false;
  const p = person(s, id);
  stopAdultInitiative(s,p);
  clearOffice(s, id);
  p.role = role;
  if(role==='Mentor')startPersonalActivity(s,p);
  if (role === 'Governor') {
    const city = s.cities.find(c => c.id === cityId);
    city.governorId = id;
    recordCardEvent(s, 'governor', {personId:id});
    city.history ||= [];
    city.history.push({year: s.year, text: `${p.name} was appointed governor.`});
    deed(p, `Governor of ${city.name}`);
  }
  const fulfilledAmbition = (p.ambition === 'Govern a town' && role === 'Governor')
    || (p.ambition === 'Lead an army' && role === 'Commander')
    || (p.ambition === 'Keep the family together' && role === 'Mentor');
  p.resentment = clamp(p.resentment - (fulfilledAmbition ? 20 : 8));
  if (p.resentment < 70) { p.warned = false; p.warningYear = null; }
  fulfilPromise(s, p);
  note(s, `${p.name} ${role === 'Child' ? 'returns to court' : `becomes ${role.toLowerCase()}`}${role === 'Governor' ? ` of ${s.cities.find(c => c.id === cityId).name}` : ''}.${fulfilledAmbition ? ' A personal ambition is fulfilled.' : ''}`, 'family');
  return true;
}

export function promise(s, id, type = 'estate') {
  if (!pay(s, 'promise', id, type)) return false;
  const p = person(s, id);
  p.promise = {type, due: s.year + 3, fulfilled: false, broken: false,
    attribute: p.education, initialValue: p.attrs[p.education]};
  p.resentment = clamp(p.resentment - 18);
  if (p.resentment < 70) p.warned = false;
  note(s, `${ruler(s).name} promises ${p.name} ${type === 'estate' ? 'a governorship' : type === 'command' ? 'an army command' : 'further education'} by year ${p.promise.due}.`, 'family');
  return true;
}

function fulfilPromise(s, p) {
  const pledge = p.promise;
  if (!pledge || pledge.fulfilled || pledge.broken) return;
  const fulfilled = pledge.type === 'estate' ? !!occupiedOffice(s, p)
    : pledge.type === 'command' ? !!leading(s, p.id)
    : (p.attrs[pledge.attribute] || 0) >= (pledge.initialValue || 0) + 2;
  if (fulfilled) {
    pledge.fulfilled = true;
    recordCardEvent(s, 'promise', {personId:p.id});
    p.resentment = clamp(p.resentment - 20);
    p.bonds[s.ruler] = clamp((p.bonds[s.ruler] || 0) + 15, -100, 100);
    settleGrievances(p);
    note(s, `The promise to ${p.name} is kept. Trust in the ruler grows.`, 'family');
  }
}

function grantCity(s, p) {
  const faction = 'rebel-' + p.id;
  return (s.cities || []).find(c => c.owner === faction)
    || ownedCities(s).find(c => (!c.governorId || c.governorId === p.id)&&!s.appointments?.items.some(a=>a.kind==='govern'&&a.cityId===c.id&&a.personId!==p.id&&['pending','active'].includes(a.status)));
}

function dismissRebellion(s, p, cede = false) {
  const faction = 'rebel-' + p.id;
  s.enemies = (s.enemies || []).filter(e => e.faction !== faction && e.id !== p.id);
  for (const city of s.cities || []) {
    if (city.owner === faction) {
      city.owner = cede ? 'cedar' : 'you';
      city.guard = cede ? 30 : 0;
      city.history ||= [];
      city.history.push({year: s.year, text: cede ? 'Ceded to Cedar after the claimant’s exile.' : 'Returned peacefully to House Willow.'});
    }
  }
}

export function resolveClaim(s, id, choice = 'pardon') {
  if (!pay(s, 'resolveClaim', id, choice)) return false;
  const p = person(s, id);
  const previousRole = p.role;
  const formerBanner=previousRole==='Rebel'?(s.enemies||[]).find(e=>e.leaderId===id||e.faction===`rebel-${id}`):null;
  if(choice==='exile'||choice==='grant')stopAdultInitiative(s,p,{ended:choice==='exile'});
  const city = choice === 'grant' ? grantCity(s, p) : null;
  if (choice !== 'pardon' || previousRole === 'Rebel') clearOffice(s, id);
  dismissRebellion(s, p, choice === 'exile');
  if (choice === 'exile') {
    checkpointRoleTime(s,p);
    p.role = 'Rebel';
    p.exiled = true;
    if (p.claim) p.claim.stage = 'exiled';
    p.resentment = 100;
    s.armies = (s.armies || []).filter(a => a.leaderId !== id);
    const responsibility=appointmentForPerson(s,id);
    if(responsibility)endUnavailableCommand(s,responsibility);
    if (s.heir === id) s.heir = null;
    for (const rival of s.rivals || []) rival.relation = clamp(rival.relation - 20, -100, 100);
    const cedarArmy = (s.enemies || []).find(e => e.faction === 'cedar');
    if (cedarArmy) cedarArmy.hp = clamp(cedarArmy.hp + 20);
    deed(p, `Exiled in year ${s.year}`);
    note(s, `${p.name} leaves the realm in exile. Cedar welcomes the claimant; relations fall and its army gains supporters.`, 'politics');
  } else {
    p.role = city ? 'Governor' : previousRole === 'Rebel' ? 'Child' : previousRole;
    p.resentment = choice === 'grant' ? 10 : 25;
    p.stress = clamp(p.stress - 20);
    p.bonds[s.ruler] = 15;
    settleGrievances(p);
    if (city) {
      city.owner = 'you'; city.guard = 0; city.governorId = id;
    recordCardEvent(s, 'governor', {personId:id});
      city.history ||= [];
      city.history.push({year: s.year, text: `${p.name} received this governorship to settle a claim.`});
      deed(p, `Governor of ${city.name}`);
      fulfilPromise(s, p);
    }
    if(previousRole==='Rebel'&&restoreAdultInitiative(s,p,{formerBanner,activate:true}))note(s,`${p.name}’s existing independent activity is ${p.initiative.status==='active'?'restored with remaining annual time':'paused while the new office is held'}; earned experience and past spending are retained.`,'initiative');
    note(s, `${p.name} accepts ${city ? `the governorship of ${city.name}` : 'reconciliation'}. Rebel forces stand down.`, 'politics');
  }
  invalidateStewardship(s);
  avertLocalPoliticalThreats(s,id);
  return true;
}

export function marry(s, id, alliance = 'cedar') {
  if (!pay(s, 'marry', id, alliance)) return false;
  const p = person(s, id);
  const house = s.rivals.find(v => v.id === alliance);
  let name = NAMES[Math.floor(rnd(s) * NAMES.length)];
  if (living(s).some(q => q.name === name)) name += ' of ' + house.name.replace(/^House /, '');
  const partner = normalizePerson({id: uid(s, 'spouse'), name, age: Math.max(18, p.age + Math.floor(rnd(s) * 7) - 3),
    role: 'Diplomat', trait: 'Thoughtful', spouse: p.id, marriedInto: true, originHouse: alliance,
    attrs: {leadership: 3, martial: 2, stewardship: 3, diplomacy: 4}, ambition: 'Keep peace between our houses'});
  partner.bonds[p.id] = 45;
  p.bonds[partner.id] = 45;
  p.spouse = partner.id;
  s.people.push(partner);
  house.relation = clamp(house.relation + 25, -100, 100);
  house.truceUntil = Math.max(house.truceUntil || 0, s.year + 3);
  p.resentment = clamp(p.resentment - 10);
  p.stress = clamp(p.stress - 10);
  deed(p, `Marriage alliance with ${house.name}`);
  recordCardEvent(s, 'marriage', {personId:p.id});
  note(s, `${p.name} marries ${partner.name} of ${house.name}. Their spouse joins the household as a diplomat; a three-year truce is agreed.`, 'family');
  return true;
}

export function recover(s, id, activity = 'rest') {
  if (!pay(s, 'recover', id, activity)) return false;
  const p = person(s, id);
  if (newIllnessPlan(s,p,activity)) {
    const army = leading(s,id); if (army) army.ap -= 2;
    planIllnessCare(s,p,activity);
  }
  if (activity === 'care') {
    p.stress = clamp(p.stress - 10); s.traditions.care++;
    note(s, `${p.name} receives illness care for 12 gold, one court decision${leading(s,id) ? ' and 2 army AP' : ''}. Recovery is expected at the next transition; illness fatal risk is now 0%.`, 'recovery');
  } else if (activity === 'festival') {
    for (const member of living(s).filter(p=>available(p)&&!remotePerson(s,p.id))) {
      member.stress = clamp(member.stress - 15);
      member.resentment = clamp(member.resentment - 5);
      member.bonds[p.id] = clamp((member.bonds[p.id] || 0) + 8, -100, 100);
    }
    s.traditions.care += 2;
    note(s, `${p.name} hosts a festival. The household’s stress falls and family bonds strengthen.`, 'recovery');
  } else if (activity === 'training') {
    if(p.age<18){
      if(!p.initiative||p.initiative.status==='ended')anchorPersonalActivity(s,p,personLocation(s,p.id));
      refreshPersonalActivityTime(s,p);
      p.initiative.actor.ap-=2;
      for(let i=0;i<2;i++)p.initiative.history.push({year:s.year,action:'wait',reason:'Attend a separately paid court course; shared personal time is consumed.',result:'One personal AP used by court training.',ap:1,cost:0});
      p.initiative.history=p.initiative.history.slice(-20);
    }
    grow(p, p.education);
    p.stress = clamp(p.stress - 8);
    s.traditions.valor++;
    if (p.attrs[p.education] >= 8 && !p.quirks.includes('Disciplined')) p.quirks.push('Disciplined');
    note(s, `${p.name} trains in ${p.education}. Practice builds skill and confidence.`, 'recovery');
  } else {
    p.stress = clamp(p.stress - 25);
    p.injury = Math.max(0, p.injury - 2);
    s.traditions.care++;
    note(s, `${p.name} rests. Stress falls by 25 and injuries heal two years sooner.`, 'recovery');
  }
  return true;
}

function moveHeirloom(s, item, recipient, reason) {
  const holder = person(s, item.holderId);
  if (holder && item.appliedBonus) holder.attrs.leadership = clamp(holder.attrs.leadership - item.appliedBonus, 1, 12);
  const before = recipient.attrs.leadership;
  grow(recipient, 'leadership', Number(item.bonus) || 1);
  item.appliedBonus = recipient.attrs.leadership - before;
  item.holderId = recipient.id;
  item.history ||= [];
  item.history.push({year: s.year, text: `${recipient.name} received ${item.name}${reason ? ` ${reason}` : ''}.`});
}

export function transferHeirloom(s, itemId, personId) {
  if (!pay(s, 'transferHeirloom', itemId, personId)) return false;
  const item = s.heirlooms.find(h => h.id === itemId);
  const recipient = person(s, personId);
  moveHeirloom(s, item, recipient, 'from the household');
  recipient.resentment = clamp(recipient.resentment - 10);
  note(s, `${recipient.name} now carries ${item.name}. Its history continues in new hands.`, 'legacy');
  return true;
}

export function memorial(s, personId) {
  if (!pay(s, 'memorial', personId)) return false;
  const p = person(s, personId);
  const town = ownedCities(s)[0];
  s.memorials.push({id: uid(s, 'memorial'), personId, name: `${p.name}’s memorial`, year: s.year,
    cityId: town?.id || null, deeds: [...p.deeds], text: p.deeds[0] || 'A life in service to House Willow'});
  s.traditions.care += 3;
  for (const member of living(s).filter(p=>available(p)&&!remotePerson(s,p.id))) {
    member.stress = clamp(member.stress - 10);
    member.resentment = clamp(member.resentment - 8);
  }
  if (town) {
    town.history ||= [];
    town.history.push({year: s.year, text: `A memorial to ${p.name} was built here.`});
  }
  note(s, `A memorial honours ${p.name}. Their deeds become part of the household’s shared history.`, 'legacy');
  return true;
}

export function succeed(s, forced = false) {
  const heir = person(s, s.heir);
  if (!canPlay(s) || !readyForRule(s, heir)) return false;
  const old = ruler(s);
  if (!old || old.id === heir.id) return false;
  ensureGrief(s);
  const alreadyDead=old.role==='Deceased',oldLocation=personLocation(s,old.id);
  const successionObservation=beginObservation(s,{remote:false});
  try{
  if (!forced && !pay(s, 'succeed')) return false;
  const stewardshipBefore = stewardshipSuccessionSnapshot(s);
  const siblings = children(s, old.id);
  const heirActionLimit=remainingRoleActions(s,heir);checkpointRoleTime(s,heir);checkpointRoleTime(s,old);
  clearOffice(s, heir.id);
  const inheritedArmy = (s.armies || []).find(a => a.leaderId === old.id);
  const heirArmy = (s.armies || []).find(a => a.leaderId === heir.id);
  if (inheritedArmy && heirArmy) {
    heirArmy.hp = clamp(Math.max(heirArmy.hp, inheritedArmy.hp));
    s.armies = s.armies.filter(a => a.id !== inheritedArmy.id);
    if (s.selectedArmy === inheritedArmy.id) s.selectedArmy = heirArmy.id;
  } else if (inheritedArmy) inheritedArmy.leaderId = heir.id;
  // Retain the surviving army's own spent time, then cap the new command by
  // its leader's remaining authority. Both voluntary and forced succession use
  // this path, including merging an existing heir banner and governor accession.
  const successorArmy=heirArmy||inheritedArmy;
  if(successorArmy)successorArmy.ap=Math.min(successorArmy.ap,heirActionLimit);
  if(old.initiative&&oldLocation){old.initiative.actor.x=oldLocation.x;old.initiative.actor.y=oldLocation.y;}
  old.role = forced ? 'Deceased' : 'Mentor';
  if (forced) old.diedYear = s.year;
  stopAdultInitiative(s,heir,{ended:true});if(successorArmy)bindRoleTime(s,heir,'army',successorArmy.id,successorArmy);
  heir.role = 'Ruler';
  heir.resentment = 0;
  settleGrievances(heir);
  s.ruler = heir.id;
  if(!forced&&oldLocation){anchorPersonalActivity(s,old,oldLocation);startPersonalActivity(s,old);if(old.initiative){old.initiative.actor.x=oldLocation.x;old.initiative.actor.y=oldLocation.y;old.initiative.home={x:oldLocation.x,y:oldLocation.y};}}
  const inheritedAppointment=s.appointments?.items.find(a=>a.personId===heir.id&&a.status!=='ended');
  if(inheritedAppointment){
    if(inheritedAppointment.kind==='explore'&&inheritedAppointment.expedition){inheritedAppointment.expedition=null;delete inheritedAppointment.expeditionReturn;note(s,'The successor abandons the unfinished exploration expedition and its unbanked finds to take up the banner.','expedition');}
    s.gold+=inheritedAppointment.funds;inheritedAppointment.funds=0;inheritedAppointment.budget=inheritedAppointment.spent;inheritedAppointment.status='ended';inheritedAppointment.updatedYear=s.year;
    cancelPendingAppointmentOrders(s,inheritedAppointment.id,'Recipient inherited the banner');
  }
  s.heir = null;
  s.generation++;
  ensureLegacy(s);recordCardEvent(s, 'succession');
  s.lastBirth = s.year - 4;
  grow(heir, old.education || 'leadership');
  for (const sibling of siblings) {
    if (sibling.id === heir.id || !available(sibling) || sibling.age < 16) continue;
    const agreement = agreementFor(s, sibling.id, old.id);
    if (agreement) {
      if (agreement.heirId === heir.id && retainsSettlement(s, agreement)) { agreement.status = 'honored'; sibling.resentment = clamp(sibling.resentment - 12); settleGrievances(sibling); deed(sibling, `Honored the settlement supporting ${heir.name} in year ${s.year}`); }
      else { agreement.status = 'broken'; addGrievance(s, sibling, 'The succession settlement was not kept', 16); }
      continue;
    }
    const bond = sibling.bonds[heir.id] || 0;
    if (bond >= 35 || sibling.role === 'Governor' || sibling.role === 'Mentor') {
      sibling.resentment = clamp(sibling.resentment - 8);
      deed(sibling, `Supported ${heir.name}’s succession`);
    } else addGrievance(s, sibling, `${heir.name} inherited the banner`, sibling.trait === 'Ambitious' ? 20 : 10);
  }
  for (const item of s.heirlooms || []) if (item.holderId === old.id) moveHeirloom(s, item, heir, `on succeeding ${old.name}`);
  s.milestones.push({year: s.year, generation: s.generation, text: `${heir.name} succeeded ${old.name}.`});
  deed(heir, `Became ruler in year ${s.year}`);
  recordStewardshipSuccession(s, stewardshipBefore);
  note(s, `${heir.name} inherits the banner. ${forced ? `${old.name} is remembered.` : `${old.name} stays as a mentor.`} Generation ${s.generation} begins.`, 'succession');
  inheritRulerKnowledge(s,heir.id);
  witnessKnowledge(s);
  return true;
  }finally{endObservation(s,successionObservation);if(forced&&!alreadyDead&&old.role==='Deceased')witnessDeath(s,old.id,oldLocation);}
}

function removeDeadCommand(s, deceased) {
  clearOffice(s, deceased.id);
  const army = leading(s, deceased.id);
  if (!army) return;
  if(appointmentFor(s,army.id)){s.armies=s.armies.filter(a=>a.id!==army.id);if(s.selectedArmy===army.id)s.selectedArmy=s.armies.find(a=>a.leaderId===s.ruler)?.id||null;note(s,`${deceased.name}’s surviving soldiers disperse locally; no replacement commander is teleported to the post.`,'family');return;}
  const replacement = living(s).find(p => available(p) && p.age >= 18 && !away(s, p)
    && !leading(s, p.id) && !onExpedition(s, p.id) && !appointmentForPerson(s,p.id) && ['Child', 'Commander'].includes(p.role)
    && personLocation(s,p.id) && distance(personLocation(s,p.id),army)<=1);
  if (replacement) {
    const remaining=remainingRoleActions(s,replacement);checkpointRoleTime(s,replacement);
    stopAdultInitiative(s,replacement);
    army.ap=Math.min(army.ap,remaining);
    replacement.role = 'Commander';
    army.leaderId = replacement.id;bindRoleTime(s,replacement,'army',army.id,army);
    note(s, `${replacement.name} takes command of ${deceased.name}’s surviving army.`, 'family');
  } else {
    s.armies = s.armies.filter(a => a.id !== army.id);
    if (s.selectedArmy === army.id) s.selectedArmy = s.armies[0]?.id || null;
    note(s, `${deceased.name}’s soldiers disperse locally; no adult commander is physically available at the post.`, 'family');
  }
}

/** One death path for combat, expeditions, wounds and old age. No fallback heir. */
export function resolveDeath(s,id,cause){
  ensureGrief(s);
  const wasAlive=person(s,id)?.role!=='Deceased',location=personLocation(s,id);
  const observation=beginObservation(s,{source:id,location,remote:id===s.ruler?false:null});
  let result;
  try{result=resolveDeathInternal(s,id,cause);}finally{endObservation(s,observation,'A death and its consequences are reported.');}
  if(result&&wasAlive)witnessDeath(s,id,location);
  return result;
}
function resolveDeathInternal(s, id, cause) {
  const p = person(s, id);
  if (!canPlay(s) || !p || p.role === 'Deceased' || !['battle', 'expedition', 'wounds', 'age', 'illness', 'politics'].includes(cause)) return false;
  if (cause === 'illness' && !activeIllness(p)) return false;
  if (cause === 'politics' && (!activePoliticalThreat(p) || s.year!==p.politicalThreat.resolveYear || p.politicalThreat.plan!=='none')) return false;
  checkpointRoleTime(s,p);
  // A fatal expedition ends immediately; survivors return without its unbanked loot.
  if (s.expedition && (s.expedition.party?.includes(id) || s.expedition.armyId === leading(s, id)?.id)) {
    s.expedition = null;
    note(s, 'The expedition is abandoned. Its unbanked treasure is lost.', 'expedition');
  }
  if (p.role === 'Rebel' && !p.exiled) dismissRebellion(s, p);
  const deathLocation=personLocation(s,id);
  stopAdultInitiative(s,p,{ended:true});
  // Pair cleanup can emit its own dated account. Seal lifecycle fields only
  // afterwards, so no courier ever carries a death location for a living person.
  if(deathLocation)p.deathLocation={x:deathLocation.x,y:deathLocation.y};
  p.role = 'Deceased'; p.diedYear = s.year; p.deathCause = cause;
  if (cause === 'illness') p.illness = {...p.illness, stage:'fatal', changedYear:s.year};
  if (cause === 'politics') p.politicalThreat={...p.politicalThreat,stage:'fatal',changedYear:s.year};
  const responsibility=appointmentForPerson(s,id);
  if(responsibility?.kind==='govern')endUnavailableCommand(s,responsibility);
  if (s.event?.target === id) s.event = null;
  const description = {battle:'is killed in battle',expedition:'dies in the ruins',wounds:'dies from untreated wounds',illness:'dies after the warned illness',politics:'is killed in the warned political attack',age:`dies at age ${p.age}`}[cause];
  note(s, `${p.name} ${description}. Death is permanent.`, 'death');
  if (id === s.ruler) {
    if (succeed(s, true)) return true;
    removeDeadCommand(s, p);
    s.campaign.ended = true; s.campaign.defeated = true;
    s.event = null;
    s.campaign.reason = `${p.name} died without an available adult designated successor. The dynasty ends.`;
    note(s, s.campaign.reason, 'ending');
    return true;
  }
  removeDeadCommand(s, p);
  if(responsibility)endUnavailableCommand(s,responsibility);
  for (const item of s.heirlooms || []) if (item.holderId === id) moveHeirloom(s, item, ruler(s), `in memory of ${p.name}`);
  if (s.heir === id) { s.heir = null; note(s, 'Your designated successor has died. Name another before risking the ruler.', 'warning'); }
  return true;
}

function revolt(s, p) {
  const faction = 'rebel-' + p.id;
  if ((s.enemies || []).some(e => e.faction === faction)) return;
  const oldArmy = leading(s, p.id);
  const city = occupiedOffice(s, p);
  const origin = oldArmy || personLocation(s,p.id) || city || ownedCities(s)[0] || {x: 0, y: 0};
  const candidates = (s.map || []).filter(t => !isBlocked(s, t.x, t.y)
    && !(s.armies || []).some(a => a.leaderId !== p.id && a.x === t.x && a.y === t.y)
    && !(s.enemies || []).some(e => e.x === t.x && e.y === t.y));
  candidates.sort((a, b) => distance(a, origin) - distance(b, origin));
  const tile = candidates[0];
  if (!tile) return;
  stopAdultInitiative(s,p,{ended:true});
  checkpointRoleTime(s,p);
  p.role = 'Rebel';
  if (p.claim) p.claim.stage = 'revolt';
  p.rebelYear = s.year;
  p.supporters = clamp(20 + p.attrs.leadership * 5 + (oldArmy ? 25 : city ? 20 : 0));
  s.enemies.push({id: p.id, faction, name: `${p.name}’s claim`, leaderId: p.id,
    x: tile.x, y: tile.y, hp: oldArmy?.hp || clamp(45 + p.supporters / 3, 45, 85),
    ap: s.settings?.actions || 8, troops: oldArmy?.troops || {spear: 40, bow: 35, horse: 25}});
  if (oldArmy) {
    s.armies = s.armies.filter(a => a.id !== oldArmy.id);
    if (s.selectedArmy === oldArmy.id) s.selectedArmy = s.armies[0]?.id || null;
  }
  if (city) {
    city.owner = faction; city.governorId = null; city.guard = 30;
    city.history ||= [];
    city.history.push({year: s.year, text: `${p.name} raised a rebel banner here.`});
  }
  const responsibility=appointmentForPerson(s,p.id);
  if(responsibility)endUnavailableCommand(s,responsibility);
  if (s.heir === p.id) s.heir = null;
  if (p.claim) p.claim.supporters = p.supporters;
  invalidateStewardship(s);
  deed(p, `Raised a claim in year ${s.year}`);
  note(s, `${p.name} raises a rebel banner${city ? ` over ${city.name}` : ''}. Their supporters now march against the household. Reconciliation is still possible.`, 'revolt');
}

function fulfilledAmbition(p) {
  return (p.ambition === 'Govern a town' && p.role === 'Governor')
    || (p.ambition === 'Lead an army' && p.role === 'Commander')
    || (p.ambition === 'Keep the family together' && ['Mentor', 'Diplomat'].includes(p.role))
    || (p.ambition === 'Win renown' && p.deeds.length > 0);
}

export function yearFamily(s) {
  if (!canPlay(s)) return;
  const oldRulerId = s.ruler;
  const initialGeneration = s.generation;
  // Aging and coming-of-age happen at this transition before illness resolves,
  // matching the existing adult succession threshold. Observe each actual place;
  // resolve the ruler last, before passive healing, and stop on succession.
  for (const p of [...living(s)].sort((a,b)=>Number(a.id===oldRulerId)-Number(b.id===oldRulerId))) {
    const observation=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});
    try {
      normalizePerson(p);
      p.age++;
      reconcileMentoring(s);
      if (p.age === 16) note(s, `${p.name} turns 16 and can now be named heir.`, 'family');
      if (p.age === 18) {
        grow(p, p.education);
        if (!p.quirks.includes('Coming of age')) p.quirks.push('Coming of age');
        note(s, `${p.name} comes of age. Adult appointments and marriage are now possible.`, 'family');
      }
      if (p.age >= 6 && p.age < 18 && p.age % 3 === 0) grow(p, p.education);
      const prior = p.illness && structuredClone(p.illness);
      const outcome = advanceIllness(s,p,{stressAtTransition:p.stress});
      if (outcome.death) {
        // No intermediate fatal/living report: the nested common death event
        // seals the terminal illness and person lifecycle together.
        p.illness = prior;
        resolveDeath(s,p.id,'illness');
      }
    } finally {endObservation(s,observation,'Annual age and dated illness account.');}
    if (!canPlay(s) || s.ruler!==oldRulerId || s.generation!==initialGeneration) return;
  }
  const wounds = living(s).map(p => ({id:p.id, risk:woundDeathRisk(s, p)}));
  for (const p of living(s)) {
    const observation=beginObservation(s,{source:p.id,location:personLocation(s,p.id)});
    try{
    normalizePerson(p);
    if (p.injury > 0 && !onExpedition(s, p.id)) p.injury--;
    if (!onExpedition(s, p.id)) p.stress = clamp(p.stress - (p.role === 'Mentor' ? 8 : 3));
    if (!available(p)) continue;
    if (p.role === 'Governor'&&!appointmentForPerson(s,p.id)) {
      const city = occupiedOffice(s, p);
      if (!city || city.owner !== 'you') {
        clearOffice(s, p.id); p.role = 'Child';
        addGrievance(s, p, 'Lost their governorship', 8);
      } else if (!away(s, p)) {
        const bonus = p.attrs.stewardship + Math.floor(s.traditions.craft / 5);
        s.gold += bonus;
        if (s.year % 4 === 0) grow(p, 'stewardship');
        s.traditions.craft++;
        note(s, `${p.name}’s stewardship brings ${bonus} extra gold from ${city.name}.`, 'realm');
      }
    }
    if (p.role === 'Diplomat' && !away(s, p)) {
      for (const rival of s.rivals || []) rival.relation = clamp(rival.relation + Math.max(1, Math.floor(p.attrs.diplomacy / 2)), -100, 100);
      if (s.year % 4 === 0) grow(p, 'diplomacy');
    }
    // Mentoring now uses the shared two-person schedule; no passive duplicate reward.
    fulfilPromise(s, p);
    if (p.promise && !p.promise.fulfilled && !p.promise.broken && s.year > p.promise.due) {
      p.promise.broken = true;
      addGrievance(s, p, `The promised ${p.promise.type} never arrived`, 30);
      note(s, `The promise to ${p.name} is broken. Resentment rises sharply.`, 'politics');
    }
    if (p.id !== s.ruler && p.age >= 16 && p.parent && p.id !== s.heir && !away(s, p)) {
      let change = p.parent === s.ruler && s.heir ? (p.trait === 'Ambitious' ? 7 : 3)
        : p.grievances.some(g => typeof g === 'object' && !g.resolved) ? 3 : 0;
      if (fulfilledAmbition(p)) change -= 3;
      if ((p.recognisedUntil || 0) >= s.year) change -= 5;
      if ((p.bonds[s.ruler] || 0) >= 35) change -= 2;
      p.resentment = clamp(p.resentment + change);
      p.supporters = Math.round(p.resentment * .3 + p.attrs.leadership * 3 + (p.role === 'Commander' ? 15 : p.role === 'Governor' ? 10 : 0));
      if (p.resentment >= 70 && p.role !== 'Rebel') {
        if (!p.claim || ['settled', 'exiled'].includes(p.claim.stage)) beginClaim(s, p);
        else if (p.claim.lastYear !== s.year) {
          p.claim.lastYear = s.year; p.claim.supporters = clamp(Math.max(p.claim.supporters, p.supporters) + 8);
          p.supporters = p.claim.supporters;
          if (s.year >= p.claim.dueYear) {
            p.claim.stage = 'ultimatum'; p.resentment = clamp(p.resentment + 6);
            note(s, `${p.name} presses an ultimatum with ${p.supporters} supporters. The unanswered demand adds 6 resentment.`, 'claim');
          }
        }
      }
      if (p.warned && p.warningYear !== s.year && p.resentment >= 90) {
        revolt(s, p);
      } else if (p.resentment >= 70 && !p.warned) {
        p.warned = true; p.warningYear = s.year;
        note(s, `${p.name} is gathering supporters (${p.resentment} resentment). Recognition, a kept promise or negotiation could prevent a revolt next year.`, 'warning');
      } else if (p.resentment < 70) {
        p.warned = false; p.warningYear = null;
        if (p.claim && p.claim.stage !== 'revolt') { p.claim.stage = 'settled'; p.claim.supporters = 0; }
      }
    }
    if (p.stress >= 70 && !p.quirks.includes('Wary')) {
      p.quirks.push('Wary');
      p.resentment = clamp(p.resentment + 5);
      note(s, `${p.name} becomes wary after years of strain. Rest or a family festival may help.`, 'recovery');
    }
    }finally{endObservation(s,observation,'Annual household account.');}
  }

  const lifespan = clamp(s.settings?.lifespan || 72, 50, 100);
  const r = ruler(s);
  if (r.age >= lifespan) {
    resolveDeath(s, r.id, 'age');
    if (!canPlay(s)) return;
  } else if (r.age >= lifespan - 7 && (r.age === lifespan - 7 || !readyForRule(s, person(s, s.heir)))) {
    note(s, `${r.name} is ${r.age}. Prepare an adult heir before age ${lifespan}, or pass on the banner while they can still mentor.`, 'warning');
  }
  for (const p of living(s)) {
    if (p.id === s.ruler || p.id === oldRulerId || p.age < lifespan + 4) continue;
    resolveDeath(s, p.id, 'age');
  }
  // Use wounds present at the transition, before passive annual healing.
  // Resolve other relatives first so an heir dying this year cannot inherit later.
  wounds.sort((a,b) => Number(a.id === oldRulerId) - Number(b.id === oldRulerId));
  for (const wound of wounds) {
    if (wound.risk && person(s, wound.id)?.role !== 'Deceased' && rnd(s) * 100 < wound.risk) resolveDeath(s, wound.id, 'wounds');
    if (!canPlay(s) || s.ruler!==oldRulerId || s.generation!==initialGeneration) return;
  }
  for(const p of [...living(s)].sort((a,b)=>Number(a.id===oldRulerId)-Number(b.id===oldRulerId))) {
    const location=personLocation(s,p.id),observation=beginObservation(s,{source:p.id,location});
    try {
      const prior=p.politicalThreat&&structuredClone(p.politicalThreat);
      const outcome=advancePoliticalThreat(s,p,{location});
      if(outcome.death){p.politicalThreat=prior;resolveDeath(s,p.id,'politics');}
      else if(outcome.injury)p.injury=Math.min(100,p.injury+outcome.injury);
      if(p.id===s.ruler&&!outcome.changed&&!activePoliticalThreat(p))for(const source of living(s)) {
        const grievance=source.grievances?.filter(g=>g&&typeof g==='object'&&g.resolved===false).sort((a,b)=>b.year-a.year).find(g=>!p.politicalThreat||g.year>p.politicalThreat.onsetYear);
        if(beginPoliticalThreat(s,p,{source,grievance,location,sourceLocation:personLocation(s,source.id)}))break;
      }
    } finally {endObservation(s,observation,'Dated political threat and local response account.');}
    if(!canPlay(s)||s.ruler!==oldRulerId||s.generation!==initialGeneration)return;
  }
}

const SETTLEMENT_KINDS = ['title', 'office', 'heirloom'];
const CLAIM_STAGES = ['petition', 'ultimatum', 'revolt', 'settled', 'exiled'];
const CLAIM_DEMANDS = ['recognition', 'estate', 'heirloom'];

/** Optional version-2 extension. Views never initialize or mutate it. */
export function ensureSuccession(s, {validate = false} = {}) {
  if (s.succession === undefined) s.succession = {agreements: []};
  const fail = () => { throw new Error('Saved succession agreements or claimant demands are invalid.'); };
  if (!s.succession || Array.isArray(s.succession) || !Array.isArray(s.succession.agreements) || s.succession.agreements.length > 100) fail();
  const ids = new Set((s.people || []).map(p => p.id));
  const integer = n => Number.isInteger(n) && n >= 0 && n <= 10000;
  const unique = new Set();
  for (const a of s.succession.agreements) {
    if (!a || !ids.has(a.rulerId) || !ids.has(a.heirId) || !ids.has(a.personId) || a.personId === a.heirId || !SETTLEMENT_KINDS.includes(a.kind) || !integer(a.year) || a.year > s.year || !integer(a.generation) || a.generation < 1 || !['pledged', 'honored', 'broken'].includes(a.status) || !Number.isFinite(a.reduction) || a.reduction < 0 || a.reduction > 50 || (a.kind === 'title' ? a.targetId !== null : typeof a.targetId !== 'string')) fail();
    if (a.kind === 'office' && !s.cities.some(c => c.id === a.targetId) || a.kind === 'heirloom' && !s.heirlooms.some(h => h.id === a.targetId)) fail();
    const key = `${a.rulerId}:${a.personId}`; if (unique.has(key)) fail(); unique.add(key);
  }
  for (const p of s.people || []) {
    if (p.claim === undefined || p.claim === null) continue;
    const c = p.claim;
    if (!c || Array.isArray(c) || !CLAIM_STAGES.includes(c.stage) || !CLAIM_DEMANDS.includes(c.kind) || !integer(c.openedYear) || !integer(c.dueYear) || c.dueYear !== c.openedYear + 1 || c.openedYear > s.year || !integer(c.lastYear) || c.lastYear > s.year || !Number.isFinite(c.supporters) || c.supporters < 0 || c.supporters > 100 || !(c.targetId === null || typeof c.targetId === 'string')) fail();
    if (c.kind === 'heirloom' ? !s.heirlooms.some(h => h.id === c.targetId) : c.targetId !== null) fail();
  }
  return s.succession;
}

function agreementFor(s, id, rulerId = s.ruler) { return s.succession?.agreements?.find(a => a.rulerId === rulerId && a.personId === id) || null; }
function retainsSettlement(s, a) {
  if (a.kind === 'title') return true;
  if (a.kind === 'office') return s.cities.some(c => c.id === a.targetId && c.owner === 'you' && c.governorId === a.personId);
  return s.heirlooms.some(h => h.id === a.targetId && h.holderId === a.personId);
}
function settlementReduction(p, heirId, kind) {
  const base = kind === 'office' ? p.trait === 'Thoughtful' ? 30 : 22 : kind === 'heirloom' ? p.trait === 'Ambitious' ? 26 : 20 : p.trait === 'Ambitious' ? 20 : 12;
  return Math.max(6, base - ((p.bonds?.[heirId] || 0) < 0 ? 6 : 0));
}
export function settlementActionInfo(s, id, kind, targetId = null) {
  const p = person(s, id), h = person(s, s.heir), r = ruler(s);
  const info = {allowed: false, kind, targetId, label: kind === 'office' ? 'Grant a governorship' : kind === 'heirloom' ? 'Grant an heirloom' : 'Name Keeper of the House', cost: {court: 1, gold: kind === 'title' ? 18 : kind === 'office' ? 10 : 0}, reason: '', reduction: p ? settlementReduction(p, s.heir, kind) : 0};
  const deny = reason => ({...info, reason});
  if (!SETTLEMENT_KINDS.includes(kind)) return deny('Choose a title, governorship or heirloom.');
  if (!canPlay(s) || !available(r) || away(s, r) || onExpedition(s, r.id)) return deny('The ruler must be available to settle the inheritance.');
  if (!h || h.parent !== s.ruler || !available(h) || h.age < 16 || away(s, h) || onExpedition(s, h.id)) return deny('Name an available heir at home before negotiating the inheritance.');
  if (remotePerson(s, h.id)) return deny('Recall the named heir to the ruler before negotiating the inheritance.');
  if (!available(p) || p.parent !== s.ruler || p.id === h.id || p.age < 16) return deny('Choose a passed-over child aged 16 or older.');
  if (away(s, p) || onExpedition(s, p.id)) return deny(`${p.name} must return home before negotiating.`);
  if (agreementFor(s, id)) return deny('This relative has already received a succession settlement from this ruler.');
  if ((s.succession?.agreements?.length || 0) >= 100) return deny('The household settlement archive is full.');
  if (kind === 'title' && targetId !== null) return deny('A ceremonial title does not require a town or heirloom.');
  if (kind === 'office') {
    const city = s.cities.find(c => c.id === targetId);
    if (p.age < 18 || leading(s, p.id)) return deny('A governorship requires an adult who does not command an army.');
    if (!city || city.owner !== 'you' || city.governorId || occupiedOffice(s, p)) return deny('Choose an unassigned friendly town and a relative without a governorship.');
    const localOffice=familyActionInfo(s,'assignRole',id,{role:'Governor',cityId:targetId});
    if(!localOffice.allowed)return deny(localOffice.reason);
    info.label = `Grant ${city.name}`;
  }
  if (kind === 'heirloom') {
    const item = s.heirlooms.find(h => h.id === targetId);
    if (!item || item.holderId !== s.ruler) return deny('Choose an heirloom currently held by the ruler.');
    info.label = `Grant ${item.name}`;
    const transfer = familyActionInfo(s, 'transferHeirloom', item.id, id);
    if (!transfer.allowed) return deny(transfer.reason);
  }
  if (remotePerson(s, id)) return deny('Recall this absent relative before giving personal court instructions.');
  if (s.court < info.cost.court || s.gold < info.cost.gold) return deny(`Requires ${info.cost.court} court decision${info.cost.gold ? ` and ${info.cost.gold} gold` : ''}.`);
  return {...info, allowed: true, reason: `Grant now: resentment falls by ${info.reduction}. If the named heir inherits and the grant is retained, resentment falls by another 12 instead of a succession grievance.`};
}
export function offerSettlement(s, id, kind, targetId = null) {
  const info = settlementActionInfo(s, id, kind, targetId); if (!info.allowed) return false;
  ensureSuccession(s); const p = person(s, id), h = person(s, s.heir);
  s.court -= info.cost.court; s.gold -= info.cost.gold;
  if (kind === 'office') {
    stopAdultInitiative(s,p);
    p.role = 'Governor'; const city = s.cities.find(c => c.id === targetId); city.governorId = id;
    city.history.push({year: s.year, text: `${p.name} received this governorship in the succession settlement.`});
    recordCardEvent(s, 'governor', {personId: id}); fulfilPromise(s, p);
  }
  if (kind === 'heirloom') moveHeirloom(s, s.heirlooms.find(h => h.id === targetId), p, 'in the succession settlement');
  s.succession.agreements.push({rulerId: s.ruler, heirId: s.heir, personId: id, kind, targetId, year: s.year, generation: s.generation, reduction: info.reduction, status: 'pledged'});
  p.resentment = clamp(p.resentment - info.reduction);
  p.bonds[h.id] = clamp((p.bonds[h.id] || 0) + 10, -100, 100);
  p.bonds[s.ruler] = clamp((p.bonds[s.ruler] || 0) + 5, -100, 100);
  if (p.resentment < 70) { p.warned = false; p.warningYear = null; if (p.claim && !['revolt', 'exiled'].includes(p.claim.stage)) p.claim.stage = 'settled'; }
  deed(p, `Accepted ${kind === 'title' ? 'the title Keeper of the House' : 'a succession settlement'} in support of ${h.name} in year ${s.year}`);
  note(s, `${p.name} accepts ${kind === 'title' ? 'the ceremonial title Keeper of the House' : kind === 'office' ? s.cities.find(c => c.id === targetId).name + ' as governor' : s.heirlooms.find(h => h.id === targetId).name}. They pledge support to ${h.name}; resentment falls by ${info.reduction}.`, 'settlement');
  return true;
}
export function successionView(s) {
  const h = person(s, s.heir);
  const relatives = children(s).filter(p => available(p) && p.id !== s.heir && p.age >= 16).map(p => {
    const agreement = agreementFor(s, p.id);
    const honored = agreement?.heirId === s.heir && retainsSettlement(s, agreement);
    const supported = (p.bonds[s.heir] || 0) >= 35 || p.role === 'Governor' || p.role === 'Mentor';
    const projectedResentment = clamp(p.resentment + (honored ? -12 : agreement ? 16 : supported ? -8 : p.trait === 'Ambitious' ? 20 : 10));
    return {personId: p.id, name: p.name, reaction: !h ? 'Awaiting an heir' : honored ? 'Promises support' : agreement ? 'Settlement no longer secures support' : supported ? 'Likely to support the heir' : p.trait === 'Ambitious' ? 'Resents being passed over' : 'Wants a place in the new household', resentment: p.resentment, projectedResentment, agreement: agreement ? {...agreement} : null,
      options: [settlementActionInfo(s, p.id, 'title'), ...ownedCities(s).filter(c => !c.governorId).map(c => settlementActionInfo(s, p.id, 'office', c.id)), ...(s.heirlooms || []).filter(h => h.holderId === s.ruler).map(h => settlementActionInfo(s, p.id, 'heirloom', h.id))]};
  });
  return {heirId: h?.id || null, heirName: h?.name || null, relatives, agreements: (s.succession?.agreements || []).map(a => ({...a}))};
}
function beginClaim(s, p) {
  const item = s.heirlooms.find(h => h.holderId === s.ruler);
  const kind = p.trait === 'Thoughtful' && !leading(s, p.id) && !occupiedOffice(s, p) ? 'estate' : p.trait === 'Ambitious' && item ? 'heirloom' : 'recognition';
  p.claim = {kind, targetId: kind === 'heirloom' ? item.id : null, stage: 'petition', openedYear: s.year, dueYear: s.year + 1, lastYear: s.year, supporters: clamp(p.supporters || 0)};
  const demand = demandText(s, p.claim);
  note(s, `${p.name} petitions for ${demand.title.toLowerCase()}. Answer before the next annual review or their supporters will press an ultimatum.`, 'claim');
}
function demandText(s, claim) {
  if (claim.kind === 'estate') return {kind: claim.kind, title: 'A town to govern', detail: 'They want an estate and a lasting place in the realm. A land grant costs 30 gold and 1 court decision.'};
  if (claim.kind === 'heirloom') return {kind: claim.kind, title: s.heirlooms.find(h => h.id === claim.targetId)?.name || 'A family heirloom', detail: 'They want this symbol of the household. Giving it up costs 1 court decision and transfers its leadership bonus.'};
  return {kind: claim.kind, title: 'A seat on the family council', detail: 'Public recognition costs 12 gold and 1 court decision. The ceremonial seat does not replace an existing appointment.'};
}
function demandActionInfo(s, p) {
  const c = p?.claim, cost = {court: 1, gold: c?.kind === 'estate' ? 30 : c?.kind === 'recognition' ? 12 : 0};
  const info = {allowed: false, cost, label: 'Meet the demand', reason: ''};
  const deny = reason => ({...info, reason});
  if (!c || !['petition', 'ultimatum'].includes(c.stage) || p.resentment < 70 || !available(p)) return deny('Only an active, peaceful claimant can receive a concession.');
  if (!canPlay(s) || !available(ruler(s)) || away(s, ruler(s)) || onExpedition(s, s.ruler) || away(s, p) || onExpedition(s, p.id)) return deny('The ruler and claimant must be available at home.');
  if (c.kind === 'estate') {const grant = familyActionInfo(s, 'resolveClaim', p.id, 'grant'); if (!grant.allowed) return deny(grant.reason);}
  if (c.kind === 'heirloom') {
    if (!s.heirlooms.some(h => h.id === c.targetId && h.holderId === s.ruler)) return deny('The requested heirloom is no longer held by the ruler. Reconciliation is still available.');
    const transfer = familyActionInfo(s, 'transferHeirloom', c.targetId, p.id);
    if (!transfer.allowed) return deny(transfer.reason);
  }
  if (remotePerson(s, p.id)) return deny('Recall this absent relative before giving personal court instructions.');
  if (s.court < cost.court || s.gold < cost.gold) return deny(`Requires ${cost.court} court decision${cost.gold ? ` and ${cost.gold} gold` : ''}.`);
  return {...info, allowed: true, reason: `Resolve the petition, dismiss its supporters and lower resentment to ${c.kind === 'estate' ? 10 : 30}.`};
}
export function claimantView(s, id = null) {
  const views = (s.people || []).filter(p => p.claim && !['settled', 'exiled'].includes(p.claim.stage) && p.role !== 'Deceased' && !p.exiled).map(p => ({personId: p.id, name: p.name, stage: p.claim.stage, supporters: p.claim.supporters, demand: demandText(s, p.claim), dueYear: p.claim.dueYear,
    reason: p.claim.stage === 'revolt' ? 'Their banner is in revolt. Reconcile, offer land or exile the claimant.' : p.claim.stage === 'ultimatum' ? 'An unmet demand adds pressure each annual review. At 90 resentment a warned claimant may revolt.' : `Answer before year ${p.claim.dueYear}. A full annual warning precedes any revolt.`, answerInfo: demandActionInfo(s, p)}));
  return id === null ? views : views.find(v => v.personId === id) || null;
}
export function answerDemand(s, id) {
  const p = person(s, id), info = demandActionInfo(s, p); if (!info.allowed) return false;
  const c = p.claim;
  if (c.kind === 'estate') {if (!resolveClaim(s, id, 'grant')) return false;}
  else {
    s.court -= info.cost.court; s.gold -= info.cost.gold;
    if (c.kind === 'heirloom') moveHeirloom(s, s.heirlooms.find(h => h.id === c.targetId), p, 'to settle the claimant’s petition');
    if (c.kind === 'recognition') p.recognisedUntil = s.year + 2;
    p.resentment = 30; p.stress = clamp(p.stress - 10); p.bonds[s.ruler] = clamp((p.bonds[s.ruler] || 0) + 10, -100, 100); settleGrievances(p);
  }
  c.stage = 'settled'; c.supporters = 0; p.supporters = 0;
  deed(p, `Settled a claim peacefully in year ${s.year}`);
  note(s, `${p.name} accepts ${demandText(s, c).title.toLowerCase()}. Their petition is settled and supporters stand down.`, 'claim');
  return true;
}
