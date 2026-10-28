# Legacy cards — implementation contract

User approves incorporating/testing persistent card unlocks across NEW games with limits by card type. Build a focused collection/loadout system, not draw/discard combat hands. Existing private Site and user authorization for source credential sync/publication persist. No subagent may publish or commit.

## Ownership
- world_engine: new dist/cards.mjs + engine/family/campaign integration. Own these four files only. Core helpers may be read, root owns any core edits.
- game_ui: app.mjs, index.html, style.css card collection/loadout/persistence UI.
- simulation_qa: tests/cards.test.mjs + independent test/review, no implementation edits.
- browser_qa: tests/cards-browser.mjs + desktop/mobile/browser integration review after UI ready, no implementation edits.
- root: source sync, integration checks, documentation, packaging/publication.

## Product rules
- Persistent browser profile separate from campaign key: `banner-season-legacy-v1`. Contains permanent unlocked catalog IDs and unlock provenance. New campaign resets campaign only; NEVER erases collection. Original v1 and Dynasties v2 saves preserved/migrate smoothly.
- A ruler may seal a loadout of **1 heirloom, 2 teachings, 1 ambition**. No duplicates. All optional slots, but at least one card to seal. UI clearly states slots/limits/why locked. Draft selection has NO gameplay effects. Confirm **Seal inheritance** to apply for this ruler; no switching until next succession. Playing without cards remains possible, no forced modal on every action.
- Every succession opens a fresh choice for the new ruler, old ruler's cards stop affecting play. Keep an inspectable archive of prior rulers' chosen cards. Newly unlocked cards can be used by the current ruler if their inheritance is still unsealed, or by a successor/new game after sealing. Sealing is the commitment boundary. No stat mutation on equip; derive effects to avoid stacking/reload/swap exploits.
- Initial collection has 1 heirloom, 3 teachings, 1 ambition, so a genuine first-game choice exists. Target ~15 authored cards total (4 heirlooms,7 teachings,4 ambitions; adjust count if needed for cohesive gameplay). Every card has a functional effect, condition and concise lore. No empty marketing cards.
- Unlocks come from real game evidence: shrine/watchtower/caravan, expedition return, capture, army veteran, fulfilled promise, governorship, marriage/alliance, succession, campaign win. Some should be earnable within first 2–3 years. Catalog shows exact unlock condition when locked.
- Ambition cards baseline relevant counter at seal, have visible progress and once-per-ruler reward. Must require new achievement AFTER sealing (e.g. capture a town, earn income over years, complete a quest/expedition, keep peace for years), not immediately pay out for preexisting world conditions. Prefer simple verified counters tracked by hooks. Rewards modest; completing earns permanent cards too where relevant.
- Existing character traits remain intrinsic; not a selectable card type this pass. Cards should complement army/family builds, not overwrite personality.
- Heirloom cards use distinct names from existing physical s.heirlooms to avoid confusing existing Willow Standard transfer mechanic. Existing earned heirloom items remain functional.

