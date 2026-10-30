import {checkpointRoleTime,bindRoleTime} from './action-time.mjs';
import {stopAdultInitiative,remainingRoleActions} from './adult-initiative.mjs';
import {activeIllness} from './illness.mjs';
import {distance, person, uid} from './core.mjs';
import {captureCharacterDispatch, characterKnowledgeView, knowledgeView, issuerKnowledgeView, observeCharacterKnowledge, receiveCharacterDirection, validateCharacterDispatch, personLocation} from './knowledge.mjs';
import {governorStep, refreshGovernorActions, clearGovernorOffice} from './governors.mjs';
export {governorStep, refreshGovernorActions} from './governors.mjs';
import {explorerStep, validExplorationObjective, explorationArea} from './explorers.mjs';
export {explorerStep, validExplorationObjective, explorationArea, explorationDepthLimit} from './explorers.mjs';
import {campaignerStep} from './campaigners.mjs';
export {campaignerStep} from './campaigners.mjs';

const PRIORITIES = ['town', 'people'];
const CAMPAIGN_PRIORITIES = ['advance','preserve'];
const rolePriorities=kind=>kind==='explore'?['survey','discoveries']:kind==='campaign'?CAMPAIGN_PRIORITIES:PRIORITIES;
const directionRole=d=>Object.hasOwn(d,'objective')?'explore':CAMPAIGN_PRIORITIES.includes(d.priority)?'campaign':'defend';
const RISKS = ['cautious', 'balanced', 'bold'];
const STATUSES = ['pending', 'active', 'holding', 'recalling', 'ended'];
const KINDS = ['appoint', 'revise', 'remove', 'recall'];
const OUTCOMES = ['direction', 'progress', 'adaptation', 'inability', 'refusal'];
const ACTIONS = ['order', 'travel', 'defend', 'retreat', 'reinforce', 'rest', 'wait', 'end', 'arrive', 'administer', 'build', 'fortify', 'survey', 'discover', 'enter', 'push', 'return', 'assault'];
const MAX_ITEMS = 100, MAX_ORDERS = 100, MAX_HISTORY = 40;
const key = p => `${p.x},${p.y}`;
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const integer = (v, max = 10000) => Number.isInteger(v) && v >= 0 && v <= max;
const money = v => integer(v, 1000000);
const available = p => p && p.age >= 18 && !['Deceased', 'Rebel', 'Exiled'].includes(p.role) && !p.exiled;
const command = (s, a) => (s.armies || []).find(x => x.id === a.armyId && x.leaderId === a.personId);
export const appointmentActor = (s,a) => a?.kind==='govern' ? a.actor : a ? command(s,a) : null;
const live = a => a.status !== 'ended';
export const governorHasAuthority = a => a?.kind==='govern'&&['pending','active'].includes(a.status);
const fail = () => { throw new Error('Saved appointments or directions are invalid.'); };
const DIRECTIONS = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({x,y}))).filter(p => p.x || p.y);

