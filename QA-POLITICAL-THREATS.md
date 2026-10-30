# Checkpoint 5: fictional political threats

Scope: the second bounded F0.9 danger, following illness PR #7 merged at
`6bc4c80daad53b755634b9381e60e7ff283ac8e7`. This is an abstract strategy-game
system, not an operational model of real violence. Human balance remains open.

## Cause, opportunity and counterplay

A warning can begin only against the current adult ruler. A physically nearby
adult household claimant must have at least 70 resentment, a petition or
ultimatum, and a concrete unresolved dated grievance. Both characters must be
within two tiles; unknown remote claimants never generate a court warning.
The normal heir-choice and broken-promise paths create eligible grievances.
Bare stress, resentment, peaceful life and inspecting menus never roll for death.

The warning snapshots the claimant identity, grievance reason/year, target,
location and deadline. A local faction backing that claim creates the danger;
its opportunity is fixed within two tiles of the warning location. The named
claimant later moving, rebelling or dying does not silently dissolve the faction.
The threat stays with the original person through retirement and never retargets
the new ruler. New household exposure or initiative is outside this slice.

The deadline is warning year + 2. No attack occurs on the warning transition or
the full intervening annual transition. Before the deadline:

- Protection costs 12 actual gold and one court decision, plus 2 existing army AP
  if the threatened person commands an army. It removes fatal risk from this plot.
- Local conciliation costs 20 actual gold and one court decision. It permanently
  averts this episode; the original claimant's wider dispute is separate.
- Physically leaving more than two tiles from the fixed opportunity prevents its
  attack. No teleportation or free remote care/protection is provided.
- An existing successful, local claimant reconciliation, estate grant or exile
  also averts a still-local threat associated with that claimant, at the existing
  action's cost. It does not remotely settle threats around an absent target.

Court responses require the target's presence, availability, no independent
appointment and return from personal or supporting-army expeditions. Guards,
UI costs and mutations share validation. Repeats, downgrades, insufficient AP,
insufficient money and expired warnings reject atomically. Guard can be upgraded
once to separately paid conciliation. No budgeted appointment funds are borrowed.

## Provisional outcome rules

At the due-year opportunity a single persisted seeded draw resolves the episode:

| Plan | Ruthless fatal | Nonfatal injury | Unharmed |
| --- | ---: | ---: | ---: |
| None | 20% | 40% | 40% |
| Guard | 0% | 20% | 80% |
| Conciliate | 0% | 0% | 100% (averted, no draw) |

Legacy survival has 0% fatal, 40% injury and 60% unharmed when unprotected.
Enemy difficulty does not alter these rates. A nonfatal outcome adds one injury
only after pre-existing annual wound risks and passive recovery have run; it
cannot be healed away or rerolled as a fatal wound on the same transition.
Future ordinary injury/recovery rules remain applicable.

An absent opportunity, or an interrupted episode resumed after its deadline,
escapes without a new draw. Repeated processing and reload never reroll. A new
warning requires three years after the prior terminal outcome and a grievance
newer than that prior warning's onset, preventing A→B→A reuse of old history.
These numbers establish executable rules, not evaluated pacing or enjoyment.

## Mortality and evidence contract

`politicalThreat` is optional for old saves and sealed as one causal report fact:
`stage`, `sourceId`, `cause`, `onsetYear`, `changedYear`, `resolveYear`, `plan`,
`location`. Stages distinguish warned, guarded, averted, escaped, survived,
wounded and fatal. Reading or migration never synthesizes a live threat.

Fatal resolution uses the existing atomic death path with cause `politics`,
dated death location, command/office cleanup, grief on witnessed/received evidence,
and immediate designated physically present adult succession or permanent end.
No minor rescue, regency or calendar change is added. The annual schedule stops
on ruler death/succession before later income, AP refresh or story processing.

Remote outcomes use ordinary dated reports. A warning received at or after its
deadline says the outcome is unconfirmed and offers no invented future response
window. Unknown remote deaths do not alter ruler grief, illness eligibility,
selection, prose or visible records before receipt. The UI's army-selection
fallback now uses the received projection; explicit recruitment/selection records
its intended selection, and a remote loss cannot select another army prematurely.

Personal and inherited memory may retain an older nonterminal warning alongside
an explicitly later partial death-cause account. Each retains its own evidence
clock. Same-date contradictory episode/cause records reject. Complete actual and
ruler-projection death records remain strict; accession promotes only a coherent
subset and preserves unsupported partial facts, without reading distant truth or
inventing dates. A sealed fatal episode entails its own cause and resolution year
using its original causal order. Nested episode patches, malformed future values,
invalid sources/locations and inconsistent actual death records reject atomically.

## Verification and limits

`tests/political-threat-model.test.mjs` covers pure phases, 6,000 seeded outcomes,
warning causes/opportunities, all rates, cooldown/history reuse, schema, stale
forecasts and deterministic replay. `tests/political-threat-integration.test.mjs`
covers real payments, legacy/difficulty, remote paired worlds and delayed grief,
physical escape, adult/absent/minor succession, selected-army stability, partial
life-cycle evidence through accession/directions, corruption, report ordering,
ordinary heir-choice grievance growth and bounded annual reload traces.

`tests/political-threat-browser.mjs` uses desktop and mobile emulation through
actual controls for warning, protection, conciliation, insufficient funds, fatal
prepared/unprepared succession, absent-target guards, remote paired records and
downloaded chronicles, dated receipt and failed-import preservation. Fixtures
explicitly declare quiet starting NPCs, roads, money, adult ages and resentment
where needed. The separate ordinary-choice test does not inject money/resentment,
but also quiets starting enemies; it is not an untouched balance playthrough.

Run `npm test`, all module syntax/whitespace checks and every configured browser
script. The Verify workflow includes the new politics browser suite, remains
read-only and does not deploy. No standalone lint/typecheck/build scripts exist.
The frozen commit handoff supplies final counts and actual CI links. Independent
acceptance remains a separate gate. Physical-device testing, human mortality
balance, earned founder-to-successor play and later roadmap phases remain open.

Final local checkpoint evidence: 610 model/integration checks, 90 module syntax
checks, whitespace and base ancestry passed. All 18 browser suites / 188 journeys
passed. The first complete browser run found three assertions in two older suites
whose fixtures changed only live `selectedArmy`; four fixture assignments now use
the public `selectArmy` action. Both affected suites passed in full afterward,
with their guard/ownership assertions unchanged and no runtime change during
rechecks. New coverage includes 44 political checks, 6,000 seeded pure outcomes,
48 reload-equivalent snapshots across 12 bounded traces, eight partial-death
accession/direction combinations and nine new browser journeys. Desktop/mobile
screenshots were inspected. Actual CI and independent review are separate gates.
