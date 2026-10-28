# Independent browser verification — Dynasties

Status: **PASS — 17 independent browser acceptance cases**, no uncaught JavaScript/browser errors. Tested current integrated v2 files on local static server using Chromium, desktop 1440×1000 and mobile 390×844.

## Release checks

- Desktop and 390px mobile render without uncaught browser errors or horizontal overflow.
- New-game setup applies scenario, difficulty, ambition and timing settings.
- Map selection previews a real route/combat outcome; confirmation performs the action; NPC responses consume a bounded turn and do not age characters.
- Year ending ages characters exactly once and exposes events/report; required choices remain actionable.
- Household controls designate heirs, recognise, educate, assign adult roles, marry, welcome children, recover and retire.
- Realm controls specialise towns, recruit/reinforce armies and alter diplomacy.
- Expedition entry/push/return works through visible controls and leaves no locked modal/state.
- Save/reload preserves progress; export/import round-trips and malformed import is rejected gracefully.
- Character inspection, family tree, chronicle and help are reachable with keyboard, and dialogs close/restore focus.
- Objective completion permits chronicle/continuation rather than locking the campaign.
- Mobile controls and dialogs remain reachable; screenshots are retained in /tmp.

## Approach

Playwright against the local static server. Normal interaction flows exercise user-visible controls. Focused, declared fixtures seed legal game states through the same serialized save format to reach later-generation, expedition and campaign-end states without pretending they were reached by normal play. Engine invariants and long simulations are verified separately by the simulation QA session.

## Findings and resolution

1. **Fixed:** invalid saved campaign was initially overwritten by the first render even though recovery text claimed preservation. UI now retains the raw original/backup and blocks autosave until an explicit new campaign/import. Browser regression verifies the raw corrupt record survives and recovery is visible.
2. **Fixed:** expedition Push left Return visibly enabled during the asynchronous NPC response; a quick click was silently ignored. UI now disables modal controls immediately while rivals respond. Browser regression clicks Push and verifies Return is disabled synchronously, then checks return completes after the response.
3. **No blocking visual defect:** desktop and mobile have no horizontal page overflow. The help dialog fits the mobile viewport, scrolls within it, opens with keyboard and closes with Escape. Map controls and family/realm/chronicle panels remain accessible.

## Passed cases

1. v2 module loading.
2. New-campaign scenario/difficulty/ambition/actions/lifespan/fog settings.
3. Map preview and explicit confirmation; NPC action-point response; movement does not age anyone.
4. Heir selection, exactly-once annual aging, report/event resolution.
5. Child education and adult governor appointment.
6. Marriage, heir handover, second-generation birth and family tree.
7. Army recruitment, composition and retreat orders.
8. Town specialisation, trade, truce and alliance effects.
9. Ruin party entry, Push busy-state guard and safe return with discoveries.
10. Rebel pardon through character inspection.
11. Save/reload, file export/import, invalid import preserving current state.
12. Three-generation objective completion, chronicle download and continuation.
13. Desktop/mobile layout and keyboard modal/map controls.
14. All three map scenarios via setup controls.
15. Legacy v1 household import retains ages/year/ruler and leaves original v1 save untouched.
16. Corrupt v2 save preservation and explicit new-game recovery.
17. No uncaught browser errors.

## Evidence

- Repeatable test: `node tests/browser-qa.mjs` with the static server on port 4173 (override with `BANNER_QA_URL`). Uses installed Playwright and `CHROMIUM_PATH`.
- Machine results: `/tmp/banner-v2-browser-results.json`.
- Default new-campaign screenshots: `/tmp/banner-v2-default-desktop.png`, `/tmp/banner-v2-default-mobile.png`.
- Scenario/fixture screenshots: `/tmp/banner-v2-desktop.png`, `/tmp/banner-v2-mobile.png`, `/tmp/banner-v2-mobile-dialog.png`.

## Scope limits

Browser tests validate representative complete interactions, not every possible cross-system permutation or long-term balance. Later-generation, revolt and expedition states use explicit legal save fixtures; long-run simulation is covered independently by the simulation QA session. Hosted/private deployment and authentication are outside this local browser verification.

**Recommendation:** local build is ready for the parent’s release process; no unresolved browser blocker found.

## Legacy cards browser verification — 2026-10-27

**PASS: 14/14 cards cases and 17/17 existing gameplay regressions.** No uncaught page or browser errors. Desktop 1440×1000 and mobile 390×844 Chromium.

Cards checks cover:

- Discoverable collection entry, optional new-campaign inheritance, starter choices, locked cards with exact requirements, typed filters with keyboard input.
- Two-teaching UI limit and the 1 heirloom / 2 teachings / 1 ambition slot display; selection has no gameplay effect until sealing. Sealing activates the chosen loadout and cannot be repeated/switched for that ruler or stacked by reload.
- A real shrine visit from a declared legal position fixture unlocks Riverglass Ward. The unlock survives a **NEW campaign**, reload, export and confirmed import of an older campaign. Importing never subtracts collection entries.
- A current ruler who has not sealed may earn that shrine card and seal it immediately. The mobile unsealed seal panel stays visible while browsing lower cards, occupies under half the dialog, and its confirm action remains usable.
- Active sealed inheritance agrees with map combat forecast and actual damage. Succession stops the previous ruler’s effects, presents a fresh choice and retains the previous inheritance archive.
- Campaign export includes the profile snapshot. Malformed discovery metadata is rejected without changing campaign/profile. Corrupt profile data is retained verbatim for export; explicit recovery restores earned cards from the campaign mirror and preserves the backup.
- Collection modal fits mobile width, filters are keyboard operable, and players can skip card selection.

**Regression maintenance:** `tests/browser-qa.mjs` now explicitly chooses the visible “Choose later” option after starting a campaign or voluntary succession, solely to continue testing the original game without card bonuses. No existing assertions were removed or relaxed. `tests/cards-browser.mjs` independently tests the full card-selection workflow.

Evidence:

- Repeatable tests: `node tests/cards-browser.mjs` and `node tests/browser-qa.mjs` with the local server on 4173 (or `BANNER_QA_URL`).
- Machine report: `/tmp/banner-cards-browser-results.json`.
- Collection: `/tmp/banner-cards-qa-desktop.png`, `/tmp/banner-cards-qa-mobile.png`.
- Mobile sticky confirmation: `/tmp/banner-cards-qa-mobile-sticky.png`.
- Default main view with collection entry: `/tmp/banner-cards-qa-default-header.png`.

No unresolved browser defect found. Local validation does not verify hosted authentication or cross-device collection synchronization; the collection is intentionally browser-local and included in campaign exports.

Final focused smoke after the contextual-caution UI change also passed: fresh campaigns have no unnecessary caution; First Banner warns when every town is already owned; Far Horizons warns below two remaining non-succession quests and clears at two; both remain selectable; cautions disappear once sealed and sealing pays no immediate reward. No runtime errors. This focused check used `/tmp/banner-cards-final-cautions.mjs`; the prior 14 card and 17 gameplay checks remain green.
