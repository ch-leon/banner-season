import {detectMoment,shouldShowMoment} from './moment-events.mjs';
import * as E from './engine.mjs';
import {createGameShell} from './game-shell.mjs';
import {createCampaignView} from './campaign-view.mjs';
import {createCampaignMoments} from './campaign-moments.mjs';
import {createBattleStage,matchupLine,matchupMarkup} from './battle-stage.mjs';
import {recordNotices,noticesView,markNoticeRead} from './notices.mjs';
import {currentGoal} from './guide.mjs';
import {createTownScreen} from './town-screen.mjs';
import {createDungeonScreen} from './dungeon-screen.mjs';
import {adventureSheet,adventureJournal,missionAt} from './adventure-sheet.mjs';
import {cue,audioDiagnostics} from './sound.mjs';
import {drift,fireworks,celebrationDiagnostics} from './celebrate.mjs';

const $ = id => document.getElementById(id);
const KEY = 'banner-season-dynasties-v2';
const LEGACY_KEY = 'banner-season-generations-v1';
const BACKUP_KEY = KEY + '-unreadable-backup';
const PROFILE_KEY = 'banner-season-legacy-v1';
const PROFILE_BACKUP_KEY = PROFILE_KEY + '-unreadable-backup';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const titleCase = text => String(text ?? '').replace(/(^|[-_ ])\w/g, c => c.replace(/[-_]/g,' ').toUpperCase());
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const living = p => p.role !== 'Deceased';
const named = id => s.people.find(p => p.id === id)?.name || 'Unknown';
const isEnded = () => Boolean(s.campaign?.ended);
let s = E.fresh();
let activeTab = 'household';
let selectedTile = null;
let armySheet = false;
let goalOpen = false;
let busy = false;
let stopJourney = false;
let zoom = 1;
let dialogMode = null;
let firstVisit = true;
let lastFeedback = '';
const PLACE_TEXT=Object.freeze({
  ruin:'Choose up to three heroes for a dangerous expedition.',
  shrine:'Recover strength and quiet troubled minds.',
  watchtower:'Survey the surrounding country.',
  caravan:'Escort the caravan and earn its gratitude.'
});
// Town garrisons always fight as an even mix.
const GARRISON=Object.freeze({spear:34,bow:33,horse:33});
let lastBattleStamp = '';
let battleUntil = 0;
let saveBlocked = false;
let shell=null, view=null, moments=null, battles=null, townScreen=null, dungeon=null;
let dialogReturnTarget=null;
const hasCampaign=()=>!firstVisit&&!saveBlocked;
const openFolds = new Set();

function validateSave(value) {
  if (!value || typeof value !== 'object' || value.version !== 2) throw new Error('Choose a Banner Season Dynasties save.');
  for (const key of ['people','armies','enemies','cities','map','explored','rivals','pois','log','heirlooms','quests']) {
    if (!Array.isArray(value[key]) || value[key].length > 20000) throw new Error(`The save has invalid ${key}.`);
  }
  if (!Number.isInteger(value.year) || value.year < 1 || value.year > 100000 || !Number.isInteger(value.generation) || value.generation < 1) throw new Error('The save has an invalid calendar.');
  if (!Number.isFinite(value.gold) || value.gold < 0 || !Number.isFinite(value.court) || value.court < 0) throw new Error('The save has invalid resources.');
  if (!value.settings || !value.campaign || !value.traditions || !Array.isArray(value.memorials) || !Array.isArray(value.milestones)) throw new Error('The save is incomplete.');
  if (!['valley','highlands','crossroads'].includes(value.settings.scenario) || !['gentle','standard','hard'].includes(value.settings.difficulty) || !['legacy','unify','prosper','stewardship'].includes(value.settings.ambition)) throw new Error('Unknown campaign settings.');
  if (!Number.isInteger(value.mapSize) || value.mapSize < 3 || value.mapSize > 30 || value.map.length !== value.mapSize ** 2) throw new Error('The save has an invalid map.');
  const validPosition = item => Number.isInteger(item.x) && Number.isInteger(item.y) && item.x >= 0 && item.y >= 0 && item.x < value.mapSize && item.y < value.mapSize;
  for (const group of ['map','armies','enemies','cities','pois']) if (value[group].some(item => !item || !validPosition(item))) throw new Error('The save contains an invalid map position.');
  if (value.map.some(t => !['plain','forest','mountain','water'].includes(t.terrain))) throw new Error('Unknown terrain in save.');
  const ids = new Set();
  for (const p of value.people) {
    if (!p || typeof p.id !== 'string' || ids.has(p.id) || typeof p.name !== 'string' || !Number.isFinite(p.age) || p.age < 0 || !p.attrs || !['leadership','martial','stewardship','diplomacy'].every(k => Number.isFinite(p.attrs[k]))) throw new Error('The save contains an invalid family member.');
    if (!Array.isArray(p.grievances) || !Array.isArray(p.quirks) || !Array.isArray(p.deeds) || !p.bonds || typeof p.bonds !== 'object') throw new Error('The family history is incomplete.');
    ids.add(p.id);
  }
  if (!ids.has(value.ruler) || value.armies.some(a => !ids.has(a.leaderId) || !Number.isFinite(a.hp) || !Number.isFinite(a.ap) || !a.troops)) throw new Error('The save is missing a ruler or commander.');
  if (value.heir && !ids.has(value.heir)) throw new Error('The save is missing its designated heir.');
  const historyEntry = item => typeof item === 'string' || (item && typeof item === 'object' && ['text','name','reason'].some(k => typeof item[k] === 'string'));
  for (const p of value.people) {
    if (typeof p.role !== 'string' || typeof p.trait !== 'string' || !Number.isFinite(p.resentment) || !Number.isFinite(p.stress) || !Number.isFinite(p.injury)) throw new Error('The save has invalid character conditions.');
    if (p.quirks.some(q => typeof q !== 'string' && (!q || typeof q.name !== 'string')) || p.deeds.some(d => !historyEntry(d)) || p.grievances.some(g => !historyEntry(g))) throw new Error('The save has invalid character history.');
    if (Object.values(p.bonds).some(n => !Number.isFinite(n))) throw new Error('The save has invalid family relationships.');
  }
  if (value.rivals.some(r => !r || typeof r.id !== 'string' || typeof r.name !== 'string' || !r.ruler || !r.heir || typeof r.ruler.name !== 'string' || typeof r.heir.name !== 'string' || !Number.isFinite(r.ruler.age) || !Number.isFinite(r.heir.age) || !Number.isFinite(r.relation))) throw new Error('The save has invalid rival households.');
  if (value.cities.some(c => typeof c.owner !== 'string' || !Array.isArray(c.history) || c.history.some(h=>!historyEntry(h)))) throw new Error('The save has invalid settlement history.');
  if (value.heirlooms.some(h => !h || typeof h.id !== 'string' || typeof h.name !== 'string' || !Array.isArray(h.history) || h.history.some(e=>!historyEntry(e)))) throw new Error('The save has invalid heirlooms.');
  if (value.quests.some(q => !q || typeof q.title !== 'string' || typeof q.description !== 'string')) throw new Error('The save has invalid objectives.');
  if (value.memorials.some(m => !m || (typeof m !== 'string' && typeof m !== 'object'))) throw new Error('The save has invalid memorials.');
  if (value.event && (!Array.isArray(value.event.choices) || typeof value.event.title !== 'string' || value.event.choices.some(c=>!c||typeof c.id!=='string'||typeof c.label!=='string'||typeof c.detail!=='string'))) throw new Error('The save has an invalid event.');
  return value;
}

try {
  const stored = localStorage.getItem(KEY);
  if (stored) { s = validateSave(E.migrate(JSON.parse(stored))); firstVisit = false; }
} catch (error) {
  saveBlocked = true;
  try { const raw=localStorage.getItem(KEY); if(raw)localStorage.setItem(BACKUP_KEY,raw); } catch {}
  lastFeedback = 'Your saved campaign could not be loaded. It has been preserved as a backup; export it from Chronicle before starting over.';
}

// The collection belongs to the browser profile; a campaign only carries a mirror.
let cardProfile = E.freshCardProfile();
let profileBlocked = false;
let profileRecoveryRaw = '';
let cardFilter = 'all';
let draftRuler = null;
let draftCards = new Set();
let unlockNotices = [];
let inheritanceRuler = s.ruler;
let inheritancePrompt = false;
let yearStart = null;

try {
  const raw = localStorage.getItem(PROFILE_KEY);
  if (raw) cardProfile = E.normalizeCardProfile(JSON.parse(raw));
} catch {
  profileBlocked = true;
  try {
    profileRecoveryRaw = localStorage.getItem(PROFILE_KEY) || '';
    if (profileRecoveryRaw) localStorage.setItem(PROFILE_BACKUP_KEY, profileRecoveryRaw);
  } catch {}
}
if (s.legacyProfile) {
  try { cardProfile = E.mergeCardProfiles(cardProfile, E.normalizeCardProfile(s.legacyProfile)); } catch {}
  delete s.legacyProfile;
}

function syncCards(notify = true) {
  const result = E.reconcileReceivedCards(s, cardProfile);
  cardProfile = result.profile;
  if (notify && result.unlocked.length) {
    const unique = new Map(unlockNotices.map(card => [card.id, card]));
    for (const card of result.unlocked) unique.set(card.id, card);
    unlockNotices = [...unique.values()];
  }
  if (inheritanceRuler !== s.ruler) {
    inheritanceRuler = s.ruler;
    inheritancePrompt = true;
    draftRuler = null;
    draftCards = new Set();
  }
}

function persistProfile() {
  if (profileBlocked) return false;
  try {
    const stored=localStorage.getItem(PROFILE_KEY);
    if(stored){
      try {cardProfile=E.mergeCardProfiles(cardProfile,E.normalizeCardProfile(JSON.parse(stored)));}
      catch {profileBlocked=true;profileRecoveryRaw=stored;try{localStorage.setItem(PROFILE_BACKUP_KEY,stored);}catch{}return false;}
    }
    localStorage.setItem(PROFILE_KEY,JSON.stringify(cardProfile));return true;
  } catch {return false;}
}
function hasProfileBackup(){if(profileRecoveryRaw)return true;try{return Boolean(localStorage.getItem(PROFILE_BACKUP_KEY));}catch{return false;}}

function cardById(id) { return E.CARD_CATALOG.find(card => card.id === id); }
function currentCardInfo() { return E.loadoutInfo(s); }
function resetCardDraft() {
  const info = currentCardInfo();
  if (draftRuler !== info.rulerId) {
    draftRuler = info.rulerId;
    draftCards = new Set(info.cards);
  }
  if (info.sealed) draftCards = new Set(info.cards);
  return info;
}

function cardProgressMarkup() {
  const progress = E.cardAmbitionProgress(s);
  if (!progress) return '';
  const width = Math.min(100, Math.max(0, progress.current / Math.max(1, progress.target) * 100));
  return `<div class="legacy-ambition"><div class="card-heading"><strong>${esc(progress.title)}</strong><span class="chip">${progress.claimed ? 'Reward earned' : `${progress.current} / ${progress.target}`}</span></div><p>${esc(progress.detail)}</p><div class="bar"><span style="width:${width}%"></span></div><small>${esc(progress.reward)} · once for this ruler</small></div>`;
}

function legacySummary() {
  const info = currentCardInfo();
  const cards = info.cards.map(cardById).filter(Boolean);
  return `<section class="legacy-summary" aria-label="Current ruler’s legacy cards"><div class="card-heading"><span class="eyebrow">${info.sealed ? 'SEALED INHERITANCE' : inheritancePrompt ? 'A NEW RULER · A NEW CHOICE' : 'YOUR INHERITANCE'}</span><span class="legacy-count">${cardProfile.unlocked.length} / ${E.CARD_CATALOG.length}</span></div><h3>${info.sealed ? `${esc(E.ruler(s).name)}’s chosen legacy` : 'What will this ruler carry?'}</h3>${info.sealed ? `<div class="legacy-mini-cards">${cards.map(card => `<span class="legacy-mini legacy-${card.type}" title="${esc(card.effect)}">${esc(card.icon)} ${esc(card.name)}</span>`).join('')}</div><p class="fine">Sealed for this ruler. The next successor chooses afresh.</p>` : '<p>Choose up to 1 heirloom, 2 teachings and 1 ambition. Your collection stays with you across new campaigns.</p>'}${button(info.sealed ? 'Inspect legacy cards' : 'Choose legacy cards', 'cardsDialog', '', { disabled: busy, primary: !info.sealed && !isEnded() })}</section>`;
}

// A guided opening leaves cards alone until the first deed earns one.
const cardsMatter=()=>!s.settings.guided||s.generation>1||s.cities.filter(c=>c.owner==='you').length>1||unlockNotices.length>0;
const offerWaiting=()=>Boolean(s.settings.guided&&inheritancePrompt&&!isEnded()&&!currentCardInfo().sealed&&cardsMatter());
/** A sensible first hand: what helps this ruler now, never more than the slots allow. */
function suggestedCards() {
  const own=new Set(cardProfile.unlocked),pick=(ids,n)=>ids.filter(id=>own.has(id)).slice(0,n);
  const towns=s.cities.filter(c=>c.owner==='you').length,quests=s.quests.filter(q=>!q.done&&q.id!=='succession').length;
  return [...pick(['ironleaf-buckle','riverglass-ward','wayfarer-sign'],1),
    ...pick([...(towns>2?['caravan-logistics']:[]),'household-ledger','field-medicine','roadcraft','kindly-court'],2),
    ...pick([...(towns<s.cities.length?['first-banner']:[]),...(quests>1?['far-horizons']:[]),'lasting-accord','prosperous-estate'],1)];
}
function cardOffer() {
  const name=E.ruler(s).name,earned=unlockNotices.map(c=>c.name),hand=suggestedCards().map(cardById);
  showDialog('cardOffer',`What ${name} carries`,`<p class="card-offer-text">${earned.length?`You earned <strong>${esc(earned.join(' and '))}</strong>. `:''}Deeds unlock cards for good. Each ruler carries one set for life, and the next ruler chooses again.</p><ul class="card-offer">${hand.map(c=>`<li><span aria-hidden="true">${esc(c.icon)}</span><div><strong>${esc(c.name)}</strong><p>${esc(c.effect)}</p></div></li>`).join('')}</ul><div class="dialog-actions">${button(`Carry these ${hand.length}`,'takeCards','',{primary:true})}${button('Choose my own','cardsDialog')}${button('Not now','skipCards')}</div>`,'LEGACY CARDS');
}
function renderCardNotices() {
  $('legacy-cards').textContent = `Legacy cards · ${cardProfile.unlocked.length}/${E.CARD_CATALOG.length}`;
  const visible = !busy && unlockNotices.length > 0;
  $('card-notices').hidden = !visible;
  if (visible) $('card-notices').innerHTML = `<span class="legacy-notice-icon" aria-hidden="true">✦</span><div><strong>${unlockNotices.length === 1 ? 'A legacy card unlocked' : `${unlockNotices.length} legacy cards unlocked`}</strong><p>${esc(unlockNotices.map(card => card.name).join(' · '))}</p><small>Available for the next unsealed inheritance or a new campaign.</small></div>${button('View cards', 'cardsDialog')}${button('Dismiss', 'dismissCardNotice', '', { className:'quiet' })}`;
}

function cardCollectionItem(card, info) {
  const unlocked = cardProfile.unlocked.includes(card.id);
  const selected = draftCards.has(card.id);
  const count = [...draftCards].filter(id => cardById(id)?.type === card.type).length;
  const full = count >= E.CARD_LIMITS[card.type] && !selected;
  const discovery = cardProfile.discoveries[card.id];
  const disabled = firstVisit || !unlocked || info.sealed || busy || isEnded() || full;
  const label = !unlocked ? 'Locked' : info.sealed ? selected ? 'In sealed inheritance' : 'For a future ruler' : selected ? 'Remove from inheritance' : full ? 'All slots filled' : 'Add to inheritance';
  const reason = firstVisit ? 'Start a campaign before choosing a ruler’s inheritance.' : !unlocked ? card.unlock : info.sealed ? 'This ruler’s inheritance is sealed until succession.' : full ? `Remove a ${card.type} before choosing another.` : '';
  let planningCaution = '';
  if(!info.sealed&&card.id==='far-horizons'){
    const remaining=s.quests.filter(quest=>!quest.done&&quest.id!=='succession').length;
    if(remaining<2)planningCaution=`Only ${remaining} ${remaining===1?'quest remains':'quests remain'} for this ruler in this campaign; this ambition needs 2 new completions. Consider it for a new campaign.`;
  }
  if(!info.sealed&&card.id==='first-banner'&&s.cities.length>0&&s.cities.every(city=>city.owner==='you'))planningCaution='Every town already flies your banner. This ambition needs a future capture.';
  const provenance = discovery ? `${discovery.ruler ? discovery.ruler + ' · ' : ''}${discovery.year ? 'Year ' + discovery.year + ' · ' : ''}${discovery.reason || 'Earned in a previous campaign'}` : card.starter ? 'Part of your starting collection.' : 'Earned through your household’s deeds.';
  return `<article class="legacy-card legacy-${card.type} ${unlocked ? 'is-unlocked' : 'is-locked'} ${selected ? 'is-selected' : ''}" data-card-id="${esc(card.id)}" aria-labelledby="card-title-${esc(card.id)}"><div class="legacy-card-top"><span>${esc(titleCase(card.type))}</span><span>${selected ? '✓ CHOSEN' : !unlocked ? 'LOCKED' : card.starter ? 'STARTER' : 'EARNED'}</span></div><div class="legacy-card-art" aria-hidden="true"><span>${esc(card.icon || '✣')}</span>${!unlocked ? '<i>◇</i>' : ''}</div><h3 id="card-title-${esc(card.id)}">${esc(card.name)}</h3><p class="legacy-card-effect">${esc(card.effect)}</p><p class="legacy-card-lore">“${esc(card.lore)}”</p>${planningCaution?`<p class="warning" data-ambition-caution="${esc(card.id)}">${esc(planningCaution)}</p>`:''}<div class="legacy-card-evidence"><strong>${unlocked ? 'In your collection' : 'How to unlock'}</strong><p>${esc(unlocked ? provenance : card.unlock)}</p></div><button data-action="toggleCard" data-id="${esc(card.id)}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''} title="${esc(reason)}">${esc(label)}</button></article>`;
}

function cardsDialog() {
  syncCards();
  const info = resetCardDraft();
  const previousScroll = dialogMode?.mode === 'cards' ? $('game-dialog').scrollTop : 0;
  const filtered = E.CARD_CATALOG.filter(card => cardFilter === 'all' || card.type === cardFilter);
  const limits = Object.entries(E.CARD_LIMITS).map(([type, limit]) => {
    const selected = [...draftCards].map(cardById).filter(card => card?.type === type);
    const slots = Array.from({length:limit},(_,i)=>`<span class="legacy-slot ${selected[i]?'occupied':''}">${selected[i] ? `${esc(selected[i].icon)} ${esc(selected[i].name)}` : `Empty ${type}`}</span>`).join('');
    return `<div class="legacy-slot-group legacy-${type}"><div><strong>${titleCase(type)}${type==='teaching'?'s':''}</strong><span>${selected.length} / ${limit}</span></div>${slots}</div>`;
  }).join('');
  const archive = Object.entries(s.legacy.loadouts).filter(([id,loadout])=>id!==s.ruler&&loadout.sealed);
  const recovery = profileBlocked ? `<div class="legacy-recovery"><strong>Your earlier collection needs recovery.</strong><p>The original data is preserved. Known cards from this campaign have been recovered below; the unreadable profile will not be overwritten automatically.</p><div class="card-actions">${button('Export collection backup','exportProfileBackup')}${button('Save recovered collection','recoverProfile')}</div></div>` : '';
  showDialog('cards', info.sealed ? `${E.ruler(s).name}’s inheritance` : 'Choose what endures.', `<div class="legacy-intro"><p>${firstVisit?'<strong>Your collection. Start a campaign to choose an inheritance.</strong><br>':''}Deeds unlock cards permanently. Carry a few into each ruler’s life: <strong>1 heirloom, 2 teachings, 1 ambition.</strong></p><span class="badge">${cardProfile.unlocked.length} / ${E.CARD_CATALOG.length} collected</span></div>${recovery}${!profileBlocked&&hasProfileBackup()?`<details><summary>Earlier collection recovery backup</summary><p class="fine">The original unreadable collection remains available for recovery.</p>${button('Export collection backup','exportProfileBackup')}</details>`:''}<div class="legacy-loadout" aria-label="Inheritance slots">${limits}</div><div class="legacy-seal-panel ${info.sealed?'':'is-unsealed'}"><div><strong>${info.sealed ? 'Sealed for this ruler' : 'A draft, until you seal it'}</strong><p>${info.sealed ? 'These cards are active. Newly earned cards wait for your next ruler or campaign.' : 'Selection alone grants no bonuses. Seal once for this ruler; unused slots are allowed. You can also play without cards.'}</p></div>${!info.sealed ? button('Seal inheritance','sealCards','',{primary:true,disabled:firstVisit||busy||isEnded()||draftCards.size===0}) : '<span class="legacy-seal-mark" aria-hidden="true">✣</span>'}</div>${cardProgressMarkup()}<div class="legacy-filters" role="group" aria-label="Filter legacy cards">${[['all','All cards'],['heirloom','Heirlooms'],['teaching','Teachings'],['ambition','Ambitions']].map(([type,label])=>`<button data-card-filter="${type}" aria-pressed="${cardFilter===type}" class="${cardFilter===type?'active':''}">${label}</button>`).join('')}</div><div class="legacy-card-grid">${filtered.map(card=>cardCollectionItem(card,info)).join('')}</div>${archive.length ? `<details class="legacy-archive"><summary>Inheritances of earlier rulers · ${archive.length}</summary>${archive.map(([id,loadout])=>`<div class="event"><strong>${esc(named(id))} · Generation ${loadout.generation}</strong><small>Sealed in year ${loadout.year}</small><p>${esc(loadout.cards.map(id=>cardById(id)?.name||id).join(' · '))}</p></div>`).join('')}</details>` : ''}<div class="legacy-collection-foot"><p class="fine">Your collection is saved on this browser, separately from any campaign. Export a campaign from Chronicle to back up both. Legacy cards are separate from the physical heirlooms carried by individual heroes.</p><div class="dialog-actions">${button('Export campaign & collection','exportSave','',{disabled:firstVisit})}${button(firstVisit?'Return to main menu':info.sealed?'Return to the realm':'Choose later · play without cards','skipCards')}</div></div>`, 'THE LEGACY COLLECTION');
  $('game-dialog').scrollTop = previousScroll;
  persistProfile();
}

function toggleCard(id) {
  if (firstVisit || busy || isEnded()) return;
  const info = resetCardDraft();
  const card = cardById(id);
  if (info.sealed || !card || !cardProfile.unlocked.includes(id)) return;
  if (draftCards.has(id)) draftCards.delete(id);
  else {
    const count = [...draftCards].filter(chosen => cardById(chosen)?.type === card.type).length;
    if (count >= E.CARD_LIMITS[card.type]) return;
    draftCards.add(id);
  }
  cardsDialog();
}

function campaignExport() {
  syncCards();
  persistProfile();
  return {...s, legacyProfile:E.normalizeCardProfile(cardProfile)};
}

function save() {
  const profileSaved=persistProfile();
  if(firstVisit&&!saveBlocked){$('save-status').textContent='Start a campaign to begin your dynasty';return;}
  if(saveBlocked){$('save-status').textContent='Previous save preserved · start a new campaign to enable saving';return;}
  try { localStorage.setItem(KEY, JSON.stringify(s)); $('save-status').textContent = profileBlocked ? 'Campaign saved · collection recovery available' : profileSaved ? 'Campaign & collection saved on this device' : 'Campaign saved · export to back up your collection'; }
  catch { $('save-status').textContent = 'Saving unavailable · export your campaign to keep it'; }
}

