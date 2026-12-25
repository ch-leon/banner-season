// Pick one of two rewards each time a town reaches a new level. Core games only.
// Numbers live here. A pick belongs to its town, so its yearly benefits follow
// the town when it changes hands. One-off rewards are paid when picked.
import {levelFor} from './town-rules.mjs';
import {isCore} from './rules.mjs';

const reward=(id,name,icon,description,effect)=>Object.freeze({id,name,icon,description,...effect});
export const TOWN_REWARDS=Object.freeze({
  2:Object.freeze([
    reward('toll-gate','Toll gate','⛩','This town earns 5 more gold every year.',{gold:5}),
    reward('war-chest','War chest','◈','Take 40 gold now.',{purse:40})
  ]),
  3:Object.freeze([
    reward('stone-walls','Stone walls','⬡','This town holds 20 more garrison, rebuilds 6 more each year and has 4 more defence.',{guardCap:20,garrison:6,defense:4}),
    reward('drill-yard','Drill yard','⚔','Armies in or beside this town recover 15 more strength every year.',{healing:15})
  ]),
  4:Object.freeze([
    reward('guildhall','Guildhall','▥','This town earns 10 more gold every year.',{gold:10}),
    reward('veterans','Veterans','✦','Every army you have now gains the experience of 3 victories.',{experience:3})
  ])
});
const LEVELS_WITH_PICKS=Object.keys(TOWN_REWARDS).map(Number);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const picked=town=>LEVELS_WITH_PICKS.flatMap(level=>TOWN_REWARDS[level].filter(r=>r.id===town?.rewards?.[level]));

/** The rewards this town has taken, lowest level first. */
export const townRewards=(s,town)=>isCore(s)?picked(town):[];
/** The next pick waiting in this town, or null. The highest level ever reached
 * counts, so clearing and rebuilding never offers a level twice. */
export function pendingReward(s,town){
  if(!isCore(s))return null;
  const level=LEVELS_WITH_PICKS.find(l=>l<=(town?.peak||1)&&!town.rewards?.[l]);
  return level?{level,options:TOWN_REWARDS[level]}:null;
}
/** Remembers the highest level a town has reached. */
export function recordPeak(s,town){
  const level=levelFor(town.plots.length);
  if(isCore(s)&&level>(town.peak||1))town.peak=level;
}
/** Adds yearly benefits from picks to a town's building effects. */
export function withRewards(s,town,effects){
  const total={...effects};
  for(const r of townRewards(s,town))for(const k of ['gold','healing','defense','garrison'])total[k]+=r[k]||0;
  return total;
}
export const rewardGuardCap=(s,town)=>townRewards(s,town).reduce((n,r)=>n+(r.guardCap||0),0);

/** The saved record for one town, checked. Damaged records are rejected. */
export function savedRewards(s,raw,plots){
  if(!isCore(s))return {};
  const {peak=1,rewards={}}=raw,top=LEVELS_WITH_PICKS.at(-1);
  const ok=Number.isInteger(peak)&&peak>=1&&peak<=top&&object(rewards)&&Object.entries(rewards).every(([level,id])=>Object.hasOwn(TOWN_REWARDS,level)&&Number(level)<=peak&&TOWN_REWARDS[level].some(r=>r.id===id));
  if(!ok)throw new Error('A saved town’s level rewards are invalid.');
  const highest=Math.max(peak,levelFor(plots.length));
  return {...(highest>1?{peak:highest}:{}),...(Object.keys(rewards).length?{rewards:{...rewards}}:{})};
}
