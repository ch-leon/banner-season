# Larger map and touch navigation QA

## Independent browser checks

The new `touch-map-browser.mjs` suite passes **11/11** checks using Chromium with software WebGL. Actual touch gestures are delivered through Chrome DevTools Protocol `Input.dispatchTouchEvent`, rather than calling camera methods directly.

Coverage:

- Default 11×11 campaign creation and exact save/reload preservation.
- Opt-in 17×17 campaign creation through the visible setup selector, 289 rendered tiles, ordinary eight action points, and strict fog for towns, enemies and landmarks.
- One-finger panning changes camera focus without rotation, tile selection, resource spending, aging or campaign state changes.
- Two-finger pinch zoom, releasing one finger, and continuing with the surviving finger never become a tap or movement order.
- Touch cancellation releases all pointers without selecting a tile; a clean subsequent tap still selects normally.
- Focus button returns to the selected army without changing zoom.
- Normal-motion mouse dragging and keyboard arrows pan; explicit rotation controls remain functional.
- A large save reloads and a legal route reaches coordinate (16,16), beyond the old map boundary.
- Yearly rival responses remain within the larger map.
- WebGL context loss preserves the large campaign and permits edge movement on the 289-tile SVG fallback.
- No unexpected browser errors or external runtime asset requests.

The mobile viewport is 390×844; desktop is 1440×900. Both remain bounded without document scrolling. Screenshots were inspected for the large-map starting view and a zoomed selected-hero view. The map can extend outside the viewport while the game menus and action dock remain fixed.

## Evidence and limits

The touch suite uses fresh campaigns through the setup UI. Two isolated edge fixtures move the army to (15,16), clear enemies and make the adjacent endpoint passable to verify route bounds and fallback interaction without playing an entire campaign. These are interaction fixtures, not claims about earned progression or campaign balance. The separate simulation suite covers generated-map connectivity, movement bounds, old-save compatibility and larger-map validation.

This is software-rendered Chromium verification, not a hardware phone performance benchmark or a Safari compatibility claim. Larger-map travel pacing remains a human playtest question; yearly movement points were not increased.

Evidence: `/tmp/banner-touch-map-results.json`; screenshots `/tmp/banner-large-map-mobile.png`, `/tmp/banner-large-map-mobile-focused.png`, `/tmp/banner-large-map-desktop.png`, `/tmp/banner-large-map-fallback.png`.

## Existing regression checks

Representative original regressions pass: **8/8 main campaign checks** and **5/5 distinct preview checks**, for **24 distinct browser checks** including the 11 new cases. The preview's previous drag-to-rotate assertion was updated narrowly to require drag-to-pan with unchanged rotation; explicit rotation assertions remain intact.

The preview context-loss test initially timed out waiting for a newly created page to render while the main regression browser was running concurrently. Its context-loss action had not yet executed. Re-running only that case and the error check after the other browser finished passed without production changes. The main campaign context-loss test passed in the original new-suite run. This transient startup timeout is retained as a verification limitation rather than concealed.

Regression evidence: `/tmp/banner-touch-main-regression-results.json`, `/tmp/banner-touch-preview-initial-results.json`, and `/tmp/banner-3d-browser-focused-results.json` (the isolated successful retry).