function portrait(p, large = false) {
  if (!p) return '';
  const old = p.age >= 55;
  const child = p.age < 16;
  const color = p.role === 'Rebel' ? '#a6624f' : p.role === 'Ruler' ? '#39766b' : p.trait === 'Ambitious' ? '#a28a51' : '#7c8d68';
  return `<svg class="portrait ${large ? 'portrait-large' : ''}" viewBox="0 0 50 50" aria-hidden="true"><rect width="50" height="50" fill="${p.trait === 'Ambitious' ? '#e5d9b9' : '#dbe7d6'}"/><path d="M7 51Q10 33 25 33T43 51" fill="${color}"/><ellipse cx="25" cy="${child ? 26 : 24}" rx="${child ? 10 : 11}" ry="${child ? 11 : 13}" fill="#d9af86"/><path d="M14 23Q8 6 25 8Q41 6 37 25L32 16Q24 22 16 18Z" fill="${old ? '#a4a598' : '#35483e'}"/><circle cx="21" cy="26" r="1" fill="#35463d"/><circle cx="30" cy="26" r="1" fill="#35463d"/><path d="M22 31h6" stroke="#976d51"/><path d="M14 12Q25 4 36 13" stroke="#bd9c60" stroke-width="3" fill="none"/></svg>`;
}

function button(label, action, id = '', options = {}) {
  const { disabled = false, reason = '', primary = false, arg = '', className = '' } = options;
  return `<button data-action="${esc(action)}" data-id="${esc(id)}" data-arg="${esc(arg)}" class="${primary ? 'primary ' : ''}${esc(className)}" ${disabled ? 'disabled' : ''} ${reason ? `title="${esc(reason)}"` : ''}>${esc(label)}</button>`;
}

function familyInfo(action, id, arg) {
  if (E.familyActionInfo) return E.familyActionInfo(E.knowledgeView(s), action, id, arg);
  return { allowed: !isEnded() && !busy, cost: {}, reason: '', label: titleCase(action) };
}

function familyButton(label, action, id = '', arg = '', options = {}) {
  const info = familyInfo(action, id, arg);
  const rawArg = typeof arg === 'object' ? JSON.stringify(arg) : arg;
  return button(label, action, id, { ...options, arg: rawArg, disabled: busy || !info.allowed, reason: info.reason });
}

function costText(cost = {}) {
  if(typeof cost === 'string')return cost;
  return [cost.gold ? `${cost.gold} gold` : '', cost.court ? `${cost.court} court decision${cost.court !== 1 ? 's' : ''}` : '', cost.ap ? `${cost.ap} AP` : ''].filter(Boolean).join(' · ') || 'No cost';
}

function detailAction(label, action, id, arg = '', description = '') {
  const info = familyInfo(action, id, arg);
  return `<div class="action-card"><div><strong>${esc(label)}</strong><p>${esc(description || info.reason)}</p><small>${esc(costText(info.cost))}</small></div>${familyButton(label, action, id, arg)}</div>`;
}

function currentArmy() { return E.activeArmy(s); }
function appointmentData() { return E.appointmentsView(s); }
function appointmentForArmy(id) { return appointmentData().items.find(a=>a.armyId===id&&a.status!=='ended') || null; }
function appointmentForPerson(id) { return appointmentData().items.find(a=>a.personId===id&&a.status!=='ended') || null; }
function governorCandidate(p) { return E.systemOn(s,'appointments')&&Boolean(p&&p.id!==s.ruler&&p.age>=18&&living(p)&&!['Rebel','Exiled'].includes(p.role)&&!p.exiled&&!p.guestOf&&!(p.awayUntil>=s.year)&&!s.expedition?.party?.includes(p.id)&&!s.armies.some(a=>a.leaderId===p.id)&&!appointmentForPerson(p.id)&&!(p.initiative&&E.remotePerson(s,p.id))); }
function knowledgeNote(group,id) { return E.knowledgeLabel(s,group,id) || ''; }
// What the ruler sees today needs no date; anything older or carried does.
function knowledgeMarkup(group,id) { const seen=s.knowledge?.observed?.[`${group}:${id}`];if(seen?.source==='Eyewitness'&&seen.year===s.year)return '';const label=knowledgeNote(group,id);return label?`<p class="fine knowledge-date">${esc(label)}</p>`:''; }
function currentPerson() { return E.person(s, currentArmy()?.leaderId); }
function nearHome(army = currentArmy()) { return army && s.cities.some(c => c.owner === 'you' && E.distance(c, army) <= 1); }
function previewSelected() {
  if(!selectedTile||!currentArmy()||appointmentForArmy(currentArmy().id))return null;
  return E.preview(s,selectedTile.x,selectedTile.y)||approachPreview(selectedTile);
}
// A place out of reach still has an answer: march as close as this year allows.
function approachPreview({x,y}) {
  const army=currentArmy(),known=!s.settings.fog||s.explored.includes(`${x},${y}`);
  if(!known||E.distance(army,{x,y})<=1)return null;
  const same=item=>item.x===x&&item.y===y;
  const enemy=s.enemies.find(e=>e.hp>0&&same(e)),city=s.cities.find(same),poi=s.pois.find(p=>same(p)&&!p.done),mission=missionAt(s,{x,y});
  const target=enemy||city||poi||(mission&&{x,y,name:mission.title});if(!target||(city?.owner==='you'&&!enemy))return null;
  const here=E.distance(army,target);
  const options=E.reachable(s).filter(t=>E.distance(t,target)<here).map(t=>({t,preview:E.preview(s,t.x,t.y)})).filter(o=>o.preview?.path);
  const best=options.sort((a,b)=>E.distance(a.t,target)-E.distance(b.t,target)||a.preview.cost-b.preview.cost)[0];
  if(!best)return null;
  const beside=E.distance(best.t,target)<=1,left=army.ap-best.preview.cost;
  const hostile=enemy||(city&&city.owner!=='you');
  const next=!beside?`${target.name} is more than a year’s march away. This brings you closer.`:hostile&&left<2?'You arrive this year and can attack after the new year.':hostile?'You arrive ready to attack.':'You arrive beside it.';
  return {...best.preview,kind:'march',title:`March to ${target.name}`,detail:next,arrive:beside?{x,y}:null};
}

function render() {
  syncCards();withKnowledge(renderKnown);save();
}
let issuerContext=null;
function withKnowledge(fn,...args){
  const actual=s,previousContext=issuerContext;
  if(!issuerContext)issuerContext={source:actual,memory:null};
  try{s=E.knowledgeView(actual);return fn(...args);}finally{s=actual;issuerContext=previousContext;}
}
// Only campaign readers need issuer evidence. Nested readers share one safe
// plain snapshot; the actual source reference never leaves this private context.
function campaignMemory(){
  if(!issuerContext)return E.issuerKnowledgeView(s,s.ruler);
  if(!issuerContext.memory)issuerContext.memory=E.issuerKnowledgeView(issuerContext.source,issuerContext.source.ruler);
  return issuerContext.memory;
}
function renderKnown() {
  renderCardNotices();
  const ruler = E.ruler(s);
  const army = currentArmy();
  const commander = E.person(s, army?.leaderId);
  const appointed=army&&appointmentForArmy(army.id);
  const armyUnavailable=Boolean(army&&(appointed||s.expedition?.armyId===army.id||s.expedition?.party?.includes(army.leaderId)||commander?.awayUntil>=s.year));
  const preview = previewSelected();
  $('year').textContent = s.year;
  $('generation').textContent = s.generation;
  $('gold').textContent = Math.floor(s.gold);
  $('phase').textContent = isEnded() ? 'A chapter closes' : busy ? 'Armies are moving…' : army?.ap ? 'Your move' : 'Out of actions this year';
  const progress = E.objectiveProgress(s);
  const succession = E.successionReadiness(s);
  const illness=E.illnessOutlook(s,ruler);
  const political=E.politicalThreatOutlook(s,ruler);
  const goal=currentGoal(s),step=goal.step;
  $('objective').innerHTML = `<div class="goal-row"><button class="goal-title" data-action="toggleGoal" aria-expanded="${goalOpen}"><small>${step?`First steps · ${step.number} of ${step.total}`:s.settings.ambition==='legacy'?'Dynasty ambition':'Campaign ambition'}</small><strong>${esc(goal.title)}</strong></button>${step?(step.target?button('Show me','showGoal','',{disabled:busy,primary:true}):''):`<span class="badge">${esc(progress.current)} / ${esc(progress.target)}</span>`}</div>${goalOpen?`<div class="goal-detail"><p>${esc(goal.detail)}</p>${step?`<p><strong>Then: ${esc(progress.title)}.</strong> ${esc(progress.detail)}</p>`:''}</div>`:''}${E.ruthless(s) && !isEnded() && (!succession.ready || succession.woundRisk) ? `<small id="succession-alert" class="warning">${!succession.ready ? 'No ready successor: ruler death ends this campaign.' : ''}${succession.woundRisk ? ` Wound death risk at year end: ${succession.woundRisk}%.` : ''}</small>` : ''}${illness.active&&!isEnded()?`<small id="illness-alert" class="warning">${esc(ruler.name)}: ${illness.overdue?'dated illness condition and outcome are unconfirmed. Read an updated account.':`recorded illness ${esc(titleCase(illness.stage))} · ${illness.risk}% illness death risk. Inspect care choices before ending the year.`}</small>`:''}${political.active&&!isEnded()?`<small id="political-threat-alert" class="warning">${esc(ruler.name)}: ${political.overdue?'dated political outcome is unconfirmed. Read an updated account.':`recorded political threat · opportunity Year ${political.outcomeYear}. Inspect protection and conciliation choices.`}</small>`:''}`;
  const battleStamp = s.lastBattle ? `${s.year}:${JSON.stringify(s.lastBattle)}` : '';
  if(battleStamp && battleStamp !== lastBattleStamp){lastBattleStamp=battleStamp;battleUntil=Date.now()+700;setTimeout(()=>{if(Date.now()>=battleUntil)render();},750);}
  view?.update(s,{preview,selectedTile,reachable:army?E.reachable(s):[],busy,battle:Date.now()<battleUntil?s.lastBattle:null,goal:!busy&&step?.target&&!(selectedTile?.x===step.target.x&&selectedTile.y===step.target.y)?step.target:null});
  renderRoute(preview);
  const sheet=busy||selectedTile?'tile':armySheet&&army?'army':'idle';
  $('campaign-dock').dataset.sheet=sheet;
  $('campaign-dock').hidden=!hasCampaign();
  view?.setClear(clearMap());
  $('open-army').disabled=busy||!hasCampaign()||!army;
  $('open-army').textContent=sheet==='army'?'Close':'Orders';
  $('open-army').setAttribute('aria-expanded',String(sheet==='army'));
  $('army-switcher').hidden=s.armies.length<2;
  $('army-switcher').innerHTML = s.armies.map(a => button(`${named(a.leaderId)} · ${a.hp} strength · ${a.ap} AP${appointmentForArmy(a.id)?' · appointed':''}`, 'selectArmy', a.id, { disabled: busy, reason:knowledgeNote('armies',a.id), className: a.id === s.selectedArmy ? 'active' : '' })).join('');
  $('commander').innerHTML = portrait(commander) + `<span><strong>${esc(commander?.name || 'No commander')}’s banner</strong><small>${commander ? `${army.ap} of ${s.settings.actions} actions left` : 'Raise an army at a friendly town'}</small></span>`;
  $('commander').disabled = busy || !hasCampaign() || !commander;
  $('focus-army').disabled = busy || !hasCampaign() || !army;
  $('strength').textContent = army ? `♥ ${Math.round(army.hp)}` : '—';
  $('strength-bar').style.width = `${army?.hp || 0}%`;
  $('ap').innerHTML = Array.from({ length: s.settings.actions || 8 }, (_, i) => `<i class="${i < (army?.ap || 0) ? 'filled' : ''}"></i>`).join('');
  $('ap').setAttribute('aria-label', `${army?.ap || 0} of ${s.settings.actions} action points`);
  $('restart').disabled = busy;
  $('end-year').disabled = busy || isEnded() || !hasCampaign();
  $('end-year').title = s.expedition ? 'Return from the expedition before ending the year.' : s.event ? 'Resolve the current household event before the next year.' : `Rivals finish their actions. Everyone ages one year.${illness.active?' '+illness.description:''}${political.active?` Political threat: ${political.overdue?'outcome unconfirmed; read an updated account.':`opportunity Year ${political.outcomeYear}; inspect the dated warning and response choices.`}`:''}`;
  $('end-year').textContent = s.expedition ? s.expedition.dungeon ? 'Dungeon' : 'Expedition' : s.event ? 'Decide event' : 'End year';
  const rulerArmy=s.armies.find(a=>a.leaderId===s.ruler);
  $('army-tools').innerHTML = (army ? [
    ...hereActions(army, Boolean(appointed)),
    button('Formation & tactics', 'armyDialog', army.id, { disabled: busy || isEnded() }),
    button('Scout · 2 AP', 'scout', army.id, { disabled: busy || isEnded() || armyUnavailable || army.ap < 2 || army.hp <= 0 || !s.map.some(t=>E.distance(t,army)<=4&&!s.explored.includes(`${t.x},${t.y}`)), reason: appointed?'This banner is under independent command.':armyUnavailable?'This commander is away or taking part in an expedition.':'Reveal a wider area around this army.' }),
    button('Rest · 2 AP', 'restArmy', army.id, { disabled: busy || isEnded() || armyUnavailable || army.ap < 2 || !nearHome(army) || army.restedYear === s.year || (E.activeIllness(commander)&&E.remotePerson(s,commander.id)) || (army.hp>=100&&!commander?.stress&&!commander?.injury&&!E.activeIllness(commander)), reason: E.activeIllness(commander)&&E.remotePerson(s,commander.id)?'Illness recovery requires physical presence; recall this commander.':appointed?'This banner is under independent command.':armyUnavailable?'This commander is away or taking part in an expedition.':shortfall(army)||(army.restedYear===s.year?'This banner has already rested this year.':army.hp>=100?'This banner is already at full strength.':'Restore strength and recover from stress and wounds, once a year.') }),
    button(`Reinforce · ${E.reinforceCost(s)} ◈`, 'reinforce', army.id, { disabled: busy || isEnded() || armyUnavailable || army.ap < 2 || s.gold < E.reinforceCost(s) || army.hp >= 100 || !nearHome(army), reason: appointed?'This banner is under independent command.':armyUnavailable?'This commander is away or taking part in an expedition.':shortfall(army)||(army.hp>=100?'This banner is already at full strength.':s.gold<E.reinforceCost(s)?`You need ${E.reinforceCost(s)} gold.`:'Restore 35 strength.') })
  ].join('') : '') + (!E.systemOn(s,'appointments')?'':button('Wait · ruler 1 AP', 'waitSchedule', '', {disabled:busy||isEnded()||!hasCampaign()||!rulerArmy||rulerArmy.ap<1||Boolean(s.expedition)||Boolean(s.event),reason:'Advance one shared action step for appointed banners and rivals; the ruler spends 1 AP.'})) + (appointed?`<p class="fine">This banner acts under its appointment. ${button('View responsibility','appointmentDialog',army.leaderId,{disabled:busy})}</p>`:'') + (army?knowledgeMarkup('armies',army.id):'');
  // A chosen tile has its own words; only a direct answer belongs beside it.
  $('status').textContent = lastFeedback || (sheet==='tile'&&!busy?'':s.last) || '';
  renderEventBanner();
  renderRealmStrip();
  renderStoryPanel();
  renderNearby();
  renderHousehold();
  renderRealm();
  renderChronicle();
  renderDiplomacy();
  renderJournalQuests();
  renderLinkedNotices();
  for (const name of ['household', 'realm', 'diplomacy', 'chronicle', 'journal']) {
    $(`panel-${name}`).hidden = name !== activeTab;
    const tab = document.querySelector(`[data-tab="${name}"]`);
    tab.classList.toggle('active', name === activeTab);
    tab.setAttribute('aria-selected', String(name === activeTab));
  }
  shell?.update({state:s,busy,hasCampaign:hasCampaign(),saveBlocked,notificationCount:Number(isEnded()||(s.campaign.won&&!s.campaign.continued))+Number(Boolean(s.event))+Number(Boolean(s.expedition))+Number(Boolean(E.storyView(s)?.ready))+Number(unlockNotices.length>0)+noticesView(s).filter(n=>!n.read&&n.year===s.year&&n.priority>=3).length});
}

const shortfall=army=>army.ap<2?'This needs 2 action points. They return next year.':!nearHome(army)?'Move to one of your towns, or beside it, first.':'';
// A banner covers the place it stands on, so its own sheet offers what is here.
function hereActions(army,appointed) {
  const known=p=>!s.settings.fog||s.explored.includes(`${p.x},${p.y}`),here=s.cities.find(c=>c.owner==='you'&&E.distance(c,army)===0);
  const places=appointed?[]:s.pois.filter(p=>!p.done&&known(p)&&E.distance(p,army)<=1);
  return [
    ...(here?[button(`Enter ${here.name}`,'openTown',here.id,{disabled:busy||isEnded(),primary:true,className:'here-action'})]:[]),
    ...places.map(p=>p.dungeon?button(`See the dungeon: ${p.name}`,'planExpedition',p.id,{disabled:busy||isEnded()||Boolean(s.expedition),primary:!here,className:'here-action'}):button(p.type==='ruin'?`Plan expedition into ${p.name} · 2 AP`:`Visit ${p.name} · 2 AP`,p.type==='ruin'?'planExpedition':'visit',p.id,{disabled:busy||isEnded()||army.ap<2||Boolean(s.expedition),reason:'This needs 2 action points. They return next year.',primary:!here,className:'here-action'}))
  ];
}
const giftLine=city=>{const gift=E.townGift(s,city?.id);return gift?`<p class="town-gift" data-town-gift="${esc(gift.id)}"><strong>${esc(gift.name)}.</strong> ${esc(gift.detail)}${city.owner==='you'?'':' Yours while you hold this town.'}</p>`:'';};
// An attack comes down to what you get and what it may cost. The working folds away.
function attackMarkup(preview,city) {
  const army=currentArmy(),enemy=s.enemies.find(e=>e.hp>0&&e.x===selectedTile.x&&e.y===selectedTile.y),theirs=enemy?.troops||(city?GARRISON:null);
  const won=preview.holds<=0,result=!won?`They hold with ${Math.round(preview.holds)} strength left`:preview.takes?'You take the town':preview.garrison?'You beat them, but the garrison remains':'You beat them';
  const loss=!preview.received?preview.leaves?'No losses':'You lose no strength':preview.received>=army.hp?'Your whole banner may fall':`You lose ${Math.round(preview.received)} of your ${Math.round(army.hp)} strength`;
  return `<dl class="forecast"><div data-good="${won}"><dt>Result</dt><dd>${result}</dd></div><div data-good="${!(preview.deathRisk>0)}"><dt>Risk</dt><dd>${loss}${preview.leaves?`, and ${preview.leaves} stay to hold the town`:''}${preview.deathRisk>0?`. ${esc(named(army.leaderId))}’s death risk is ${preview.deathRisk}%`:''}</dd></div></dl>${matchupLine(army.troops,theirs)}${fold('forecast','The numbers','',`<p>${esc(preview.detail)}</p>${matchupMarkup(army.troops,theirs)}`)}`;
}
function renderRoute(preview) {
  const appointed=appointmentForArmy(currentArmy()?.id);
  const tile = selectedTile && s.map.find(t => t.x === selectedTile.x && t.y === selectedTile.y);
  const city = selectedTile && s.cities.find(c => c.x === selectedTile.x && c.y === selectedTile.y);
  const poi = selectedTile && s.pois.find(p => p.x === selectedTile.x && p.y === selectedTile.y);
  const known=!selectedTile||!s.settings.fog||s.explored.includes(`${selectedTile.x},${selectedTile.y}`);
  if(preview&&!known){
    $('route-info').innerHTML=`<strong>Unexplored country</strong><p>Advance carefully to discover this part of the realm.</p><small>${preview.cost} AP</small>`;
  } else if (preview) {
    $('route-info').innerHTML = `<strong>${esc(preview.title)}</strong>${preview.kind==='attack'?attackMarkup(preview,city):`<p>${esc(preview.detail)}</p>`}<small>${preview.cost} / ${currentArmy()?.ap||0} AP available${preview.path?.length > 1 ? ` · ${preview.path.length} steps · rivals respond each step` : ''}</small>`;
  } else if (known && city?.owner === 'you') {
    $('route-info').innerHTML = `<strong>${esc(city.name)}</strong><p>Your town. Enter it to place buildings and watch it grow.</p>`;
  } else if (known && poi && !poi.done && currentArmy() && E.distance(poi,currentArmy())===0) {
    $('route-info').innerHTML = `<strong>${esc(poi.name)}</strong><p>Your banner is here. ${esc(PLACE_TEXT[poi.type]||'')}</p>`;
  } else if (selectedTile) {
    const revealed = s.explored.includes(`${selectedTile.x},${selectedTile.y}`) || !s.settings.fog;
    $('route-info').innerHTML = `<strong>${revealed ? esc(city?.name || poi?.name || titleCase(tile?.terrain || 'Tile')) : 'Unexplored country'}</strong><p>${isEnded() ? 'Continue the campaign or start a new household.' : revealed && (currentArmy()?.ap||0) < 2 ? 'No available route. This banner needs more action points; they return next year.' : revealed ? 'No available route with this army. Try a closer tile, a different army or a new year.' : 'Move to the edge of known territory or scout to discover this land.'}</p>`;
  } else {
    $('route-info').innerHTML = `<strong>${busy?'Your banner is on the move':'Your next move'}</strong><p>${busy?'Rivals respond after each step.':'Choose a tile to see its route, cost and combat forecast.'}</p>`;
  }
  if(known&&city)$('route-info').insertAdjacentHTML('beforeend',giftLine(city));
  if(appointed)$('route-info').innerHTML='<strong>An independent command</strong><p>Revise their direction, request an account or recall this banner from Household. Its commander chooses immediate actions.</p>';
  $('confirm-route').disabled = busy || isEnded() || !hasCampaign() || !preview || Boolean(s.expedition) || Boolean(appointed);
  $('confirm-route').textContent = preview ? `${!known?'Explore':preview.kind === 'attack' ? 'Attack' : preview.kind === 'march' ? 'March' : 'Travel'} · ${preview.cost} AP` : 'Out of reach';
  $('confirm-route').hidden = busy || (!preview && known && (city?.owner === 'you' || Boolean(poi && !poi.done && currentArmy() && E.distance(poi,currentArmy())===0)));
  $('cancel-route').hidden = !busy;
  const actions=[];
  if(known&&city)actions.push(city.owner==='you'?button(`Enter ${city.name}${E.townView(E.knowledgeView(s),city.id)?.pick?' · pick a reward':''}`,'openTown',city.id,{disabled:busy||isEnded(),primary:!preview}):button(`Inspect ${city.name}`,'cityDialog',city.id,{disabled:busy}));
  if(known&&poi&&!poi.done){
    const near=currentArmy()&&E.distance(poi,currentArmy())<=1;
    actions.push(button(poi.type==='ruin'?'Plan expedition':'Visit '+poi.name,poi.type==='ruin'?'planExpedition':'visit',poi.id,{disabled:busy||Boolean(appointed)||!near||currentArmy()?.ap<2||Boolean(s.expedition),primary:!preview&&city?.owner!=='you',reason:appointed?'Appointed commanders choose their own immediate actions.':near?'This needs 2 action points. They return next year.':'Move an army beside this landmark.'}));
  }
  const quest=!appointed&&adventureSheet(s,selectedTile,currentArmy(),Boolean(preview));
  if(quest){
    // A quest tile keeps the route's price and says what the place itself offers.
    $('route-info').innerHTML=quest.html+(preview&&!quest.allowed?`<small>${preview.cost} / ${currentArmy()?.ap||0} AP to ${preview.kind==='march'?'come closer':'march there'}</small>`:'');
    actions.length=0;if(quest.action&&(quest.allowed||!preview))actions.push(button(quest.label,quest.action,quest.id,{disabled:busy||isEnded()||!quest.allowed,reason:quest.reason,primary:true}));
    if(quest.allowed&&quest.extra)actions.push(button(quest.extra.label,quest.action,quest.id,{arg:quest.extra.arg,disabled:busy||isEnded()||!quest.extra.allowed,reason:quest.extra.reason}));
    $('confirm-route').hidden=busy||!preview||quest.allowed===true;
  }
  $('context-actions').innerHTML=actions.join('');
}