## Shared card state and API (all from cards.mjs, facade reexports)
`CARD_LIMITS={heirloom:1,teaching:2,ambition:1}`
`CARD_CATALOG`: array {id,name,type:'heirloom'|'teaching'|'ambition',effect:string,unlock:string,lore:string,starter:boolean,icon:string}. Stable IDs. All data safe plain strings.
profile: {version:1,unlocked:[cardId],discoveries:{[id]:{year:number,generation:number,ruler:string,reason:string}}}. Pure serializable. Metadata validation must be bounded; unknown ids filtered. Initial starters guaranteed.
s.legacy: {version:1,unlocked:[ids],loadouts:{[rulerId]:{cards:[ids],sealed:boolean,year:number,generation:number,baseline:object,claimed:[ids]}},counters:object}. May extend with safe fields. s.legacy.unlocked is a campaign-local mirror so engine can validate choices without DOM/profile coupling. profile merging retains all earned cards; campaign backup carries collection snapshot. No localStorage in simulation modules.
Exports:
- `freshCardProfile()` -> starters profile
- `normalizeCardProfile(raw)` -> normalized profile, throw for invalid structure/version; filter unknown IDs. If omitted/null returns fresh. No reset from parsing error in UI: preserve raw backup, explain.
- `mergeCardProfiles(a,b)` -> UNION, no loss on imported older save; don't mutate inputs.
- `ensureLegacy(s, profile=null)` -> initialize legacy for old saves, merge unlocked mirror, ensure current ruler draft exists (cards default [] or previous suggestion but unsealed), return legacy.
- `reconcileCards(s,profile)` -> {profile,unlocked:[cardObjects]} checks unlock conditions, updates profile+campaign mirror and logs new unlocks once; derive profile from local+save mirror. Must be idempotent. UI calls after gameplay changes, load, before save/start/import/export. Does not seal automatically or pay duplicate rewards.
- `loadoutInfo(s)` -> {rulerId,cards:[ids],sealed:boolean,limits,reason:string}. Current ruler only.
- `sealLoadout(s,ids)` -> boolean validates play/live ruler/known unlocked/type limits/unique once per ruler, captures ambition baseline then seals; no profile arg (uses mirror).
- `cardModifiers(s, personId=s.ruler)` -> documented numeric effects defaults0. Only active sealed ruler benefits combat/AP/terrain; realm benefits active ruler only. Agent coordinate exact fields internally. UI displays catalog effect string, no coupling fields needed.
- `cardAmbitionProgress(s)` -> null|{id,title,detail,current,target,complete,claimed,reward:string} current ruler's ambition. Progress pure; payouts in explicit card hooks, not UI rendering.
- `recordCardEvent(s,kind,detail={})` -> increments counters for capture, expedition return, promise, etc + checks one-time ambition payout; engine/family/campaign action integration owns calls.
- `applyCardYear(s)` -> realm/year effects once per actual year; guards repeated calls; called in engine endYear after family succession and income. Need track current generation legacy appropriately after automatic succession.

Engine integration responsibilities: fresh & migrate ensureLegacy; migrate validates legacy structure if present, restores default if absent, rejects malicious counters/loadouts. Do not store computed bonuses in attrs or base AP permanently. Preview and actual combat share modifiers. Ruler AP bonus via yearly refresh/seal if granted? Prefer avoid AP card for this pass unless exact no-reseal guard, need no budget inconsistency. Good concrete effects: +attack, −damage, forest travel discount, +annual gold, recovery, diplomacy/resentment relief, expedition risk reduction. Cards activate only after seal; UI explicitly explains per-ruler lock.

UI:
- Discoverable **Legacy cards** button (header or household), unlocked count, visual typed cards and locked silhouettes with readable conditions.
- Filter All/Heirlooms/Teachings/Ambitions; slots/counters and draft selection, confirm button. Clear compact card appearance suited jade/cream/gold, keyboard/buttons mobile.
- New-game setup shows collection preserved, opens card choice after Start. Can skip. New successor prompt/button easy to find; never auto-seal.
- Brief unlock notices with card names and collection link; don't interrupt tactical responses. Catalog displays what caused unlock. Current ruler loadout summary + ambition progress.
- profile persisted separately, merge before replacing game, save export includes OPTIONAL `legacyProfile` snapshot alongside existing state (remain plain v2 so older tests work), import validates then UNION profile only on confirmed import. Import old save never erases unlocked collection. Provide collection export/import or at minimum campaign export includes profile; explain browser-local across games.
- Corrupt profile should not crash or silently erase data; retain backup and allow recovery export. Preserve existing corrupt-game-save flow.

Acceptance: slot limits/duplicates/locked cards rejected with no mutation; effects match preview; no bonus stacking or reward repeat through reconcile/reload/import; new ruler resets choices while old cards stop effects; successful unlock persists through new campaign/reload and old-save import; starter choices/locked conditions accessible; export includes profile; responsive UI, all previous tests pass. Root private publish once verified.
