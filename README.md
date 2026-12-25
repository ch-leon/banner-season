# Banner Season — Dynasties

A browser-local strategy prototype about a realm that persists across its heroes' lives. The expansion goal is a complete three-generation campaign, with compact playable systems from each of the eight proposed phases.

## Play locally

Run `npm run dev`, then open `http://127.0.0.1:4173`. No dependency installation or build is needed. The hosted Site uses the files in `dist/` directly.

The new campaign saves under `banner-season-dynasties-v2`. The original `banner-season-generations-v1` save is preserved and can be brought into the expanded map. JSON export/import and a downloadable chronicle are available in the interface. Progress is local to the browser/device, not cloud-synced.

## Campaign interface

**Play** starts a guided campaign at once: no form and no card screen. Every guided game grows a new map, names an heir when none is ready, shows its first goals one at a time, and keeps rivals at home for the first three years unless you strike them. **Custom game** opens the full setup, including the classic map and the original strict rules. The opening aids are stored with a campaign, so older saves play exactly as before.

The 3D map fills the screen. Year, gold and court decisions sit above it; Family, Towns, More and End year sit below it. One sheet over the map shows either your banner or the tile you tapped, and **Orders** opens the banner's actions. Tapping a town, landmark or rival that is too far away offers a march towards it. A pin marks the current first step on the map, or points to it from the edge. An attack shows its result and its risk; the numbers fold away below. The year in review leads with the treasury and the news that matters, and the yearly choice is one tap. In a guided game, legacy cards are first offered after your first deed earns one. More holds the Journal, Diplomacy and Chronicle. Family lists the ruler, the succession and every relative; responsibilities, adult activity and legacy cards fold away below. The menu contains Continue, New game, Custom game, the permanent card collection, settings, help, and save import/recovery. The Journal gathers annual events, expeditions, stories, nearby landmarks, and objectives.

The 3D map renders the actual saved campaign, including fog of war, visited landmarks and multiple armies. Map movement and rival responses animate without changing the yearly rules. Fights play out as ranks of spears, bows and horses, with 2× speed and Skip, and end on a card showing losses and rewards. Other events, such as childhood learning, can show skippable scenes. Settings offer all moments, important ones (the default: battles, captures, successions and revolts), or no automatic moments, plus reduced motion. A 2D map can be selected at any time and also takes over if WebGL fails; it uses the same campaign state. Keyboard tile inspection is available from the map controls.

Drag with one finger or a mouse to pan the 3D map, pinch or scroll to zoom, and tap to inspect a tile. A drag or pinch never selects a destination or issues an order. The target button focuses the selected hero; rotation remains on the separate arrow buttons. With the map focused, arrow keys pan, plus/minus zoom, and Home resets the camera.

New campaigns offer **Standard (11×11)** and **Large (17×17)** maps. Standard preserves the existing layouts; Large spreads towns, roads and landmarks across a larger country. Existing saves keep their size. Large maps initially focus on the selected hero and retain readable tile scale; pan to explore the rest. Annual movement points are unchanged, so this option is a navigation and journey-pacing test, not a finished balance pass.

Presentation settings use `banner-season-ui-v1`. Opening the collection before starting a campaign does not create a campaign save. Existing saves and collection unlocks remain compatible, and successful new-game/import flows return directly to play.

## Core rules and the race for the valley

New games use the **core** rules, stored as `settings.rules`. Saves without that setting load as `classic` and keep every system they started with.

- **Eight towns.** Hold six before a rival house does. The other ambitions remain in Custom game; three generations also asks for four towns.
- **Every town teaches something** while you hold it, such as stronger bows or cheaper reinforcements. Tap a town to see its gift before attacking.
- **Rivals race you.** Houses take villages, raise banners as they grow, and win at six towns, at least two years after a warning.
- **Peace buys time.** Each treaty with a house costs more than the last, and a house at peace still takes villages.
- **Walls matter.** A banner inside your own town is sheltered while its garrison stands. Taking a town leaves some of your strength behind.
- **A fallen ruler is not a fallen family.** The heir gathers the survivors at a friendly town and the fighting stops for that year.

