// Pure forecasts shared by simulation and interface. Reading risk never rolls RNG.
export const ruthless = s => s.settings?.mortality === 'ruthless';

export function battleDeathRisk(s, army, received) {
  if (!ruthless(s) || !army || received <= 0) return 0;
  const remaining = Math.max(0, army.hp - received);
  if (remaining === 0) return 100;
  return remaining <= 25 ? 45 : 0;
}

export function woundDeathRisk(s, person) {
  if (!ruthless(s) || !person || ['Deceased', 'Rebel', 'Exiled'].includes(person.role) || person.exiled) return 0;
  return person.injury >= 2 ? Math.min(45, person.injury * 10) : 0;
}

export function expeditionDeathRisk(s, depth, danger) {
  // An individual can die only if a trap strikes; the forecast is the total risk.
  return ruthless(s) && depth >= 3 ? Math.round(danger * .25 * 100) / 100 : 0;
}
