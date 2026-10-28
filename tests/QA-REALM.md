# Independent Living Realm simulation QA

Result: **24 Living Realm tests passed**. The integrated `npm test` run passed **79/79 tests**, retaining all 55 dynasty and legacy-card checks.

Run the expansion checks with `node tests/realm.test.mjs` or `npm run test:realm`; run all simulation regressions with `npm test`.

## Verified

- All four building types have real, advertised costs and effects. Invalid, unaffordable, duplicate and non-owned construction leaves state unchanged.
- A project completes after exactly two yearly transitions under player ownership. Occupation pauses it; recapture resumes it; succession preserves it. Each town permits one active project and two total slots.
- Market income is +4; granary income is +2 and shields only its own town from drought/winter losses; infirmary healing is +6 only near friendly towns and does not stack; watchposts add guard recovery and real defense.
- Watchposts reduce actual siege damage from 20 to 16. Combat previews match actual damage, and an enemy occupying the player's town does not receive its watchpost protection.
- Forecast reads are deterministic, preserve RNG and state, survive reload and exactly match the next year's condition. Conditions do not remove army action points.
- Edicts cost one court decision, lock the current year's selection, apply on the next transition and expire. Prosperity, care and defence have their advertised income/healing/stress/garrison effects; defence also benefits a garrison already at its normal cap.
- Repeated yearly hooks cannot advance construction or pay annual benefits twice.
- Legacy-card income ambitions count actual market/weather/edict town income while excluding the separate Household Ledger card bonus.
- Old saves initialize the expansion without catch-up rewards, stat changes, RNG consumption or loss of card loadouts/history.
- Story reads are pure. A pending story never blocks End Year. Each stage has an affordable free choice, and invalid/unready/repeated choices leave state unchanged.
- Follow-ups arrive two years after the first decision; story state survives succession and migration.
- All three arcs complete through normal yearly play. Both first-stage branches of every arc have verified costs and distinct, concrete follow-up effects. Story rewards cannot be claimed twice, and no uncontrolled character attribute inflation occurs.
- Completed arcs do not restart. Imported titles and summaries are reconstructed from authored content rather than trusted as executable or canonical text.
- Strict save checks reject null/corrupt expansion state, impossible project counts/durations, invalid annual markers/conditions, unknown story IDs, impossible stages and a phantom fourth arc.

## Review findings addressed by owners

- Explicit `realm: null` now rejects as corrupted present data instead of silently resetting town projects.
- Story validation explicitly rejects a non-null active arc after all three arcs are complete, including an imported active object with an omitted ID.
- Friendly watchpost protection is restricted to a matching living player commander and friendly ownership; enemy occupants cannot inherit the bonus.

## Limits

This report covers simulation and save contracts. Browser rendering, mobile layout, dialogs and interactions are checked by the independent browser session. Difficulty tuning and the appeal of project/edict/story choices still need player feedback.
