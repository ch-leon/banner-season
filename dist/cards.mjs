import {clamp, note, person, ruler, ownedCities, canPlay} from './core.mjs';

export const CARD_LIMITS=Object.freeze({heirloom:1,teaching:2,ambition:1});
const card=(id,name,type,effect,unlock,lore,starter=false,icon='✦')=>Object.freeze({id,name,type,effect,unlock,lore,starter,icon});
export const CARD_CATALOG=Object.freeze([
  card('wayfarer-sign','Wayfarer’s Sign','heirloom','Your ruler’s army deals +2 damage.','Available from the beginning.','A small brass sign, carried by those who take the first road.',true,'◈'),
  card('riverglass-ward','Riverglass Ward','heirloom','Your ruler’s army receives 2 less damage per exchange.','Visit a shrine.','Riverglass keeps the memory of waters that never broke.',false,'◇'),
  card('ironleaf-buckle','Ironleaf Buckle','heirloom','Your ruler’s army deals +4 damage.','Capture a town.','An iron leaf fastens the cloak of a leader who held their ground.',false,'❖'),
  card('ancestor-lantern','Ancestor Lantern','heirloom','Expedition danger is reduced by 12 percentage points.','Complete a succession or win a campaign.','Its light is tended by every hand that inherits the household.',false,'☼'),
  card('roadcraft','Roadcraft','teaching','Forest movement costs your ruler’s army 1 point instead of 2.','Available from the beginning.','Read the roots, follow the deer, and arrive before the rain.',true,'⌁'),
  card('household-ledger','Household Ledger','teaching','Receive 4 extra gold each year.','Available from the beginning.','Small accounts, faithfully kept, become a lasting realm.',true,'▤'),
  card('kindly-court','Kindly Court','teaching','Each year, loyal family members lose 3 resentment and 3 stress.','Available from the beginning.','A place at the table can be worth more than a place in the line.',true,'✿'),
  card('field-medicine','Field Medicine','teaching','Each year, your ruler’s surviving army heals 8 more strength; the ruler recovers 1 injury year.','Win a battle with an army, or return from an explored ruin.','Carry clean linen as carefully as the banner.',false,'✚'),
  card('watchful-paths','Watchful Paths','teaching','Your ruler’s army receives 3 less damage while in forest.','Visit a watchtower.','The trees hide the patient, never the careless.',false,'♧'),
  card('promise-keeping','Promise Keeping','teaching','Relations with every rival house improve by 3 each year.','Fulfil a promise to a family member.','News of a kept word travels farther than its speaker.',false,'∞'),
  card('caravan-logistics','Caravan Logistics','teaching','Receive 2 extra gold per friendly town each year.','Rescue the lost caravan.','A safe road carries bread, letters and the next season’s fortune.',false,'⇢'),
  card('first-banner','First Banner','ambition','Capture 1 town after sealing. Reward: 20 gold, once for this ruler.','Available from the beginning.','Leave a place where the next generation can begin.',true,'⚑'),
  card('prosperous-estate','Prosperous Estate','ambition','Earn 60 town-income gold after sealing. Reward: 35 gold, once for this ruler.','Appoint a governor.','An estate is measured in winters its people can endure.',false,'▥'),
  card('far-horizons','Far Horizons','ambition','Complete 2 quests after sealing. Reward: 30 gold, once for this ruler.','Return from an explored ruin.','The finest inheritance is a world made a little larger.',false,'✧'),
  card('lasting-accord','Lasting Accord','ambition','End 3 consecutive years with every rival house under treaty. Reward: 25 gold, once for this ruler.','Arrange a marriage or sign an alliance.','Let three quiet winters be the proof of your promise.',false,'☷')
]);
const byId=new Map(CARD_CATALOG.map(c=>[c.id,c]));
const starters=CARD_CATALOG.filter(c=>c.starter).map(c=>c.id);
const COUNTERS=['capture','expedition','promise','quest','shrine','watchtower','caravan','veteran','governor','marriage','alliance','succession','campaignWin','income','peaceYears'];
const zeroCounters=()=>Object.fromEntries(COUNTERS.map(k=>[k,0]));
const zeroModifiers=()=>({attack:0,damageReduction:0,forestDiscount:0,annualGold:0,resentmentRelief:0,stressRelief:0,recovery:0,injuryRecovery:0,forestDefense:0,diplomacy:0,townGold:0,expeditionRisk:0});
const safeObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const number=(n,max=1e9)=>Number.isFinite(n)&&Number.isInteger(n)&&n>=0&&n<=max;
const cleanText=(value,max=180)=>typeof value==='string'?value.slice(0,max):'';
const starterDiscovery=()=>({year:0,generation:0,ruler:'Founding collection',reason:'Available to every household.'});
const validRuler=s=>{const r=ruler(s);return r&&r.role==='Ruler'&&!r.exiled&&!(r.awayUntil>=s.year)?r:null;};
const profileFromLegacy=legacy=>({version:1,unlocked:[...legacy.unlocked],discoveries:{...(legacy.discoveries||{})}});