Delayed reports, independent appointments, strain illness, political plots and adult activities are paused in core games. Each has a switch in `dist/rules.mjs`. The numbers for the race are in one table in `dist/valley.mjs`.

A town that reaches level 2, 3 or 4 offers two rewards and you keep one: a toll gate or a war chest, stone walls or a drill yard, a guildhall or veterans. The pick waits as long as you like. Yearly rewards stay with the town if it is captured. Their numbers are in `dist/town-rewards.mjs`, and `npm run balance -- 40 rewards` checks that neither side of a pair wins clearly more often.

`npm run balance` plays full campaigns with five scripted players on 40 maps per difficulty and checks them against targets. Scripts expose weak numbers; they do not show whether the game is fun.

## Separate 3D art preview

Open `preview-3d.html` locally, or use **Visit the separate 3D art study** in the main menu. This is a separate, temporary playground for the first low-poly art direction. It uses the existing game rules for tile movement, action points, combat forecasts, rivals and yearly aging. Its map, family and treasury live only in memory: reload/reset starts fresh, and the campaign/card save keys are never read or written. Only presentation preferences use `banner-season-3d-preferences-v1`.

Select a tile, review the route or damage, then confirm. The nearby raiders provide an immediate battle. Drag to pan, pinch or scroll to zoom, use the buttons to rotate, or inspect coordinates from **Moments & settings**. The menu also contains three manually playable event scenes: battle, city capture and a child learning. Actual battles, ownership changes and childhood decisions can trigger those presentations during preview play. Every scene is skippable; **Important moments only** shows captures, and **Keep me on the map** suppresses automatic scenes. Manual samples remain available. Reduced motion uses immediate movement and still scene compositions.

The scene uses original procedural meshes and simple articulated characters rendered through Three.js. Models are shared by the campaign, art preview and vignettes, with independent resource ownership. It is an early art/animation study, not a finished asset library. The separate preview has no family-management, construction or expedition menus; those are available in the main campaign. Rendering requires WebGL2; unsupported devices receive a return-to-campaign fallback.

Runtime assets are local. `dist/vendor/three.module.js` is the unmodified minified ESM build of **Three.js 0.170.0**, obtained from its npm package. Its MIT license is included as `dist/vendor/THREE-LICENSE.txt`. No CDN or font request is required to play.

- `dist/models-3d.mjs`: original geometry, materials and articulated hero animations.
- `dist/scene-3d.mjs`: map rendering, picking, camera, movement and graphics lifecycle.
- `dist/vignettes-3d.mjs`: reusable event compositions and animations.
- `dist/preview-3d.mjs`: isolated preview state, controls and presentation preferences.
- `dist/preview-3d.html` / `preview-3d.css`: bounded desktop/mobile preview interface.

Run `npm run test:browser:3d` against the local static server for the independent preview checks. Evidence and limits are in `tests/QA-3D.md`; implementation ownership and interfaces are in `THREE_D_CONTRACT.md`.

## Campaign rules

- New campaigns use **ruthless mortality**, independently of enemy difficulty. Army defeat kills the commander. A damaging exchange leaving 1–25 strength has a 45% immediate death risk, shown in the combat forecast. Serious wounds can kill at year end; active rest reduces that danger before passive annual healing. Deep ruin traps can also kill. Death is permanent.
- Name an **available adult successor** before risking the ruler. Eligible adult household members outside the direct line may inherit; direct children can be designated at 16 but inherit only from 18. Current and former rulers cannot be named again. Without an eligible named successor, ruler death ends the dynasty. Old saves without mortality settings retain their earlier survival rules. A separate Chill mode is future work.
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

## Family, succession and yearly decisions

The Family panel opens a **Succession council**. After naming an heir, offer a passed-over sibling a ceremonial title, an unassigned governorship or an heirloom held by the ruler. Grants take effect immediately and cost a court decision plus any displayed gold cost. Each relative can receive one settlement from a ruler. Traits and relationships affect their reaction; retaining the grant and passing the banner to the agreed heir secures support. Changing the heir or withdrawing the grant can create a broken-settlement grievance. The council is optional: ordinary succession remains available.

