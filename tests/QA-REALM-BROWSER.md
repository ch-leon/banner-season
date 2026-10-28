# Independent browser verification — Living Realm

**PASS: 13/13 Living Realm cases, 17/17 existing gameplay cases, and 14/14 legacy-card cases (44 total).** No uncaught page or browser errors. Chromium tested at desktop 1440×1000 and mobile 390×844. No unresolved gameplay/browser blocker found.

## Method

`node tests/realm-browser.mjs` runs Chromium through installed Playwright against the local static preview (`http://127.0.0.1:4173`, or `BANNER_QA_URL`). It uses a fresh isolated browser profile. No connected user browser, hosted account, or production data is used.

Project, edict, yearly transition, story, succession, import/export and keyboard actions use visible game controls. Declared serialized save fixtures give the household enough resources and remove enemies for focused tests; ownership is changed to isolate occupation/recapture timing, an adult heir is prepared for inheritance, and completed buildings/forecast are seeded to independently measure exact numeric effects. Story decisions and their two-year followups run through legal UI actions, not direct state completion.

## Passed cases

1. Realm outlook/project controls are discoverable. Build spends exact catalog gold plus one court decision, starts at two years remaining, and does not change year, ages or army action points. Other builds disable during construction.
2. One edict per year spends one court and no gold, locks alternatives, survives reload without mutation, expires after application, and announced weather becomes the next year's actual condition.
3. Projects complete only after two year transitions. Completed buildings reject duplicates; two completed projects fill the town's slots.
4. Numeric effects match visible descriptions: market + granary + prosperity through drought produces 17 town income (8 base +4 +2 +3 with drought shield); nearby infirmary + care heals strength 50→81; watchpost + defence restores garrison 5→25. Annual action points remain intact.
5. Occupation pauses construction; friendly recapture resumes the remaining work.
6. The first story completes through two decisions with two yearly transitions between them. Reload preserves stage/rewards, Chronicle records completion, and an alternate first decision produces different followup text.
7. A pending ready story permits ending the year. At zero gold, a free option remains usable and paid options disable.
8. Succession carries an underway project and waiting story without resetting their state.
9. Campaign export/import round-trips realm, stories and permanent card collection.
10. A pre-expansion v2 save initializes neutral conditions without payouts or loss of history/sealed legacy cards; repeat reload is stable.
11. Malformed realm and story imports are rejected without replacing the current campaign.
12. Desktop/mobile have no horizontal overflow. Project disclosures, edict enactment and story choices work by keyboard.
13. No uncaught runtime/browser errors.

All prior gameplay and card tests passed on the integrated build, including original v1 household migration, profile recovery, inheritance/card effects, map combat previews, NPC responses, diplomacy, family and expedition flows.

## Test maintenance and visual review

No implementation changes were made by browser QA. Parent-approved prior-suite maintenance changed the family-tree heading assertion to case-insensitive `/heirlooms/i` (the visible heading is “Family heirlooms · carried items”), and waits for the asynchronous FileReader error dialog before asserting invalid-import rejection. All original semantic assertions remain. The new suite's keyboard disclosure check verifies a toggle from its actual initial open/closed state rather than assuming collapsed.

Visual inspection found no clipping or inaccessible controls at 390px. Expanded project cards use two columns; descriptive text is 11px and build-button text 10px, readable but compact. Costs, construction timing, and the warning that a newly started granary cannot protect the next forecast remain visible. Story choices have ample space and remain on the main page, alongside the existing household event.

## Evidence

Repeatable suites, with the preview server running:

- `node tests/realm-browser.mjs`
- `node tests/browser-qa.mjs`
- `node tests/cards-browser.mjs`

Machine results:

- `/tmp/banner-realm-browser-results.json`
- `/tmp/banner-v2-browser-results.json`
- `/tmp/banner-cards-browser-results.json`

Screenshots:

- `/tmp/banner-realm-qa-desktop.png`
- `/tmp/banner-realm-qa-mobile.png`
- `/tmp/banner-realm-qa-mobile-projects-viewport.png`
- `/tmp/banner-realm-qa-mobile-council-viewport.png`

Browser validation covers representative complete interactions, not every balance permutation. Independent engine tests cover broader invariants and long simulations. Hosted publication and authentication are outside this local QA scope.

**Recommendation:** ready for the parent's release process.
