// Private causal bookkeeping. Acknowledgement suppresses repeated/legacy grief;
// notices alone hold sourced knowledge and may be forwarded to another person.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const date = (value, maximum) => Number.isInteger(value) && value >= 1 && value <= maximum;
export function ensureGrief(s) {
  const people = new Set((s.people || []).map(p => p.id));
  const historical = () => (s.people || []).filter(p => p.role === 'Deceased').map(p => p.id);
  if (s.grief === undefined) s.grief = {version:1, acknowledged:{}, notices:{}};
  const g = s.grief, fail = () => {throw new Error('Saved grief acknowledgements or death notices are invalid.');};
  if (!object(g) || Object.keys(g).length !== 3 || g.version !== 1 || !object(g.acknowledged) || !object(g.notices)
    || Object.keys(g.acknowledged).length > people.size || Object.keys(g.notices).length > people.size) fail();
  for (const [id, deaths] of Object.entries(g.acknowledged)) {
    if (!people.has(id) || !Array.isArray(deaths) || deaths.length > people.size || new Set(deaths).size !== deaths.length
      || deaths.some(deathId => typeof deathId !== 'string' || !people.has(deathId) || s.people.find(p=>p.id===deathId)?.role!=='Deceased')) fail();
  }
  for (const [id, notices] of Object.entries(g.notices)) {
    if (!people.has(id) || !object(notices) || Object.keys(notices).length > people.size) fail();
    for (const [deathId, n] of Object.entries(notices)) {
      if (!people.has(deathId) || s.people.find(p=>p.id===deathId)?.role!=='Deceased' || !object(n) || Object.keys(n).length !== 3 || !date(n.year, s.year)
        || !people.has(n.source) || !date(n.receivedYear, s.year) || n.receivedYear < n.year) fail();
    }
  }
  // Legacy deaths already applied the former immediate mourning rule. Suppress
  // replay without adding a single fact to notices, personal or court knowledge.
  // Newly joined household members likewise do not grieve historical deaths.
  const baseline = historical();
  for (const id of people) {
    if (!Object.hasOwn(g.acknowledged, id)) g.acknowledged[id] = [...baseline];
    if (!Object.hasOwn(g.notices, id)) g.notices[id] = {};
  }
  return g;
}
