# Independent legacy-card simulation QA

Result: **27 card tests passed**. Integrated `npm test` also passed **55/55 tests**, including all 28 pre-existing dynasty acceptance tests.

Run card-only checks with `node tests/cards.test.mjs`; run the full regression suite with `npm test`.

## Verified behavior

- The authored catalog has 15 functional cards: 4 heirlooms, 7 teachings and 4 ambitions. Starter collection gives 1 heirloom, 3 teachings and 1 ambition.
- Per-ruler quotas are 1 heirloom, 2 teachings and 1 ambition. Unknown, locked, duplicate, empty and over-quota submissions fail without changing state.
- Sealing does not mutate character attributes or base movement budgets. It locks the ruler's choices, survives reload, and cannot be bypassed by acquiring another card.
- A still-unsealed ruler may select a newly earned card. Sealing, rather than the start of a reign, is the commitment boundary; this follows the orchestrator's explicit product decision.
- Succession archives the former ruler's loadout and opens a fresh choice. Former-ruler bonuses stop applying.
- Real shrine/watchtower/caravan/capture, expedition return, kept promise, governor appointment, marriage and succession actions unlock the corresponding cards.
- Enemy/rebel captures do not count as player capture achievements. Repeated reconciliation is idempotent.
- Collection profiles merge by union without mutating inputs or losing unlocks. The collection survives a new campaign, older campaign imports and recovery from a campaign-local mirror.
- All four ambitions start from a new baseline after sealing and pay exactly once. Existing captures/quests/income/peace do not immediately award a reward. Peace requires three new consecutive treaty years and resets on war.
- Final campaign-winning captures still award the relevant sealed ambition once, before the campaign ending.
- Annual benefits cannot repeat through reconciliation, reload, repeated yearly hooks, or a succession in an already-processed year.
- Attack/defense cards agree with actual combat previews. Forest discounts, attacks and defensive effects belong to the ruler; they do not leak to siblings or enemy pathfinding.
- Every non-ambition card has concrete effect coverage: attack, damage protection, forest travel/defense, income, household resentment/stress, recovery, diplomacy and expedition risk.
- Malformed profiles, unknown IDs, nonfinite/negative counters, duplicate/over-quota loadouts, unsupported versions and invalid discovery metadata are rejected or safely filtered as specified. Provenance text is bounded.

## Defects found and corrected by implementation owner

1. Fresh reconciliation could call `.includes()` on an object-valued physical-heirloom history entry. Evidence detection now handles mixed string/object history safely.
2. Retrospective capture evidence counted a rebel conquering the player's town as a player achievement. It now requires the player's capture-history format; a real NPC-capture regression covers this.

## Scope

This is independent simulation and persistence-contract verification. Browser-local storage behavior, collection screens, import dialogs, keyboard interaction and responsive layout are covered by the separate browser QA session. The tests establish mechanical correctness, not long-term balance or subjective card appeal.
