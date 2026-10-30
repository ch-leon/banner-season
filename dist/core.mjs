export const clamp = (n, min = 0, max = 100) => Math.min(max, Math.max(min, Number.isFinite(+n) ? +n : min));
export function rnd(s) {
  let n = (s.rng || 17637) | 0;
  n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
  s.rng = n >>> 0;
  return s.rng / 4294967296;
}
export function uid(s, prefix = 'id') { s.nextId = (s.nextId || 10) + 1; return `${prefix}-${s.nextId}`; }
export function note(s, text, type = 'story') {
  s.last = String(text);
  s.log ||= [];
  s.log.unshift({year: s.year, text: s.last, type});
  if (s.log.length > 2000) s.log.length = 2000;
}
export const person = (s, id) => s.people?.find(p => p.id === id);
export const ruler = s => person(s, s.ruler);
export const living = s => (s.people || []).filter(p => p.role !== 'Deceased');
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
// A missing explicitly selected army must never redirect commands to another.
export const activeArmy = s => s.selectedArmy == null ? s.armies?.[0] : s.armies?.find(a => a.id === s.selectedArmy);
export const atCity = (s, x, y) => s.cities?.find(c => c.x === x && c.y === y);
export const tile = (s, x, y) => s.map?.find(t => t.x === x && t.y === y);
export function isBlocked(s, x, y) { const t = tile(s, x, y); return !t || ['water', 'mountain'].includes(t.terrain); }
export const ownedCities = s => (s.cities || []).filter(c => c.owner === 'you');
export const canPlay = s => !s.campaign?.ended;
export function spendCourt(s, cost = 1) { if (!canPlay(s) || s.court < cost) return false; s.court -= cost; return true; }
export function normalizePerson(p) {
  p.parent ??= null; p.spouse ??= null; p.trait ||= 'Thoughtful';
  p.attrs = {leadership: 3, martial: 3, stewardship: 3, diplomacy: 3, ...p.attrs};
  p.role ||= 'Child'; p.resentment ??= 0; p.grievances ||= [];
  p.ambition ||= 'Serve the household'; p.education ||= 'leadership';
  p.stress ??= 0; p.injury ??= 0; p.quirks ||= []; p.deeds ||= []; p.bonds ||= {};
  p.warned ??= false; p.promise ??= null;
  return p;
}
