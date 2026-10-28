# Campaign mechanics playtest

Independent verification of the campaign mechanics exposed by the expanded 3D campaign interface. Added 11 tests in `playtest.test.mjs`; the complete `npm test` suite passes **90/90** tests.

## Playable campaign paths

- Completed conquest in Valley, Highlands, and Crossroads using public actions, normal action points, earned resources, reinforcement, healing, NPC responses, annual events, and fog enabled.
- Completed the legacy objective through three generations using earned resources, eligible heirs, succession, and family care.
- Exercised governors, promises and fulfillment, commanders, marriage, education, childbirth, construction across years, edicts, and buildings surviving succession.
- Visited landmarks, earned card unlocks, explored a ruin to depth two, returned with rewards, and verified an active expedition prevents advancing the year without spending time.
- Bought trade agreements and truces; sent an eligible non-heir to a foreign court and verified the advertised three-year return and appointment restrictions.
- Checked state invariants and JSON save reloadability throughout the campaign journeys.

These journeys do not inject gold, teleport armies, remove enemies, or fabricate progression actions. The deterministic route planner knows scenario terrain and target locations; every executed move still passes the public fog, occupancy, terrain, and action-point rules. This is progression verification, not evidence of novice difficulty or fun.

## Confirmed defects and approved fixes

An expedition participant could simultaneously become a foreign court ward, move a separately commanded army, or be recruited to a new army. These contradictions were reproduced after legal journeys to a ruin.

Root authorized four focused guard changes:

- `dist/campaign.mjs`: exclude expedition participants from both the court-ward eligibility preview and the actual candidate selection.
- `dist/engine.mjs`: reject map actions for any army whose leader is participating in an expedition; reject recruiting an expedition participant.

Regression tests verify that rejected actions preserve the entire state, including resources, and that ordinary eligibility returns after the expedition ends. No other production mechanics were changed by this verification task.

The root's SVG fallback fog fix is also covered: changing only an unexplored neighboring tile's road flag produces identical visible SVG output, and rendering leaves campaign state unchanged. That isolated rendering test uses a controlled map fixture.

## Balance observations, not defects

The standard-difficulty planner conquered four towns in year 3 in Valley and Crossroads and year 4 in Highlands using the starting ruler and ordinary recovery. Conquest can therefore finish before aging or succession matters, and before buildings have contributed for many years. The legacy objective does support a complete three-generation campaign without a progression blocker. Future human playtesting should decide whether conquest pacing conveys enough of the dynasty premise; no balance changes were made here.

Browser interaction, camera behavior, layout, and 3D visual presentation are covered by the separate browser QA work. No outstanding mechanics blocker was found in the tested campaign paths.
