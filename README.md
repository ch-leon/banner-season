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

## Prototype scope

This is a systems prototype rather than a finished commercial game. Combat is deterministic and stays on the map; art is original lightweight SVG. Lifespans are explicit and configurable. Politics and annual events use compact authored rules. Town development uses specialisations rather than a city-building grid. Expeditions are choices rather than a separate tactical battle screen. There are no live AI services, multiplayer, purchases or cloud accounts.

## Source architecture

- `dist/core.mjs`: shared state helpers and seeded randomness.
- `dist/engine.mjs`: public facade, map generation, movement/combat, NPCs, yearly integration and save migration.
- `dist/family.mjs`: character growth, family roles, succession, politics and inheritance.
- `dist/campaign.mjs`: annual events, expeditions, rival dynasties, diplomacy and campaign objectives.
- `dist/app.mjs` and `dist/index.html`: interactions, panels/dialogs and local save flow.
- `dist/map-view.mjs` and `dist/style.css`: SVG tabletop map and responsive presentation.

## Verification

Run `npm test` for the independent simulation acceptance suite. It covers connected maps, honest previews, bounded NPC actions, invalid-order/resource guards, multiple armies, succession, political outcomes, expeditions, diplomacy, saved-game validation, seeded military runs and an 80-year dynasty.

`npm run test:browser` runs the independent browser suite against a local server. This execution environment supplies Playwright and Chromium; the browser suite documents its expected paths. Later-generation browser fixtures are declared test setup, while separate simulation tests exercise long progression.

Detailed evidence and limitations are in `tests/QA-SIMULATION.md` and `tests/QA-BROWSER.md`. The implementation work contract is retained in `BUILD_CONTRACT.md`.

## Hosting

The existing private Site identity is retained in `.openai/hosting.json`. Only publish an archive from the exact source commit pushed to that Site's configured repository. Credentials must remain in session memory, never in this checkout or its history.
