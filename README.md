# Banner Season — Dynasties

A browser-local strategy prototype about a realm that persists across its heroes' lives. The expansion goal is a complete three-generation campaign, with compact playable systems from each of the eight proposed phases.

## Play locally

Run `npm run dev`, then open `http://127.0.0.1:4173`. No dependency installation or build is needed. The hosted Site uses the files in `dist/` directly.

The new campaign saves under `banner-season-dynasties-v2`. The original `banner-season-generations-v1` save is preserved and can be brought into the expanded map. JSON export/import and a downloadable chronicle are available in the interface. Progress is local to the browser/device, not cloud-synced.

## Campaign rules

- One shared year contains several army actions. Movement and battle never age characters. Rivals respond after tactical actions and finish their remaining action points before the year advances.
- Choose a destination, inspect the route or deterministic damage preview, then confirm. Paths execute one step at a time so rivals can react.
- At age 16 a child can be designated heir; at 18 they can inherit and hold adult roles. Retiring rulers can mentor the next generation.
- Naming an heir can create grievances. Adult roles, recognition, fulfilled promises and relationships affect resentment. Warnings precede rebellion, and claimants can be negotiated with.
- Rulers may welcome children through birth or adoption. Marriage creates an actual spouse and a diplomatic relationship. Heirlooms, family history and settlement deeds persist.
- Stress, injuries, quirks and recovery affect characters. Ruin expeditions use 1–3 adults and allow returning with loot or pressing deeper.
- Rival rulers age and change. Diplomacy can establish trade, peace, alliances or a temporary court ward. Rival personality affects military behavior.
- Choose a legacy, unification or prosperity ambition. Victory offers a chronicle and continuation. Three terrain scenarios and difficulty/calendar settings are available.

## Legacy cards

The card collection is saved separately under `banner-season-legacy-v1`. Unlocks remain available when starting a new campaign on the same browser/device. The collection begins with five cards and grows through in-game achievements; the card catalogue shows each locked card's condition.

Each ruler can seal an inheritance of up to **one heirloom, two teachings and one ambition**. Draft choices have no effects. Sealing activates the chosen cards for that ruler's reign; the next successor gets a fresh choice. Skipping cards is allowed. Character traits still come from personality and lived experience.

Cards change existing systems such as battle damage, forest travel, yearly income, recovery, family tension and expedition risk. Ambition cards track new achievements after being sealed and award their reward once. Selection, reload and collection reconciliation do not repeatedly grant bonuses or rewards.

New campaigns preserve the collection. Save exports include the collection so it can travel to another browser; confirmed imports merge unlocks rather than replacing newer discoveries. This is browser-local persistence, not account/cloud synchronization. Existing campaigns without card data gain a fresh choice without losing their family history.

## Living Realm phases

The Realm panel now links yearly planning with the dynasty’s long-term home:

- **Town projects:** each settlement has two building slots and one construction queue. Projects take two year transitions to complete, pause under occupation and remain through succession. Markets improve income; granaries provide income and protect against poor conditions; infirmaries improve nearby annual army healing; watch posts strengthen local defence and garrison recovery.
- **Yearly conditions:** the current conditions and the next year’s forecast are visible. Harvests improve town income; drought and harsh winter reduce it modestly. Conditions never spend movement points or age heroes during actions.
- **Council edicts:** spend one court decision to choose prosperity, defence or care. The choice is locked for that year and applies when the year advances. The next year allows a fresh choice.
- **Multi-year stories:** three authored arcs offer branching decisions and follow-ups two years after the first choice. Pending choices can wait while the campaign continues. Their progress and outcomes survive succession and save/reload.

Existing version-2 campaigns initialize the new systems without rebuilding the map, erasing family history or resetting the card collection. Completed projects belong to their towns; only towns you currently own provide their bonuses.

## Prototype scope

This is a systems prototype rather than a finished commercial game. Combat is deterministic and stays on the map; art is original lightweight SVG. Lifespans are explicit and configurable. Politics and annual events use compact authored rules. Town development combines specialisations with two building slots per town rather than a city-building grid. Expeditions are choices rather than a separate tactical battle screen. There are no live AI services, multiplayer, purchases or cloud accounts.

## Source architecture

- `dist/core.mjs`: shared state helpers and seeded randomness.
- `dist/engine.mjs`: public facade, map generation, movement/combat, NPCs, yearly integration and save migration.
- `dist/family.mjs`: character growth, family roles, succession, politics and inheritance.
- `dist/campaign.mjs`: annual events, expeditions, rival dynasties, diplomacy and campaign objectives.
- `dist/cards.mjs`: permanent card catalogue/profile, per-ruler inheritance, unlocks, derived bonuses and ambition progress.
- `dist/realm.mjs`: town projects, annual conditions, council edicts and their derived effects.
- `dist/stories.mjs`: authored multi-year story branches, readiness, outcomes and validation.
- `dist/app.mjs` and `dist/index.html`: interactions, panels/dialogs and local save flow.
- `dist/map-view.mjs` and `dist/style.css`: SVG tabletop map and responsive presentation.

## Verification

Run `npm test` for the independent simulation acceptance suite. It covers connected maps, honest previews, bounded NPC actions, invalid-order/resource guards, multiple armies, succession, political outcomes, expeditions, diplomacy, saved-game validation, seeded military runs and an 80-year dynasty.

`npm run test:browser` runs the independent browser suite against a local server. This execution environment supplies Playwright and Chromium; the browser suite documents its expected paths. Later-generation browser fixtures are declared test setup, while separate simulation tests exercise long progression.

Detailed evidence and limitations are in `tests/QA-SIMULATION.md` and `tests/QA-BROWSER.md`. The implementation work contract is retained in `BUILD_CONTRACT.md`.

`npm run test:cards` verifies card quotas, persistent unlocks, ambition reward idempotence, succession and effects. `npm run test:browser:cards` checks the collection, inheritance and cross-campaign save flows through the browser. Card design and API rules are in `CARDS_CONTRACT.md`.

`npm run test:realm` and `npm run test:browser:realm` verify the Living Realm expansion. The work contract is in `REALM_CONTRACT.md`; independent evidence is in `tests/QA-REALM.md` and `tests/QA-REALM-BROWSER.md`.

## Hosting

The existing private Site identity is retained in `.openai/hosting.json`. Only publish an archive from the exact source commit pushed to that Site's configured repository. Credentials must remain in session memory, never in this checkout or its history.