export function freshCardProfile(){return {version:1,unlocked:[...starters],discoveries:Object.fromEntries(starters.map(id=>[id,starterDiscovery()]))};}
export function normalizeCardProfile(raw){
  if(raw===null||raw===undefined)return freshCardProfile();
  if(!safeObject(raw)||raw.version!==1||!Array.isArray(raw.unlocked)||raw.unlocked.length>1000||!safeObject(raw.discoveries)||Object.keys(raw.discoveries).length>1000)throw new Error('This legacy collection has an invalid format.');
  const ids=new Set([...starters,...raw.unlocked.filter(id=>typeof id==='string'&&byId.has(id))]);
  const result={version:1,unlocked:CARD_CATALOG.filter(c=>ids.has(c.id)).map(c=>c.id),discoveries:{}};
  for(const id of result.unlocked){const d=Object.hasOwn(raw.discoveries,id)?raw.discoveries[id]:null;
    if(d!==null&&d!==undefined&&(!safeObject(d)||!number(d.year,10000)||!number(d.generation,10000)||typeof d.ruler!=='string'||typeof d.reason!=='string'))throw new Error(`The discovery record for ${byId.get(id).name} is invalid.`);
    result.discoveries[id]=d?{year:d.year,generation:d.generation,ruler:cleanText(d.ruler,80),reason:cleanText(d.reason)}:byId.get(id).starter?starterDiscovery():{year:0,generation:0,ruler:'Imported collection',reason:'Carried forward from a saved legacy.'};
  }
  return result;
}
export function mergeCardProfiles(a,b){
  const left=normalizeCardProfile(a),right=normalizeCardProfile(b),ids=new Set([...left.unlocked,...right.unlocked]);
  return {version:1,unlocked:CARD_CATALOG.filter(c=>ids.has(c.id)).map(c=>c.id),discoveries:Object.fromEntries(CARD_CATALOG.filter(c=>ids.has(c.id)).map(c=>[c.id,{...(left.discoveries[c.id]||right.discoveries[c.id])}]))};
}
function emptyLoadout(s){return {cards:[],sealed:false,year:s.year,generation:s.generation,baseline:zeroCounters(),claimed:[],peaceYears:0};}