Discontented relatives now make specific petitions for recognition, an estate or an heirloom. Their character page shows supporters, demands and the next review. An unanswered petition becomes an ultimatum, adds resentment and grows support; a warned claimant may eventually revolt. Meeting a demand transfers real resources or responsibilities. Existing reconciliation, land grants and exile remain available after rebellion.

Character pages offer one lifelong **personal goal** from age six, with adult requirements for governorships and expeditions. Choosing costs one court decision. Goals cover earning a governorship, gaining two points in the chosen education skill, returning from a ruin after two chambers, or improving a bond with the ruler by twenty points. Progress starts after selection. A completed goal can be celebrated once for the displayed attribute bonus, reduced resentment and a permanent deed; it cannot be replaced or repeatedly claimed.

The year report and Journal contain linked notices for family developments, learning, projects, ownership changes, claims and completed goals. Up to three unread notices appear beside the map objective. A town alert focuses its location; other links open the related character or management panel. Read state persists. Hidden enemy locations are not disclosed, and resolved petitions and claimed goal reminders stop appearing as outstanding alerts.

New campaigns can choose **A realm worth inheriting**, the stewardship objective. Complete a building in each of two friendly towns, pass those holdings through an actual succession, then retain both through a later annual review. Losing either inherited town breaks qualification even if it is immediately recaptured; another succession can establish a new inheritance. Existing conquest, prosperity and three-generation objectives retain their conditions. This objective is an optional pacing experiment.

Town names, ownership captions and landmark symbols make the map easier to read. Zooming in reveals more label detail. Dashed borders indicate the visible influence around discovered settlements; they do not add territorial ownership rules. Labels and borders respect fog and leave touch gestures available to the map.

## Living Realm phases

The Realm panel now links yearly planning with the dynasty’s long-term home:

- **Towns you build:** enter a town to place buildings on a 5 × 5 plot. Placing costs gold only and takes effect at once. Neighbours that share an edge raise each other’s income: markets like houses, houses like gardens, fields like the pond, workshops like woodland and granaries like fields. Towns grow a level at 3, 7 and 12 buildings, opening more land. Villagers walk the lanes and coins show each building’s real yearly income. Captured towns keep their buildings.
- **Yearly conditions:** the current conditions and the next year’s forecast are visible. Harvests improve town income; drought and harsh winter reduce it modestly. Conditions never spend movement points or age heroes during actions.
- **Council edicts:** spend one court decision to choose prosperity, defence or care. The choice is locked for that year and applies when the year advances. The next year allows a fresh choice.
- **Multi-year stories:** three authored arcs offer branching decisions and follow-ups two years after the first choice. Pending choices can wait while the campaign continues. Their progress and outcomes survive succession and save/reload.

Existing version-2 campaigns initialize the new systems without rebuilding the map, erasing family history or resetting the card collection. Completed projects belong to their towns; only towns you currently own provide their bonuses.

## Prototype scope

This is a systems prototype rather than a finished commercial game. Combat damage is deterministic and resolves on the map, with optional presentation scenes; new campaigns add seeded fatality rolls with visible risk. Art uses original procedural 3D models and an SVG fallback. Old-age limits are explicit and configurable, but danger can kill earlier. Politics and annual events use compact authored rules. Town development combines specialisations with a small building plot per town. Expeditions are choices rather than a separate tactical battle screen. There are no live AI services, multiplayer, purchases or cloud accounts.

Balance remains provisional: a terrain-aware test planner can complete standard conquest in years 3–4, before succession matters. The legacy objective has been completed through three generations using ordinary earned resources. Human playtesting should guide conquest pacing and incentives to continue the dynasty.

## Source architecture

