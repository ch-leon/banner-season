# Tonight's goal: Banner Season — Dynasties

A complete, playable three-generation campaign with compact implementations of all eight proposed phases. Pure browser-local game. No live AI/API, dependencies or accounts. Preserve hosting identity and original v1 save key. New state/version/key v2. Readable vanilla ES modules, semantic responsive UI, SVG map. No agent may publish, git commit or mutate hosting config except root.

## Ownership
- root: core.mjs, campaign.mjs (events, expeditions, rival dynasties, objectives), integration/release.
- world engine agent: engine.mjs (facade plus map/army simulation); do not edit other module files.
- family agent: family.mjs (all family/roles/politics/legacy actions and yearly lifecycle).
- UI agent: app.mjs and index.html; owns interaction/render orchestration, save/import/export, modals/panels.
- visual agent: style.css and map-view.mjs; export renderMap(s, options) => SVG markup string. Coordinate DOM with UI.
- independent QA agents: tests/ and QA findings, no implementation mutations without root coordination.

## Common state (all fields JSON-safe)
version:2; year:1; generation:1; gold:60; court:3; ruler:'hana'; heir:null; nextId:10; lastBirth:-4; rng:integer; settings:{scenario:'valley'|'highlands'|'crossroads',difficulty:'gentle'|'standard'|'hard',ambition:'legacy'|'unify'|'prosper',actions:8,lifespan:72,fog:true}; mapSize:11.
map:[{x,y,terrain:'plain'|'forest'|'mountain'|'water',road:boolean}]; explored:['x,y']; selectedArmy:'willow'.
armies:[{id,leaderId,x,y,hp:0..100,ap,troops:{spear,bow,horse},veteran:0,retreatAt:25}]; enemies same positional/hp/ap/troops fields plus {id,faction,name}; no separate s.army.
cities:[{id,x,y,name,owner:'you'|'neutral'|'cedar'|rebelId,guard,specialty:'balanced'|'fortress'|'trade'|'training',governorId:null,history:[],founder:string}].
people:[{id,name,age,parent:null|string,spouse:null|string,trait:'Ambitious'|'Thoughtful'|'Spirited'|'Steadfast',attrs:{leadership,martial,stewardship,diplomacy},role:'Ruler'|'Child'|'Commander'|'Governor'|'Diplomat'|'Mentor'|'Rebel'|'Deceased',resentment:0..100,grievances:[],ambition:string,education:'leadership'|'martial'|'stewardship'|'diplomacy',stress:0..100,injury:0,quirks:[],deeds:[],bonds:{},warned:false,promise:null|{type,due,fulfilled}}].
rivals:[{id:'cedar',name:'House Cedar',ruler:{name,age,trait},heir:{name,age},relation:-25,truceUntil:0,goal:string}].
pois:[{id,type:'ruin'|'shrine'|'watchtower'|'caravan',x,y,name,done:false}]; expedition:null|{poiId,armyId,party:[personId],depth,loot}; quests:[{id,title,description,done:false,reward}].
log:[{year,text,type}]; last:string; lastBattle:null|{x,y,attacker,defender,dealt,received,outcome}; lastNpc:[]; yearReport:[]; event:null|{id,title,text,choices:[{id,label,detail}]}.
heirlooms:[{id,name,holderId,bonus,history:[]}]; traditions:{valor:0,care:0,craft:0}; memorials:[]; milestones:[]; campaign:{won:false,ended:false,continued:false,reason:''}; no s.over/s.won. campaign.ended disables mutations except continue/new game.

## core.mjs root provides (no imports from other game modules)
export clamp(n,min=0,max=100), rnd(s), uid(s,prefix='id'), note(s,text,type='story'), person(s,id), ruler(s), living(s), distance(a,b) Chebyshev, activeArmy(s), atCity(s,x,y), tile(s,x,y), isBlocked(s,x,y), ownedCities(s), canPlay(s), spendCourt(s,cost=1), normalizePerson(p) defaults.