/** Existing saves gain an empty domain; existing records are never repaired silently. */
export function ensureAppointments(s, {validate = false, knowledgeProjection = false} = {}) {
  if (s.appointments === undefined) s.appointments = {items: [], orders: []};
  const d = s.appointments;
  if (!object(d) || !Array.isArray(d.items) || d.items.length > MAX_ITEMS || !Array.isArray(d.orders) || d.orders.length > MAX_ORDERS) fail();
  if (!validate) return d;
  const people = new Set((s.people || []).map(p => p.id)), cities = new Set((s.cities || []).map(c => c.id));
  const ids = new Set(), armies = new Set(), activePeople=new Set(), governTowns=new Set(), orderIds = new Set(), pending = new Set();
  const date = n => integer(n) && n <= s.year;
  const recallTarget = p => object(p) && integer(p.x) && integer(p.y) && (s.map||[]).some(t=>t.x===p.x && t.y===p.y);
  const coordinate = k => typeof k === 'string' && /^\d+,\d+$/.test(k) && (s.map || []).some(t => key(t) === k);
  for (const a of d.items) {
    if (!object(a) || typeof a.id !== 'string' || !a.id || ids.has(a.id) || (a.kind==='govern' ? a.armyId!==null : typeof a.armyId !== 'string' || !a.armyId || armies.has(a.armyId)) || !people.has(a.personId) || !cities.has(a.cityId) || !['defend','govern','explore','campaign'].includes(a.kind) || !STATUSES.includes(a.status) || !rolePriorities(a.kind).includes(a.priority) || !RISKS.includes(a.risk) || !money(a.budget) || !money(a.spent) || !money(a.funds) || a.spent + a.funds !== a.budget || !date(a.createdYear) || !date(a.updatedYear) || a.updatedYear < a.createdYear || !Array.isArray(a.known) || a.known.length > (s.map || []).length || new Set(a.known).size !== a.known.length || a.known.some(k => !coordinate(k)) || !Array.isArray(a.towns) || a.towns.length > cities.size || new Set(a.towns.map(t=>t?.id)).size !== a.towns.length || a.towns.some(t=>!object(t) || !cities.has(t.id) || !['you','neutral','bandits',...(s.rivals||[]).map(r=>r.id),...(s.people||[]).map(p=>`rebel-${p.id}`)].includes(t.owner)) || !Array.isArray(a.history) || a.history.length > MAX_HISTORY) fail();
    if(a.kind==='explore') {
      if(!validExplorationObjective(s,a.objective)||!Array.isArray(a.surveyed)||a.surveyed.length>25||new Set(a.surveyed).size!==a.surveyed.length||a.surveyed.some(k=>!explorationArea(s,a.objective).includes(k))||a.expeditionReturn!==undefined&&a.expeditionReturn!==true||a.completedYear!==undefined&&(!date(a.completedYear)||a.completedYear<a.createdYear||a.surveyed.length!==explorationArea(s,a.objective).length))fail();
      if(a.expedition!==null) {
        const ex=a.expedition;
        if(!object(ex)||Object.keys(ex).some(k=>!['poiId','armyId','party','depth','loot','risk','findings'].includes(k))||!(s.pois||[]).some(p=>p.id===ex.poiId&&p.type==='ruin')||ex.armyId!==a.armyId||!Array.isArray(ex.party)||ex.party.length!==1||ex.party[0]!==a.personId||!integer(ex.depth,4)||!money(ex.loot)||(!Number.isFinite(ex.risk)||ex.risk<0||ex.risk>100)||!Array.isArray(ex.findings)||ex.findings.length>100||ex.findings.some(t=>typeof t!=='string'||t.length>1000)||a.status==='ended')fail();
      } else if(a.expeditionReturn!==undefined)fail();
    } else if(a.objective!==undefined||a.surveyed!==undefined||a.expedition!==undefined||a.expeditionReturn!==undefined||a.completedYear!==undefined)fail();
    if(a.kind==='govern') {
      const actor=a.actor;
      if(!object(actor)||Object.keys(actor).some(k=>!['x','y','ap','year','restedYear'].includes(k))||!recallTarget(actor)||!integer(actor.ap,s.settings?.actions||8)||!date(actor.year)||actor.year<a.createdYear||actor.restedYear!==undefined&&(!date(actor.restedYear)||actor.restedYear<a.createdYear||actor.restedYear>actor.year)||a.managedYear!==undefined&&(!date(a.managedYear)||a.managedYear<a.createdYear||a.managedYear>actor.year))fail();
      if(live(a)&&(s.armies||[]).some(b=>b.leaderId===a.personId)||governorHasAuthority(a)&&governTowns.has(a.cityId))fail();
      if(governorHasAuthority(a))governTowns.add(a.cityId);
    } else if(a.actor!==undefined||a.managedYear!==undefined)fail();
    if(live(a)){if(activePeople.has(a.personId))fail();activePeople.add(a.personId);}
    if (a.recallTarget != null && !recallTarget(a.recallTarget) || a.status==='recalling' && !recallTarget(a.recallTarget)) fail();
    if (live(a) && !['Deceased', 'Rebel', 'Exiled'].includes(person(s,a.personId)?.role) && a.kind!=='govern' && !command(s,a)) fail();
    for (const h of a.history) if (!object(h) || !date(h.year) || h.year < a.createdYear || !ACTIONS.includes(h.action) || !OUTCOMES.includes(h.outcome) || typeof h.reason !== 'string' || !h.reason || h.reason.length > 1000 || typeof h.result !== 'string' || h.result.length > 1000 || !integer(h.ap, 100) || !money(h.cost)) fail();
    ids.add(a.id); if(a.kind!=='govern')armies.add(a.armyId);
  }
  for (const o of d.orders) {
    const a = d.items.find(a => a.id === o?.appointmentId);
    if (!object(o) || typeof o.id !== 'string' || !o.id || orderIds.has(o.id) || !a || !KINDS.includes(o.kind) || !['pending','delivered','cancelled'].includes(o.status) || !date(o.eventYear) || !date(o.dispatchYear) || o.eventYear > o.dispatchYear || !integer(o.arrivalYear) || o.arrivalYear < o.dispatchYear || o.arrivalYear > o.dispatchYear + 2 || !people.has(o.source) || !money(o.reserved) || !object(o.direction) || !rolePriorities(directionRole(o.direction)).includes(o.direction.priority) || !RISKS.includes(o.direction.risk) || !money(o.direction.budget) || !cities.has(o.direction.cityId)) fail();
    if(Object.hasOwn(o.direction,'objective')&&!validExplorationObjective(s,o.direction.objective)||o.status==='pending'&&directionRole(o.direction)!==(a.kind==='govern'?'defend':a.kind))fail();
    if (o.kind==='recall' ? !recallTarget(o.recallTarget) : o.recallTarget !== undefined) fail();
    if (o.urgent !== undefined && typeof o.urgent !== 'boolean' || o.courierCost !== undefined && o.courierCost !== (o.urgent ? 10 : 0) || o.urgent === true && (o.courierCost !== 10 || o.arrivalYear !== o.dispatchYear)) fail();
    if (o.receivedYear !== undefined && (o.status !== 'delivered' || !date(o.receivedYear) || o.receivedYear < o.arrivalYear)) fail();
    if (o.intelligence !== undefined) {
      validateCharacterDispatch(s,o.intelligence,{knowledgeProjection});
      if(o.intelligence.source !== o.source || o.intelligence.dispatchYear !== o.dispatchYear)fail();
    }
    if (o.budgetAtDispatch !== undefined && !money(o.budgetAtDispatch)) fail();
    if (o.status === 'pending') {
      // Spending continues under the old authority in transit. A reduction can
      // therefore fall below spent; inheritance can also return that authority.
      const authority = o.budgetAtDispatch ?? a.budget;
      if (pending.has(a.id) || (live(a) ? authority !== a.budget : authority < a.budget) || o.reserved !== (['appoint','revise'].includes(o.kind) ? Math.max(0, o.direction.budget - authority) : 0)) fail();
      pending.add(a.id);
    } else if(o.status==='cancelled') {
      if(o.reserved!==0 || !date(o.cancelledYear) || o.cancelledYear<o.dispatchYear || typeof o.cancelReason!=='string' || !o.cancelReason.trim() || o.cancelReason.length>1000)fail();
    } else if (o.arrivalYear > s.year || o.reserved !== 0) fail();
    if(o.status!=='cancelled' && (o.cancelledYear!==undefined || o.cancelReason!==undefined))fail();
    orderIds.add(o.id);
  }
  for (const a of d.items) if (a.status === 'pending' && !d.orders.some(o => o.appointmentId === a.id && o.kind === 'appoint' && o.status === 'pending')) fail();
  return d;
}