- `dist/core.mjs`: shared state helpers and seeded randomness.
- `dist/engine.mjs`: public facade, map generation, movement/combat, NPCs, yearly integration and save migration.
- `dist/family.mjs`: character growth, family roles, succession, politics and inheritance.
- `dist/mortality.mjs`: pure combat, wound and expedition death forecasts shared by the engine and interface.
- `dist/campaign.mjs`: annual events, expeditions, rival dynasties, diplomacy and campaign objectives.
- `dist/cards.mjs`: permanent card catalogue/profile, per-ruler inheritance, unlocks, derived bonuses and ambition progress.
- `dist/town-rules.mjs`: town plots, the building and level tables, neighbour bonuses and tile forecasts. All town balance numbers live here.
- `dist/town-screen.mjs`, `town-scene.mjs` and `town.css`: the full-screen town, its 3D plot with villagers and coins, and the flat fallback.
- `dist/realm.mjs`: town orders and saves, annual conditions, council edicts and their derived effects.
- `dist/stories.mjs`: authored multi-year story branches, readiness, outcomes and validation.
- `dist/personal-goals.mjs`: individual goal selection, structured progress and once-only celebrations.
- `dist/notices.mjs`: bounded, persistent, linked outcome notices with fog-safe generation.
- `dist/app.mjs` and `dist/index.html`: interactions, panels/dialogs and local save flow.
- `dist/game-shell.mjs` / `game-shell.css`: full-screen game layout, menus, management navigation and presentation settings.
- `dist/campaign-view.mjs`: campaign-to-3D adapter, movement transitions and automatic SVG fallback.
- `dist/campaign-moments.mjs`: optional event presentation with no simulation or save ownership.
- `dist/battle-record.mjs`: in-memory record of fights the player can see; never saved.
- `dist/battle-plan.mjs`: splits a resolved fight into bow, horse and spear rounds that add up to the rules' result.
- `dist/battle-scene-3d.mjs` / `battle-stage.mjs` / `battle.css`: the battlefield, and the bars, controls and result card around it.
- `dist/map-view.mjs` and `dist/style.css`: SVG tabletop map and responsive presentation.

## Verification

`npm run test:mortality` covers fatal battles and wounds, immediate inheritance, heir eligibility, permanent loss after victory, expedition fatalities and save compatibility. `npm run test:browser:mortality` checks actual attack/rest flows, risk information, succession and campaign-loss UI, reload and mobile bounds. Model checks are included in `npm test`; evidence and provisional balance limits are in `tests/QA-MORTALITY.md`.

The next phases and stable task IDs are in [DYNASTY_ROADMAP.md](DYNASTY_ROADMAP.md): independent appointments, delayed reports, household initiative, landless progression, three campaign origins and consequences across generations. Only the mortality foundation is implemented in this branch; the roadmap distinguishes follow-up tasks and research from shipped behaviour.

Run `npm test` for the independent simulation acceptance suite. It covers connected maps, honest previews, bounded NPC actions, invalid-order/resource guards, multiple armies, succession, political outcomes, expeditions, diplomacy, saved-game validation, seeded military runs and an 80-year dynasty.

`npm run test:browser` runs the independent browser suite against a local server. Use the Node version in `.node-version`, run `npm ci --ignore-scripts`, then `npx --no-install playwright install --with-deps chromium`. Start `npm run dev` in another terminal. Browser tests use the locked Playwright browser by default; `CHROMIUM_PATH` optionally selects an installed Chromium. Later-generation browser fixtures are declared test setup, while separate simulation tests exercise long progression.

GitHub Actions runs all deterministic model checks, module syntax, changed-line whitespace and every browser suite on pull requests and pushes to `main`. The workflow uses read-only repository permissions, has no deployment step, and retains logs/screenshots as artifacts for 14 days. See [tests/QA-CI.md](tests/QA-CI.md) for exact commands and integration constraints.

Detailed evidence and limitations are in `tests/QA-SIMULATION.md` and `tests/QA-BROWSER.md`. The implementation work contract is retained in `BUILD_CONTRACT.md`.

`npm run test:cards` verifies card quotas, persistent unlocks, ambition reward idempotence, succession and effects. `npm run test:browser:cards` checks the collection, inheritance and cross-campaign save flows through the browser. Card design and API rules are in `CARDS_CONTRACT.md`.

`npm run test:town` and `npm run test:browser:town` cover town plots, neighbour income, old saves and building a town by touch on a phone.

`npm run test:realm` and `npm run test:browser:realm` verify the Living Realm expansion. The work contract is in `REALM_CONTRACT.md`; independent evidence is in `tests/QA-REALM.md` and `tests/QA-REALM-BROWSER.md`.

