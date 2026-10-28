# Independent browser verification — first 3D preview

**PASS: all 14 distinct 3D browser cases verified, plus 17/17 existing gameplay browser cases and 79/79 simulation tests.** The full 13-case run consumed the final renderer context-release patch. After a later controller fix for rival-triggered battle moments, a focused four-case run passed the newly added 14th case plus the existing actual-combat, save-isolation and browser-error checks. The full suite was not repeated after that controller-only fix. No unexpected browser errors, remote runtime requests or unresolved product defects were found.

## Approach

`node tests/3d-browser.mjs` tests `/preview-3d.html` in isolated Chromium with `--enable-unsafe-swiftshader --use-angle=swiftshader`. No connected user browser is used. Tests inspect the real rendered canvas, read-only diagnostics and visible controls. They do not inject a modified campaign into the preview: actual movement, battle, capture and year progression use its legal starting world.

The existing campaign and card storage keys are seeded with sentinel strings. Writes to those keys are monitored, and their contents must remain unchanged. The preview may save only its own presentation preferences.

## Acceptance coverage

1. Real WebGL draw calls and triangles, plus PNG-decoded varied canvas pixels. A pointer raycast selects a tile; camera dragging changes rotation without selecting another tile.
2. Legal movement spends AP without aging heroes. Camera rotation/zoom/reset controls work.
3. Actual combat agrees with the displayed forecast (damage capped by remaining defender strength). The Off preference suppresses automatic presentation.
4. All three explicit sample scenes render actual canvas content, are skippable/closable, and leave simulation state unchanged. Explicit samples remain available regardless of automatic presentation preferences.
5. Important-only suppresses ordinary automatic battle moments.
6. Automatic battle title matches a defeated enemy. A legal Rivergate capture changes ownership to the player and displays the friendly capture moment under Important-only. End Year ages once; the household event remains resolvable.
7. No campaign/profile writes and no changes to their sentinel contents.
8. 390px layout has no horizontal overflow. Keyboard menu, coordinate inspection and Escape work; the scene dialog fits the viewport.
9. Browser reduced-motion preference is recognized and its capture tableau remains skippable.
10. Simulated WebGL initialization failure shows a usable link back to the original campaign.
11. Real `WEBGL_lose_context` triggers the fallback without an uncaught page error.
12. A standalone scene interpolates its hero between tiles. Disposal resolves an active move promise, stops frames and does not report intentional teardown as an error. Vignette double-skip calls completion once, disposal stops frames, and an enemy capture retains the enemy faction.
13. No unexpected browser errors or remote runtime requests.
14. Initial End Year resolves real rival attacks and shows “Rivals take their turn” with the actual battle-log text. Closing the moment exposes the household event, which resolves normally. Repeating with Off still resolves the battle and shows only the household event.

## Regressions and harness notes

- Existing simulation suite: 79/79 passed.
- Existing main-campaign browser suite: 17/17 passed unchanged.
- Existing production gameplay modules were not edited by browser QA.
- The coordinate-picker helper opens its actual menu/disclosure before interacting. The lifecycle test explicitly foregrounds the page and polls interpolation, respecting the renderer's intentional hidden-page pause and the variable frame rate of software WebGL. These are harness corrections, not product fixes.
- Final verification includes the renderer's explicit context release on disposal and the capture vignette's added framing margin.

## Evidence

- Test: `tests/3d-browser.mjs`; optional focused filter `BANNER_QA_FILTER` matches case names.
- Full 13-case machine report: `/tmp/banner-3d-browser-results.json`.
- Post-fix focused four-case report: `/tmp/banner-3d-browser-focused-results.json`.
- Focused command: `BANNER_QA_FILTER="rival attacks at year end|actual battle uses|preview never writes|unexpected browser" node tests/3d-browser.mjs`.
- Map screenshots: `/tmp/banner-3d-qa-desktop.png`, `/tmp/banner-3d-qa-mobile.png`.
- Sample screenshots: `/tmp/banner-3d-qa-battle.png`, `/tmp/banner-3d-qa-capture.png`, `/tmp/banner-3d-qa-learning.png`.
- Actual friendly capture: `/tmp/banner-3d-qa-actual-capture.png`.
- Mobile learning: `/tmp/banner-3d-qa-mobile-learning.png`.

Root reviewed desktop/mobile visual evidence. Software rendering verifies actual geometry and interaction, not target-device frame-rate performance. This remains a separate in-memory art/playability preview; hosted publication and authentication are outside local browser QA.

**Recommendation:** ready for the parent’s release process. Owned local preview server stopped after verification.