function renderEventBanner() {
  const event = s.event;
  const expedition = s.expedition;
  const visible = Boolean(event || expedition || (s.campaign.won && !s.campaign.continued) || isEnded());
  $('event-banner').hidden = !visible;
  if (expedition?.dungeon) $('event-banner').innerHTML = `<div><strong>Your banner is underground</strong><p>Go on or climb out before the year ends.</p></div>${button('Return to the dungeon', 'expeditionDialog')}`;
  else if (expedition) $('event-banner').innerHTML = `<div><strong>An expedition is underway</strong><p>Depth ${expedition.depth}. Return safely or press farther into the ruins.</p></div>${button('Open expedition', 'expeditionDialog')}`;
  else if (isEnded() || (s.campaign.won && !s.campaign.continued)) $('event-banner').innerHTML = `<div><strong>${s.campaign.won && !s.campaign.defeated ? 'Your ambition is fulfilled' : 'Your dynasty’s chapter ends'}</strong><p>${esc(s.campaign.reason)}</p></div>${button('View your legacy', 'campaignDialog')}`;
  else if (event) $('event-banner').innerHTML = `<div><small class="eyebrow">A HOUSEHOLD DECISION</small><strong>${esc(event.title)}</strong><p>${esc(event.text)}</p></div>${button('Make a choice', 'eventDialog')}`;
}

function renderNearby() {
  const army = currentArmy();
  const armyUnavailable=Boolean(army&&(appointmentForArmy(army.id)||s.expedition?.armyId===army.id||s.expedition?.party?.includes(army.leaderId)||E.person(s,army.leaderId)?.awayUntil>=s.year));
  if (!army) { $('nearby').innerHTML = ''; return; }
  const nearby = s.pois.filter(p => !p.dungeon && E.distance(p, army) <= 1 && !p.done && (!s.settings.fog||s.explored.includes(`${p.x},${p.y}`)));
  $('nearby').innerHTML = nearby.map(p => `<article class="quest-card"><div class="eyebrow">${esc(titleCase(p.type))} · NEARBY</div><h3>${esc(p.name)}</h3><p>${esc(PLACE_TEXT[p.type]||'')}</p>${button(p.type === 'ruin' ? 'Plan expedition · 2 AP' : 'Visit · 2 AP', p.type === 'ruin' ? 'planExpedition' : 'visit', p.id, { disabled: busy || isEnded() || armyUnavailable || army.ap < 2 || Boolean(s.expedition) })}</article>`).join('');
}

function personalGoalMarkup(p) {
  const data=E.personalGoalsView(s,p.id);
  if(!data)return '';
  const goal=data.goal;
  if(goal){
    const progress=Math.min(100,Math.max(0,goal.progress/Math.max(1,goal.target)*100));
    return `<section class="personal-goal-panel" aria-label="Personal goal" data-personal-goal="${esc(p.id)}"><div class="section-label">A PURPOSE OF THEIR OWN <span>${goal.status==='claimed'?'FULFILLED':goal.status==='ready'?'READY TO CLAIM':'LIFELONG GOAL'}</span></div><h3>${esc(goal.title)}</h3><p>${esc(goal.description)}</p><div class="card-heading"><small>${goal.progress} / ${goal.target}</small><small>Chosen in year ${goal.chosenYear}</small></div><div class="bar"><span style="width:${progress}%"></span></div><p class="fine">${esc(goal.reward)}</p>${goal.status==='claimed'?`<p class="goal-memory">Remembered in their deeds · claimed in year ${goal.claimedYear}</p>`:button('Claim achievement','claimPersonalGoal',p.id,{disabled:busy||!data.claim.allowed,reason:data.claim.reason,primary:goal.status==='ready'})}${goal.status!=='claimed'&&!data.claim.allowed?`<small class="goal-requirement">${esc(data.claim.reason)}</small>`:''}</section>`;
  }
  if(!living(p)||p.exiled||p.role==='Rebel')return '';
  return `<section class="personal-goal-panel" aria-label="Choose a personal goal" data-personal-goal="${esc(p.id)}"><div class="section-label">A PURPOSE OF THEIR OWN</div><h3>What does ${esc(p.name)} want to achieve?</h3><p>Choose one lifelong goal · 1 court decision. Progress begins when chosen. The reward can be claimed once.</p><div class="personal-goal-options">${data.options.map(option=>`<article class="goal-option"><strong>${esc(option.title)}</strong><p>${esc(option.description)}</p><small>${esc(option.reward)}</small>${button('Choose this goal','choosePersonalGoal',p.id,{arg:option.kind,disabled:busy||!option.allowed,reason:option.reason})}${!option.allowed?`<small class="goal-requirement">${esc(option.reason)}</small>`:''}</article>`).join('')}</div></section>`;
}
// These readers run inside the existing received-knowledge boundary. Missing
// accounts and dated actor positions never authorize a read of actual activity.
function initiativeActionButton(label,id,action,info) {
  const known=info||{allowed:false,reason:'No current activity authority is recorded.'};
  return button(label,'manageInitiative',id,{arg:action,disabled:busy||isEnded()||!known.allowed,reason:known.reason}).replace('<button ',`<button data-initiative-action="${esc(action)}" `);
}
function initiativeMarkup(p) {
  if(!E.systemOn(s,'initiatives'))return '';
  const data=E.initiativeView(s,p.id),record=data?.record;
  if(!record&&!data?.eligible)return '';
  const at=record?.actor,target=record?.targetId?E.person(s,record.targetId):null;
  const targetLabel=record?.targetId?(target?.name||'an unconfirmed person'):null;
  const lifelong=s.personalGoals?.goals.find(g=>g.personId===p.id);
  const motive=lifelong?`Pursues the existing ${lifelong.kind} goal through affordable local opportunities.`:p.trait==='Steadfast'?'Seeks household visits and useful practice using known contacts.':`Chooses useful ${record?.attribute||p.education||'leadership'} practice and may request responsibility after experience.`;
  const heading=record?`${titleCase(record.activity)} · ${titleCase(record.status)}`:'Adult initiative';
  const proposal=record?.proposal,town=proposal?.townId?s.cities.find(c=>c.id===proposal.townId):null;
  const choices=[['Reserve 10 gold','fund10'],['Reserve 20 gold','fund20'],['paused','ended'].includes(record?.status)?['Resume activity','resume']:['Pause activity','pause']];
  if(proposal?.status==='pending')choices.push(['Decline proposal','decline']);
  const controls=living(p)&&(record?.status!=='ended'||data?.eligible)?`<div class="card-actions">${choices.map(([label,action])=>initiativeActionButton(label,p.id,action,data.actions?.[action])).join('')}</div><p class="fine">One funding grant reserves 10 or 20 gold and costs 1 court decision. Pause or resume costs 1 decision. Pausing at court returns unused funds; resuming retains the same remaining AP.</p>${[...new Set(choices.map(([,action])=>data.actions?.[action]).filter(info=>info&&!info.allowed&&info.reason).map(info=>info.reason))].map(reason=>`<p class="fine">${esc(reason)}</p>`).join('')}`:'';
  const canReview=proposal?.status==='pending'&&record?.status==='paused'&&governorCandidate(p);
  const proposalMarkup=proposal?`<div class="appointment-card" data-initiative-proposal="${esc(p.id)}"><strong>Asked to govern ${esc(town?.name||'an unconfirmed town')}</strong><p class="fine">Proposal Year ${proposal.year} · ${esc(titleCase(proposal.status))}. A request grants no office or spending authority.</p>${proposal.status==='pending'?`<p class="fine">Pause this activity before reviewing a governor direction. Declining costs 1 court decision and records a grievance once.</p>${button('Review governor direction','governorDialog',p.id,{disabled:busy||isEnded()||!canReview,reason:record.status!=='paused'?'Pause this activity at court before reviewing a governor responsibility.':!governorCandidate(p)?'This person cannot currently take a governor responsibility.':'Review the existing objective, budget and risk form; no appointment is granted by opening it.'}).replace('<button ','<button data-initiative-action="govern" ')}`:''}</div>`:'';
  const history=record?.history?.slice(-5).reverse()||[];
  return `<section class="appointment-card" aria-label="Adult initiative" data-initiative-person="${esc(p.id)}"><div class="section-label">A LIFE BETWEEN RESPONSIBILITIES</div><h3>${esc(heading)}</h3><p class="fine">${esc(motive)}</p>${record?`<p class="fine">Account Year ${at.year} · position ${at.x+1}, ${at.y+1} · ${at.ap} personal AP remaining · home ${record.home.x+1}, ${record.home.y+1}${targetLabel?` · recorded target ${esc(targetLabel)}`:''}</p><p class="fine">Recorded authority ${record.budget} gold · spent ${record.spent} · remaining ${record.funds}. ${esc(titleCase(record.attribute))} practice ${record.practice} / 4 · skill gains ${record.experience} / 4.</p>`:'<p class="fine">No dated activity account has arrived yet. The default allowance is 0 gold.</p>'}${data.reason?`<p class="fine">${esc(data.reason)}</p>`:''}<details><summary>Activity costs and progression</summary><p class="fine">Each study session uses 2 personal AP: free practice gives 1 practice, or a 5-gold lesson gives 2. Four practice earns 1 skill, up to 4 gains. Visits require actual travel and can improve a bond by 5 once per year; the adult returns home afterward. Routine dated developments arrive in Messages.</p></details>${proposalMarkup}${controls}${history.length?`<details><summary>Recent activity · ${history.length} accounts</summary>${history.map(row=>`<div class="event"><small>YEAR ${row.year} · ${esc(titleCase(row.action))} · ${row.ap} AP · ${row.cost} gold recorded</small><p>${esc(row.reason)}</p><p class="fine">${esc(row.result)}</p></div>`).join('')}</details>`:''}</section>`;
}
function householdInitiativesMarkup() {
  if(!E.systemOn(s,'initiatives'))return '';
  const accounts=s.people.map(p=>({p,data:E.initiativeView(s,p.id)})).filter(({p,data})=>living(p)&&data&&(data.record||data.eligible));
  if(!accounts.length)return '';
  const asking=accounts.filter(({data})=>data.record?.proposal?.status==='pending').length;
  return fold('activity','What adults are doing',asking?`${asking} asking for a role`:String(accounts.length),`<section aria-label="Adult activity accounts">${accounts.map(({p,data})=>{const r=data.record;return `<div class="claimant-summary" data-initiative-person="${esc(p.id)}"><div><strong>${esc(p.name)} · ${r?esc(titleCase(r.activity)):'Awaiting an account'}</strong><small>${r?`Account Year ${r.actor.year} · ${esc(titleCase(r.status))} · ${r.actor.ap} personal AP · ${r.funds} reserved gold`:'No dated activity received'}${r?.proposal?.status==='pending'?' · responsibility requested':''}</small></div>${button('Open','personDialog',p.id)}</div>`;}).join('')}</section>`);
}
function claimantMarkup(id) {
  const claim=E.claimantView(s,id);
  if(!claim)return '';
  const info=claim.answerInfo||{allowed:false,cost:{},reason:''};
  return `<section class="claimant-panel" data-claimant="${esc(id)}" aria-label="Claimant demand"><div class="section-label">A CLAIM ON THE BANNER <span>${esc(titleCase(claim.stage))}</span></div><div class="card-heading"><h3>${esc(claim.demand?.title||'A place in the realm')}</h3><span class="chip danger">${claim.supporters} supporters</span></div><p>${esc(claim.demand?.detail||claim.reason)}</p>${claim.dueYear?`<p class="fine">Next review: year ${claim.dueYear}. ${esc(claim.reason)}</p>`:`<p class="fine">${esc(claim.reason)}</p>`}<div class="card-actions">${button(info.label||'Answer their demand','answerDemand',id,{disabled:busy||!info.allowed,reason:info.reason,primary:info.allowed})}<span class="fine">${esc(costText(info.cost))}</span></div>${!info.allowed?`<p class="fine">${esc(info.reason)}</p>`:''}</section>`;
}
function householdPoliticsMarkup() {
  const claims=E.claimantView(s)||[];
  return claims.length?`<section class="household-claims" aria-label="Claimants"><div class="section-label">CLAIMS TO HEAR <span>${claims.length}</span></div>${claims.map(claim=>`<div class="claimant-summary"><div><strong>${esc(claim.name)} · ${esc(titleCase(claim.stage))}</strong><small>${claim.supporters} supporters · ${esc(claim.demand?.title||'A demand at court')}</small></div>${button('Hear their claim','personDialog',claim.personId)}</div>`).join('')}</section>`:'';
}

function appointmentsMarkup() {
  if(!E.systemOn(s,'appointments'))return '';
  const data=appointmentData(),items=data.items.filter(a=>a.status!=='ended');
  const candidates=s.people.filter(p=>p.id!==s.ruler&&living(p)&&!p.exiled&&p.role!=='Rebel'&&p.age>=18&&!(p.awayUntil>=s.year)&&!s.expedition?.party?.includes(p.id)&&s.armies.some(a=>a.leaderId===p.id)&&!appointmentForPerson(p.id));
  const governors=s.people.filter(governorCandidate),reports=E.reportsView(s);
  const cards=items.map(a=>{
    const pending=data.orders.find(o=>o.appointmentId===a.id&&o.status==='pending'),governor=a.kind==='govern',explorer=a.kind==='explore',campaigner=a.kind==='campaign';
    const role=governor?'govern':explorer?'Explore area':campaigner?'Campaign toward':'defend',target=explorer?'':` ${s.cities.find(c=>c.id===a.cityId)?.name||'a town'}`;
    const priority=campaigner?a.priority==='preserve'?'Preserve the company':'Press the objective':explorer?a.priority==='discoveries'?'Investigate discoveries':'Survey the area':a.priority==='people'?'Protect people':governor?'Strengthen town':'Hold town';
    return `<article class="appointment-card" data-responsibility-kind="${esc(a.kind)}"><strong>${esc(named(a.personId))} · ${role}${esc(target)}</strong><p class="fine">${esc(titleCase(a.status))} · ${esc(priority)} · ${esc(a.risk)} risk${pending?`<br>Direction sent in year ${pending.dispatchYear}; estimated delivery year ${pending.arrivalYear}.`:''}</p>${explorer?`<p class="fine">${esc(explorationObjectiveLabel(a.objective))}</p>`:''}${governor||explorer||campaigner?knowledgeMarkup('appointments',a.id):''}${button('View responsibility','appointmentDialog',a.personId,{disabled:busy})}</article>`;
  }).join('');
  return fold('responsibilities','Responsibilities',items.length?`${items.length} active`:'None yet',`<section class="appointment-panel" aria-label="Household responsibilities"><p>Send a relative to govern, defend, explore or campaign. They choose their own route and spending.</p>${cards||'<p class="fine">No responsibilities have been assigned.</p>'}<div class="card-actions">${candidates.map(p=>`${button(`Appoint ${p.name}`,'appointmentDialog',p.id,{disabled:busy||isEnded()})}${button(`Send ${p.name} to explore`,'explorationDialog',p.id,{disabled:busy||isEnded()})}${button(`Send ${p.name} on campaign`,'militaryCampaignDialog',p.id,{disabled:busy||isEnded()})}`).join('')}${governors.map(p=>button(`Appoint ${p.name} as governor`,'governorDialog',p.id,{disabled:busy||isEnded()})).join('')}${button('Raise a relative’s army','recruitDialog','',{disabled:busy||isEnded()})}${button(`Received reports · ${reports.length}`,'reportsDialog','',{disabled:busy})}</div><p class="fine">Remote directions normally take one year; disruption can extend delivery to two. Reports describe what was known when dispatched.</p></section>`);
}

function directionPrice(estimate) {
  const cost=estimate?.cost;
  return typeof cost==='object'&&cost!==null?{gold:cost.gold||0,court:cost.court??1}:{gold:Number(cost)||0,court:1};
}

function responsibilityAccountMarkup(a) {
  if(!a)return '';
  const actor=a.kind==='govern'?a.actor:null;
  const position=!E.personLocation(s,a.personId)?'Location no longer confirmed':actor&&Number.isInteger(actor.x)&&Number.isInteger(actor.y)?`Position ${actor.x+1}, ${actor.y+1}`:'Location not yet reported';
  const movement=actor?`<p class="fine" data-governor-position>${esc(position)} · ${Number.isFinite(actor.ap)?`${actor.ap} personal AP`:'AP unconfirmed'}${Number.isInteger(actor.year)?` · Year ${actor.year}`:''}</p>`:'';
  const history=Array.isArray(a.history)?a.history.slice(-5).reverse():[];
  return `<section class="appointment-card" aria-label="Known activity" data-responsibility-account="${esc(a.id)}"><h3>Known activity</h3>${knowledgeMarkup('appointments',a.id)}${movement}${a.kind==='explore'?explorationProgressMarkup(a):a.kind==='campaign'?campaignObjectiveMarkup(a):''}<p class="fine">Known lifetime authority ${esc(a.budget??'unconfirmed')} gold · known consumed ${esc(a.spent??'unconfirmed')} · remaining known authority ${esc(a.funds??'unconfirmed')}</p>${history.map(h=>`<div class="event"><small>YEAR ${esc(h.year)} · ${esc(titleCase(h.outcome))} · ${esc(h.ap??0)} AP · ${esc(h.cost??0)} gold</small><p>${esc(h.reason)}</p>${h.result?`<p class="fine">${esc(h.result)}</p>`:''}</div>`).join('')||'<p class="fine">No activity account has arrived yet.</p>'}</section>`;
}

function explorationBounds(objective,mapSize=s.mapSize) {
  const max=mapSize-1;
  return {left:Math.max(0,objective.x-2),right:Math.min(max,objective.x+2),top:Math.max(0,objective.y-2),bottom:Math.min(max,objective.y+2)};
}
function explorationObjectiveLabel(objective,mapSize=s.mapSize) {
  if(!objective)return 'Survey area not yet reported';
  const b=explorationBounds(objective,mapSize);
  return `Survey square centred at ${objective.x+1}, ${objective.y+1} · radius 2 · columns ${b.left+1}–${b.right+1}, rows ${b.top+1}–${b.bottom+1}`;
}
function explorationProgressMarkup(a) {
  const b=a.objective&&explorationBounds(a.objective),surveyed=new Set(a.surveyed||[]);
  let covered=0,total=0;
  if(b)for(let y=b.top;y<=b.bottom;y++)for(let x=b.left;x<=b.right;x++){total++;if(surveyed.has(`${x},${y}`))covered++;}
  const ex=a.expedition,forecast=ex&&typeof E.explorationForecast==='function'?E.explorationForecast(s,a):null;
  const danger=Number.isFinite(forecast?.danger)?forecast.danger:null,deathRisk=Number.isFinite(forecast?.deathRisk)?forecast.deathRisk:null;
  return `<div data-exploration-progress><p>${esc(explorationObjectiveLabel(a.objective))}</p>${b?`<p class="fine">Reported survey progress: ${covered} / ${total} cells.${covered===total?' Survey complete; awaits new direction or recall.':' Progress may have changed since this account.'}</p>`:''}${a.expeditionReturn?'<p class="fine">A revised direction awaits the commander’s return from the current ruin.</p>':''}${ex?`<p>Reported ruin expedition · depth ${esc(ex.depth)} · carried loot ${esc(typeof ex.loot==='number'?ex.loot:'unconfirmed')}</p><p class="fine">${danger!==null?`Next chamber trap risk: ${danger}%. `:''}${deathRisk!==null?`Overall next-chamber death risk: ${deathRisk}%.`:'The next chamber’s death forecast is not yet reported.'}${Number.isFinite(forecast?.woundDeathRisk)?` Current reported wounds carry ${forecast.woundDeathRisk}% death risk at the annual transition.`:''}${Number.isFinite(forecast?.untreatedTrapWoundDeathRisk)?` If a trap causes serious wounds and they receive no care, the resulting annual wound risk would be ${forecast.untreatedTrapWoundDeathRisk}%.`:''}${Number.isFinite(forecast?.maxDepth)?` This risk policy returns after depth ${forecast.maxDepth}.`:''}</p>`:''}</div>`;
}

function campaignTowns(){return campaignMemory().towns||[];}
function campaignObjectiveMarkup(a){
  const target=campaignTowns().find(c=>c.id===a.cityId),memory=campaignMemory().observed?.towns?.[a.cityId];
  return `<div data-campaign-objective><p>Named objective: ${esc(target?.name||s.cities.find(c=>c.id===a.cityId)?.name||'Settlement not yet confirmed')}</p><p class="fine">${memory?`Recorded Year ${esc(memory.year)}. `:''}${target?`Recorded owner: ${esc(titleCase(target.owner))}; garrison strength ${esc(Number.isFinite(target.guard)?target.guard:'unconfirmed')}.`:'Ownership and garrison are not yet recorded in your personal memories.'} Conditions may have changed since this account. Securing this objective never authorizes a campaign against another town.</p></div>`;
}

function appointmentDialog(personId) { return responsibilityDialog(personId,appointmentForPerson(personId)?.kind||'defend'); }
function governorDialog(personId,cityId=null) { return responsibilityDialog(personId,'govern',cityId); }
function explorationDialog(personId) { return responsibilityDialog(personId,'explore'); }
function militaryCampaignDialog(personId) { return responsibilityDialog(personId,'campaign'); }