export function appointmentForPerson(s,id) {
  return s.appointments?.items?.find(a=>a.personId===id&&live(a))||null;
}

export function appointmentFor(s, armyId) {
  return s.appointments?.items?.find(a => a.kind!=='govern' && a.armyId === armyId && live(a)) || null;
}
const pendingFor = (s,id) => s.appointments.orders.some(o => o.appointmentId === id && o.status === 'pending');
/** Inheritance cancels this command's couriers; it does not fabricate receipt. */
export function cancelPendingAppointmentOrders(s,id,reason='Recipient inherited the banner') {
  const cancelReason=typeof reason==='string'&&reason.trim()?reason.slice(0,1000):'Recipient inherited the banner';
  let refunded=0;
  for(const o of s.appointments?.orders||[])if(o.appointmentId===id && o.status==='pending') {
    refunded+=o.reserved;o.reserved=0;o.status='cancelled';o.cancelledYear=s.year;o.cancelReason=cancelReason;
  }
  s.gold+=refunded;return refunded;
}
function delivery(s, options) {
  if(options.urgent !== undefined && typeof options.urgent !== 'boolean')return null;
  const urgent=options.urgent===true,arrivalYear=urgent?s.year:options.arrivalYear??s.year,source=options.source??s.ruler;
  return integer(arrivalYear) && arrivalYear >= s.year && arrivalYear <= s.year + 2 && person(s,source) ? {arrivalYear,source,urgent,courierCost:urgent?10:0} : null;
}
const sameObjective=(a,b)=>a?.x===b?.x&&a?.y===b?.y&&a?.radius===b?.radius;
function direction(a, options) {
  const d = {priority: options.priority ?? a.priority, risk: options.risk ?? a.risk, budget: options.budget ?? a.budget, cityId: options.cityId ?? a.cityId};
  if(a.kind==='explore'){const o=options.objective??a.objective;d.objective=object(o)&&Object.keys(o).length===3?{x:o.x,y:o.y,radius:o.radius}:null;}
  return rolePriorities(a.kind).includes(d.priority) && RISKS.includes(d.risk) && money(d.budget) && d.budget >= a.spent ? d : null;
}
const knownTownOwner=(s,source,city)=>s.characterKnowledge?(source===s.ruler&&s.knowledge?.state?knowledgeView(s).cities:characterKnowledgeView(s,source).towns).find(c=>c.id===city.id)?.owner:city.owner;
const campaignTown=(s,source,cityId)=>{
  if(s.characterKnowledge)return issuerKnowledgeView(s,source).towns.find(c=>c.id===cityId);
  const view=s.knowledge?.state?knowledgeView(s):s,city=(view.cities||[]).find(c=>c.id===cityId);
  return city&&(view.settings?.fog===false||(view.explored||[]).includes(key(city)))?city:null;
};
const campaignTarget=(s,source,cityId)=>{
  const known=campaignTown(s,source,cityId);
  return known&&['bandits',...(s.rivals||[]).map(r=>r.id),...(s.people||[]).map(p=>`rebel-${p.id}`)].includes(known.owner);
};
export const governorTownReserved=(s,cityId)=>(s.appointments?.items||[]).some(a=>governorHasAuthority(a)&&a.cityId===cityId)||Boolean(s.knowledge?.state&&knowledgeView(s).appointments?.items.some(a=>governorHasAuthority(a)&&a.cityId===cityId));
const knownTownAuthority=(s,cityId,personId)=>s.knowledge?.state&&knowledgeView(s).appointments?.items.some(a=>governorHasAuthority(a)&&a.cityId===cityId&&a.personId!==personId);
function queue(s,a,kind,d,deliveryInfo,reserved=0) {
  const orders=s.appointments.orders;
  if (orders.length >= MAX_ORDERS) {
    const i=orders.findIndex(o => o.status !== 'pending');
    if(i<0)return false;
    orders.splice(i,1);
  }
  orders.push({id:uid(s,'direction'),appointmentId:a.id,kind,status:'pending',eventYear:s.year,dispatchYear:s.year,...deliveryInfo,direction:{...d,...(d.objective?{objective:{...d.objective}}:{})},budgetAtDispatch:a.budget,reserved,...(s.characterKnowledge?{intelligence:captureCharacterDispatch(s,deliveryInfo.source)}:{}),...(kind==='recall'?{recallTarget:recallDestination(s)}:{})});
  return true;
}

/** Budget is escrowed now; responsibility changes only when the direction arrives. */
export function appointDefender(s, personId, cityId, options = {}) {
  if(s.campaign?.ended)return false;
  const p=person(s,personId),army=(s.armies || []).find(a=>a.leaderId===personId),city=(s.cities || []).find(c=>c.id===cityId);
  const old=s.appointments?.items?.find(a=>a.armyId===army?.id);
  const a=old?{...old,kind:'defend',priority:old.kind==='defend'?old.priority:'town'}:{kind:'defend',priority:'town',risk:'balanced',budget:0,spent:0};
  const d=direction(a,{budget:old ? old.budget : 30,...options,cityId}),info=delivery(s,options);
  if(!available(p) || personId===s.ruler || (s.appointments?.items||[]).some(a=>a.personId===personId&&live(a)) || !army || army.hp<=0 || s.expedition?.armyId===army.id || !city || !d || !info || knownTownOwner(s,info.source,city)!=='you' || old && (old.status!=='ended' || pendingFor(s,old.id)) || p.awayUntil>=s.year || s.expedition?.party?.includes(p.id))return false;
  const needed=d.budget-a.spent;
  if(!Number.isFinite(s.gold) || s.gold<needed+info.courierCost)return false;
  const domain=ensureAppointments(s);
  if(!old && domain.items.length>=MAX_ITEMS || domain.orders.length>=MAX_ORDERS && !domain.orders.some(o=>o.status!=='pending'))return false;
  const item=old || {id:uid(s,'appointment'),armyId:army.id,personId,kind:'defend',createdYear:s.year,history:[]};
  const known=s.characterKnowledge?characterKnowledgeView(s,personId):null;
  const shared=known?known.terrain.map(key):s.settings?.fog===false ? (s.map || []).map(key) : (s.explored || []);
  for(const field of ['objective','surveyed','expedition','expeditionReturn','completedYear','recallTarget'])delete item[field];
  Object.assign(item,{...d,kind:'defend',funds:needed,spent:a.spent,status:'pending',updatedYear:s.year,known:[...new Set(shared)],towns:(known?known.towns:(s.cities||[]).filter(c=>c.owner==='you' || shared.includes(key(c)))).map(c=>({id:c.id,owner:c.owner}))});
  if(!old)domain.items.push(item);
  s.gold-=needed+info.courierCost;
  queue(s,item,'appoint',d,info);
  return true;
}