// Called by migration before accepting a save. Unknown fields are discarded; corrupt
// counters/loadouts are rejected instead of silently minting cards or rewards.
export function normalizeLegacy(raw,s){
  if(raw===null||raw===undefined){const p=freshCardProfile();return {version:1,unlocked:p.unlocked,discoveries:p.discoveries,loadouts:{},counters:zeroCounters(),lastAppliedYear:s.year};}
  if(!safeObject(raw)||raw.version!==1||!Array.isArray(raw.unlocked)||!safeObject(raw.loadouts)||!safeObject(raw.counters)||Object.keys(raw.loadouts).length>1000)throw new Error('Saved legacy cards have an invalid format.');
  const profile=normalizeCardProfile({version:1,unlocked:raw.unlocked,discoveries:raw.discoveries||{}});
  const counters=zeroCounters();for(const k of COUNTERS){if(raw.counters[k]!==undefined&&!number(raw.counters[k]))throw new Error('Saved legacy counters are invalid.');counters[k]=raw.counters[k]||0;}
  if(raw.lastAppliedYear!==undefined&&(!number(raw.lastAppliedYear,10000)||raw.lastAppliedYear>s.year))throw new Error('Saved legacy year is invalid.');
  const loadouts={};
  for(const [id,value]of Object.entries(raw.loadouts)){
    if(!s.people.some(p=>p.id===id)||['__proto__','constructor','prototype'].includes(id)||!safeObject(value)||!Array.isArray(value.cards)||value.cards.length>4||typeof value.sealed!=='boolean'||!Array.isArray(value.claimed)||!safeObject(value.baseline)||!number(value.year,10000)||value.year>s.year||!number(value.generation,10000)||value.generation>s.generation)throw new Error('A saved ruler’s inheritance is invalid.');
    const counts={heirloom:0,teaching:0,ambition:0},unique=new Set();for(const cardId of value.cards){const c=byId.get(cardId);if(!c||!profile.unlocked.includes(cardId)||unique.has(cardId)||++counts[c.type]>CARD_LIMITS[c.type])throw new Error('A saved inheritance exceeds its card limits.');unique.add(cardId);}
    if(value.sealed&&!value.cards.length||new Set(value.claimed).size!==value.claimed.length||value.claimed.some(cardId=>!value.cards.includes(cardId)||byId.get(cardId)?.type!=='ambition'))throw new Error('Saved ambition rewards are invalid.');
    const baseline=zeroCounters();for(const k of COUNTERS){if(value.baseline[k]!==undefined&&(!number(value.baseline[k])||value.baseline[k]>counters[k]))throw new Error('Saved ambition baselines are invalid.');baseline[k]=value.baseline[k]||0;}
    if(value.peaceYears!==undefined&&!number(value.peaceYears,10000))throw new Error('Saved peace progress is invalid.');
    loadouts[id]={cards:[...value.cards],sealed:value.sealed,year:value.year,generation:value.generation,baseline,claimed:[...value.claimed],peaceYears:value.peaceYears||0};
  }
  return {version:1,unlocked:profile.unlocked,discoveries:profile.discoveries,loadouts,counters,lastAppliedYear:raw.lastAppliedYear??s.year};
}
export function ensureLegacy(s,profile=null){
  const legacy=normalizeLegacy(s.legacy,s);
  const merged=mergeCardProfiles(profileFromLegacy(legacy),profile);
  legacy.unlocked=merged.unlocked;legacy.discoveries=merged.discoveries;
  if(validRuler(s)&&!Object.hasOwn(legacy.loadouts,s.ruler))legacy.loadouts[s.ruler]=emptyLoadout(s);
  s.legacy=legacy;return legacy;
}