function responsibilityDialog(personId,requestedKind='defend',selectedCity=null) {
  const p=E.person(s,personId);if(!p)return;
  const data=appointmentData(),a=data.items.find(a=>a.personId===personId&&a.status!=='ended');
  const kind=a?.kind||requestedKind,governor=kind==='govern',explorer=kind==='explore',campaigner=kind==='campaign',prefix=governor?'governor':explorer?'exploration':campaigner?'campaign':'defence',submitAction=governor?'submitGovernor':explorer?'submitExploration':campaigner?'submitCampaign':'submitDefence',baseId=explorer?'exploration-base':`${prefix}-town`;
  const personalMemory=campaigner?campaignMemory():null;
  const army=s.armies.find(a=>a.leaderId===personId),rememberedTowns=campaigner?personalMemory.towns||[]:[];
  const campaignTargets=rememberedTowns.filter(c=>!['you','neutral'].includes(c.owner));
  const currentTarget=campaigner&&a&&(rememberedTowns.find(c=>c.id===a.cityId)||s.cities.find(c=>c.id===a.cityId));
  const towns=campaigner?[...campaignTargets,...(currentTarget&&!campaignTargets.some(c=>c.id===currentTarget.id)?[currentTarget]:[])]:s.cities.filter(c=>c.owner==='you'&&(!governor||(!c.governorId||c.governorId===personId)&&!data.items.some(other=>other.kind==='govern'&&other.personId!==personId&&other.cityId===c.id&&['pending','active'].includes(other.status))));
  const pending=a&&data.orders.find(o=>o.appointmentId===a.id&&o.status==='pending');
  const previous=a||data.items.find(item=>item.personId===personId&&(item.kind===kind||!governor&&item.kind!=='govern'&&item.armyId===army?.id)),spent=previous?.spent||0;
  const knownState=s,estimate=E.directionEstimate(s,personId),cost=directionPrice(estimate);
  const knownRuler=s.armies.find(b=>b.leaderId===s.ruler),objective=a?.objective||{x:army?.x??knownRuler?.x??0,y:army?.y??knownRuler?.y??0,radius:2};
  const priorityLabel=value=>campaigner?value==='preserve'?'Preserve the company':'Press the objective':explorer?value==='discoveries'?'Investigate discoveries':'Survey the area':value==='people'?'Protect people':governor?'Strengthen town':'Hold town';
  const priorityOptions=campaigner?[['advance','Press the objective'],['preserve','Preserve the company']]:explorer?[['survey','Survey the area'],['discoveries','Investigate discoveries']]:[['town',governor?'Strengthen the town':'Hold the town'],['people','Protect the people']];
  const knownGold=s.gold,knownCourt=s.court,knownEnded=isEnded();
  const expeditionConflict=!governor&&army&&s.expedition?.armyId===army.id;
  const conflictReason='Return this army’s household expedition before assigning a responsibility.';
  const candidate=governor?Boolean(a||governorCandidate(p)):Boolean(army&&personId!==s.ruler&&!expeditionConflict);
  const locked=busy||knownEnded||Boolean(pending)||!candidate||Boolean(a&&!['active','holding'].includes(a.status));
  const form=`<div class="form-grid" ${governor||explorer||campaigner?'style="grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))"':''}><label>Role<select id="${prefix}-role" disabled><option value="${kind}">${governor?'Town governor · civilian traveller':explorer?'Area explorer · army commander':campaigner?'Military campaign · army commander':'Town defender · army commander'}</option></select></label><label><input id="direction-urgent" type="checkbox" ${busy||knownEnded||Boolean(pending)?'disabled':''}> Urgent direction · 10 gold · this year, at the next shared step</label></div><p id="direction-arrival" class="fine" aria-live="polite"></p><div class="form-grid" ${governor||explorer||campaigner?'style="grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))"':''}><label>${governor?'Town to govern':explorer?'Supply base · friendly town':campaigner?'Named settlement objective':'Town to defend'}<select id="${baseId}" ${locked?'disabled':''}>${towns.map(c=>`<option value="${esc(c.id)}" ${c.id===(a?.cityId||selectedCity)?'selected':''}>${esc(c.name)}${campaigner&&c.id===a?.cityId?' · current objective':''}</option>`).join('')||`<option value="">${campaigner?'No known hostile settlement':governor||explorer?'No eligible friendly town':'No owned town'}</option>`}</select></label>${explorer?`<label>Survey centre · column<input id="exploration-x" type="number" min="1" max="${s.mapSize}" step="1" value="${objective.x+1}" ${locked?'disabled':''}></label><label>Survey centre · row<input id="exploration-y" type="number" min="1" max="${s.mapSize}" step="1" value="${objective.y+1}" ${locked?'disabled':''}></label>`:''}<label>Priority<select id="${prefix}-priority" ${locked?'disabled':''}>${priorityOptions.map(([value,label])=>`<option value="${value}" ${(a?.priority||priorityOptions[0][0])===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Acceptable risk<select id="${prefix}-risk" ${locked?'disabled':''}>${['cautious','balanced','bold'].map(r=>`<option value="${r}" ${(a?.risk||'balanced')===r?'selected':''}>${titleCase(r)}</option>`).join('')}</select></label><label>Lifetime spending authority · gold<input id="${prefix}-budget" type="number" min="${spent}" max="300" step="1" value="${a?.budget??Math.max(30,spent)}" ${locked?'disabled':''}><small>0–300 gold total. Funds are reserved now. Spent funds cannot be withdrawn.</small></label></div>${explorer?'<p id="exploration-objective" class="fine" aria-live="polite"></p>':campaigner?'<p id="campaign-treaty" class="fine" aria-live="polite"></p>':''}<p id="${prefix}-price" class="fine" aria-live="polite"></p>${button(a?'Send revised direction':governor?'Appoint town governor':explorer?'Appoint area explorer':campaigner?'Appoint campaign commander':'Appoint town defender',submitAction,personId,{primary:true,disabled:locked||!towns.length})}`;
  const explanation=campaigner?'The commander campaigns toward this named settlement, choosing routes and actions from their own local knowledge. They may wait, retreat, seek care or refuse excessive danger. This grants no authority to conquer neutral towns or other settlements along the route. If the objective becomes friendly, they hold rather than choose another conquest.':explorer?'The commander surveys a square centred on your chosen coordinates, extending two tiles in every direction and clipped to the map. The friendly base is a supply reference, never a conquest target. They choose routes and investigate from their own local knowledge; you do not steer individual tiles.':governor?'The governor travels as a civilian, without raising an army, and chooses routes, administration, recovery and spending from local knowledge.':'The commander decides how to travel, defend, recover and use reserved funds.';
  const costs=campaigner?`<details class="appointment-card"><summary>Campaign costs and risks</summary><p>Travel uses the existing army’s terrain costs and AP. A target assault costs 2 AP and 5 reserved gold. Reinforcement costs 2 AP and 15 reserved gold near a personally known friendly supply town. Immediate local self-defence costs 2 AP without an additional gold charge. Waiting, refusal and blocked attempts still consume at least 1 AP.</p><p>Priority and acceptable risk guide the commander’s judgement using personally known strength, skills, traits, wounds, stress and relationships. Unknown troop details do not provide an exact combat forecast. Treaties can prevent attacks even before a courier explains the new terms.</p><p>Battle defeat kills the commander under ruthless mortality. A damaging exchange leaving 1–25 strength has a 45% immediate death risk. Serious wounds can kill at year end unless care reduces the danger. Read dated accounts and recall an appointed heir before risking the ruler.</p><p>Costs and judgement thresholds are provisional rules for playtesting. Dispatch grants no new army, AP, troops or funding.</p></details>`:explorer?`<details class="appointment-card"><summary>Exploration costs and risks</summary><p>Each survey costs 2 army AP and 5 reserved gold. Travel uses the army’s existing terrain costs and AP. Investigating a known landmark outside ruins costs 2 AP and 5 guide gold; its usual reward is earned once.</p><p>Ruin entry costs 2 AP and 5 guide gold. Each deeper chamber costs 1 AP; returning costs 1 AP. Risk ceilings are depth 1 for cautious, 2 for balanced and 4 for bold; traits, skills, wounds and danger can make the commander return earlier.</p><p>Traps can cause serious wounds even in early chambers. At depth 3 or greater under ruthless mortality, a triggered trap has a 25% chance of killing a party member. Received expedition accounts show the overall next-chamber forecast when known; wound risks can remain at year end.</p><p>These are the current numerical rules. Exploration provides no free army, AP or funding. The commander avoids known danger or defends locally; this responsibility does not campaign against towns.</p></details>`:governor?`<details class="appointment-card"><summary>What can the governor do?</summary><p>Travel costs 1 personal AP on plains and roads, or 2 in forest. Each governor has a finite yearly allowance; opening menus or sending directions grants no extra actions.</p><p>Town projects cost their usual price and 2 personal AP to begin, and take two annual transitions to complete: ${esc(E.BUILDINGS.map(b=>`${b.name} ${b.cost} gold`).join('; '))}.</p><p>Fortification costs 10 reserved gold and 2 personal AP to strengthen the garrison. Administration uses 2 personal AP once per year and produces real town income. Recovery uses 2 personal AP once per year.</p><p>Priority and risk guide these choices. A governor may shelter, leave danger or report that the task cannot be carried out.</p></details>`:'';
  const removal=governor?'Removal ends the town task, refunds unspent reserves when delivered, and leaves the governor holding their current physical position. Recall sends them towards the ruler’s location when the recall was dispatched. They remain responsible for their own journey until they physically return.':'Removal ends the task, refunds unspent reserves when delivered and leaves the banner holding position under its commander. Recall sends it towards the ruler’s location when dispatched; direct army controls return only after it physically arrives.';
  showDialog(governor?'governor':explorer?'exploration':campaigner?'militaryCampaign':'appointment',`${p.name} · ${governor?'town governance':explorer?'area exploration':campaigner?'military campaign':'town defence'}`,`${knowledgeMarkup('people',personId)}${army?knowledgeMarkup('armies',army.id):''}<p>Give a purpose and limits. ${explanation} An absent appointed heir cannot inherit: recall them before risking the ruler.</p>${a?`<p class="badge">${esc(titleCase(a.status))} · ${esc(priorityLabel(a.priority))} · ${esc(a.risk)} risk</p>`:''}${pending?`<p class="warning">${esc(titleCase(pending.kind))} direction sent in year ${pending.dispatchYear}. Estimated arrival: year ${pending.arrivalYear}. This is a sent instruction; arrival has not yet been confirmed.</p>`:''}<p class="fine">Estimated delivery: year ${estimate.arrivalYear}. Remote directions normally take one year, or two during disruption. Same-year delivery is processed at the next scheduled step.</p>${expeditionConflict?`<p class="warning">${conflictReason}</p>`:''}${form}${costs}${a?`${responsibilityAccountMarkup(a)}<h3>Manage this responsibility</h3><p>${removal}</p><p class="fine">Sending uses one court decision. Urgent directions add 10 gold. Any additional spending authority is reserved immediately.</p><div class="card-actions">${button('Remove responsibility','removeDefence',a.id,{disabled:locked||knownCourt<cost.court||knownGold<cost.gold||a.status==='holding'||a.status==='recalling'})}${button(a.status==='recalling'?'Send updated recall':'Recall to ruler','recallDefence',a.id,{disabled:busy||knownEnded||Boolean(pending)||knownCourt<cost.court||knownGold<cost.gold})}</div><h3>Request an account</h3><p class="fine">An ordinary request costs 5 gold and replies normally take one year remotely. Urgent delivery costs 10 gold and arrives this year through the next scheduled step. Requests do not reveal information immediately.</p><div class="card-actions">${button('Request account · 5 gold','requestAccount',a.id,{disabled:busy||knownEnded||knownGold<5})}${button('Urgent account · 10 gold','requestAccount',a.id,{arg:'urgent',disabled:busy||knownEnded||knownGold<10})}</div>`:''}${button('Read received reports','reportsDialog','',{disabled:busy})}`,'HOUSEHOLD RESPONSIBILITY',personId);
  const update=()=>{
    const field=$(`${prefix}-budget`),submit=document.querySelector(`[data-action="${submitAction}"]`);if(!field||!submit)return;
    const urgent=$('direction-urgent')?.checked===true,estimate=E.directionEstimate(knownState,personId,{urgent}),cost=directionPrice(estimate);
    $('direction-arrival').textContent=`Estimated arrival: Year ${estimate.arrivalYear}. Messenger: ${cost.gold} gold. Sending does not advance time.`;
    for(const action of ['removeDefence','recallDefence']){const b=document.querySelector(`[data-action="${action}"]`);if(b)b.disabled=busy||knownEnded||Boolean(pending)||knownCourt<cost.court||knownGold<cost.gold||(action==='removeDefence'&&(a?.status==='holding'||a?.status==='recalling'));}
    const budget=Number(field.value),reserve=Math.max(0,budget-(previous?.budget||0)),gold=reserve+cost.gold;
    const valid=field.value.trim()!==''&&Number.isInteger(budget)&&budget>=Math.max(0,spent)&&budget<=300;
    const x=explorer?Number($('exploration-x').value)-1:0,y=explorer?Number($('exploration-y').value)-1:0;
    const objectiveValid=!explorer||Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<knownState.mapSize&&y<knownState.mapSize;
    if(explorer)$('exploration-objective').textContent=objectiveValid?`${explorationObjectiveLabel({x,y,radius:2},knownState.mapSize)}. Your commander chooses the route within this area.`:`Choose whole-number columns and rows from 1 to ${knownState.mapSize}.`;
    if(campaigner){
      const target=towns.find(c=>c.id===$(baseId).value),politics=personalMemory.rivals||[],rival=politics.find(r=>r.id===target?.owner),peace=rival&&(rival.truceUntil>=knownState.year||rival.allianceUntil>=knownState.year||rival.allied===true||rival.alliance===true);
      $('campaign-treaty').textContent=!target?'Receive information about a hostile settlement before assigning a campaign.':['you','neutral'].includes(target.owner)?'This current objective is recorded as friendly or neutral. Keeping it does not authorize another conquest; choose a new known hostile objective to redirect the campaign.':peace?'Your recorded treaty prevents an attack while its terms remain in force. The commander may wait for expiry or revised orders.':'Only this named hostile objective is authorized. New or changed treaties can still prevent an attack; ordinary reports may be delayed.';
    }
    const changed=!a||budget!==a.budget||$(baseId).value!==a.cityId||$(`${prefix}-priority`).value!==a.priority||$(`${prefix}-risk`).value!==a.risk||explorer&&(x!==a.objective?.x||y!==a.objective?.y);
    $(`${prefix}-price`).textContent=valid?`Reserve ${reserve} gold + messenger ${cost.gold} gold + ${cost.court} court decision${cost.court===1?'':'s'}. Total now: ${gold} gold. ${!changed?'Choose a change before sending.':''}`:'Enter a whole-gold lifetime budget from the amount already spent up to 300.';
    submit.disabled=locked||!towns.length||!valid||!objectiveValid||!changed||knownGold<gold||knownCourt<cost.court;
    submit.title=expeditionConflict?conflictReason:knownGold<gold?'Insufficient treasury for the reserve and messenger.':knownCourt<cost.court?'No court decision remains.':'';
  };
  for(const id of [`${prefix}-budget`,baseId,`${prefix}-priority`,`${prefix}-risk`,'direction-urgent',...(explorer?['exploration-x','exploration-y']:[])])$(id)?.addEventListener('input',update);update();
}

function inheritedMemoriesMarkup(){
  const m=s.knowledge?.memories;if(!m)return '';
  const at=(group,id)=>{
    const o=m.observed?.[group]?.[id];if(!o)return 'Dated personal memory';
    const sources=new Map(),labels={hp:'strength',x:'east position',y:'north position',present:'presence',id:'identity'};
    for(const [field,evidence] of Object.entries(o.fields||{})){
      const key=`Observed Year ${evidence.year} · ${named(evidence.source)}`;
      const fields=sources.get(key)||[];fields.push(labels[field]||titleCase(field));sources.set(key,fields);
    }
    return sources.size>1?[...sources].map(([source,fields])=>`${fields.join(', ')}: ${source}`).join('; '):sources.keys().next().value||`Observed Year ${o.year} · ${named(o.source)}`;
  };
  const rows=(title,items,describe,group)=>items?.length?`<details class="appointment-card"><summary>${esc(title)} · ${items.length}</summary>${items.map(item=>`<p>${esc(describe(item))}<br><small>${esc(at(group,item.id||`${item.x},${item.y}`))}</small></p>`).join('')}</details>`:'';
  return `<section id="inherited-memories"><h3>Your remembered journeys</h3><p>Dated observations preserved by the court, including memories from earlier rulers. Latest accession: Year ${m.year}. Conditions can change; contacts can remain incomplete.</p>${rows('Towns',m.towns,c=>`${c.name||c.id} · owner ${c.owner??'unknown'} · guard ${c.guard??'unknown'}`,'towns')}${rows('Landmarks',m.places,p=>`${p.name||'Unnamed landmark'} · ${p.type?titleCase(p.type):'type unconfirmed'} · position ${Number.isInteger(p.x)&&Number.isInteger(p.y)?`${p.x+1}, ${p.y+1}`:'unconfirmed'} · ${p.done===true?'visited':p.done===false?'recorded as unvisited':'visit status unconfirmed'}`,'places')}${rows('People',m.people,p=>`${p.name||p.id} · remembered as ${p.role||'unknown'} · age ${p.age??'unknown'} · injury ${p.injury??'unknown'}${p.role==='Deceased'?` · death cause ${p.deathCause||'unconfirmed'} · ${Number.isInteger(p.diedYear)?`death Year ${p.diedYear}`:'death date unconfirmed'}`:''}`,'people')}${rows('Forces encountered',m.enemies,e=>`${e.name||e.id} · position ${e.x+1}, ${e.y+1} · strength ${e.hp??'unknown'} · ${e.present===false?'no longer at that position; current location unknown':'composition and remaining actions unknown'}`,'enemies')}${rows('Political accounts',m.rivals,r=>`${r.name||r.id} · truce until Year ${r.truceUntil??'unknown'} · alliance until Year ${r.allianceUntil??'unknown'}`,'politics')}${rows('Received directions',m.directions,o=>`${titleCase(o.kind)} · ${o.direction?.cityId||'no named town'} · ${o.direction?.risk||'unknown'} risk · lifetime authority ${o.direction?.budget??'unknown'} gold`,'directions')}${rows('Ground observed',m.terrain,t=>`${t.x+1}, ${t.y+1} · ${t.terrain} · ${t.road?'road':'no road recorded'}`,'terrain')}</section>`;
}

function incompleteAccountsMarkup(){
  const partial=s.knowledge?.partial||[],absences=s.knowledge?.absences||[];
  if(!partial.length&&!absences.length)return '';
  const contacts=partial.map(contact=>{
    const f=contact.facts,label=f.name||({enemies:'Unidentified force',armies:'Unidentified banner',people:'Person mentioned',cities:'Town mentioned'}[contact.group]);
    const detail=['armies','enemies'].includes(contact.group)?`Strength ${f.hp??'unknown'} · position ${Number.isInteger(f.x)&&Number.isInteger(f.y)?`${f.x+1}, ${f.y+1}`:'unknown'} · composition and remaining actions unconfirmed`:'Other details remain unconfirmed';
    const sources=[...new Set(Object.values(contact.observed).map(o=>`Observed Year ${o.year} · ${named(o.source)}${o.receivedYear?` · received Year ${o.receivedYear}`:''}`))];
    return `<p><strong>${esc(label)}</strong><br>${esc(detail)}<br><small>${esc(sources.join('; '))}</small></p>`;
  }).join('');
  const empty=absences.map(a=>`<p>${a.group==='armies'?'A household banner':'A previously seen force'} was no longer at ${a.x+1}, ${a.y+1}. This observation did not establish its next location.<br><small>Observed Year ${a.year} · eyewitness</small></p>`).join('');
  return `<section id="incomplete-accounts"><h3>Incomplete accounts</h3><p>These dated observations do not establish every detail. An empty position does not confirm a force was destroyed.</p>${contacts}${empty}</section>`;
}
function reportsDialog() {
  const reports=E.reportsView(s);
  showDialog('reports','Messages received',`<p>Only messages that have reached the ruler appear here. A report’s observation can predate its arrival.</p>${inheritedMemoriesMarkup()}${incompleteAccountsMarkup()}<div class="report-list">${[...reports].reverse().map(r=>`<article class="appointment-card" data-received-report="${esc(r.id)}"><strong>${esc(r.source?.name||E.person(s,r.source)?.name||r.source)}</strong><p>${esc(r.text)}</p><small>Event year ${r.eventYear} · dispatched year ${r.dispatchYear} · arrived year ${r.arrivalYear}</small></article>`).join('')||'<p class="fine">No remote reports have arrived yet.</p>'}</div>`,'THE RULER’S KNOWLEDGE');
}
function successionDialog() {
  const data=E.successionView(s);
  const options=E.children(s).filter(p=>living(p)&&!p.exiled&&p.role!=='Rebel'&&p.age>=16);
  const relatives=data.relatives||[];
  const choices=!data.heirId?`<div class="succession-heir-choices">${options.map(p=>familyButton(`Name ${p.name} as heir`,'chooseHeir',p.id)).join('')||'<p>Raise a child to age 16 before naming an heir.</p>'}</div>`:'';
  showDialog('succession','The succession council',`<p>Make a place for the children who will not carry the banner. Grants take effect now; their support is tied to the named heir. A relative can accept one settlement from this ruler.</p><div class="succession-heir"><strong>${data.heirId?`Proposed heir: ${esc(data.heirName)}`:'No heir has been named.'}</strong><p>${data.heirId?'Reactions below show what may happen if the banner passes now. Changed relationships or broken responsibilities can change that response.':'Choose an heir to open negotiations with their siblings.'}</p>${choices}</div><div class="succession-relatives">${relatives.map(relative=>`<article class="settlement-card" data-settlement-person="${esc(relative.personId)}"><div class="card-heading"><h3>${esc(relative.name)}</h3><span class="chip">${esc(titleCase(relative.reaction))}</span></div><p class="fine">Current resentment ${relative.resentment} / 100 · after succession ${relative.projectedResentment} / 100</p>${relative.agreement?`<p class="settlement-agreed">Agreement recorded: ${esc(relative.agreement.label||titleCase(relative.agreement.kind))}</p>`:''}<div class="settlement-options">${relative.options.map(option=>`<div class="settlement-option"><div><strong>${esc(option.label)}${option.targetId ? ` · ${esc(option.kind==='office'?s.cities.find(c=>c.id===option.targetId)?.name:s.heirlooms.find(h=>h.id===option.targetId)?.name)}` : ''}</strong><small>${esc(costText(option.cost))}${option.reduction?` · resentment reduced by ${option.reduction}`:''}</small>${option.reason?`<p>${esc(option.reason)}</p>`:''}</div>${button('Grant','offerSettlement',relative.personId,{arg:JSON.stringify({kind:option.kind,targetId:option.targetId||null}),disabled:busy||!option.allowed,reason:option.reason})}</div>`).join('')}</div>${button('Inspect relative','personDialog',relative.personId,{className:'quiet'})}</article>`).join('')||'<p class="fine">No siblings are currently eligible to negotiate. The family can still pass the banner normally.</p>'}</div><div class="dialog-actions">${familyButton('Pass on the banner','succeed')}${button('Return to the family','closeDialog')}</div>`,'THE FAMILY SETTLEMENT');
}
function noticesMarkup(records,context='journal') {
  if(!records.length)return context==='year'?'':'<p class="fine">News will gather here as your household and realm change.</p>';
  return `<div class="linked-notices" data-notice-context="${esc(context)}">${records.map(notice=>`<article class="linked-notice ${notice.read?'is-read':'is-unread'}" data-notice-id="${esc(notice.id)}"><div><small>YEAR ${notice.year} · ${esc(titleCase(notice.kind))}${notice.read?' · READ':''}</small><strong>${esc(notice.title)}</strong><p>${esc(notice.detail)}</p></div>${button(notice.target?.type==='person'?'View person':notice.target?.type==='city'?'View town':notice.target?.type==='place'?'Show on map':'Review','openNotice',notice.id,{disabled:busy})}</article>`).join('')}</div>`;
}
function renderLinkedNotices() {
  const notices=noticesView(s);
  $('journal-notices').innerHTML=noticesMarkup(notices);
  const pending=notices.filter(n=>!n.read&&(n.kind!=='capture'||n.year===s.year)).slice(0,3);
  const offer=offerWaiting();
  $('board-alerts').hidden=!hasCampaign()||!pending.length&&!offer;
  const alert=n=>`<button class="board-alert priority-${n.priority}" data-action="focusNotice" data-id="${esc(n.id)}" ${busy?'disabled':''} title="${esc(n.detail)}"><span aria-hidden="true">${n.priority>=3?'!':'◇'}</span><span>${esc(n.title)}</span><span aria-hidden="true">→</span></button>`;
  // Winning a town is good news, so it can wait behind the cards it earned.
  const urgent=pending.filter(n=>n.priority>=3&&!n.title.endsWith('joins your realm')),calm=pending.filter(n=>!urgent.includes(n));
  $('board-alerts').innerHTML=urgent.map(alert).join('')+(offer?`<button class="board-alert is-cards" data-action="cardOffer" ${busy?'disabled':''}><span aria-hidden="true">✦</span><span>${esc(E.ruler(s).name)} can carry legacy cards</span><span aria-hidden="true">→</span></button>`:'')+calm.map(alert).join('');
}
function showPlace(x,y){selectedTile={x,y};closeDialog({restore:false});shell.closeAll();render();view?.focus(x,y,sheetLift());}
function openLinkedNotice(id,focusMap=false) {
  const notice=noticesView(s).find(n=>n.id===id);if(!notice)return;
  markNoticeRead(s,id);render();
  const known=E.knowledgeView(s),target=notice.target;
  if(target?.type==='person'){
    const person=E.person(known,target.id);if(person){
      if(focusMap){const army=known.armies.find(a=>a.leaderId===person.id);if(army)view?.focus(army.x,army.y);}
      personDialog(person.id);return;
    }
  }
  if(target?.type==='city'){
    const city=known.cities.find(c=>c.id===target.id),visible=city&&(!known.settings.fog||known.explored.includes(`${city.x},${city.y}`));
    if(visible){
      if(focusMap){selectedTile={x:city.x,y:city.y};closeDialog({restore:false});shell.closeAll();render();view?.focus(city.x,city.y);}
      else cityDialog(city.id);
      return;
    }
  }
  if(target?.type==='place'){const [x,y]=target.id.split(',').map(Number);showPlace(x,y);return;}
  closeDialog({restore:false});shell.openPanel(target?.type==='panel'&&['household','realm','diplomacy','journal','chronicle'].includes(target.id)?target.id:'journal');
}

// Call only inside the received-knowledge presentation boundary. A missing
// episode is not evidence of current distant health.
function illnessMarkup(p, {compact=false}={}) {
  if (!p?.illness) return '';
  const outlook=E.illnessOutlook(s,p), episode=p.illness;
  if(!living(p))return `<section class="note" data-illness-person="${esc(p.id)}" data-illness-stage="${esc(episode.stage)}"><div><strong>Historical illness · ${esc(titleCase(episode.stage))}</strong><p>Health last recorded in Year ${episode.changedYear}; ${esc(p.name)} died${p.deathCause?` from ${esc(p.deathCause)}`:''}${p.diedYear?` in Year ${p.diedYear}`:''}. This account is historical. Death is permanent.</p></div></section>`;
  if(compact)return `<span class="chip ${outlook.active?'warning':''}" data-illness-person="${esc(p.id)}" data-illness-stage="${esc(episode.stage)}">Illness · ${esc(titleCase(episode.stage))}</span>`;
  const plan=episode.plan==='care'?'Paid care':episode.plan==='rest'?'Rest':'No care plan recorded';
  return `<section class="note ${outlook.active?'warning':''}" data-illness-person="${esc(p.id)}" data-illness-stage="${esc(episode.stage)}"><div><strong>Illness · ${esc(titleCase(episode.stage))}</strong><p>Forecast recorded in Year ${episode.changedYear}: ${esc(outlook.description)}</p><p class="fine">Recorded onset Year ${episode.onsetYear} · last changed Year ${episode.changedYear} · ${esc(plan)}. ${outlook.overdue?'Dated condition/outcome awaits an updated account.':outlook.active?`Expected outcome Year ${outlook.outcomeYear??episode.resolveYear}. At the recorded stage, illness death risk is ${outlook.risk}%.`:''}</p>${outlook.active&&!outlook.overdue?'<p class="fine">A new illness rest plan costs 1 court decision; care costs 12 gold + 1 decision. Commanders also spend 2 army AP to arrange a new plan. Later ordinary wound/stress rest retains that plan and its existing 1-decision cost. An appointed or absent relative must use local recovery or physically return.</p>':''}</div></section>`;
}

// This reader receives only the ruler's projected records, including any
// outdated warnings. It never resolves a distant threat from actual world data.
function politicalThreatMarkup(p, {compact=false,controls=false}={}) {
  const threat=p?.politicalThreat;
  if(!threat)return '';
  const outlook=E.politicalThreatOutlook(s,p),stage=titleCase(threat.stage);
  const attributes=`data-political-threat-person="${esc(p.id)}" data-political-threat-stage="${esc(threat.stage)}"`;
  if(compact)return `<span class="chip ${outlook.active?'warning':''}" ${attributes}>Political threat · ${esc(stage)}</span>`;
  if(!living(p))return `<section class="note" ${attributes}><div><strong>Historical political threat · ${esc(stage)}</strong><p>Threat last recorded in Year ${threat.changedYear}; ${esc(p.name)} died${p.deathCause?` from ${esc(p.deathCause)}`:''}${p.diedYear?` in Year ${p.diedYear}`:''}. This account is historical. Death is permanent.</p></div></section>`;
  const source=E.person(s,threat.sourceId)?.name||'a claimant whose name is unconfirmed';
  const risk=outlook.risk||E.politicalThreatRisk(s,p);
  const opportunity=outlook.outcomeYear??threat.resolveYear;
  const description=outlook.overdue?outlook.description:outlook.active?`A local faction backing ${source} threatened ${p.name} after an unresolved claim: ${threat.cause.reason}. The recorded opportunity is Year ${opportunity}, within two tiles of (${threat.location.x+1}, ${threat.location.y+1}). At that opportunity: ${risk.death}% fatal risk and ${risk.injury}% risk of one nonfatal injury. ${threat.plan==='guard'?'Protection is arranged.':'No protection is arranged.'} Leaving beyond two tiles prevents the local opportunity. The named claimant leaving or dying does not alone remove the faction.`:outlook.description;
  const responses=controls&&outlook.active&&!outlook.overdue?`<h3>Respond to this threat</h3><p class="fine">Guarding costs 12 gold + 1 court decision, and 2 army AP for a commander. Local conciliation costs 20 gold + 1 court decision; it ends this threat, while the claimant’s wider claim remains separate. The threatened person must be present, available and outside an independent appointment or expedition.</p><div class="action-grid">${detailAction('Arrange protection','respondPoliticalThreat',p.id,'guard')}${detailAction('Conciliate the local faction','respondPoliticalThreat',p.id,'conciliate')}</div>`:'';
  return `<section class="note ${outlook.active?'warning':''}" ${attributes}><div><strong>Political threat · ${esc(stage)}</strong><p>Forecast recorded in Year ${threat.changedYear}: ${esc(description)}</p><p class="fine">Warning Year ${threat.onsetYear} · last changed Year ${threat.changedYear} · ${outlook.overdue?'Dated outcome unconfirmed. Read an updated account; this warning does not establish current safety or survival.':outlook.active?`opportunity Year ${opportunity}.`:`original opportunity Year ${opportunity}.`}</p>${responses}</div></section>`;
}

// Quieter parts of a panel stay folded, and keep their place between renders.
function fold(id,title,note,body) {
  return body?`<details class="fold" data-fold="${esc(id)}" ${openFolds.has(id)?'open':''}><summary><span>${esc(title)}</span><small>${esc(note)}</small></summary>${body}</details>`:'';
}
function personCard(p) {
  const heir=s.heir===p.id,mood=p.resentment>=70?'Gathering supporters':p.resentment>=40?'Feels overlooked':'',goal=E.personalGoalsView(s,p.id)?.goal,newsYear=s.knowledge?.observed?.[`people:${p.id}`]?.year;
  const canInherit=(p.parent===s.ruler||(E.ruthless(s)&&p.id!==s.ruler))&&living(p)&&p.role!=='Rebel'&&!heir;
  const chips=living(p)?`${illnessMarkup(p,{compact:true})}${politicalThreatMarkup(p,{compact:true})}${p.role==='Rebel'?'<span class="chip danger">In rebellion</span>':mood?`<span class="chip ${p.resentment>=70?'danger':'warning'}">${mood}</span>`:''}${p.injury?`<span class="chip danger">Injured · ${p.injury}y</span>`:''}${p.stress>=40?`<span class="chip warning">Stress ${p.stress}</span>`:''}${p.promise&&!p.promise.fulfilled?'<span class="chip">Promise outstanding</span>':''}${goal?.status==='ready'?'<span class="chip">Goal ready to claim</span>':''}`:'';
  return `<article class="person-card person-row ${heir?'heir':''}">${portrait(p)}<div class="person-text"><h3>${esc(p.name)}${heir?' <span class="heir-tag">HEIR</span>':''}</h3><small>Age ${p.age} · ${esc(p.role)} · ${esc(p.trait)}</small>${chips?`<div class="chips">${chips}</div>`:''}${newsYear&&newsYear<s.year?`<p class="fine knowledge-date">Last news Year ${newsYear}</p>`:''}</div><div class="person-buttons">${button('Open','personDialog',p.id)}${canInherit&&familyInfo('chooseHeir',p.id).allowed?familyButton('Name heir','chooseHeir',p.id):''}</div></article>`;
}

function renderHousehold() {
  const ruler=E.ruler(s),readiness=E.successionReadiness(s),heir=E.person(s,s.heir),sealed=currentCardInfo().sealed;
  const family=[...E.children(s),...s.people.filter(p=>living(p)&&p.id!==s.ruler&&p.parent!==s.ruler&&(E.ruthless(s)||p.role!=='Spouse'))];
  const here=family.filter(living).sort((a,b)=>Number(b.id===s.heir)-Number(a.id===s.heir)),gone=family.filter(p=>!living(p));
  $('panel-household').innerHTML=`<div class="ruler-card"><div class="child-top">${portrait(ruler)}<div><strong>${esc(ruler.name)}, ${ruler.age}</strong><small>${esc(ruler.trait)} ruler · Generation ${s.generation}</small></div>${button('Open','personDialog',ruler.id)}</div>${illnessMarkup(ruler)}${politicalThreatMarkup(ruler)}${E.ruthless(s)?`<p id="succession-readiness" class="${readiness.ready?'fine':'warning'}"><strong>${readiness.ready?'Succession prepared':'The dynasty is at risk'}</strong> · ${esc(readiness.reason)}${!readiness.ready?' If the ruler dies now, the campaign ends.':''}</p>`:`<p>Heir: <strong>${heir?`${esc(heir.name)}, ${heir.age}`:'Not yet chosen'}</strong></p>`}<div class="card-actions">${familyButton('Welcome a child','birth')}${familyButton('Pass on the banner','succeed')}${button('Succession council','successionDialog','',{disabled:busy||isEnded()})}</div></div>${householdPoliticsMarkup()}<div class="section-label">FAMILY <span>${s.court} court decisions left</span></div>${here.map(personCard).join('')||'<p class="empty">Welcome a child or arrange a marriage to begin the next generation.</p>'}${fold('remembered','Remembered',String(gone.length),gone.map(personCard).join(''))}${appointmentsMarkup()}${householdInitiativesMarkup()}${fold('legacy','Legacy cards',sealed?'Chosen':'Choose this ruler’s',legacySummary())}<div class="family-actions">${button('Family tree & heirlooms','treeDialog')}${button('Raise another army','recruitDialog','',{disabled:busy||isEnded()})}</div>`;
}

function edictCatalog(value) {
  return typeof value === 'string' ? E.EDICTS.find(edict => edict.id === value) : value;
}

function renderRealmStrip() {
  const outlook = E.realmOutlook(s);
  const story = E.storyView(s);
  $('realm-season-strip').innerHTML = `<span class="realm-strip-icon" aria-hidden="true">${esc(outlook.next.icon)}</span><div><strong>Entering year ${s.year + 1}: ${esc(outlook.next.name)}</strong><small>Plan town projects and next year’s council order.</small></div>${story?.ready ? button('A story awaits', 'focusStory', '', {className:'story-link'}) : ''}${button('Council & towns →', 'openRealm')}`;
}

function councilMarkup(outlook,chosen) {
  const applied=edictCatalog(outlook.activeEdict);
  return `${applied?`<p class="fine realm-applied-edict">${esc(applied.name)} was applied on entering year ${s.year}. ${esc({prosperity:'An extra 3 gold per friendly town was paid.',care:'Loyal family stress eased by 8 and annual army healing increased by 5.',defence:'Garrisons recovered 8 extra strength; their capacity is 8 higher for this year.'}[applied.id]||'')}</p>`:''}<div class="realm-edicts">${E.EDICTS.map(edict=>{
    const info=E.edictInfo(s,edict.id),selected=chosen?.id===edict.id;
    return `<article class="realm-edict ${selected?'is-chosen':''}" data-edict-id="${esc(edict.id)}"><div class="realm-edict-icon" aria-hidden="true">${esc(edict.icon)}</div><div><h4>${esc(edict.name)}</h4><p>${esc(edict.description)}</p>${selected||!info.allowed?`<small>${selected?`Chosen for entering year ${s.year+1}`:esc(info.reason)}</small>`:''}</div>${button(selected?'Chosen':'Enact','enactEdict',edict.id,{disabled:busy||!info.allowed,reason:info.reason})}</article>`;
  }).join('')}</div>`;
}

function townProjectMarkup(city) {
  const town=E.townView(s,city.id);if(!town)return '';
  const own=city.owner==='you',count=town.buildings.length,project=town.project&&E.BUILDINGS.find(b=>b.id===town.project.id);
  const kinds=E.BUILDINGS.map(b=>({...b,count:town.buildings.filter(x=>x.kind===b.id).length})).filter(b=>b.count);
  return `<section class="town-development" aria-label="${esc(city.name)} buildings"><p>Level ${town.level} · ${count?`${kinds.map(b=>`${b.count>1?b.count+' × ':''}${esc(b.name)}`).join(', ')}. ${own?'They earn':'Under your banner they would earn'} ${town.effects.gold} gold a year.`:'nothing built yet.'}</p>${town.rewards.length?`<p data-town-rewards>${town.rewards.map(r=>esc(r.name)).join(', ')}.</p>`:''}${town.pick?`<p data-town-pick>A level ${town.pick.level} reward is waiting. Enter the town to pick it.</p>`:''}${project?`<p data-project-status="${esc(city.id)}">${esc(project.name)} under way, ${town.project.remaining} year${town.project.remaining===1?'':'s'} to go.</p>`:''}${own?button(`Enter ${city.name}`,'openTown',city.id,{primary:true,disabled:busy||isEnded()}):''}</section>`;
}

function renderStoryPanel() {
  const story = E.storyView(s);
  const panel = $('story-panel');
  panel.hidden = !story;
  if (!story) { panel.innerHTML=''; return; }
  panel.setAttribute('data-story-id',story.id);
  panel.setAttribute('data-story-stage',String(story.stage));
  panel.setAttribute('data-story-ready',String(story.ready));
  panel.innerHTML = `<div class="story-panel-head"><div><div class="eyebrow">A STORY OF THE REALM</div><h2 id="story-panel-title">${esc(story.title)}</h2></div><span class="story-stage">${story.stage} / ${story.stages}</span></div><p class="story-scene">${esc(story.ready?story.text:story.waitingText||`The next chapter arrives in year ${story.due}.`)}</p>${story.ready ? `<div class="story-choices">${story.choices.map(choice=>`<article class="story-choice"><h3>${esc(choice.label)}</h3><p>${esc(choice.detail)}</p>${!choice.allowed?`<small class="warning">${esc(choice.reason)}</small>`:''}${button(choice.label,'resolveStory',choice.id,{disabled:busy||!choice.allowed,reason:choice.reason})}</article>`).join('')}</div><p class="story-patience">No deadline. This choice stays available while you keep exploring, tending the family or ending years.</p>` : `<div class="story-waiting"><span aria-hidden="true">◷</span><div><strong>Next chapter in year ${story.due}</strong><small>Keep playing. The story will wait for your decision when it is ready.</small></div></div>`}${story.history?.length?`<details class="story-decisions"><summary>The choices behind this chapter</summary><ul>${story.history.map(choice=>`<li>Year ${choice.year}: ${esc(choice.label)}</li>`).join('')}</ul></details>`:''}`;
}

function completedStoryMarkup() {
  const completed=s.stories?.completed||[];
  if(!completed.length)return '';
  return `<section class="completed-stories" aria-label="Completed realm stories"><div class="section-label">STORIES THAT SHAPED THE REALM <span>${completed.length}</span></div>${completed.map(story=>`<article class="completed-story" data-completed-story="${esc(story.id)}"><span class="completed-story-mark" aria-hidden="true">✧</span><div><h3>${esc(story.title)}</h3><small>Years ${story.started}–${story.year}</small><p>${esc(story.summary)}</p></div></article>`).join('')}</section>`;
}

function renderRealm() {
  const towns=s.cities.filter(c=>c.owner==='you');
  const known=s.cities.filter(c=>c.owner!=='you'&&(!s.settings.fog||s.explored.includes(`${c.x},${c.y}`)));
  const outlook=E.realmOutlook(s),chosen=edictCatalog(outlook.edict);
  $('panel-realm').innerHTML=`<div class="section-label">YOUR TOWNS <span>${towns.length} · ${Math.floor(s.gold)} gold</span></div>${towns.map(c=>`<article class="town-card" data-town-id="${esc(c.id)}"><div class="card-heading"><h3>${esc(c.name)}</h3><span class="chip">${esc(titleCase(c.specialty))}</span></div>${c.governorId?`<p>Governor: ${esc(named(c.governorId))}</p>`:''}${townProjectMarkup(c)}${button('Purpose & history','cityDialog',c.id)}</article>`).join('')||'<p class="empty">Reclaim a town to restore your realm.</p>'}<section id="realm-outlook" class="realm-outlook" aria-label="Next year" data-current-condition="${esc(outlook.current.id)}" data-forecast-condition="${esc(outlook.next.id)}"><span aria-hidden="true">${esc(outlook.next.icon)}</span><div><strong>Next year: ${esc(outlook.next.name)}</strong><p>${esc(outlook.next.description)}</p></div></section>${fold('council','Yearly council',chosen?chosen.name:'Choose one · 1 court',councilMarkup(outlook,chosen))}${fold('neighbours','Known neighbours',String(known.length),known.map(c=>`<div class="event"><strong>${esc(c.name)}</strong><p>${esc(titleCase(c.owner))} · ${c.guard} defenders</p>${townProjectMarkup(c)}<div class="card-actions">${button('Show on map','focusCity',c.id)}${button('Inspect','cityDialog',c.id)}</div></div>`).join(''))}`;
}

function renderDiplomacy(){
  $('panel-diplomacy').innerHTML=`<div class="side-heading"><div class="eyebrow">NEIGHBOURING HOUSES</div><h2>Banners beyond your borders.</h2></div><div class="section-label">RIVAL DYNASTIES</div>${s.rivals.map(r => `<article class="rival-card"><div class="card-heading"><h3>${esc(r.name)}</h3><span class="chip ${r.relation < 0 ? 'danger' : ''}">${r.relation >= 0 ? 'Friendly' : 'Wary'} · ${r.relation}</span></div><p><strong>${esc(r.ruler.name)}, ${r.ruler.age}</strong> · ${esc(r.ruler.trait)}</p><p class="fine">Heir: ${esc(r.heir.name)}, ${r.heir.age}<br>${esc(r.goal)}${r.truceUntil >= s.year ? `<br>Peace holds through year ${r.truceUntil}.` : '<br>No truce is in force.'}</p>${button('Open diplomacy', 'diplomacyDialog', r.id)}</article>`).join('')}`;
}
function renderJournalQuests(){
  $('journal-quests').innerHTML=`${adventureJournal(s,button)}<div class="section-label">OPPORTUNITIES</div>${s.quests.map(q => `<article class="quest-card"><strong>${q.done ? '✓ ' : ''}${esc(q.title)}</strong><p>${esc(q.description)}</p><small>${q.done ? 'Completed' : `Reward: ${esc(typeof q.reward === 'object' ? Object.entries(q.reward).map(([k,v])=>v+' '+k).join(', ') : q.reward+' gold')}`}</small></article>`).join('')}`;
}

function renderChronicle() {
  if(!hasCampaign()){
    $('panel-chronicle').innerHTML=`<div class="side-heading"><div class="eyebrow">SAVES & RECOVERY</div><h2>${saveBlocked?'Your original save is preserved.':'Bring an existing dynasty.'}</h2></div><p>${saveBlocked?'This save could not be loaded. Export the preserved file before starting a new campaign, or import a valid campaign.':'Import a saved campaign or start a new household from the main menu.'}</p><div class="card-actions">${button('Import save','importSave')}${button('New campaign','setupDialog')}</div>${hasBackupSave()?`<div class="note"><p>An unreadable save is preserved for recovery.</p>${button('Export recovery backup','exportBackup')}</div>`:''}${hasLegacySave()?`<div class="note"><p>Your original prototype save is available.</p>${button('Import earlier household','legacyImport')}</div>`:''}`;
    return;
  }
  $('panel-chronicle').innerHTML = `<div class="side-heading"><div class="eyebrow">THE STORY SO FAR</div><h2>A history in the making.</h2></div><div class="stat-grid traditions">${Object.entries(s.traditions).map(([key, n]) => `<div class="stat"><strong>${n}</strong><small>${esc(titleCase(key))}</small></div>`).join('')}</div><div class="card-actions">${button('Yearly report', 'yearDialog')}${button('Dynasty chronicle', 'summaryDialog')}</div><div class="card-actions">${button('Export save', 'exportSave')}${button('Import save', 'importSave')}</div>${hasBackupSave() ? `<div class="note"><p>A previous unreadable save is preserved.</p>${button('Export recovery backup','exportBackup')}</div>`:''}${hasLegacySave() ? `<div class="note"><p>Your original prototype save is available.</p>${button('Import earlier household', 'legacyImport')}</div>` : ''}${completedStoryMarkup()}<div class="section-label">DEEDS & DECISIONS</div>${s.log.slice(0,80).map(e => `<div class="event"><small>YEAR ${e.year} · ${esc(titleCase(e.type || 'Story'))}</small>${esc(e.text)}</div>`).join('')}`;
}

function showDialog(mode, title, content, eyebrow = '', id = null) {
  if(!$('game-dialog').open)dialogReturnTarget=$('management-dialog').open?activeTab:$('main-menu').open?'main':null;
  shell?.closeAll();
  dialogMode = { mode, id };
  $('game-dialog').classList.toggle('legacy-modal',mode==='cards');
  $('dialog-feedback').hidden=true;
  $('dialog-title').textContent = title;
  $('dialog-eyebrow').textContent = eyebrow;
  $('dialog-content').innerHTML = content;
  if (!$('game-dialog').open) $('game-dialog').showModal();
}
function restoreDialogOrigin(){
  if($('game-dialog').open)return;
  const target=dialogReturnTarget;dialogReturnTarget=null;dialogMode=null;
  if(firstVisit||target==='main')shell?.openMainMenu();
  else if(target)shell?.openPanel(target);
}
function closeDialog({restore=true}={}) {if(!restore)dialogReturnTarget=null;$('game-dialog').close();dialogMode=null;if(restore)restoreDialogOrigin();}
function refreshDialog() {
  if (!dialogMode || !$('game-dialog').open) return;
  const { mode, id } = dialogMode;
  if (mode === 'cards') cardsDialog();
  else if (mode === 'person') personDialog(id);
  else if (mode === 'city') cityDialog(id);
  else if (mode === 'diplomacy') diplomacyDialog(id);
  else if (mode === 'army') armyDialog();
  else if (mode === 'tree') treeDialog();
  else if (mode === 'expedition') expeditionDialog();
  else if (mode === 'event') { if (s.event) eventDialog(); else closeDialog(); }
  else if (mode === 'report') yearDialog();
  else if (mode === 'succession') successionDialog();
  else if (mode === 'appointment') appointmentDialog(id);
  else if (mode === 'governor') governorDialog(id);
  else if (mode === 'exploration') explorationDialog(id);
  else if (mode === 'militaryCampaign') militaryCampaignDialog(id);
  else if (mode === 'reports') reportsDialog();
}

function personDialog(id) {
  const p = E.person(s, id);
  if (!p) return;
  const heir = s.heir === id;
  const responsibility=appointmentForPerson(id),hasArmy=E.systemOn(s,'appointments')&&s.armies.some(a=>a.leaderId===id);
  const responsibilityButton=responsibility?button(responsibility.kind==='govern'?'Manage town governance':responsibility.kind==='explore'?'Manage area exploration':responsibility.kind==='campaign'?'Manage military campaign':'Manage town defence','appointmentDialog',id,{disabled:busy||isEnded()}):governorCandidate(p)?button('Appoint town governor','governorDialog',id,{disabled:busy||isEnded()}):hasArmy&&p.id!==s.ruler?`${button('Appoint town defender','appointmentDialog',id,{disabled:busy||isEnded()})}${button('Appoint area explorer','explorationDialog',id,{disabled:busy||isEnded()})}${button('Appoint campaign commander','militaryCampaignDialog',id,{disabled:busy||isEnded()})}`:'';
  const traits = Array.isArray(p.quirks) ? p.quirks.map(q => typeof q === 'string' ? q : q.name).join(', ') : '';
  const stats = Object.entries(p.attrs).map(([key, n]) => `<div class="stat"><strong>${n}</strong><small>${esc(titleCase(key))}</small></div>`).join('');
  const roleOptions = ['Governor','Commander','Diplomat','Mentor','Child'].map(role => `<option value="${role}">${role==='Child'?'Return to court':role}</option>`).join('');
  const townOptions = s.cities.filter(c => c.owner === 'you').map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const bonds = Object.entries(p.bonds || {}).map(([other, value]) => `<span class="chip">${esc(named(other))}: ${esc(typeof value === 'object' ? value.label || value.value || JSON.stringify(value) : value)}</span>`).join('');
  let actions = '';
  if (living(p) && p.role !== 'Rebel' && !p.exiled) {
    actions = `<div class="action-grid">${(p.parent === s.ruler || (E.ruthless(s) && p.id !== s.ruler)) ? detailAction(heir ? 'Designated heir' : 'Designate heir', 'chooseHeir', id, '', 'Name an available adult household member, or a child from age 16. Only adults can inherit; former rulers cannot return.') : ''}${detailAction('Recognise at court', 'honor', id, '', 'Give responsibility and recognition to soothe resentment.')}${detailAction('Promise an estate', 'promise', id, 'estate', 'A promise buys goodwill, but must be kept.')}${detailAction('Promise a command', 'promise', id, 'command', 'Commit to giving this relative a military future.')}${detailAction('Promise an education', 'promise', id, 'education', 'Promise to improve their chosen field of study.')}</div><h3>Guide their future</h3><div class="form-grid"><label>Education<select id="education-choice">${['leadership','martial','stewardship','diplomacy'].map(attr => `<option value="${attr}" ${p.education === attr ? 'selected' : ''}>${titleCase(attr)}</option>`).join('')}</select></label>${button('Set education · 1 court', 'educationSelected', id, { disabled: busy || isEnded() || s.court < 1 })}</div><div class="form-grid"><label>Appointment<select id="role-choice">${roleOptions}</select></label><label>Settlement (governor)<select id="role-city">${townOptions || '<option value="">No friendly town</option>'}</select></label>${button('Appoint · 1 court', 'roleSelected', id, { disabled: busy || isEnded() || p.age < 18 || s.court < 1 })}</div><p class="fine">Commanders can lead new armies. ${E.systemOn(s,'appointments')?'Governors receive a town objective, spending authority and travel orders.':'A governor adds their stewardship to the town’s gold every year.'} Diplomats strengthen relations, and mentors develop the next generation.</p>${p.resentment>=70?`<h3>Resolve their claim</h3><div class="action-grid">${detailAction('Offer reconciliation','resolveClaim',id,'pardon')}${detailAction('Grant an estate','resolveClaim',id,'grant')}${detailAction('Send into exile','resolveClaim',id,'exile')}</div>`:''}<h3>Rest & relationships</h3><div class="action-grid">${detailAction('Rest at court', 'recover', id, 'rest')}${E.activeIllness(p)?detailAction('Arrange illness care', 'recover', id, 'care'):''}${detailAction('Attend a festival', 'recover', id, 'festival')}${detailAction('Train together', 'recover', id, 'training')}${detailAction('Arrange a marriage', 'marry', id, s.rivals[0]?.id || 'cedar', p.spouse ? `Married to ${named(p.spouse)}.` : 'An adult marriage strengthens ties with a neighbouring house.')}${p.role==='Mentor'?detailAction('Build a memorial','memorial',id):''}</div>`;
  } else if (p.role === 'Rebel' && !p.exiled) {
    actions = `<h3>Settle the claim</h3><p>Their banner is raised. Negotiate a place in the realm or remove their claim.</p><div class="action-grid">${detailAction('Offer a pardon', 'resolveClaim', id, 'pardon')}${detailAction('Grant an estate', 'resolveClaim', id, 'grant')}${detailAction('Exile the claimant', 'resolveClaim', id, 'exile')}</div>`;
  } else actions = p.exiled ? '<p class="warning">This relative lives in exile. Their part in your court is over.</p>' : detailAction('Build a memorial', 'memorial', id);
  showDialog('person', `${p.name}, ${p.age}`, `${knowledgeMarkup('people',p.id)}${responsibilityButton}<div class="person-hero">${portrait(p, true)}<div><span class="badge">${esc(p.role)}${heir ? ' · HEIR' : ''}</span><p>${esc(p.trait)} · ${esc(p.ambition || 'A life still unfolding')}</p><small>Parent: ${p.parent ? esc(named(p.parent)) : 'Founder'}${p.spouse ? ` · Spouse: ${esc(named(p.spouse))}` : ''}</small></div></div><div class="stat-grid">${stats}</div><div class="stat-grid"><div class="stat"><strong>${p.resentment}</strong><small>Resentment</small></div><div class="stat"><strong>${p.stress}</strong><small>Stress</small></div><div class="stat"><strong>${p.injury || 'None'}</strong><small>Injury · years</small></div></div>${illnessMarkup(p)}${politicalThreatMarkup(p,{controls:true})}${traits ? `<p><strong>Quirks:</strong> ${esc(traits)}</p>` : ''}${p.promise ? `<p class="warning"><strong>Promise:</strong> ${esc(p.promise.type)} · ${p.promise.fulfilled ? 'fulfilled' : `due year ${p.promise.due}`}</p>` : ''}${p.grievances.length ? `<details open><summary>What they remember</summary><ul>${p.grievances.map(g => `<li>${esc(typeof g === 'string' ? g : g.reason || g.text)}${g.year ? ` · year ${g.year}` : ''}</li>`).join('')}</ul></details>` : ''}${bonds ? `<div class="chips">${bonds}</div>` : ''}${p.deeds.length ? `<details><summary>Deeds & honours</summary><ul>${p.deeds.map(d => `<li>${esc(typeof d === 'string' ? d : d.text || d.name)}</li>`).join('')}</ul></details>` : ''}${E.ruthless(s) && living(p) ? `<p class="${E.woundDeathRisk(s,p) ? 'warning' : 'fine'}" data-wound-risk="${p.id}">Wound death risk at the next year transition: <strong>${E.woundDeathRisk(s,p)}%</strong>. Rest to reduce wound danger; illness care addresses the separate illness episode. Battle defeat is fatal; critical battle wounds carry a 45% immediate death risk.</p>` : ''}${p.deathCause ? `<p class="warning">Died in Year ${p.diedYear} · ${esc(p.deathCause)}. Their death is permanent.</p>` : ''}${initiativeMarkup(p)}${personalGoalMarkup(p)}${claimantMarkup(p.id)}${actions}`, 'A LIFE IN YOUR HOUSEHOLD', id);
  updatePersonControls(id);
}

function updatePersonControls(id) {
  const update=()=>withKnowledge(()=>{
    const edu=document.querySelector('[data-action="educationSelected"]');
    const role=document.querySelector('[data-action="roleSelected"]');
    if(edu){const info=familyInfo('educate',id,$('education-choice').value);edu.disabled=busy||!info.allowed;edu.title=info.reason;}
    if(role){
      const governor=$('role-choice').value==='Governor',appointed=appointmentForPerson(id),p=E.person(s,id),city=s.cities.find(c=>c.id===$('role-city').value&&c.owner==='you');
      const info=governor?{allowed:governorCandidate(p)&&Boolean(city)&&s.court>=1&&!isEnded(),reason:appointed?'Recall this relative before changing their role.':!governorCandidate(p)?'Choose an available adult relative without an army.':!city?'Choose a friendly town.':s.court<1?'A governor direction needs one court decision.':'Choose the governor’s priorities, risk and spending authority before sending.'}:familyInfo('assignRole',id,{role:$('role-choice').value,cityId:$('role-city').value||null});
      role.disabled=busy||Boolean(appointed)||!info.allowed;role.title=appointed?'Recall this relative before changing their role.':info.reason;role.textContent=governor?'Set governor direction…':'Appoint · 1 court';
      let hint=$('role-requirement');if(!hint){hint=document.createElement('p');hint.id='role-requirement';hint.className='fine';role.after(hint);}hint.textContent=appointed?'Recall this relative before changing their role.':info.reason;
    }
  });
  for(const field of ['education-choice','role-choice','role-city'])if($(field))$(field).onchange=update;
  update();
}

function treeDialog() {
  const depth = p => { let n = 0, current = p; const seen = new Set(); while (current?.parent && !seen.has(current.id) && n < 8) { seen.add(current.id); n++; current = E.person(s, current.parent); } return n; };
  const people = [...s.people].sort((a,b) => depth(a) - depth(b) || b.age - a.age);
  const candidates = s.people.filter(p => living(p) && p.role !== 'Rebel' && p.age>=16 && !p.exiled);
  const heirlooms = s.heirlooms.map(item => {
    const selected = $(`heirloom-${item.id}`)?.value || candidates[0]?.id || '';
    const info = familyInfo('transferHeirloom', item.id, selected);
    const options = candidates.map(p => `<option value="${esc(p.id)}" ${p.id===selected?'selected':''}>${esc(p.name)}, ${p.age}</option>`).join('');
    return `<article class="town-card"><strong>${esc(item.name)}</strong><p>Carried by ${esc(named(item.holderId))} · ${esc(typeof item.bonus === 'object' ? Object.entries(item.bonus).map(([k,v]) => `${titleCase(k)} +${v}`).join(', ') : item.bonus)}</p><p class="fine">${esc(item.history.map(h => typeof h === 'string' ? h : h.text).join(' · '))}</p><div class="form-grid"><label>Pass to<select id="heirloom-${esc(item.id)}">${options}</select></label>${button('Pass heirloom · 1 court', 'heirloomSelected', item.id, {disabled:busy||!info.allowed,reason:info.reason})}</div><p class="fine" id="heirloom-reason-${esc(item.id)}">${esc(info.reason)}</p></article>`;
  }).join('');
  showDialog('tree', 'The House of Willow', `<p>Parents, children and the objects that connect their lives.</p><div class="tree-list">${people.map(p => `<div class="tree-node" style="--depth:${depth(p)}">${portrait(p)}<div><strong>${esc(p.name)}</strong><small>${p.age} · ${esc(p.role)}${p.parent ? ` · child of ${esc(named(p.parent))}` : ' · founder'}${p.spouse ? ` · married to ${esc(named(p.spouse))}` : ''}</small></div>${button('Inspect', 'personDialog', p.id)}</div>`).join('')}</div><h3>Family heirlooms · carried items</h3>${heirlooms || '<p class="fine">An expedition may uncover a keepsake worth passing on.</p>'}<h3>Memorials</h3>${s.memorials.map(m => `<p>${esc(typeof m === 'string' ? m : m.name || m.text || `In memory of ${named(m.personId)}`)}</p>`).join('') || '<p class="fine">Fallen family members can be honoured from their character page.</p>'}`, 'GENERATIONS & LEGACY');
  for(const item of s.heirlooms){
    const select=$(`heirloom-${item.id}`),control=select?.closest('article')?.querySelector('[data-action="heirloomSelected"]');
    if(!select||!control)continue;
    select.addEventListener('change',()=>{
      const info=familyInfo('transferHeirloom',item.id,select.value);
      control.disabled=busy||!info.allowed;control.title=info.reason;$(`heirloom-reason-${item.id}`).textContent=info.reason;
    });
  }
}

function armyDialog() {
  const a = currentArmy(); if (!a) return;
  const appointed=appointmentForArmy(a.id);
  const unavailable=Boolean(appointmentForArmy(a.id)||s.expedition?.armyId===a.id||s.expedition?.party?.includes(a.leaderId)||E.person(s,a.leaderId)?.awayUntil>=s.year);
  showDialog('army', `${named(a.leaderId)}’s army`, `${knowledgeMarkup('armies',a.id)}${appointed?`<p class="warning">This commander chooses immediate actions under their appointment.</p>${button('Manage responsibility','appointmentDialog',a.leaderId,{disabled:busy})}`:''}<div class="stat-grid"><div class="stat"><strong>${a.hp}</strong><small>Strength</small></div><div class="stat"><strong>${a.ap}</strong><small>Action points</small></div><div class="stat"><strong>${a.veteran}</strong><small>Veteran rank</small></div></div><h3>Composition</h3><p>Spears beat horses, horses beat bows and bows beat spears. Matching the enemy well can add half again to your damage.</p><div class="stat-grid">${Object.entries(a.troops).map(([type, amount]) => `<div class="stat"><strong>${amount}</strong><small>${titleCase(type)}</small></div>`).join('')}</div><div class="card-actions">${['balanced','spear','bow','horse'].map(type => button(`${titleCase(type)} · 8 ◈`, 'setTroops', a.id, { arg: type, disabled: busy || isEnded() || unavailable || s.gold < 8 || !nearHome(a), reason: appointed?'This banner is under independent command.':unavailable?'This commander is away or taking part in an expedition.':'Troops can only change in or beside one of your towns, for 8 gold.' })).join('')}</div><p class="fine">Composition represents troop shares. Army strength determines how many remain fit to fight.</p><h3>Standing orders</h3><label>Retreat when strength falls below<select id="retreat-threshold">${[0,25,40].map(n => `<option value="${n}" ${a.retreatAt === n ? 'selected' : ''}>${n===0?'Never retreat automatically':n+'% strength'}</option>`).join('')}</select></label>${button('Set retreat order', 'retreatSelected', a.id, { disabled: busy || isEnded() || unavailable })}<p class="fine">Earlier retreat can keep your commander out of critical danger. A fatal blow can still kill before they escape. Avoid getting cut off from friendly settlements.</p>`, 'COMMAND & PREPARATION', a.id);
}

function recruitDialog() {
  const available = s.people.filter(p => living(p) && !p.exiled && !(p.awayUntil>=s.year) && !E.remotePerson(s,p.id) && !s.expedition?.party?.includes(p.id) && p.age >= 18 && ['Child','Commander'].includes(p.role) && !appointmentForPerson(p.id) && !s.armies.some(a => a.leaderId === p.id));
  // Relatives travel with the court, so only towns beside them can muster.
  const townsFor=id=>{const at=id&&E.personLocation(s,id);return at?s.cities.filter(c=>c.owner==='you'&&E.distance(at,c)<=1):[];};
  const price=E.bannerCost(s),upkeep=E.isCore(s)?` Every banner after your ruler’s own also costs ${E.VALLEY.bannerUpkeep} gold a year.`:'';
  const first=available.find(p=>townsFor(p.id).length)||available[0];
  showDialog('recruit', 'Raise a family banner', `<p>Give an adult relative command of an army. It costs <strong>${price} gold and one court decision</strong>.${upkeep}</p><div class="form-grid"><label>Commander<select id="recruit-person">${available.map(p => `<option value="${esc(p.id)}" ${p===first?'selected':''}>${esc(p.name)} · martial ${p.attrs.martial} · leadership ${p.attrs.leadership}</option>`).join('') || '<option value="">No eligible adult</option>'}</select></label><label>Recruit at<select id="recruit-city"></select></label></div><p class="warning" id="recruit-reason" role="status" hidden></p>${button(`Raise army · ${price} ◈ + 1 court`, 'recruitSelected', '', { primary: true, disabled: true })}`, 'A NEW COMMAND');
  const updateRecruit=()=>withKnowledge(()=>{
    const p=E.person(s,$('recruit-person').value),towns=townsFor(p?.id),picked=$('recruit-city').value;
    $('recruit-city').innerHTML=towns.map(c=>`<option value="${esc(c.id)}" ${c.id===picked?'selected':''}>${esc(c.name)}</option>`).join('')||'<option value="">No town nearby</option>';
    const reason=!p?'No adult relative is free to lead. They must be 18 or older and present with the court.':!towns.length?`${p.name} travels with ${E.ruler(s).name}. Bring ${E.ruler(s).name}’s banner to one of your towns, or beside it, first.`:s.gold<price?`You need ${price} gold.`:s.court<1?'You have no court decisions left this year.':'';
    $('recruit-reason').textContent=reason;$('recruit-reason').hidden=!reason;
    const control=document.querySelector('[data-action="recruitSelected"]');if(control)control.disabled=busy||isEnded()||Boolean(reason);
  });
  $('recruit-person').addEventListener('change',updateRecruit);updateRecruit();
}

function cityDialog(id) {
  const c = s.cities.find(c => c.id === id); if (!c) return;
  const governed=appointmentData().items.some(a=>a.kind==='govern'&&a.cityId===id&&['pending','active'].includes(a.status));
  const benefits = { balanced: 'A flexible settlement with steady income.', fortress: 'Stronger defence for armies fighting here.', trade: 'Six extra gold each year.', training: 'Better army recovery and nearby combat training.' };
  showDialog('city', c.name, `${knowledgeMarkup('cities',c.id)}<span class="badge">${esc(titleCase(c.owner))} · ${esc(titleCase(c.specialty))}</span><p>Governor: <strong>${c.governorId ? esc(named(c.governorId)) : 'Unappointed'}</strong></p><p>${esc(benefits[c.specialty])}</p>${giftLine(c)}${townProjectMarkup(c)}${c.owner === 'you' ? `<h3>Choose a specialisation</h3>${governed?'<p class="fine">Remove the governor’s responsibility before ordering a different town specialisation.</p>':''}<div class="action-grid">${Object.entries(benefits).map(([type, text]) => `<div class="action-card"><div><strong>${titleCase(type)}</strong><p>${text}</p><small>25 gold · 1 court decision</small></div>${button(c.specialty === type ? 'Current' : 'Choose', 'specialize', c.id, { arg: type, disabled: governed || busy || isEnded() || s.gold < 25 || s.court < 1 || c.specialty === type })}</div>`).join('')}</div><p class="fine">Appoint a governor from a family member’s character page.</p>` : ''}<h3>Settlement history</h3><ul>${c.history.map(h => `<li>${esc(typeof h === 'string' ? h : h.text || h.reason)}</li>`).join('') || '<li>Its next chapter has yet to be written.</li>'}</ul>${button('Show on map', 'focusCity', id)}`, 'A SETTLEMENT IN YOUR REALM', id);
}

function diplomacyDialog(id) {
  const r = s.rivals.find(r => r.id === id); if (!r) return;
  const choices = [
    ['trade','Open trade','Improve relations and establish recurring income.'],
    ['truce','Negotiate a truce','Five years of peace to recover and prepare.'],
    ['alliance','Form an alliance','Ten years of peace between friendly houses.'],
    ['hostage','Send an honoured guest','A free adult relative spends three years abroad to secure goodwill and peace.']
  ];
  showDialog('diplomacy', r.name, `<p><strong>${esc(r.ruler.name)}, ${r.ruler.age}</strong> · ${esc(r.ruler.trait)}</p><p>Heir: ${esc(r.heir.name)}, ${r.heir.age}. ${esc(r.goal)}</p><span class="badge">Relations ${r.relation}${r.truceUntil >= s.year ? ` · peace through year ${r.truceUntil}` : ' · no truce'}</span><div class="action-grid">${choices.map(([act,label,text]) => {
    const info=E.campaignActionInfo(s,act,id);
    return `<div class="action-card"><div><strong>${esc(act==='hostage'?info.label:label)}</strong><p>${esc(info.allowed?text:info.reason)}</p><small>${esc(costText(info.cost))}</small></div>${button(label,'diplomacy',id,{arg:act,disabled:busy||!info.allowed,reason:info.reason})}</div>`;
  }).join('')}</div>`, 'RELATIONS BETWEEN HOUSES', id);
}

function planExpedition(id) {
  const poi = s.pois.find(p => p.id === id); if (!poi) return;
  const adults = s.people.filter(p => living(p) && p.age >= 18 && !appointmentForPerson(p.id) && !p.injury && p.role !== 'Rebel' && !(p.awayUntil >= s.year) && !E.remotePerson(s,p.id) && !p.exiled && p.stress < 90);
  const leaderId = currentArmy()?.leaderId;
  showDialog('planExpedition', poi.name, `<p>Select one to three adult heroes. Entry costs <strong>2 action points</strong>. Each deeper search costs another point and brings greater danger.</p><div class="party-picker">${adults.map(p => `<label class="party-choice"><input type="checkbox" name="expedition-party" value="${esc(p.id)}" ${p.id === leaderId ? 'checked' : ''}>${portrait(p)}<span><strong>${esc(p.name)}, ${p.age}</strong><small>Martial ${p.attrs.martial} · Stress ${p.stress}</small></span></label>`).join('')}</div><p class="fine">Expedition members must be physically present. Injured heroes, travelling or absent relatives, and heroes at 90 stress cannot join. Come home with your discoveries before the year ends.</p>${button('Enter the ruins · 2 AP', 'startExpeditionSelected', id, { primary: true, disabled: busy || isEnded() || !adults.length || (currentArmy()?.ap || 0) < 2 })}`, 'PREPARE AN EXPEDITION', id);
  const update=()=>{const ids=[...document.querySelectorAll('[name="expedition-party"]:checked')].map(i=>i.value);const info=E.campaignActionInfo(E.knowledgeView(s),'expedition',{poiId:id,partyIds:ids,armyId:E.knowledgeView(s).selectedArmy});const b=document.querySelector('[data-action="startExpeditionSelected"]');b.disabled=busy||!info.allowed;b.title=info.reason;};
  document.querySelectorAll('[name="expedition-party"]').forEach(i=>i.onchange=update);update();
}

function expeditionDialog() {
  const ex = s.expedition; if (!ex) { closeDialog(); return; }
  if (ex.dungeon) { closeDialog({restore:false});shell.closeAll();dungeon.open(); return; }
  const a = s.armies.find(a => a.id === ex.armyId);
  const poi = s.pois.find(p => p.id === ex.poiId);
  showDialog('expedition', poi?.name || 'Into the ruins', `<div class="stat-grid"><div class="stat"><strong>${ex.depth}</strong><small>Depth reached</small></div><div class="stat"><strong>${esc(typeof ex.loot === 'number' ? ex.loot : JSON.stringify(ex.loot))}</strong><small>Loot carried</small></div><div class="stat"><strong>${a?.ap || 0}</strong><small>Actions remaining</small></div></div><p>The farther you go, the more your party risks. Returning secures what you have found.</p>${E.ruthless(s) && ex.depth < 4 ? `<p class="warning" id="expedition-death-risk">Next chamber: ${E.expeditionForecast(s).danger}% trap risk; ${E.expeditionForecast(s).deathRisk}% chance of a party member dying. A death ends the expedition and loses its unbanked treasure.</p>` : ''}${!E.campaignActionInfo(s,'push').allowed?`<p class="fine">${esc(E.campaignActionInfo(s,'push').reason)}</p>`:''}<div class="party-picker">${ex.party.map(id => { const p = E.person(s,id); return p ? `<div class="party-choice">${portrait(p)}<div><strong>${esc(p.name)}</strong><small>Stress ${p.stress}${p.injury ? ` · Injury ${p.injury} years` : ''}</small></div></div>` : ''; }).join('')}</div><p class="status">${esc(s.last)}</p><div class="dialog-actions">${button('Return with discoveries', 'expeditionChoice', '', { arg: 'return', primary: true, disabled: busy })}${button('Push deeper · 1 AP', 'expeditionChoice', '', { arg: 'push', disabled: busy || !E.campaignActionInfo(s,'push').allowed, reason:E.campaignActionInfo(s,'push').reason })}</div>`, 'RISK & REWARD');
}

function eventChoices() {
  if (!s.event) return '';
  return `<div class="event-choices">${s.event.choices.map(c => {const cost=c.id==='festival'?12:s.event.id==='crossroads'&&c.id==='roads'?10:0,poor=s.gold<cost;return `<button class="event-choice" data-action="resolveEvent" data-id="${esc(c.id)}" ${busy||isEnded()||poor?'disabled':''}><strong>${esc(c.label)}</strong><span>${esc(c.detail)}</span>${poor?`<span class="warning">Requires ${cost} gold.</span>`:''}</button>`;}).join('')}</div>`;
}
function eventDialog() {
  if (!s.event) return;
  showDialog('event', s.event.title, `<p>${esc(s.event.text)}</p>${eventChoices()}`, `A DECISION IN YEAR ${s.year}`);
}
function yearDialog() {
  const illnessWarnings=s.people.filter(p=>living(p)&&E.activeIllness(p)&&!['Rebel','Exiled'].includes(p.role)&&!p.exiled);
  const health=illnessWarnings.length?`<h3>Received illness warnings</h3>${illnessWarnings.map(p=>`${knowledgeMarkup('people',p.id)}${illnessMarkup(p)}${button(E.illnessOutlook(s,p).overdue?'Inspect dated health account':'Inspect care choices','personDialog',p.id)}`).join('')}`:'';
  const politicalWarnings=s.people.filter(p=>living(p)&&E.activePoliticalThreat(p)&&!['Rebel','Exiled'].includes(p.role)&&!p.exiled);
  const politics=politicalWarnings.length?`<h3>Received political warnings</h3>${politicalWarnings.map(p=>`${knowledgeMarkup('people',p.id)}${politicalThreatMarkup(p)}${button(E.politicalThreatOutlook(s,p).overdue?'Inspect dated threat account':'Inspect threat responses','personDialog',p.id)}`).join('')}`:'';
  const event=s.event,story=E.storyView(s)?.ready;
  // The choice, the story and the treasury each have their own line below.
  const news=noticesView(s).filter(n=>n.year===s.year&&n.kind!=='year'&&!(n.kind==='decision'&&n.target?.id==='journal'));
  const top=news.filter(n=>n.priority>=2).sort((a,b)=>b.priority-a.priority).slice(0,3),rest=news.filter(n=>!top.includes(n)),lines=s.yearReport||[];
  const row=(action,id,title,detail)=>`<button class="year-news" data-action="${action}" data-id="${esc(id)}" ${busy?'disabled':''}><strong>${esc(title)}</strong><span>${esc(detail)}</span></button>`;
  const towns=s.cities.filter(c=>c.owner==='you').length,gold=Math.floor(s.gold),before=yearStart?.year===s.year-1?Math.floor(yearStart.gold):null;
  const more=`${rest.length?noticesMarkup(rest,'year'):''}${lines.length?`<ul class="report-list">${lines.map(line => `<li>${esc(typeof line === 'string' ? line : line.text || JSON.stringify(line))}</li>`).join('')}</ul>`:''}`;
  const cards=inheritancePrompt&&!currentCardInfo().sealed&&(cardsMatter()?row(s.settings.guided?'cardOffer':'cardsDialog','',`${E.ruler(s).name} can carry legacy cards`,'Choose what this ruler takes through life.'):'');
  showDialog('report', `Year ${s.year}`, `<div class="year-review"><p class="year-books"><strong>${before===null?`${gold} gold`:`Gold ${before} → ${gold}`}</strong> · ${towns} town${towns===1?'':'s'}</p>${health}${politics}${top.map(n=>row('openNotice',n.id,n.title,n.detail)).join('')}${cards||''}${story?row('focusStory','','A story of the realm is ready','It can wait as long as you like.'):''}${event?`<section class="year-event"><h3>${esc(event.title)}</h3><p>${esc(event.text)}</p>${eventChoices()}</section>`:`<div class="dialog-actions">${button('Return to the realm','closeDialog','',{primary:true})}</div>`}${fold('year-more','Everything that happened',String(rest.length+lines.length),more)}</div>`, 'THE YEAR IN REVIEW');
}
function summaryDialog() {
  showDialog('summary', 'The chronicle of Willow', `<pre class="campaign-summary">${esc(E.campaignSummary(s))}</pre>${button('Download chronicle', 'downloadChronicle')}`, 'A REALM REMEMBERS');
}
function campaignDialog() {
  const victory = s.campaign.won && !s.campaign.defeated;
  cue(victory?'win':'lose');
  showDialog('campaign', victory ? 'An ambition fulfilled.' : 'A dynasty remembered.', `<p>${esc(s.campaign.reason)}</p><pre class="campaign-summary">${esc(E.campaignSummary(s))}</pre><div class="dialog-actions">${button('Download chronicle', 'downloadChronicle')}${victory ? button('Continue the family story', 'continueCampaign', '', { primary: true }) : ''}${button('Play again', 'quickStart', '', { primary: !victory })}${button('Custom game', 'setupDialog')}</div>`, 'YOUR LEGACY');
  if(victory)fireworks();
}

function helpDialog() {
  showDialog('help', 'One year. Many decisions.', `<p>Build a realm across the lives of its heroes. The calendar advances only when you end the year.</p><ol><li><strong>Plan on the map.</strong> Drag with one finger to pan the 3D map and pinch to zoom. Use the target button to return to your selected hero, or arrow keys to pan when the map has focus. Choose an army, then tap a tile. Review the route or combat forecast and confirm. Rivals respond after each movement step or attack.</li><li><strong>Spend the year wisely.</strong> Plains usually cost 1 AP, forests 2 and attacks 2${E.isCore(s)?`, or ${E.VALLEY.assaultCost} against a town`:''}. Roads help travel. Scout to reveal country; retreat and recover near friendly towns.</li><li><strong>Guide your household.</strong> Inspect relatives to choose education, appoint roles, recognise achievements, make promises or arrange marriages. Court decisions refresh yearly.</li><li><strong>Prepare an heir.</strong> Designate a child from age 16; they may inherit from 18. In new campaigns, eligible adult household members can also succeed you. Defeat is fatal, and wounds or deep expeditions can kill before old age. Without an available adult designated successor, death ends the campaign. Rest and protect your successor. ${E.systemOn(s,'illness')?'Stress of 70 or more at an annual transition can begin a signalled illness episode. An exposure warning precedes illness and any fatal resolution; inspect the recorded forecast and choose rest or paid care. ':''}The next ruler can build a family of their own.</li><li><strong>Listen to grievances.</strong> Unfulfilled promises and succession decisions leave memories. A warned, deeply resentful relative may rebel. Negotiation can settle the claim. A concrete local political threat has a dated warning and opportunity: arrange protection, conciliate locally or leave the threatened area. Local conciliation ends that threat; the wider claim remains separate.</li><li><strong>Shape the realm.</strong> Specialise towns, raise additional armies, negotiate with rival dynasties, and send small parties into ruins.</li><li><strong>Tend a living realm.</strong> The Realm tab shows next year’s forecast. Choose an optional edict for the next transition and build town projects that take two transitions to complete. Story chapters unfold over years without blocking play.</li><li><strong>Negotiate an inheritance.</strong> Open the succession council to grant a sibling a title, office or heirloom and see their reaction. Read claimant demands before a grievance becomes a rebellion.</li><li><strong>Give each life a purpose.</strong> Choose one lifelong personal goal from a character’s page. It costs one court decision; achievements are claimed once.</li><li><strong>Read the map.</strong> Names and landmark symbols become more detailed as you zoom. Border lines show settlement influence for orientation; they do not change movement or ownership rules.</li><li><strong>Leave a legacy.</strong> Your campaign ambition gives the household a goal. Stewardship asks you to develop two towns and keep those holdings through succession and the next annual review. On success, read its chronicle or continue the family’s story.</li></ol><p class="fine">Progress saves on this device. Export your save from the Chronicle tab to keep a backup or move devices. This study uses visible, simplified rules so we can discover what makes generations interesting.</p>${button('Return to the realm', 'closeDialog', '', { primary: true })}`, 'BANNER SEASON · DYNASTIES');
}

function newGameDialog() {
  showDialog('newGame','Start a new game?',`<p>Your current campaign on this device will be replaced. Your legacy cards stay with you.</p><div class="dialog-actions">${button('Export current save','exportSave')}${button('Custom game','setupDialog')}${button('Start new game','quickStart','',{primary:true})}</div>`,'A NEW HOUSEHOLD');
}
function setupDialog() {
  const settings = s.settings;
  showDialog('setup', firstVisit ? 'Begin a dynasty.' : 'A new family story.', `<p>Choose the country, the pressure on your household, and the legacy you want to leave.</p><p class="warning" id="mortality-rules"><strong>Ruthless mortality.</strong> Defeated commanders die. Critical battle wounds carry a 45% immediate death risk; serious wounds can kill at year end, and deep ruins can be fatal. Name an available adult successor: without one, the ruler’s death ends your campaign. Children may be named from 16 but inherit only from 18.</p><div class="legacy-preserved"><span aria-hidden="true">✦</span><p><strong>${cardProfile.unlocked.length} legacy cards stay in your collection.</strong><br>Every new campaign keeps your unlocks. Choose a new inheritance after starting.</p></div><div class="form-grid"><label>Starting country<select id="setup-scenario"><option value="valley" ${settings.scenario === 'valley' ? 'selected' : ''}>Willow Valley · rivers & villages</option><option value="highlands" ${settings.scenario === 'highlands' ? 'selected' : ''}>Amber Highlands · hills & forests</option><option value="crossroads" ${settings.scenario === 'crossroads' ? 'selected' : ''}>Old Crossroads · connected roads</option></select></label><label>Map size<select id="setup-map-size"><option value="11" ${s.mapSize !== 17 ? 'selected' : ''}>Standard · 11 × 11</option><option value="17" ${s.mapSize === 17 ? 'selected' : ''}>Large · 17 × 17</option></select><small>Large maps have longer journeys. Pan and zoom to explore; yearly movement stays the same.</small></label><label>Map<select id="setup-map"><option value="fresh">A new map every time</option><option value="classic">The classic map</option></select></label><label>Campaign pressure<select id="setup-difficulty"><option value="gentle" ${settings.difficulty === 'gentle' ? 'selected' : ''}>Gentle · room to grow</option><option value="standard" ${settings.difficulty === 'standard' ? 'selected' : ''}>Standard · a contested realm</option><option value="hard" ${settings.difficulty === 'hard' ? 'selected' : ''}>Hard · ambitious neighbours</option></select></label><label>Dynasty ambition<select id="setup-ambition"><option value="legacy" ${settings.ambition === 'legacy' ? 'selected' : ''}>Endure · three generations</option><option value="unify" ${settings.ambition === 'unify' ? 'selected' : ''}>Unite · claim every settlement</option><option value="prosper" ${settings.ambition === 'prosper' ? 'selected' : ''}>Prosper · wealth & three towns</option><option value="stewardship" ${settings.ambition === 'stewardship' ? 'selected' : ''}>Stewardship · a realm worth inheriting</option></select></label></div><details><summary>Adjust the pace</summary><div class="form-grid"><label>Actions per army each year<select id="setup-actions">${[6,8,10,12].map(n => `<option value="${n}" ${settings.actions === n ? 'selected' : ''}>${n} action points</option>`).join('')}</select></label><label>Old-age limit<select id="setup-lifespan">${[60,72,84].map(n => `<option value="${n}" ${settings.lifespan === n ? 'selected' : ''}>Age ${n}</option>`).join('')}</select></label><label class="checkbox-label"><input type="checkbox" id="setup-fog" ${settings.fog ? 'checked' : ''}> Discover the map as you explore</label><label class="checkbox-label"><input type="checkbox" id="setup-auto-heir" checked> Name an heir for me when none is ready</label><label class="checkbox-label"><input type="checkbox" id="setup-grace" checked> Rivals hold back for the first three years</label></div><p class="fine">These settings tune the campaign’s pace. A move never spends a year of life.</p></details>${!firstVisit ? '<p class="warning">Starting replaces the current Dynasties save on this device. Export it first if you want to keep it.</p>' : ''}<div class="dialog-actions">${!firstVisit ? button('Export current save', 'exportSave') : ''}${button('Start campaign →', 'startCampaign', '', { primary: true })}</div>${hasLegacySave() ? `<p class="fine">Your earlier prototype save is still preserved.</p>${button('Import earlier household instead', 'legacyImport')}` : ''}`, 'CHOOSE YOUR BEGINNING');
}

function applyZoom(){ view?.resetView(); }

function hasBackupSave(){try{return Boolean(localStorage.getItem(BACKUP_KEY));}catch{return false;}}
function hasLegacySave() { try { return Boolean(localStorage.getItem(LEGACY_KEY)); } catch { return false; } }
function feedback(text) { lastFeedback = text; $('status').textContent = text; if($('game-dialog').open){$('dialog-feedback').textContent=text;$('dialog-feedback').hidden=false;} }
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function transactionSnapshot(){const state=structuredClone(E.knowledgeView(s));return {state,logHead:state.log[0]};}
function transactionMoment(before,learning=null){return detectMoment(before.state,E.knowledgeView(s),{logHead:before.logHead,learning});}
function reopenDetail(previous){
  if(!previous)return;
  const {mode,id}=previous;
  if(mode==='person')personDialog(id);else if(mode==='city')cityDialog(id);else if(mode==='diplomacy')diplomacyDialog(id);else if(mode==='army')armyDialog();else if(mode==='tree')treeDialog();else if(mode==='expedition'&&s.expedition)expeditionDialog();else if(mode==='report')yearDialog();else if(mode==='event'&&s.event)eventDialog();else if(mode==='succession')successionDialog();else if(mode==='appointment')appointmentDialog(id);else if(mode==='governor')governorDialog(id);else if(mode==='exploration')explorationDialog(id);else if(mode==='militaryCampaign')militaryCampaignDialog(id);else if(mode==='reports')reportsDialog();
}
/** Play the fights just resolved, before the map moves on. Adds what was shown to `shown`. */
async function showBattles(shown){
  const fights=E.takeBattles(s);
  if(!fights.length||shell.getSettings().moments==='off')return;
  // The outcome is safe on the device before any of it is shown.
  save();
  view.setPaused(true);
  try{for(const fight of fights){shown.add('battle');if(fight.captured)shown.add('capture');await battles.play(fight);}}
  finally{view.setPaused(false);}
}
async function presentMoment(before,learning=null,shown=new Set()){
  const event=transactionMoment(before,learning),preference=shell.getSettings().moments;
  if(!shouldShowMoment(event,preference)||shown.has(event.kind))return false;
  const previous=dialogMode&&$('game-dialog').open?{...dialogMode}:null,origin=dialogReturnTarget;
  closeDialog({restore:false});shell.closeAll();
  await moments.play(event);
  if(previous&&!isEnded()){reopenDetail(previous);dialogReturnTarget=origin;}
  return true;
}
async function mutate(fn,{response=false,close=false,learning=null}={}){
  if(busy||!hasCampaign())return false;
  const before=transactionSnapshot();lastFeedback='';$('dialog-feedback').hidden=true;
  const shown=new Set();busy=true;render();
  const lockedControls=[...$('dialog-content').querySelectorAll('button,input,select')].map(control=>({control,disabled:control.disabled}));
  for(const {control} of lockedControls)control.disabled=true;
  let ok=false;
  try{
    ok=E.observe(s,fn,{remote:false});
    if(!ok){cue('no');feedback('That choice is not available right now. Check its requirements and your remaining resources.');return false;}
    if(close)closeDialog({restore:false});
    await showBattles(shown);
    await view.transition(before.state,E.knowledgeView(s));
    if(response&&!isEnded()){
      const previous=structuredClone(E.knowledgeView(s));E.scheduleStep(s,{wait:false});await showBattles(shown);await view.transition(previous,E.knowledgeView(s));
    }
    E.evaluatePersonalGoals(s);recordNotices(s,before.state);
    render();
    // Save the result before showing its optional presentation.
    await presentMoment(before,learning,shown);
    return true;
  }catch(error){console.error(error);feedback('That action could not be completed. Your campaign is still open.');return false;}
  finally{
    for(const {control,disabled} of lockedControls)if(control.isConnected)control.disabled=disabled;
    busy=false;render();refreshDialog();
    if(ok&&(isEnded()||(s.campaign.won&&!s.campaign.continued)))campaignDialog();
  }
}
async function confirmJourney(){
  if(busy||!hasCampaign()||isEnded()||s.expedition||appointmentForArmy(currentArmy()?.id)||document.querySelector('dialog[open]'))return;
  const initial=withKnowledge(previewSelected);if(!initial)return;
  armySheet=false;
  const before=transactionSnapshot(),armyId=E.knowledgeView(s).selectedArmy,commanderId=withKnowledge(currentArmy)?.leaderId,route=initial.path?.length?initial.path:[{...selectedTile}];
  const shown=new Set();busy=true;stopJourney=false;lastFeedback='';render();
  try{
    for(let i=0;i<route.length;i++){
      if(stopJourney||isEnded())break;
      const army=s.armies.find(a=>a.id===armyId),step=route[i],previous=structuredClone(E.knowledgeView(s));
      if(!army||army.hp<=0||!E.act(s,step.x,step.y,armyId))break;
      await showBattles(shown);
      await view.transition(previous,E.knowledgeView(s));render();
      if(isEnded() || s.ruler !== before.state.ruler) break;
      const response=structuredClone(E.knowledgeView(s));E.scheduleStep(s,{wait:false});await showBattles(shown);await view.transition(response,E.knowledgeView(s));render();
      const moved=s.armies.find(a=>a.id===armyId);
      if(!moved||moved.x!==step.x||moved.y!==step.y||moved.hp<=0||moved.leaderId!==commanderId||s.ruler!==before.state.ruler)break;
      // Another of your banners is being fought over: stop here so the player can answer.
      const struck=s.armies.find(a=>a.id!==armyId&&a.hp<(response.armies.find(o=>o.id===a.id)?.hp??0));
      if(struck&&i<route.length-1){lastFeedback=`Journey paused: ${named(struck.leaderId)}’s banner is under attack.`;break;}
      const danger=s.enemies.some(e=>E.distance(e,moved)<=1&&!(s.rivals.find(r=>r.id===e.faction)?.truceUntil>=s.year));
      if(danger&&i<route.length-1){lastFeedback='Journey paused: a rival is nearby. Review your next move.';break;}
    }
    const arrived=E.knowledgeView(s).armies.find(a=>a.id===armyId);
    const goal=initial.arrive||(initial.kind==='visit'?route.at(-1):null);
    selectedTile=goal&&arrived&&E.distance(arrived,goal)<=(initial.arrive?1:0)&&arrived.leaderId===commanderId?{x:goal.x,y:goal.y}:null;if(selectedTile)view?.focus(selectedTile.x,selectedTile.y,sheetLift());E.evaluatePersonalGoals(s);recordNotices(s,before.state);render();await presentMoment(before,null,shown);
  }finally{busy=false;render();if(isEnded()||(s.campaign.won&&!s.campaign.continued))campaignDialog();}
}
async function endYear(){
  if(busy||!hasCampaign()||isEnded())return;
  if(s.event){eventDialog();return;}
  if(s.expedition){expeditionDialog();return;}
  const before=transactionSnapshot(),shown=new Set();lastFeedback='';yearStart={year:s.year,gold:s.gold};busy=true;render();
  try{
    if(!E.endYear(s)){feedback(s.last||'Resolve the current decision before ending the year.');return;}
    cue('year');selectedTile=null;armySheet=false;await showBattles(shown);await view.transition(before.state,E.knowledgeView(s));render();await presentMoment(before,null,shown);
  }finally{busy=false;render();}
  if(isEnded()||(s.campaign.won&&!s.campaign.continued))campaignDialog();else{yearDialog();drift(s.year);}
}

async function handleAction(action, id, rawArg) {
  if(busy)return;
  if(firstVisit&&!['setupDialog','cardsDialog','skipCards','closeDialog','importSave','legacyImport','legacyConfirm','exportBackup','exportProfileBackup','recoverProfile','dismissCardNotice','startCampaign','quickStart','continue','recovery'].includes(action))return;

  let arg = rawArg;
  if (rawArg?.startsWith('{')) { try { arg = JSON.parse(rawArg); } catch { return; } }
  const p = id ? E.person(s, id) : null;
  if((['setTroops','retreatSelected','scout','restArmy','reinforce'].includes(action)&&appointmentForArmy(id))||(['visit','planExpedition','startExpeditionSelected'].includes(action)&&appointmentForArmy(currentArmy()?.id))) { feedback('Appointed commanders choose their own immediate actions. Revise their direction or recall them from Household.');return; }
  const guardedFamily=['chooseHeir','honor','birth','succeed','promise','resolveClaim','marry','recover','respondPoliticalThreat','memorial'];
  if(guardedFamily.includes(action)){const info=familyInfo(action,id,arg);if(!info.allowed){feedback(info.reason);return;}}
  switch (action) {
    case 'appointmentDialog': appointmentDialog(id);return;
    case 'governorDialog': governorDialog(id);return;
    case 'explorationDialog': explorationDialog(id);return;
    case 'militaryCampaignDialog': militaryCampaignDialog(id);return;
    case 'reportsDialog': reportsDialog();return;
    case 'submitDefence': {
      const urgent=$('direction-urgent')?.checked===true,budget=Number($('defence-budget')?.value),cityId=$('defence-town')?.value,priority=$('defence-priority')?.value,risk=$('defence-risk')?.value;
      const a=withKnowledge(()=>appointmentForPerson(id));
      if(!Number.isInteger(budget)||budget<Math.max(0,a?.spent||0)||budget>300||!cityId||!['town','people'].includes(priority)||!['cautious','balanced','bold'].includes(risk)){feedback('Choose an owned town and a whole-gold lifetime budget from the amount already spent up to 300.');return;}
      await mutate(()=>a?E.reviseDefence(s,a.id,{cityId,priority,risk,budget,urgent}):E.issueDefence(s,id,cityId,{priority,risk,budget,urgent}));return;
    }
    case 'submitGovernor': {
      const urgent=$('direction-urgent')?.checked===true,budget=Number($('governor-budget')?.value),cityId=$('governor-town')?.value,priority=$('governor-priority')?.value,risk=$('governor-risk')?.value;
      const a=withKnowledge(()=>appointmentForPerson(id));
      if(!Number.isInteger(budget)||budget<Math.max(0,a?.spent||0)||budget>300||!cityId||!['town','people'].includes(priority)||!['cautious','balanced','bold'].includes(risk)||a&&a.kind!=='govern'){feedback('Choose a friendly town and a whole-gold lifetime budget from the amount already spent up to 300.');return;}
      await mutate(()=>a?E.reviseDefence(s,a.id,{cityId,priority,risk,budget,urgent}):E.issueGovernor(s,id,cityId,{priority,risk,budget,urgent}));return;
    }
    case 'submitExploration': {
      const urgent=$('direction-urgent')?.checked===true,budget=Number($('exploration-budget')?.value),cityId=$('exploration-base')?.value,priority=$('exploration-priority')?.value,risk=$('exploration-risk')?.value;
      const objective={x:Number($('exploration-x')?.value)-1,y:Number($('exploration-y')?.value)-1,radius:2};
      const known=E.knowledgeView(s),a=known.appointments?.items.find(item=>item.personId===id&&item.status!=='ended');
      if(!Number.isInteger(budget)||budget<Math.max(0,a?.spent||0)||budget>300||!known.cities.some(c=>c.id===cityId&&c.owner==='you')||!['survey','discoveries'].includes(priority)||!['cautious','balanced','bold'].includes(risk)||a&&a.kind!=='explore'||![objective.x,objective.y].every(n=>Number.isInteger(n)&&n>=0&&n<known.mapSize)){feedback('Choose a friendly supply base, whole-number map coordinates and a lifetime budget from the amount already spent up to 300.');return;}
      await mutate(()=>a?E.reviseDefence(s,a.id,{cityId,objective,priority,risk,budget,urgent}):E.issueExploration(s,id,cityId,{objective,priority,risk,budget,urgent}));return;
    }
    case 'submitCampaign': {
      const urgent=$('direction-urgent')?.checked===true,budget=Number($('campaign-budget')?.value),cityId=$('campaign-town')?.value,priority=$('campaign-priority')?.value,risk=$('campaign-risk')?.value;
      const known=E.knowledgeView(s),a=known.appointments?.items.find(item=>item.personId===id&&item.status!=='ended'),target=E.issuerKnowledgeView(s,s.ruler).towns.find(c=>c.id===cityId);
      if(!Number.isInteger(budget)||budget<Math.max(0,a?.spent||0)||budget>300||!cityId||!['advance','preserve'].includes(priority)||!['cautious','balanced','bold'].includes(risk)||a&&a.kind!=='campaign'||(!a||a.cityId!==cityId)&&(!target||['you','neutral'].includes(target.owner))){feedback('Choose a known hostile settlement, campaign priorities and a whole-gold lifetime budget from the amount already spent up to 300.');return;}
      await mutate(()=>a?E.reviseDefence(s,a.id,{cityId,priority,risk,budget,urgent}):E.issueCampaign(s,id,cityId,{priority,risk,budget,urgent}));return;
    }
    case 'removeDefence': {const urgent=$('direction-urgent')?.checked===true;await mutate(()=>E.removeDefence(s,id,false,{urgent}));return;}
    case 'recallDefence': {const urgent=$('direction-urgent')?.checked===true;await mutate(()=>E.removeDefence(s,id,true,{urgent}));return;}
    case 'requestAccount': if(await mutate(()=>E.requestAccount(s,id,arg==='urgent')))feedback('Account request sent. The reply will appear only after it arrives; advance the shared schedule to dispatch it.');return;
    case 'waitSchedule': await mutate(()=>E.scheduleStep(s,{wait:true}));return;
    case 'continue': if(hasCampaign()){shell.closeAll();closeDialog({restore:false});render();if(isEnded()||(s.campaign.won&&!s.campaign.continued))campaignDialog();}return;
    case 'recovery': shell.openPanel('chronicle');return;
    case 'openRealm': closeDialog({restore:false});shell.openPanel('realm');return;
    case 'focusStory': closeDialog({restore:false});shell.openPanel('journal');$('story-panel').scrollIntoView({block:'nearest'});$('story-panel').focus({preventScroll:true});return;
    case 'openTown': closeDialog({restore:false});shell.closeAll();townScreen.open(id,{suggest:arg||null});return;
    case 'enactEdict': {const info=E.edictInfo(s,id);if(!info.allowed){feedback(info.reason);return;}await mutate(()=>E.enactEdict(s,id));return;}
    case 'resolveStory': await mutate(()=>E.resolveStory(s,id));return;
    case 'cardsDialog': cardsDialog(); return;
    case 'toggleCard': toggleCard(id); return;
    case 'dismissCardNotice': unlockNotices=[];renderCardNotices();return;
    case 'toggleGoal': goalOpen=!goalOpen;render();document.querySelector('.goal-title')?.focus({preventScroll:true});return;
    case 'showGoal': {
      const step=withKnowledge(()=>currentGoal(s)).step;if(!step?.target||busy)return;
      selectedTile={...step.target};armySheet=false;lastFeedback='';render();view?.focus(step.target.x,step.target.y,sheetLift());return;
    }
    case 'quickStart': startCampaign({rules:'core',ambition:'unify',guided:true,autoHeir:true,graceYears:3,freshMap:true,seed:freshSeed()});return;
    case 'cardOffer': if(offerWaiting())cardOffer();else cardsDialog();return;
    case 'takeCards': {
      syncCards();const hand=withKnowledge(suggestedCards);
      if(!E.observe(s,()=>E.sealLoadout(s,hand),{remote:false})){cardsDialog();return;}
      inheritancePrompt=false;unlockNotices=[];draftRuler=null;closeDialog({restore:false});lastFeedback=`${E.ruler(s).name} now carries ${hand.length} legacy cards.`;render();return;
    }
    case 'skipCards': inheritancePrompt=false;closeDialog({restore:firstVisit});render();return;
    case 'sealCards': {if(firstVisit||busy)return;syncCards();if(E.observe(s,()=>E.sealLoadout(s,[...draftCards]),{remote:false})){inheritancePrompt=false;lastFeedback='Inheritance sealed. These cards stay with this ruler until succession.';render();cardsDialog();}else feedback('Choose unlocked cards within the slot limits before sealing.');return;}
    case 'exportProfileBackup': {let raw=profileRecoveryRaw;try{raw=localStorage.getItem(PROFILE_BACKUP_KEY)||raw;}catch{}if(raw)download('banner-season-collection-recovery.json',raw,'application/json');return;}
    case 'recoverProfile': {syncCards();try{localStorage.setItem(PROFILE_KEY,JSON.stringify(cardProfile));profileBlocked=false;}catch{}if(!persistProfile()){profileBlocked=true;feedback('The collection could not be saved. Export your campaign to keep recovered cards.');}else{render();cardsDialog();feedback('Recovered cards saved. Your original backup remains available.');}return;}
    case 'closeDialog': closeDialog(); return;
    case 'personDialog': personDialog(id); return;
    case 'treeDialog': treeDialog(); return;
    case 'successionDialog': successionDialog();return;
    case 'openNotice': openLinkedNotice(id,false);return;
    case 'focusNotice': openLinkedNotice(id,true);return;
    case 'offerSettlement': {const info=E.settlementActionInfo(E.knowledgeView(s),id,arg?.kind,arg?.targetId||null);if(!info.allowed){feedback(info.reason);return;}await mutate(()=>E.offerSettlement(s,id,arg.kind,arg.targetId||null));return;}
    case 'answerDemand': {const info=E.claimantView(E.knowledgeView(s),id)?.answerInfo;if(!info?.allowed){feedback(info?.reason||'This claim cannot be answered right now.');return;}await mutate(()=>E.answerDemand(s,id));return;}
    case 'choosePersonalGoal': {const info=E.personalGoalActionInfo(E.knowledgeView(s),id,arg);if(!info.allowed){feedback(info.reason);return;}await mutate(()=>E.choosePersonalGoal(s,id,arg));return;}
    case 'claimPersonalGoal': await mutate(()=>E.claimPersonalGoal(s,id));return;
    case 'cityDialog': cityDialog(id); return;
    case 'diplomacyDialog': diplomacyDialog(id); return;
    case 'armyDialog': armyDialog(); return;
    case 'recruitDialog': recruitDialog(); return;
    // In core games a ruin holds a dungeon, so its sheet on the map takes over.
    case 'planExpedition': {const poi=s.pois.find(p=>p.id===id);if(poi?.dungeon)showPlace(poi.x,poi.y);else planExpedition(id);return;}
    case 'enterDungeon': if(await mutate(()=>E.enterDungeon(s,id,s.selectedArmy,{healers:arg==='healers'}),{response:true})&&s.expedition){selectedTile=null;render();dungeon.open();}return;
    case 'doMission': if(await mutate(()=>E.doMission(s,id),{response:true})){selectedTile=null;render();}return;
    case 'showPlace': showPlace(...id.split(',').map(Number));return;
    case 'expeditionDialog': expeditionDialog(); return;
    case 'eventDialog': eventDialog(); return;
    case 'yearDialog': yearDialog(); return;
    case 'summaryDialog': summaryDialog(); return;
    case 'campaignDialog': campaignDialog(); return;
    case 'setupDialog': setupDialog(); return;
    case 'selectArmy': if (!busy) { E.selectArmy(s, id); selectedTile = null; lastFeedback = ''; render(); } return;
    case 'focusCity': {
      const c = s.cities.find(c => c.id === id); if (!c) return;
      if(s.settings.fog&&!s.explored.includes(`${c.x},${c.y}`))return;selectedTile={x:c.x,y:c.y};closeDialog({restore:false});shell.closeAll();render();view?.focus(c.x,c.y,sheetLift());return;
    }
    case 'exportBackup': {try{const backup=localStorage.getItem(BACKUP_KEY);if(backup)download('banner-season-recovery-backup.json',backup,'application/json');}catch{}return;}
    case 'exportSave': if(firstVisit)return;download(`banner-season-year-${s.year}.json`, JSON.stringify(campaignExport(),null,2), 'application/json'); return;
    case 'downloadChronicle': download('willow-dynasty-chronicle.txt', E.campaignSummary(E.knowledgeView(s)), 'text/plain'); return;
    case 'importSave': $('import-file').click(); return;
    case 'legacyImport': {
      showDialog('legacyConfirm', 'Return to your earlier household?', '<p>This imports your original prototype family into the expanded realm. Your original save stays untouched; the current Dynasties campaign is replaced.</p><div class="dialog-actions">'+button('Export current save','exportSave')+button('Import household','legacyConfirm','',{primary:true})+'</div>', 'EARLIER PROTOTYPE'); return;
    }
    case 'legacyConfirm': {
      try { const legacy=JSON.parse(localStorage.getItem(LEGACY_KEY)); const imported=validateSave(E.migrate(legacy));syncCards();persistProfile();s=imported;view?.reset();draftRuler=null;saveBlocked=false;firstVisit=false; selectedTile=null; closeDialog({restore:false}); lastFeedback='Your earlier household has arrived in the expanded realm.'; render(); } catch { feedback('That earlier save could not be imported. The original remains untouched.'); } return;
    }
    case 'startCampaign': {
      const options={mapSize:Number($('setup-map-size').value),scenario:$('setup-scenario').value,difficulty:$('setup-difficulty').value,ambition:$('setup-ambition').value,actions:Number($('setup-actions').value),lifespan:Number($('setup-lifespan').value),fog:$('setup-fog').checked,rules:'core',autoHeir:$('setup-auto-heir').checked,graceYears:$('setup-grace').checked?3:0};
      if($('setup-map').value==='fresh')Object.assign(options,{freshMap:true,seed:freshSeed()});
      if(startCampaign(options))cardsDialog();return;
    }
    case 'chooseHeir': await mutate(()=>E.chooseHeir(s,id)); return;
    case 'honor': await mutate(()=>E.honor(s,id)); return;
    case 'birth': await mutate(()=>E.birth(s)); return;
    case 'succeed': if(await mutate(()=>E.succeed(s))){if(!isEnded()&&!(s.campaign.won&&!s.campaign.continued)){if(s.settings.guided)cardOffer();else cardsDialog();}}return;
    case 'promise': await mutate(()=>E.promise(s,id,arg)); return;
    case 'resolveClaim': await mutate(()=>E.resolveClaim(s,id,arg)); return;
    case 'marry': await mutate(()=>E.marry(s,id,arg)); return;
    case 'recover': await mutate(()=>E.recover(s,id,arg)); return;
    case 'respondPoliticalThreat': await mutate(()=>E.respondPoliticalThreat(s,id,arg)); return;
    case 'manageInitiative': {const info=withKnowledge(()=>E.initiativeView(s,id)?.actions?.[arg]);if(!info?.allowed){feedback(info?.reason||'This activity instruction is not available from the received account.');return;}await mutate(()=>E.manageInitiative(s,id,arg));return;}
    case 'memorial': await mutate(()=>E.memorial(s,id)); return;
    case 'educationSelected': await mutate(()=>E.educate(s,id,$('education-choice').value),{learning:{kind:'learning',title:`${p?.name||'A child'} begins a new lesson`,description:'A new education will shape their coming years.'}}); return;
    case 'roleSelected': {if($('role-choice').value==='Governor'&&E.systemOn(s,'appointments')){governorDialog(id,$('role-city').value||null);return;}if(withKnowledge(()=>appointmentForPerson(id))){feedback('Recall this relative before changing their role.');return;}await mutate(()=>E.assignRole(s,id,$('role-choice').value,$('role-city').value||null));return;}
    case 'heirloomSelected': {const recipient=$(`heirloom-${id}`).value,info=familyInfo('transferHeirloom',id,recipient);if(!info.allowed){feedback(info.reason);return;}await mutate(()=>E.transferHeirloom(s,id,recipient));return;}
    case 'setTroops': await mutate(()=>E.setTroops(s,id,arg)); return;
    case 'retreatSelected': await mutate(()=>E.setRetreat(s,id,Number($('retreat-threshold').value))); return;
    case 'recruitSelected': await mutate(()=>E.recruitArmy(s,$('recruit-person').value,$('recruit-city').value),{close:true}); return;
    case 'specialize': await mutate(()=>E.specialize(s,id,arg)); return;
    case 'scout': await mutate(()=>E.scout(s,id),{response:true}); return;
    case 'restArmy': await mutate(()=>E.restArmy(s,id),{response:true}); return;
    case 'reinforce': await mutate(()=>E.reinforce(s,id),{response:true}); return;
    case 'visit': await mutate(()=>E.visit(s,id),{response:true}); return;
    case 'diplomacy': await mutate(()=>E.diplomacy(s,id,arg)); return;
    case 'startExpeditionSelected': {
      const ids=[...document.querySelectorAll('[name="expedition-party"]:checked')].map(input=>input.value);
      if(ids.length<1||ids.length>3){feedback('Choose between one and three heroes for the expedition.');return;}
      if(await mutate(()=>E.startExpedition(s,id,ids),{response:true})) expeditionDialog(); return;
    }
    case 'expeditionChoice': {
      await mutate(()=>E.expeditionChoice(s,arg),{response:arg==='push'}); if(s.expedition)expeditionDialog();else closeDialog(); return;
    }
    case 'resolveEvent': {
      const ev=s.event,choice=ev?.choices.find(c=>c.id===id);
      if(await mutate(()=>E.resolveEvent(s,id),{close:true,learning:ev?.id==='childhood'?{kind:'learning',title:`${named(ev.target)} finds a calling`,description:choice?.detail}:null})&&!isEnded())feedback(`${choice.label}: ${choice.detail}`);
      return;
    }
    case 'continueCampaign': await mutate(()=>E.continueCampaign(s),{close:true}); return;
  }
}

// The part of the map no panel covers, as insets from its edges.
function clearMap(){
  const board=$('campaign-scene-host').parentElement.getBoundingClientRect(),dock=$('campaign-dock').getBoundingClientRect(),goal=$('objective').getBoundingClientRect(),tools=document.querySelector('.board-camera').getBoundingClientRect();
  return {top:Math.max(0,goal.bottom-board.top),bottom:dock.height?Math.max(0,board.bottom-dock.top):0,right:Math.max(0,board.right-tools.left)};
}
// Half the space the sheet takes, so a focused tile sits in the open map.
const sheetLift=()=>innerWidth<=600?Math.max(0,$('campaign-dock').offsetHeight-$('objective').offsetHeight)/2:0;
const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
function startCampaign(options){
  if(busy)return false;
  syncCards();persistProfile();
  s=E.fresh(options);
  E.startKnowledge(s);
  view?.reset();firstVisit=false;saveBlocked=false;selectedTile=null;armySheet=false;goalOpen=false;activeTab='household';zoom=1;
  lastFeedback=options.guided?'Tap Show me to find your first goal.':'';draftRuler=null;inheritanceRuler=s.ruler;inheritancePrompt=true;unlockNotices=[];
  closeDialog({restore:false});shell.closeAll();render();return true;
}

function selectMapTile(x,y,metadata={}){
  if(busy||!hasCampaign()||document.querySelector('dialog[open]'))return;
  if(metadata.armyId&&E.selectArmy(s,metadata.armyId)){armySheet=!selectedTile?!armySheet:true;selectedTile=null;}
  else {selectedTile={x,y};armySheet=false;}lastFeedback='';cue('tile');render();
}

// A phone has no hover, so tapping a blocked button says why it is blocked.
let pressedAt=null;
document.addEventListener('pointerdown',event=>{pressedAt={x:event.clientX,y:event.clientY};});
document.addEventListener('pointerup',event=>{
  const {clientX:x,clientY:y}=event,area=event.target.closest?.('#campaign-dock,#game-dialog');
  if(!area||busy||!pressedAt||Math.hypot(x-pressedAt.x,y-pressedAt.y)>7)return;
  const blocked=[...area.querySelectorAll('button:disabled[title]')].find(b=>{const r=b.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;});
  if(blocked?.title)feedback(blocked.title);
});

// Synchronous presentation boundary: never pass world truth to a UI reader.
personDialog=((read)=>(...args)=>withKnowledge(read,...args))(personDialog);
armyDialog=((read)=>(...args)=>withKnowledge(read,...args))(armyDialog);
cityDialog=((read)=>(...args)=>withKnowledge(read,...args))(cityDialog);
recruitDialog=((read)=>(...args)=>withKnowledge(read,...args))(recruitDialog);
appointmentDialog=((read)=>(...args)=>withKnowledge(read,...args))(appointmentDialog);
governorDialog=((read)=>(...args)=>withKnowledge(read,...args))(governorDialog);
explorationDialog=((read)=>(...args)=>withKnowledge(read,...args))(explorationDialog);
militaryCampaignDialog=((read)=>(...args)=>withKnowledge(read,...args))(militaryCampaignDialog);
reportsDialog=((read)=>(...args)=>withKnowledge(read,...args))(reportsDialog);
treeDialog=((read)=>(...args)=>withKnowledge(read,...args))(treeDialog);
successionDialog=((read)=>(...args)=>withKnowledge(read,...args))(successionDialog);
diplomacyDialog=((read)=>(...args)=>withKnowledge(read,...args))(diplomacyDialog);
planExpedition=((read)=>(...args)=>withKnowledge(read,...args))(planExpedition);
expeditionDialog=((read)=>(...args)=>withKnowledge(read,...args))(expeditionDialog);
eventDialog=((read)=>(...args)=>withKnowledge(read,...args))(eventDialog);
yearDialog=((read)=>(...args)=>withKnowledge(read,...args))(yearDialog);
summaryDialog=((read)=>(...args)=>withKnowledge(read,...args))(summaryDialog);
campaignDialog=((read)=>(...args)=>withKnowledge(read,...args))(campaignDialog);
cardOffer=((read)=>(...args)=>{syncCards();return withKnowledge(read,...args)})(cardOffer);
cardsDialog=((read)=>(...args)=>{syncCards();return withKnowledge(read,...args)})(cardsDialog);
renderCardNotices=((read)=>(...args)=>withKnowledge(read,...args))(renderCardNotices);
$('map').addEventListener('click',event=>{
  const tile=event.target.closest('[data-x][data-y]'),army=event.target.closest('[data-army]');
  if(army){const a=E.knowledgeView(s).armies.find(a=>a.id===army.dataset.army);if(a)selectMapTile(a.x,a.y,{armyId:a.id});return;}
  if(tile)selectMapTile(Number(tile.dataset.x),Number(tile.dataset.y));
});
$('map').addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){const tile=event.target.closest('[data-x][data-y]');if(tile){event.preventDefault();tile.dispatchEvent(new MouseEvent('click',{bubbles:true}));if(!$('confirm-route').disabled)$('confirm-route').focus();}}});
$('confirm-route').onclick=confirmJourney;
$('cancel-route').onclick=()=>{stopJourney=true;feedback('Stopping after the current response.');};
$('end-year').onclick=endYear;
$('commander').onclick=()=>{if(busy||!hasCampaign())return;const p=withKnowledge(currentPerson);if(p)personDialog(p.id);};
$('help').onclick=helpDialog;
$('legacy-cards').onclick=cardsDialog;
$('restart').onclick=()=>{if(busy)return;if(saveBlocked)setupDialog();else if(hasCampaign())newGameDialog();else handleAction('quickStart');};
$('menu-custom').onclick=()=>{if(!busy)setupDialog();};
$('open-army').onclick=()=>{if(busy||!hasCampaign())return;armySheet=selectedTile?true:!armySheet;selectedTile=null;render();};
$('close-sheet').onclick=()=>{if(busy)return;selectedTile=null;render();$('open-army').focus({preventScroll:true});};
$('zoom-in').onclick=()=>view?.zoom(.15);
$('zoom-out').onclick=()=>view?.zoom(-.15);
$('zoom-reset').onclick=()=>view?.resetView();
$('focus-army').onclick=()=>{if(busy||!hasCampaign())return;const army=E.activeArmy(E.knowledgeView(s));if(army)view?.focus(army.x,army.y);};
$('rotate-left').onclick=()=>view?.rotate(-Math.PI/6);$('rotate-right').onclick=()=>view?.rotate(Math.PI/6);
$('game-dialog').addEventListener('close',restoreDialogOrigin);
$('game-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
document.addEventListener('toggle',event=>{const details=event.target;if(details.matches?.('[data-fold]')){if(details.open)openFolds.add(details.dataset.fold);else openFolds.delete(details.dataset.fold);}},true);
document.addEventListener('click',event=>{
  const closer=event.target.closest('[data-close]');if(closer){if(!busy)closeDialog();return;}
  const filter=event.target.closest('[data-card-filter]');if(filter){cardFilter=filter.dataset.cardFilter;cardsDialog();return;}
  const target=event.target.closest('[data-action]');if(target&&!target.disabled)handleAction(target.dataset.action,target.dataset.id,target.dataset.arg);
});
$('import-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{
    if(file.size>2*1024*1024)throw new Error('Choose a save smaller than 2 MB.');
    const value=JSON.parse(await file.text());
    const incomingProfile=value.legacyProfile===undefined?null:E.normalizeCardProfile(value.legacyProfile);
    const imported=E.migrate(value);
    delete imported.legacyProfile;
    validateSave(imported);
    if(busy)throw new Error('Finish the current army movement before importing.');
    // Keep the imported value in memory until the player confirms replacement.
    const content=`<p>Import year ${imported.year}, generation ${imported.generation}, led by ${esc(imported.people.find(p=>p.id===imported.ruler)?.name)}?</p><p>Your current Dynasties save will be replaced. Export it first if you want to keep it.</p><p>Your collection is kept. Any unlocked cards in this import are added only when you confirm.</p><div class="dialog-actions">${button('Export current save','exportSave')}<button id="confirm-import" class="primary">Import this campaign</button></div>`;
    showDialog('importConfirm','Continue another family story',content,'IMPORT CAMPAIGN');
    $('confirm-import').onclick=()=>{syncCards();if(incomingProfile)cardProfile=E.mergeCardProfiles(cardProfile,incomingProfile);s=imported;view?.reset();draftRuler=null;saveBlocked=false;selectedTile=null;firstVisit=false;lastFeedback='Campaign imported successfully.';closeDialog({restore:false});render();};
  }catch(error){showDialog('importError','Could not import that save',`<p>${esc(error.message)}</p><p>Your current campaign has not been changed.</p>${button('Keep playing','closeDialog')}`,'SAVE IMPORT');}
});
shell=createGameShell({
  onNavigate:name=>{activeTab=name;render();},
  onAction:action=>handleAction(action),
  onSetting:settings=>{view?.setSettings(settings);},
  onInspectTile:(x,y)=>{shell.closeAll();selectMapTile(x,y);}
});
view=createCampaignView({host:$('campaign-scene-host'),svg:$('map'),notice:$('campaign-view-notice'),onTileSelect:selectMapTile,settings:shell.getSettings()});
townScreen=createTownScreen({
  getTown:id=>E.townView(E.knowledgeView(s),id),getGold:()=>Math.floor(E.knowledgeView(s).gold),getSettings:()=>shell.getSettings(),
  placement:(id,kind,tile)=>E.placementInfo(E.knowledgeView(s),id,kind,tile),removal:(id,tile)=>E.removalInfo(E.knowledgeView(s),id,tile),
  place:(id,kind,tile)=>mutate(()=>E.placeBuilding(s,id,kind,tile)),remove:(id,tile)=>mutate(()=>E.removeBuilding(s,id,tile)),choose:(id,reward)=>mutate(()=>E.chooseTownReward(s,id,reward)),
  openAffairs:id=>cityDialog(id)
});
// Rivals answer each chamber, as they do each step on the map.
const dungeonOrder=async(fn,options)=>{let result=false;await mutate(()=>{result=fn();return Boolean(result);},options);return result;};
dungeon=createDungeonScreen({
  getView:()=>E.dungeonView(s),describe:E.describe,getSettings:()=>shell.getSettings(),
  open:id=>dungeonOrder(()=>E.openDoor(s,id),{response:true}),take:id=>dungeonOrder(()=>E.takeTreasure(s,id)),leave:()=>dungeonOrder(()=>E.leaveDungeon(s)),heal:()=>dungeonOrder(()=>E.useHealers(s)),
  onClose:()=>{if(isEnded()||(s.campaign.won&&!s.campaign.continued))campaignDialog();}
});
moments=createCampaignMoments({getPreference:()=>shell.getSettings().moments,getReducedMotion:()=>shell.getSettings().reducedMotion});
battles=createBattleStage({getReducedMotion:()=>shell.getSettings().reducedMotion});
window.__bannerCampaign=Object.freeze({getState:()=>structuredClone(s),getKnowledge:()=>structuredClone(E.knowledgeView(s)),getDiagnostics:()=>({busy,hasCampaign:hasCampaign(),view:view.getDiagnostics(),moments:moments.getDiagnostics(),battle:battles.getDiagnostics(),town:townScreen.getDiagnostics(),dungeon:dungeon.getDiagnostics(),sound:audioDiagnostics(),celebration:celebrationDiagnostics()})});
window.addEventListener('pagehide',()=>{battles?.dispose();moments?.dispose();view?.dispose();shell?.dispose();});
syncCards(false);
// A guided save from before the offer existed, or one left undecided, still hears about it.
if(hasCampaign()&&s.settings.guided&&!currentCardInfo().sealed)inheritancePrompt=true;
render();shell.openMainMenu();