/** Exploration always delegates an existing army; it never creates a banner. */
export function appointExplorer(s,personId,cityId,options={}) {
  if(s.campaign?.ended)return false;
  const p=person(s,personId),army=(s.armies||[]).find(a=>a.leaderId===personId),city=(s.cities||[]).find(c=>c.id===cityId);
  const old=s.appointments?.items?.find(a=>a.armyId===army?.id);
  const base=old?{...old,kind:'explore',priority:old.kind==='explore'?old.priority:'survey'}:{kind:'explore',priority:'survey',risk:'balanced',budget:0,spent:0};
  const d=direction(base,{budget:old?old.budget:30,...options,cityId}),info=delivery(s,options);
  if(!available(p)||p.initiative?.status==='active'&&distance(p.initiative.actor,personLocation(s,s.ruler)||{x:-100,y:-100})>2||personId===s.ruler||p.awayUntil>=s.year||p.guestOf||s.expedition?.party?.includes(personId)||!army||army.hp<=0||s.expedition?.armyId===army.id||!city||!d||!validExplorationObjective(s,d.objective)||!info||knownTownOwner(s,info.source,city)!=='you'||(s.appointments?.items||[]).some(a=>a.personId===personId&&live(a))||old&&(old.status!=='ended'||pendingFor(s,old.id)))return false;
  const needed=d.budget-base.spent;
  if(!Number.isFinite(s.gold)||s.gold<needed+info.courierCost)return false;
  const domain=ensureAppointments(s);
  if(!old&&domain.items.length>=MAX_ITEMS||domain.orders.length>=MAX_ORDERS&&!domain.orders.some(o=>o.status!=='pending'))return false;
  const item=old||{id:uid(s,'appointment'),armyId:army.id,personId,createdYear:s.year,history:[]};
  const known=s.characterKnowledge?characterKnowledgeView(s,personId):null;
  const shared=known?known.terrain.map(key):s.settings?.fog===false?(s.map||[]).map(key):s.explored||[];
  for(const field of ['actor','managedYear','recallTarget','expeditionReturn','completedYear'])delete item[field];
  Object.assign(item,{...d,kind:'explore',funds:needed,spent:base.spent,status:'pending',updatedYear:s.year,known:[...new Set(shared)],towns:(known?known.towns:(s.cities||[]).filter(c=>c.owner==='you'||shared.includes(key(c)))).map(c=>({id:c.id,owner:c.owner})),surveyed:[],expedition:null});
  if(!old)domain.items.push(item);
  s.gold-=needed+info.courierCost;queue(s,item,'appoint',d,info);return true;
}

/** The named settlement is the whole offensive mandate; no army is created. */
export function appointCampaign(s,personId,cityId,options={}) {
  if(s.campaign?.ended)return false;
  const p=person(s,personId),army=(s.armies||[]).find(a=>a.leaderId===personId),city=(s.cities||[]).find(c=>c.id===cityId);
  const old=s.appointments?.items?.find(a=>a.armyId===army?.id);
  const base=old?{...old,kind:'campaign',priority:old.kind==='campaign'?old.priority:'advance'}:{kind:'campaign',priority:'advance',risk:'balanced',budget:0,spent:0};
  const d=direction(base,{budget:old?old.budget:30,...options,cityId}),info=delivery(s,options);
  if(!available(p)||p.initiative?.status==='active'&&distance(p.initiative.actor,personLocation(s,s.ruler)||{x:-100,y:-100})>2||personId===s.ruler||p.awayUntil>=s.year||p.guestOf||s.expedition?.party?.includes(personId)||!army||army.hp<=0||s.expedition?.armyId===army.id||!city||!d||!info||!campaignTarget(s,info.source,cityId)||(s.appointments?.items||[]).some(a=>a.personId===personId&&live(a))||old&&(old.status!=='ended'||pendingFor(s,old.id)))return false;
  const needed=d.budget-base.spent;
  if(!Number.isFinite(s.gold)||s.gold<needed+info.courierCost)return false;
  const domain=ensureAppointments(s);
  if(!old&&domain.items.length>=MAX_ITEMS||domain.orders.length>=MAX_ORDERS&&!domain.orders.some(o=>o.status!=='pending'))return false;
  const item=old||{id:uid(s,'appointment'),armyId:army.id,personId,createdYear:s.year,history:[]};
  const known=s.characterKnowledge?characterKnowledgeView(s,personId):null;
  const shared=known?known.terrain.map(key):s.settings?.fog===false?(s.map||[]).map(key):s.explored||[];
  for(const field of ['actor','managedYear','recallTarget','objective','surveyed','expedition','expeditionReturn','completedYear'])delete item[field];
  Object.assign(item,{...d,kind:'campaign',funds:needed,spent:base.spent,status:'pending',updatedYear:s.year,known:[...new Set(shared)],towns:(known?known.towns:(s.cities||[]).filter(c=>c.owner==='you'||shared.includes(key(c)))).map(c=>({id:c.id,owner:c.owner}))});
  if(!old)domain.items.push(item);
  s.gold-=needed+info.courierCost;queue(s,item,'appoint',d,info);return true;
}

