# Independent simulation acceptance

Run: `node tests/qa-simulation.test.mjs`

Result: **28 tests passed** against the integrated v2 modules. The direct invocation is intentional: this restricted environment's isolated `node --test` child exits without useful output, while direct Node execution runs the same `node:test` suite successfully.

Verified:
- All three maps have connected settlements and reachable landmarks.
- Movement spends action points, never ages characters; annual turns age each living character once.
- Path costs agree with movement budgets, previews are side-effect free, and combat damage matches the preview.
- NPC actions cannot exceed their yearly budget; personality changes real military policy; truces prevent attacks.
- Multiple armies recruit valid adults, preserve unique command through succession, and regroup without overlapping.
- Heir eligibility, retirement, adoption/birth cooldown, missing-heir defeat, and continued play after a completed objective.
- A family runs for 80 years and reaches at least three generations, with valid save/reload snapshots. This isolates dynasty mechanics from military pressure; it is not a difficulty/balance judgment.
- Twelve seeded military runs across the three scenarios preserve finite state and valid leaders through movement, battles, captures and defeat.
- Rebellion warnings precede revolt, recognition can prevent it, and pardon removes hostile rebel forces.
- Promises can be fulfilled or broken with different consequences; negotiation cannot create an army commander who is also a governor.
- Governors have unique town appointments; rivals age and undergo succession; heirlooms transfer rather than multiply their leadership bonus.
- Expeditions can push and return, cannot repeatedly claim rewards, and reject nonexistent army IDs.
- Malformed save imports reject missing canonical arrays, nonfinite economics, duplicate map/person identities and missing commanders. Valid v1 imports retain family, ages, heir, year and treasury.

Defects identified during independent review and corrected by implementation owners:
1. Expedition push/return crashed on a null action-info target.
2. Explicit invalid campaign army IDs silently used the selected army.
3. Incomplete v2 save validation allowed missing collections and nonfinite imported economics.
4. Pre-rebellion negotiations could give a serving commander an incompatible civic role.

Scope: engine/family/campaign acceptance only. Browser rendering, interaction accessibility and responsive layout are verified by the separate browser QA session. Long-term balance and the subjective quality of campaign pacing still need player feedback.