## engine.mjs public API (UI imports * as E)
export SIZE=11, fresh(settings={}), migrate(old), terrain(s,x,y), tileCost(s,x,y), legal(s,x,y,armyId=s.selectedArmy), actionCost(s,x,y,armyId), pathTo(s,x,y,armyId) => [{x,y,cost}] excluding origin or []; reachable(s,armyId) => [{x,y,cost}]; preview(s,x,y,armyId) => null|{kind:'move'|'attack'|'visit',cost,title,detail,dealt?,received?,path:[]}; act(s,x,y,armyId) => boolean executes adjacent SINGLE action only; npc(s) => descriptive array of enemy actions; endYear(s) => boolean.
export selectArmy(s,id), recruitArmy(s,personId,cityId), reinforce(s,armyId), setTroops(s,armyId,type) (type='balanced'|'spear'|'bow'|'horse'), setRetreat(s,armyId,threshold), specialize(s,cityId,specialty), scout(s,armyId), restArmy(s,armyId).
All mutations return boolean and fail without spending resources. Reasons/costs should be visible in UI; action success uses core.note.
Facade reexports all family and campaign named exports + core ruler/person/activeArmy/ownedCities/distance.
fresh initializes generic state/map/armies/cities then calls initFamily(s), initCampaign(s). family init establishes Hana 42, Ren 19, Aki 16, Yui 10 and root army leaderId hana.
endYear: finish enemy actions safely (bounded); increment year once; call yearFamily(s) then yearCampaign(s); refresh army AP and heal, city income and court reset; build yearReport from logs this year; respect campaign.ended. All people age only in yearFamily.
Map seed/scenarios should alter terrain, ensure cities/passages reachable, seeded generator. Default villages and Cedar Keep preserve original aesthetic. Explicit truce uses rival.truceUntil >= s.year. At war otherwise. Combat deterministic previews, terrain defense and composition counters; no random death in combat, injury/retreat instead.

## family.mjs public API
initFamily(s); yearFamily(s); children(s,parentId=s.ruler) => living children incl roles; chooseHeir(s,id); honor(s,id); birth(s); succeed(s,forced=false); educate(s,id,attribute); assignRole(s,id,role,cityId=null); promise(s,id,type='estate'); resolveClaim(s,id,choice='pardon'|'exile'|'grant'); marry(s,id,alliance='cedar'); recover(s,id,activity='rest'|'festival'|'training'); transferHeirloom(s,itemId,personId); memorial(s,personId).
Family agent can append player armies for assignRole Commander or defer to engine recruitArmy, coordinate. Prefer assignRole Commander sets role only; engine recruitArmy verifies and creates. Governor assigns city governorId. Mentor/Diplomat affect year bonuses. Rebel creation appends s.enemies after warning; canonical faction='rebel-'+person.id. Every named role materially affects game. Promise fulfillment must happen; no decorative-only effects.

## campaign.mjs root public API
initCampaign(s); yearCampaign(s); resolveEvent(s,choiceId); visit(s,poiId,armyId=s.selectedArmy); startExpedition(s,poiId,partyIds,armyId=s.selectedArmy); expeditionChoice(s,choice='push'|'return'); diplomacy(s,rivalId,action='trade'|'truce'|'alliance'|'hostage'); continueCampaign(s); objectiveProgress(s) => {title,detail,current,target}; campaignSummary(s) => string.
Annual authored event choices include childhood, bonds, recovery, promises, tactical resources; choices have concrete effects. One event at a time, endYear can require resolution. Ruin expedition party limited 3, move to adjacent POI to enter, spend AP. Party risks injury/stress, can return loot. Traits/quirks acquired. Rivals age/succeed, change goal, diplomatic effects; their armies remain engine-owned. Three-generation ambition win on reaching generation 3 AND current ruler age>=30; unify all initial cities; prosper 250 gold + 3 towns. On win show chronicle and permit continuation. Defeat only no army/home or no succession, avoid dead ends.

## UI and map renderer contract
App provides main map <svg id=map viewBox='0 0 900 650'>, options to renderMap: {preview:null|E.preview(...),selectedTile:null|{x,y},reachable:[...],busy:false}; SVG elements data-x/data-y for tiles, data-army for own army if needed; accessible labels. Tile click SELECTS/preview; explicit action button confirms. Multi-tile path travels one step at a time, each step followed by NPC and cancellation if interrupted by danger. Map interactive keyboard and zoom controls. App owns events/listeners and imports renderer.
Index/app/style agents coordinate selectors directly. UI should cover Map, Household, Realm/Diplomacy, Chronicle plus contextual dialogs for person detail, year report, expedition, setup, campaign end. No dead buttons. Show real cost/requirements and disabled reasons. No excessive implementation jargon to player. Save version 2 separately; retain v1 and offer import via E.migrate, JSON export/import guarded. Campaign setup scenario/difficulty/ambition; balance settings actions/lifespan. Reuse muted jade/cream/gold visual direction, mobile accessible.

## Acceptance
Playable complete multi-generation loop, actions don't age, AI doesn't gain extra actions, honest previews, valid save/reload, no RNG exploit, no invalid dead leaders/duplicate governor assignments, resolve revolt warning/prevention/revolt/negotiation, descendants can form own family, map objectives/POIs work, three scenarios connected, desktop/mobile no console errors, independent engine/long-run and browser QA. Root handles integration and private publication only after checks.