/** Governors travel as people, carrying authority rather than a newly created army. */
export function appointGovernor(s,personId,cityId,options={}) {
  if(s.campaign?.ended)return false;
  const p=person(s,personId),city=(s.cities||[]).find(c=>c.id===cityId);
  const old=s.appointments?.items?.find(a=>a.kind==='govern'&&a.personId===personId);
  const base=old||{priority:'town',risk:'balanced',budget:0,spent:0};
  const d=direction(base,{budget:old?old.budget:30,...options,cityId}),info=delivery(s,options);
  if(!available(p)||p.initiative&&distance(personLocation(s,p.id)||{x:-100,y:-100},personLocation(s,s.ruler)||{x:100,y:100})>2||personId===s.ruler||p.awayUntil>=s.year||p.guestOf||s.expedition?.party?.includes(personId)||(s.armies||[]).some(a=>a.leaderId===personId)||!city||!d||!info||knownTownOwner(s,info.source,city)!=='you'||knownTownAuthority(s,cityId,personId)||city.governorId&&city.governorId!==personId||(s.appointments?.items||[]).some(a=>live(a)&&(a.personId===personId||governorHasAuthority(a)&&a.cityId===cityId))||old&&pendingFor(s,old.id))return false;
  // Resolve the person's actual start before inserting a target-bearing record.
  const start=personLocation(s,personId);
  if(!start||!(s.map||[]).some(t=>t.x===start.x&&t.y===start.y))return false;
  const needed=d.budget-base.spent;
  if(!Number.isFinite(s.gold)||s.gold<needed+info.courierCost)return false;
  const domain=ensureAppointments(s);
  if(!old&&domain.items.length>=MAX_ITEMS||domain.orders.length>=MAX_ORDERS&&!domain.orders.some(o=>o.status!=='pending'))return false;
  const remaining=remainingRoleActions(s,p);checkpointRoleTime(s,p);stopAdultInitiative(s,p);
  const item=old||{id:uid(s,'appointment'),armyId:null,personId,kind:'govern',createdYear:s.year,history:[],actor:{x:start.x,y:start.y,ap:Number.isInteger(s.settings?.actions)&&s.settings.actions>=1&&s.settings.actions<=100?s.settings.actions:8,year:s.year}};
  if(old){refreshGovernorActions(s,item);item.actor.x=start.x;item.actor.y=start.y;}
  item.actor.ap=Math.min(item.actor.ap,remaining);
  if(p.initiative?.proposal?.status==='pending'&&p.initiative.proposal.townId===cityId)p.initiative.proposal.status='accepted';
  const known=s.characterKnowledge?characterKnowledgeView(s,personId):null;
  const shared=known?known.terrain.map(key):s.settings?.fog===false?(s.map||[]).map(key):s.explored||[];
  Object.assign(item,{...d,funds:needed,spent:base.spent,status:'pending',updatedYear:s.year,known:[...new Set(shared)],towns:(known?known.towns:(s.cities||[]).filter(c=>c.owner==='you'||shared.includes(key(c)))).map(c=>({id:c.id,owner:c.owner}))});
  if(!old)domain.items.push(item);
  bindRoleTime(s,p,'governor',item.id,item.actor);
  s.gold-=needed+info.courierCost;queue(s,item,'appoint',d,info);return true;
}

export function reviseAppointment(s,id,options={}) {
  const a=s.appointments?.items?.find(a=>a.id===id),info=delivery(s,options);
  if(s.campaign?.ended || !a || !['active','holding'].includes(a.status) || pendingFor(s,id) || !info)return false;
  const d=direction(a,options),city=(s.cities||[]).find(c=>c.id===d?.cityId);
  if(!d || a.kind==='explore'&&!validExplorationObjective(s,d.objective) || !city || (a.kind==='campaign'?(d.cityId!==a.cityId&&!campaignTarget(s,info.source,d.cityId)):knownTownOwner(s,info.source,city)!=='you') || a.kind==='govern' && (knownTownAuthority(s,city.id,a.personId) || city.governorId&&city.governorId!==a.personId || s.appointments.items.some(b=>b.id!==a.id&&governorHasAuthority(b)&&b.cityId===city.id)) || Object.keys(d).every(k=>k==='objective'?sameObjective(d[k],a[k]):d[k]===a[k]))return false;
  const reserved=Math.max(0,d.budget-a.budget);
  if(!Number.isFinite(s.gold) || s.gold<reserved+info.courierCost || !queue(s,a,'revise',d,info,reserved))return false;
  s.gold-=reserved+info.courierCost;
  return true;
}