function evidence(s,id){
  const c=s.legacy?.counters||zeroCounters();
  const visited=type=>s.pois?.some(p=>p.type===type&&p.done);
  switch(id){
    case 'riverglass-ward':return c.shrine>0||visited('shrine');
    case 'ironleaf-buckle':return c.capture>0||s.cities?.some(c=>c.history?.some(h=>typeof h==='string'&&/^Captured by .+ in Year \d+ from /.test(h)));
    case 'ancestor-lantern':return c.succession>0||c.campaignWin>0||s.generation>1||s.campaign?.won;
    case 'field-medicine':return c.veteran>0||c.expedition>0||s.armies?.some(a=>a.veteran>0)||s.heirlooms?.some(h=>h.history?.some(v=>typeof v==='string'&&v.includes('Recovered from')));
    case 'watchful-paths':return c.watchtower>0||visited('watchtower');
    case 'promise-keeping':return c.promise>0||s.people?.some(p=>p.promise?.fulfilled);
    case 'caravan-logistics':return c.caravan>0||visited('caravan');
    case 'prosperous-estate':return c.governor>0||s.cities?.some(c=>c.owner==='you'&&c.governorId);
    case 'far-horizons':return c.expedition>0||s.pois?.some(p=>p.type==='ruin'&&p.done);
    case 'lasting-accord':return c.marriage>0||c.alliance>0||s.people?.some(p=>p.spouse)||s.rivals?.some(r=>r.allianceUntil>=s.year);
    default:return false;
  }
}
export function reconcileCards(s,profile=null){
  ensureLegacy(s,profile);
  const unlocked=[];
  for(const c of CARD_CATALOG){if(s.legacy.unlocked.includes(c.id)||!evidence(s,c.id))continue;
    s.legacy.unlocked.push(c.id);s.legacy.discoveries[c.id]={year:s.year,generation:s.generation,ruler:ruler(s)?.name||'The household',reason:c.unlock};unlocked.push(c);note(s,`Legacy card unlocked: ${c.name}. Available when choosing an inheritance, including a new campaign.`,'legacy');
  }
  const merged=mergeCardProfiles(profile,profileFromLegacy(s.legacy));s.legacy.unlocked=[...merged.unlocked];s.legacy.discoveries={...merged.discoveries};
  return {profile:merged,unlocked};
}
export function loadoutInfo(s){
  const r=validRuler(s),value=s.legacy?.loadouts?.[s.ruler];
  return {rulerId:s.ruler,cards:[...(value?.cards||[])],sealed:Boolean(value?.sealed),limits:{...CARD_LIMITS},reason:!r?'Only a living ruler can seal an inheritance.':!canPlay(s)?'Continue or begin a campaign before sealing an inheritance.':value?.sealed?'Sealed for this ruler. The next successor chooses a new inheritance.':'Choose up to 1 heirloom, 2 teachings and 1 ambition, then seal. All slots are optional.'};
}
export function sealLoadout(s,ids){
  if(!canPlay(s)||!validRuler(s)||!Array.isArray(ids)||!ids.length||ids.length>4||new Set(ids).size!==ids.length||s.legacy?.loadouts?.[s.ruler]?.sealed)return false;
  const legacy=normalizeLegacy(s.legacy,s),counts={heirloom:0,teaching:0,ambition:0};
  for(const id of ids){const c=byId.get(id);if(!c||!legacy.unlocked.includes(id)||++counts[c.type]>CARD_LIMITS[c.type])return false;}
  legacy.loadouts[s.ruler]={cards:[...ids],sealed:true,year:s.year,generation:s.generation,baseline:{...legacy.counters},claimed:[],peaceYears:0};s.legacy=legacy;
  note(s,`${ruler(s).name} seals an inheritance: ${ids.map(id=>byId.get(id).name).join(', ')}.`,'legacy');return true;
}
export function cardModifiers(s,personId=s.ruler){
  const value=s.legacy?.loadouts?.[s.ruler],m=zeroModifiers();
  if(!validRuler(s)||personId!==s.ruler||!value?.sealed)return m;
  for(const id of value.cards)switch(id){
    case 'wayfarer-sign':m.attack+=2;break;
    case 'riverglass-ward':m.damageReduction+=2;break;
    case 'ironleaf-buckle':m.attack+=4;break;
    case 'ancestor-lantern':m.expeditionRisk+=12;break;
    case 'roadcraft':m.forestDiscount+=1;break;
    case 'household-ledger':m.annualGold+=4;break;
    case 'kindly-court':m.resentmentRelief+=3;m.stressRelief+=3;break;
    case 'field-medicine':m.recovery+=8;m.injuryRecovery+=1;break;
    case 'watchful-paths':m.forestDefense+=3;break;
    case 'promise-keeping':m.diplomacy+=3;break;
    case 'caravan-logistics':m.townGold+=2;break;
  }
  return m;
}
const ambitions={
  'first-banner':{counter:'capture',target:1,gold:20,unit:'new town captures'},
  'prosperous-estate':{counter:'income',target:60,gold:35,unit:'town-income gold'},
  'far-horizons':{counter:'quest',target:2,gold:30,unit:'new quests completed'},
  'lasting-accord':{counter:'peaceYears',target:3,gold:25,unit:'consecutive treaty years'}
};
export function cardAmbitionProgress(s){
  const value=s.legacy?.loadouts?.[s.ruler];if(!validRuler(s)||!value?.sealed)return null;
  const id=value.cards.find(id=>byId.get(id)?.type==='ambition');if(!id)return null;
  const rule=ambitions[id],current=id==='lasting-accord'?(value.peaceYears||0):Math.max(0,(s.legacy.counters[rule.counter]||0)-(value.baseline[rule.counter]||0));
  const claimed=value.claimed.includes(id);
  return {id,title:byId.get(id).name,detail:`${Math.min(current,rule.target)} / ${rule.target} ${rule.unit} since sealing.`,current:Math.min(current,rule.target),target:rule.target,complete:claimed||current>=rule.target,claimed,reward:`${rule.gold} gold`};
}
function claimAmbition(s){
  const p=cardAmbitionProgress(s);if(!p||!p.complete||p.claimed)return false;
  const value=s.legacy.loadouts[s.ruler];value.claimed.push(p.id);s.gold+=ambitions[p.id].gold;
  note(s,`${ruler(s).name} fulfils ${p.title}. The household receives ${ambitions[p.id].gold} gold; this ruler’s reward is claimed.`,'legacy');return true;
}
export function recordCardEvent(s,kind,detail={}){
  if(!COUNTERS.includes(kind)||!safeObject(detail))return false;
  ensureLegacy(s);
  const amount=kind==='income'?detail.amount:1;
  if(!number(amount)||amount<1)return false;
  s.legacy.counters[kind]=Math.min(1e9,s.legacy.counters[kind]+amount);
  claimAmbition(s);return true;
}
export function applyCardYear(s){
  ensureLegacy(s);
  if(s.year<=s.legacy.lastAppliedYear)return false;
  s.legacy.lastAppliedYear=s.year;
  const r=validRuler(s);if(!r)return true;
  const m=cardModifiers(s),gold=m.annualGold+m.townGold*ownedCities(s).length;
  if(gold){s.gold+=gold;note(s,`The sealed inheritance adds ${gold} gold to this year’s household accounts.`,'legacy');}
  for(const p of s.people)if(!p.exiled&&!['Deceased','Rebel','Exiled'].includes(p.role)){p.resentment=clamp(p.resentment-m.resentmentRelief);p.stress=clamp(p.stress-m.stressRelief);}
  if(m.recovery)for(const a of s.armies)if(a.leaderId===s.ruler&&a.hp>0)a.hp=clamp(a.hp+m.recovery);
  r.injury=Math.max(0,r.injury-m.injuryRecovery);
  if(m.diplomacy)for(const rival of s.rivals)rival.relation=clamp(rival.relation+m.diplomacy,-100,100);
  const peaceful=s.rivals.length>0&&s.rivals.every(rival=>rival.truceUntil>=s.year||rival.allianceUntil>=s.year);
  if(peaceful)s.legacy.counters.peaceYears++;
  const loadout=s.legacy.loadouts[s.ruler];if(loadout?.sealed&&s.year>loadout.year)loadout.peaceYears=peaceful?loadout.peaceYears+1:0;
  claimAmbition(s);return true;
}