`npm run test:playtest` runs earned-resource campaign journeys across all three maps and generations, including expedition availability and fog regressions; it is included in `npm test`. `npm run test:browser:campaign` verifies the main 3D campaign and menu flows. Evidence and limits are in `tests/QA-PLAYTEST.md` and `tests/QA-CAMPAIGN-UI.md`; the implementation contract is `CAMPAIGN_UI_CONTRACT.md`. Existing browser suites also exercise their original semantics through the new menus.

`npm run test:large-map` checks larger-map generation, travel boundaries and save compatibility, and is included in `npm test`. `npm run test:browser:touch` exercises real browser touch input for pan/pinch/tap behavior, larger campaign setup and hero focus. See `tests/QA-TOUCH-MAP.md` for results and device-testing limits.

`npm run test:rollout` checks succession settlements, claimant escalation, personal goals, stewardship and notices; all are also included in `npm test`. `npm run test:browser:rollout` exercises their visible controls together. The six-phase work contract is `PHASES_ROLLOUT_CONTRACT.md`; independent results and fixture limitations are in `tests/QA-ROLLOUT.md`.

## Hosting

The public version is on GitHub Pages at https://ch-leon.github.io/banner-season/. `.github/workflows/pages.yml` publishes `dist/` there whenever it changes on `main`. This needs **Settings → Pages → Source** set to **GitHub Actions** once. Saves belong to one address, so use export and import to move a campaign between versions.

The older private Site identity is retained in `.openai/hosting.json`. Only publish an archive from the exact source commit pushed to that Site's configured repository. Credentials must remain in session memory, never in this checkout or its history.

Movement previews use a high-contrast route above scenery, numbered steps, and a destination badge with AP cost. Red markers identify attacks or unavailable destinations. The overlay follows pan/zoom, respects undiscovered terrain, and works in the 2D fallback. Run `npm run test:browser:movement` against the local preview for the focused interaction checks.

Town models now show completed markets, granaries, infirmaries and watchposts in their courtyards. Governors’ projects show scaffolding; trade and training towns have matching specialty props. Civilian character variants appear in family, learning and building scenes.

Story moments include succession, birth, revolt, construction completion and claimed personal ambitions alongside battles, captures and learning. **Menu → Settings → Story moments → All** enables the full set; Important shows captures, succession and revolts. Scenes use resolved, saved outcomes, remain skippable and respect reduced motion. At most one scene plays per action/year transition (succession and revolt take priority); the Journal retains the other events. Reloading does not replay scenes. Run `npm run test:browser:milestones` for real-action scene checks and animation lifecycle verification.

## Autonomous town defence checkpoint

From Family, raise a relative's army and appoint it to defend a town. Choose
its priority, risk and reserved lifetime spending authority. The commander then
travels, protects the post, retreats, recovers or fights using local judgement.
Use **Wait · ruler 1 AP**, a ruler action or End year to advance the shared schedule.
Directions and account requests themselves never grant actions.

Once appointments begin, remote banners and towns are shown from dated reports.
Ordinary remote reports arrive the following year, with a possible extra year for
serious wounds or occupation. An urgent account costs 10 gold and arrives on the
next scheduled step; an ordinary request costs 5. The displayed treasury is the
received account; actual spending still checks actual money. Field budgets are
reserved up front. The map, family views and chronicle preserve earlier knowledge
across reload until a report arrives.

Revise directions, remove a responsibility or recall its commander from their
responsibility panel. Removal leaves a holding banner; recall returns direct
control only after physical return. An absent appointed heir cannot inherit.
Recall follows the ruler's dispatched location, so send an updated recall if the
ruler moves. Minor heirs and regency remain unchanged from the mortality foundation.

Run `npm run test:defence` and `npm run test:browser:defence` for this slice.
See `tests/QA-DEFENCE.md` for exact-commit verification evidence and
`DYNASTY_ACCEPTANCE.md` for the full F0–F6 tracker, design decisions and
requirement-to-test traceability. Later roadmap phases and human balance playtests
remain pending; this is the first F1/F2 checkpoint.