function recallDestination(s) { const a=(s.armies||[]).find(a=>a.leaderId===s.ruler);return a ? {x:a.x,y:a.y} : null; }
/** Removal keeps an autonomous guard; only a completed recall unlocks the army. */
export function endAppointment(s,id,recall=false,options={}) {
  const a=s.appointments?.items?.find(a=>a.id===id),info=delivery(s,options);
  if(s.campaign?.ended || !a || !['active','holding',...(recall?['recalling']:[])].includes(a.status) || pendingFor(s,id) || !info || !recall && a.status==='holding' || recall && (!recallDestination(s) || a.status==='recalling' && key(a.recallTarget)===key(recallDestination(s))))return false;
  if(!Number.isFinite(s.gold) || s.gold<info.courierCost || !queue(s,a,recall?'recall':'remove',direction(a,{}),info))return false;
  s.gold-=info.courierCost;return true;
}
function record(s,a,action,outcome,reason,result='',ap=0,cost=0) {
  const r={year:s.year,action,outcome,reason,result,ap,cost};
  a.updatedYear=s.year;a.history.push(r);if(a.history.length>MAX_HISTORY)a.history.splice(0,a.history.length-MAX_HISTORY);
  return r;
}
function refund(s,a) {
  // Legacy pending orders have no snapshot. Preserve their original authority
  // before inheritance/recall changes the ledger, just as dispatch does now.
  for(const o of s.appointments.orders)if(o.appointmentId===a.id && o.status==='pending' && o.budgetAtDispatch===undefined)o.budgetAtDispatch=a.budget;
  const amount=a.funds;s.gold+=amount;a.funds=0;a.budget=a.spent;return amount;
}
export function endUnavailableCommand(s,a) {
  if(a.status==='ended')return false;
  const p=person(s,a.personId),army=appointmentActor(s,a);
  if(available(p) && (a.kind==='govern'?Boolean(army):army?.hp>0) && p.id!==s.ruler)return false;
  // Close the bound personal actor before ending its authority. Army time is
  // settled by the transition that removes or replaces that army.
  if(a.kind==='govern' && s.actionTime?.[a.personId]?.pool?.kind==='governor' && s.actionTime[a.personId].pool.id===a.id)checkpointRoleTime(s,p);
  a.status='ended';if(a.kind==='explore'){a.expedition=null;delete a.expeditionReturn;}if(a.kind==='govern')clearGovernorOffice(s,a);const lost=a.funds;
  if(p?.id===s.ruler)refund(s,a);else{a.spent+=a.funds;a.funds=0;}
  record(s,a,'end','inability',!available(p)?'The commander is dead or no longer serves the household.':p.id===s.ruler?'The commander has inherited the banner.':'The appointed army no longer exists.',p?.id===s.ruler?'Unused authority returns to the ruler.':`${lost} gold of carried field funds is lost with the command.`);
  return true;
}

/** Safe to call more than once: only the matching stored, pending, due order applies. */
export function applyAppointmentOrder(s,order) {
  const o=s.appointments?.orders?.find(o=>o.id===order?.id),a=s.appointments?.items?.find(a=>a.id===o?.appointmentId);
  if(s.campaign?.ended || !o || !a || o.status!=='pending' || o.arrivalYear>s.year)return false;
  // A late courier cannot revive a dead, dispersed or inherited command. Only
  // the extra reserve still held centrally returns; lost field cash stays spent.
  if(live(a))endUnavailableCommand(s,a);
  if(!live(a)) {
    cancelPendingAppointmentOrders(s,a.id,'The recipient is dead or the command has ended');
    record(s,a,'order','inability','Direction arrived after the command ended; any undelivered central reserve returns to the ruler.');
    return true;
  }
  if(a.kind==='govern'&&['appoint','revise'].includes(o.kind)) {
    const target=(s.cities||[]).find(c=>c.id===o.direction.cityId);
    if(target?.governorId&&target.governorId!==a.personId||s.appointments.items.some(b=>b.id!==a.id&&governorHasAuthority(b)&&b.cityId===o.direction.cityId)) {
      cancelPendingAppointmentOrders(s,a.id,'Another governor or responsibility already holds the requested town');
      if(o.kind==='appoint'){a.status='ended';refund(s,a);}
      record(s,a,'order','inability','The requested town acquired another governor before delivery; the direction is cancelled without replacing them.');
      return true;
    }
  }
  o.status='delivered';o.receivedYear=s.year;
  if(['appoint','revise'].includes(o.kind)) {
    // The requested lifetime ceiling cannot undo spending already incurred
    // under the previous direction. Refund only cash still held at delivery.
    const budget=Math.max(o.direction.budget,a.spent),remaining=budget-a.spent;
    s.gold+=a.funds+o.reserved-remaining;
    if(a.kind==='govern' && (o.kind==='appoint'||a.cityId!==o.direction.cityId))clearGovernorOffice(s,a);
    if(a.kind==='explore'){
      if(!sameObjective(a.objective,o.direction.objective)){a.surveyed=[];delete a.completedYear;}
      if(a.expedition&&o.kind==='revise')a.expeditionReturn=true;
    }
    Object.assign(a,o.direction,{budget,funds:remaining,status:'active'});
    if(a.kind==='explore')a.objective={...o.direction.objective};
    if(a.kind==='govern')person(s,a.personId).role='Governor';
  } else if(o.kind==='remove') { if(a.kind==='govern')clearGovernorOffice(s,a);a.status='holding';refund(s,a); }
  else {if(a.kind==='govern')clearGovernorOffice(s,a);a.status='recalling';a.recallTarget={...o.recallTarget};}
  o.reserved=0;
  if(s.characterKnowledge){
    receiveCharacterDirection(s,a.personId,o);
    const known=characterKnowledgeView(s,a.personId);
    a.known=[...new Set(known.terrain.map(key))];a.towns=known.towns.map(c=>({id:c.id,owner:c.owner}));
  }
  record(s,a,'order','direction',`${o.kind === 'appoint' ? a.kind==='govern'?'Governance responsibility':a.kind==='explore'?'Exploration responsibility':a.kind==='campaign'?'Campaign responsibility':'Defence responsibility' : o.kind === 'revise' ? 'Revised direction' : o.kind === 'remove' ? 'Removal: hold position until recalled' : 'Recall to the ruler'} delivered from ${person(s,o.source)?.name || o.source}.`,['appoint','revise'].includes(o.kind) && a.spent>o.direction.budget?`Requested lifetime budget ${o.direction.budget}; ${a.spent} already consumed under the previous authority. No field funds remain.`:'');
  return true;
}
function observe(s,a,army) {
  if(s.characterKnowledge)observeCharacterKnowledge(s,a.personId);
  const known=new Set(a.known);
  for(const t of s.map || [])if(distance(t,army)<=2)known.add(key(t));
  a.known=[...known];
  for(const city of s.cities||[])if(distance(city,army)<=2){const old=a.towns.find(t=>t.id===city.id);if(old)old.owner=city.owner;else a.towns.push({id:city.id,owner:city.owner});}
}
function peaceful(s,e,known) { const r=(known?known.rivals:s.rivals||[]).find(r=>r.id===e.faction);return r && (r.truceUntil>=s.year || r.allianceUntil>=s.year || r.allied===true || r.alliance===true); }
function passable(s,a,army,p,enemies,known=null) {
  if(!a.known.includes(key(p)))return false;
  const t=(known?known.terrain:s.map||[]).find(t=>key(t)===key(p));
  if(!t || ['mountain','water'].includes(t.terrain) || (s.armies||[]).some(b=>b.id!==army.id && b.hp>0 && distance(b,army)<=2 && key(b)===key(p)))return false;
  const city=(s.cities||[]).find(c=>key(c)===key(p));
  const owner=city && a.towns.find(t=>t.id===city.id)?.owner;
  if(owner && owner!=='you')return false;
  return !enemies.some(e=>key(e)===key(p));
}
function route(s,a,army,target,enemies,hooks,known) {
  if(hooks.route) {
    const supplied=hooks.route(s,army,target,[...a.known]);
    const next=supplied?.[0];
    return next && distance(army,next)===1 && passable(s,a,army,next,enemies,known) ? next : null;
  }
  let reached=null;
  const q=[{x:army.x,y:army.y}],prev=new Map([[key(army),null]]),byKey=new Map(q.map(p=>[key(p),p]));
  while(q.length) {
    const p=q.shift();if(distance(p,target)<=1){reached=p;break;}
    for(const d of DIRECTIONS) {
      const n={x:p.x+d.x,y:p.y+d.y},k=key(n);
      if(prev.has(k) || !passable(s,a,army,n,enemies,known))continue;
      prev.set(k,key(p));byKey.set(k,n);q.push(n);
    }
  }
  if(!reached)return null;
  let k=key(reached);if(!prev.has(k))return null;
  while(prev.get(k) && prev.get(k)!==key(army))k=prev.get(k);
  return byKey.get(k) || null;
}
function act(s,a,army,hooks,kind,outcome,reason,callback,cost=0) {
  const before=hooks.beforeAction?.(s,a),ap=army.ap;
  // Campaign costs leave the carried purse before combat can kill its bearer.
  // Other roles retain their existing callback contract and post-charge rules.
  const prepaid=a.kind==='campaign'&&cost>0,affordable=!prepaid||a.funds>=cost;
  if(prepaid&&affordable){a.funds-=cost;a.spent+=cost;}
  const ok=affordable&&(callback ? callback() === true : true);
  if(prepaid&&affordable&&!ok){a.funds+=cost;a.spent-=cost;}
  // Failed actions and waiting still consume time; successful engine actions retain their real cost.
  army.ap=Number.isInteger(army.ap)?Math.max(0,Math.min(army.ap,ap-1)):Math.max(0,ap-1);
  if(ok && cost&&!prepaid){a.funds-=cost;a.spent+=cost;}
  const r=record(s,a,ok?kind:'wait',ok?outcome:'inability',reason,ok ? `${kind} completed.` : 'The action could not be carried out.',Math.max(1,ap-army.ap),ok?cost:0);
  hooks.onAction?.(s,r,a,before);
  return {...r,appointmentId:a.id,armyId:a.armyId};
}
function targetHome(s,army,a) { return (s.cities||[]).filter(c=>a.towns.some(t=>t.id===c.id && t.owner==='you')).sort((a,b)=>distance(a,army)-distance(b,army) || a.id.localeCompare(b.id))[0]; }
function riskJudgement(p,a,army,enemy) {
  let tolerance={cautious:.75,balanced:1,bold:1.3}[a.risk];
  if(p.trait==='Thoughtful')tolerance-=.15;
  if(p.trait==='Spirited')tolerance+=.15;
  if(p.trait==='Steadfast' && a.priority==='town')tolerance+=.1;
  const skill=((p.attrs?.martial||3)+(p.attrs?.leadership||3))/2;
  tolerance+=(skill-3)*.035;
  return {safe:enemy.hp<=army.hp*tolerance,skill,tolerance};
}

