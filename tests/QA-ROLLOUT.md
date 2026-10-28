# Six-phase rollout verification

**72 distinct browser checks pass:** 12 new rollout journeys, 17 original gameplay, 14 legacy-card, 13 realm/story, 11 touch/larger-map, and 5 representative 3D-preview checks. The new suite was verified as eleven initial passes plus the corrected study-goal case in a focused rerun. All legacy suites then passed in complete runs after the narrow harness updates below. The new suite exercises the actual visible interface and uses read-only campaign diagnostics; it does not call gameplay mutation functions as substitutes for UI actions.

## New journeys

- Start a 17×17 stewardship campaign from the setup controls.
- Verify visible town/landmark names and settlement influence remain inside explored territory; zoom changes label detail without mutating the campaign.
- Choose a personal governorship goal, appoint the character, claim its reward, and reload without awarding it again.
- Choose a study goal and complete it through two ordinary training actions.
- Negotiate a succession settlement, verify its real resource cost and one-grant limit, then pass the banner and verify the promised support survives reload.
- Answer a named claimant demand before rebellion; separately ignore warnings, observe an actual revolt, and reconcile through the existing pardon action.
- Carry two developed settlements through an actual succession and reload; confirm the stewardship objective only at the following annual review.
- Open birth and completed-project notices to the correct character/town, preserve read acknowledgement across reload, and focus a map alert without issuing an order.
- Load older saves with the optional extension fields absent and exercise the new dialogs at 390×844; document bounds remain fixed.

## Fixture disclosure and limits

The browser fixture helper gives 500 gold and clears hostile armies for focused interface tests. Particular cases age Aki to adulthood, set claimant resentment/grievances, provide two owned towns with completed markets, or make an existing project one year from completion. These controlled starting states isolate interactions; they do not demonstrate earned progression or campaign balance. All subsequent choices use visible controls. Existing simulation tests cover rule guards, save validation, objective loss/reset and reward idempotence.

The map checks use Chromium with software WebGL, reduced motion by default plus a separate existing normal-motion/touch regression suite. Screenshots cover desktop1440×900 and mobile390×844. They are not a physical-phone performance benchmark or a Safari compatibility claim.

The first study test attempted to select the character's already-current education and was correctly blocked by the UI. That test was corrected to choose an adult's study goal and perform two ordinary training actions; production code was not changed for this harness error.

## Regression harness updates

Two old browser assumptions were corrected without changing their gameplay assertions: the setup settings now include the existing `mapSize:11` field, and the navigation helper rechecks whether closing recovery has already returned to the main menu before clicking the board menu button. The original gameplay suite then passed17/17, cards14/14, and realm13/13. These were harness mismatches with prior interface/map-size changes, not production fixes.

The root ran the complete simulation suite successfully: **137/137** checks. This includes the original100 checks and new succession, claimant, personal-goal, stewardship and notice tests.

## Session evidence

- New journeys: `/tmp/banner-rollout-results.json` plus `/tmp/banner-rollout-focused-results.json` for the corrected study case.
- Existing browser regressions: `/tmp/banner-v2-browser-results.json`, `/tmp/banner-cards-browser-results.json`, `/tmp/banner-realm-browser-results.json`.
- Screenshots: `/tmp/banner-rollout-map-desktop.png`, `/tmp/banner-rollout-council-desktop.png`, `/tmp/banner-rollout-council-mobile.png`, `/tmp/banner-rollout-goals-mobile.png`, `/tmp/banner-rollout-map-mobile.png`.

## Final compatibility result

The touch/larger-map suite passes11/11, including actual CDP one-finger pan, pinch, surviving-finger handling, cancellation, normal-motion mouse/keyboard controls, save/edge movement and WebGL-loss fallback. The five representative 3D-preview checks pass sequentially: actual WebGL geometry/pixels, movement/camera controls, initialization-failure fallback, renderer disposal and no unexpected errors. Heavy WebGL browser suites were not run concurrently.

Additional evidence: `/tmp/banner-touch-map-results.json` and `/tmp/banner-3d-browser-focused-results.json`. No unexpected browser errors or remote runtime asset requests were recorded. No remaining tested gameplay or UI blocker was found. This does not establish long-term balance or human usability; the new stewardship pacing and family consequences remain prototype playtest material.

Owned preview server remains available for root publication teardown; no source commits or publication were performed by QA.
