// Which game a campaign plays. New games use the core rules; saves made before
// this setting existed are classic and keep every system they started with.
export const RULE_SETS=Object.freeze(['core','classic']);

/** Deep systems paused in core games. To bring one back, set it to true. */
export const CORE_SYSTEMS=Object.freeze({
  appointments:false, // relatives sent on independent responsibilities
  reports:false,      // delayed, dated accounts in place of the live world
  illness:false,      // strain illness
  politics:false,     // warned plots by local claimants
  initiatives:false   // adults choosing their own study and visits
});
export const isCore=s=>s?.settings?.rules==='core';
export const systemOn=(s,id)=>!isCore(s)||CORE_SYSTEMS[id]===true;