/** One bounded local decision per banner. This never invokes npc or replenishes AP. */
export function appointmentStep(s,hooks={}) {
  if(s.campaign?.ended)return [];
  const domain=ensureAppointments(s),actions=[],initialRuler=s.ruler,generation=s.generation;
  for(const o of domain.orders)if(o.status==='pending' && o.arrivalYear<=s.year) {
    const a=domain.items.find(a=>a.id===o.appointmentId),before=hooks.beforeOrder?.(s,o,a);
    const applied=applyAppointmentOrder(s,o);
    hooks.afterOrder?.(s,o,a,before,applied);
  }
  for(const a of domain.items) {
    if(s.campaign?.ended || s.ruler!==initialRuler || s.generation!==generation)break;
    if(!live(a))continue;
    const turn=hooks.beforeTurn?.(s,a);
    try{
    const p=person(s,a.personId),army=appointmentActor(s,a);
    if(a.kind==='govern')refreshGovernorActions(s,a);
    if(endUnavailableCommand(s,a) || a.status==='pending')continue;
    if(!integer(army.ap,100) || army.ap<=0 || p.awayUntil>=s.year || a.kind==='govern'&&p.guestOf || s.expedition?.party?.includes(p.id) || a.kind!=='govern'&&s.expedition?.armyId===army.id)continue;
    if(a.kind==='govern'){
      const result=governorStep(s,a,hooks,{perform:(...args)=>act(s,a,army,hooks,...args),refund:()=>refund(s,a)});
      if(result)actions.push(result);
      endUnavailableCommand(s,a);
      continue;
    }
    if(a.kind==='campaign'){
      const result=campaignerStep(s,a,army,hooks,{perform:(...args)=>act(s,a,army,hooks,...args),refund:()=>refund(s,a)});
      if(result)actions.push(result);
      endUnavailableCommand(s,a);
      continue;
    }
    if(a.kind==='explore'){
      const result=explorerStep(s,a,army,hooks,{perform:(...args)=>act(s,a,army,hooks,...args),refund:()=>refund(s,a)});
      if(result)actions.push(result);
      endUnavailableCommand(s,a);
      continue;
    }
    observe(s,a,army);
    const known=s.characterKnowledge?characterKnowledgeView(s,a.personId):null;
    if(known){a.known=known.terrain.map(key);a.towns=known.towns.map(c=>({id:c.id,owner:c.owner}));}
    const enemies=(s.enemies||[]).filter(e=>e.hp>0 && distance(e,army)<=2).sort((x,y)=>distance(x,army)-distance(y,army) || x.id.localeCompare(y.id));
    const hostile=enemies.filter(e=>!peaceful(s,e,known)),threat=hostile[0],city=(s.cities||[]).find(c=>c.id===a.cityId);
    const home=targetHome(s,army,a),nearHome=home && distance(home,army)<=1;
    const perform=(...args)=>actions.push(act(s,a,army,hooks,...args));
    const travel=(target,kind,reason)=>{const next=target && route(s,a,army,target,enemies,hooks,known);perform(kind,next?'adaptation':'inability',next?reason:'No traversable route through the commander’s known map.',next?()=>hooks.move?.(s,army,next.x,next.y):()=>false);};
    if(a.status==='recalling') {
      const rulerArmy=(s.armies||[]).find(b=>b.leaderId===s.ruler);
      if(rulerArmy && distance(a.recallTarget,army)<=1 && distance(rulerArmy,army)<=1){a.status='ended';refund(s,a);perform('end','progress','Reached the ruler; the recalled banner is released.');}
      else if(distance(a.recallTarget,army)<=1)perform('wait','inability','Reached the recalled destination, but the ruler has moved. Awaits a renewed recall.');
      else travel(a.recallTarget,'travel','Following the recall toward the ruler’s location at dispatch.');
      continue;
    }
    if(activeIllness(p) || p.injury>=2 || p.stress>=80) {
      if(nearHome && army.ap>=2 && army.restedYear!==s.year)perform('rest','adaptation',`Illness, serious wounds or stress (${p.injury || 0} injury, ${p.stress || 0} stress) require local rest.`,()=>hooks.rest?.(s,army));
      else if(!nearHome)travel(home,'retreat','Seeking a friendly town for wound care.');
      else perform('wait','inability','The commander needs care but has no further rest available this year.');
      continue;
    }
    if(threat) {
      const judgement=riskJudgement(p,a,army,threat),bond=p.bonds?.[s.ruler]||0;
      const refusal=p.resentment>=70 && bond<0 && a.risk==='bold' && !judgement.safe;
      if(refusal || !judgement.safe || a.priority==='people' && army.hp<45) {
        const candidates=DIRECTIONS.map(d=>({x:army.x+d.x,y:army.y+d.y})).filter(t=>passable(s,a,army,t,enemies,known)).sort((x,y)=>distance(y,threat)-distance(x,threat) || (home?distance(x,home)-distance(y,home):0) || key(x).localeCompare(key(y)));
        const next=candidates.find(t=>distance(t,threat)>distance(army,threat));
        const reason=refusal?`Refuses a dangerous bold order: resentment ${p.resentment}, bond ${bond}, opposing strength ${threat.hp} against ${army.hp}.`:`Preserves survivors: ${p.trait || 'Thoughtful'} judgement, ${a.priority} priority, ${a.risk} risk, martial/leadership ${judgement.skill}; enemy ${threat.hp}, own strength ${army.hp}.`;
        perform(next?'retreat':'wait',refusal?'refusal':'adaptation',reason,next?()=>hooks.move?.(s,army,next.x,next.y):null);continue;
      }
      if(distance(threat,army)===1 && army.ap>=2)perform('defend','progress',`Intercepts locally observed ${threat.name || threat.id}: ${a.risk} risk, ${p.trait || 'Thoughtful'} judgement and martial/leadership ${judgement.skill} support the fight.`,()=>hooks.battle?.(s,army,threat));
      else perform('wait','adaptation','Holds a defensive position while the locally observed threat approaches.');
      if(!available(person(s,a.personId)) || !command(s,a) || army.hp<=0){const lost=a.funds;a.spent+=lost;a.funds=0;a.status='ended';record(s,a,'end','inability','The defence ended with the commander’s death or loss of command.',`${lost} gold of carried field funds is lost with the command.`);}
      continue;
    }
    if(nearHome && army.hp<70 && army.ap>=2 && a.funds>=15) {
      perform('reinforce','progress','Recruits replacements within the reserved lifetime spending authority.',()=>hooks.reinforce?.(s,army),15);continue;
    }
    if(nearHome && (army.hp<100 || p.injury>0 || p.stress>0) && army.ap>=2 && army.restedYear!==s.year) {
      perform('rest','adaptation',a.funds<15 && army.hp<70?'Insufficient reserved funds for replacements; rests with existing resources.':'Uses a quiet moment near a friendly town to recover.',()=>hooks.rest?.(s,army));continue;
    }
    if(a.status==='holding'){perform('wait','progress','Holds the current area after removal; a recall is required to return control.');continue;}
    if(!city || a.towns.find(t=>t.id===city.id)?.owner!=='you'){perform('wait','inability','The assigned town is no longer friendly; holds position pending new direction.');continue;}
    if(distance(army,city)>1)travel(city,'travel','Travels toward the assigned town using the known map.');
    else perform('wait','progress',enemies.length?'Honours the treaty and watches the assigned town.':`Guards ${city.name || city.id}; no hostile force is locally observed.`);
    }finally{hooks.afterTurn?.(s,a,turn);}
  }
  return actions;
}

/** Pure factual view; the caller must use its knowledge layer for ruler-facing reports. */
export function appointmentsView(s) { return structuredClone(s.appointments || {items:[],orders:[]}); }
