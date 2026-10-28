# Independent browser QA — full campaign menus and 3D map

All **66 distinct browser checks passed** for this release: 17 existing gameplay, 14 cards, 13 realm/story, 17 main-campaign UI/3D, and 5 representative art-preview compatibility checks. The main suite was verified in a 15-case run plus focused saved-ending and normal-motion checks; focused recovery/error checks were repeated after the final shell changes. No browser runtime errors or remote runtime asset requests were recorded in the main campaign runs.

## Main campaign coverage

- Fresh menu and read-only collection do not silently create a campaign save; cancelling import preserves the menu.
- New campaign and inheritance return to the actual WebGL map. Continue, management menus, camera changes and reload preserve campaign state.
- Fog conceals unknown towns, enemies and landmarks. Scouting reveals real tiles; multiple recruited armies can be selected and moved independently.
- Legal map moves preserve year and character ages. Combat forecasts match damage. An actual town capture opens a skippable scene without repeating rewards.
- Landmark visits, ruin expeditions, annual reports, Journal stories, heir selection, succession and fresh inheritance remain reachable.
- Saved completed campaigns reopen their ending and offer continuation.
- WebGL context loss preserves state and permits play on the SVG map; switching back to 3D preserves the resulting campaign.
- Desktop 1440×900 and mobile 390×844 remain bounded without document scrolling. Management dialogs scroll internally; keyboard menus and closing dialogs retain focus.
- Corrupt campaign data stays preserved, and main-menu recovery remains accessible. Fresh/corrupt recovery disables unrelated tabs and closes back to the main menu.
- Normal-motion movement exposes an active animation, locks new orders immediately, and saves the final position/AP without advancing the year.

The original 44 browser assertions retain their gameplay semantics through the shared `campaign-navigation.mjs` helper. Those broad regression suites explicitly choose 2D rendering for speed. The main campaign suite separately uses real Chromium WebGL through software rendering, including pixel variation and renderer diagnostics. Five existing preview checks were rerun for compatibility with the shared scene changes; the entire older preview suite was not rerun for this release.

## Evidence and limits

Tests use visible controls and read-only campaign diagnostics. Several isolated browser fixtures deliberately set 500 gold, remove enemies, relocate armies, adjust ages, or lower a town guard to reach a specific interaction. These fixtures verify UI behavior and state effects, not earned progression or game balance. The separate 90-test simulation suite includes public-action journeys with earned resources across all maps and three generations; see `QA-PLAYTEST.md`.

Result files from this execution are `/tmp/banner-v2-browser-results.json`, `/tmp/banner-cards-browser-results.json`, `/tmp/banner-realm-browser-results.json`, `/tmp/banner-campaign-ui-results.json`, `/tmp/banner-campaign-ui-focused-results.json`, `/tmp/banner-campaign-ui-motion-recovery-results.json`, and `/tmp/banner-3d-browser-focused-results.json`.

Root visually reviewed the refreshed desktop board, mobile board, mobile Household dialog and final mobile contextual-action layout. Screenshots include `/tmp/banner-campaign-qa-desktop.png`, `/tmp/banner-campaign-qa-mobile-household.png` and `/tmp/shell-mobile-context-final.png`. The UI owner independently checked the main menu; design review also inspected it. These local artifacts are session evidence, not shipped game assets.

The final mobile layout puts contextual Visit/Inspect actions above army orders. Simulation QA fixed expedition participants simultaneously joining another court or commanding/recruiting another army. No tested progression or UI blocker remains. Human usability, hardware-browser coverage and long-term balance remain future playtesting work.
