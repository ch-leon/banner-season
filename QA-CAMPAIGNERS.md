# Autonomous military campaigning checkpoint

29 October 2026. Branch `codex/dynasty-campaign`, based on verified main
`6c75ec1580930333b0e1f1a91faa9c5328c1dc12` (exploration PR #5).
This is checkpoint 3b of `DYNASTY_EXECUTION_PLAN.md`. Defence, governance and
exploration are merged; campaigning is a candidate for integrated F1/F2 review.
Fresh CI and independent acceptance are required before merge. Illness, political
violence, broader household initiative and later phases remain separate work.

## Playable mandate and provisional costs

Raise an adult relative's army through the existing 25-gold/one-court action.
Choose **Send on campaign**, one known hostile settlement, **Press the objective**
(`advance`) or **Preserve the company** (`preserve`), acceptable risk, and lifetime
spending authority. `cityId` is the sole offensive objective; the appointment
creates no army. Dispatch uses one court decision and new reserve; urgency adds
ten actual gold and uses the next shared step, with no immediate AP or delivery.
Ordinary local/one-year/two-year courier rules remain shared with the other roles.

| Action | Actual costs and result |
| --- | --- |
| Travel | Existing army terrain costs/AP through personally known safe ground; no territorial combat through the movement hook |
| Objective assault | 5 reserved gold plus 2 army AP per exchange; existing field screen and garrison may require separate exchanges |
| Local self-defence | Existing 2 AP and combat losses; no additional gold charge; cannot capture an unrelated hostile/neutral town |
| Reinforcement | Existing 15 reserved gold/2 AP near a personally known friendly supply town, restores 35 strength up to 100 |
| Recovery | Existing 2 AP/once-year care near an actual friendly town, with normal strength/stress/wound effects |
| Wait, refusal or failed attempt | At least 1 AP; one bounded action per pulse; failed assault refunds prepaid supplies |

No wages, landless supply economy or new troop-spawning system was introduced.
The named target never expands to another town. Intervening nonfriendly towns
are not valid transit or conquest tiles. A friendly objective can be approached
and held; a neutral one waits for a legitimate change or revision. Same-target
risk/priority/budget revisions remain available after it is secured. Removal
refunds unused authority on receipt and holds the physical company; recall follows
the ruler's position at dispatch and ends only at physical reunion. Menus,
repeated directions and paid accounts grant no time or actions.

Provisional force tolerance is .75/1/1.3 for cautious/balanced/bold, plus .035 times
average martial/leadership above 3. Thoughtful subtracts .15, Spirited adds .15,
and Steadfast adds .1 when advancing; preserve subtracts .2. Minimum assault
strength is 70/50/30 respectively, plus 15 under preserve. Reinforcement is sought
below 70 strength when advancing or 85 when preserving. Injuries, stress at least
80, bond and resentment affect care, retreat or refusal. These are explainable
strength heuristics, not exact combat/death probabilities based on unknown enemy
equipment. Existing combat and mortality rolls remain authoritative. Defeat kills;
critical wounds, untreated serious wounds and succession retain their prior rules.

Supplies are charged before potentially fatal campaigning callbacks. Death then
loses the remaining field purse once, without a negative balance or refunding spent
money. Repeated command cleanup is inert. Any undelivered extra central reserve
is cancelled/refunded once by the existing courier lifecycle. An available adult
campaigning heir may inherit without free AP; an absent one cannot teleport home.

All numeric choices are provisional. Human mortality balance, physical hardware,
founder-to-successor playtesting and the later owner/design gates are uncompleted.

## Knowledge and save contract

The commander uses personal terrain, town, enemy and political evidence. Current
self-carried AP/strength and own condition/skills are intrinsic. Unknown distant
ownership, guards, equipment, cards or another character's memories cannot inform
their route or early decision. Local observation can legitimately change it.
Actual collision and treaty legality still validate attempted actions. The actual
peace gate honours all supported pact forms: `truceUntil`, `allianceUntil`,
`allied` and `alliance`. A valid imported active alliance does not require a
matching truce field to prevent combat. Unsupported expiry/boolean values are
rejected atomically rather than coerced, including suppressed report values. A newly
ratified but unreceived peace can therefore prevent an attack before the commander
knows why; the failed attempt does not reveal hidden political facts.

`issuerKnowledgeView` provides UI and dispatch eligibility a pure causal merge of
the ruler's own persisted evidence and already-received court records. It does
not refresh from live world truth or mutate saved memories. Starting court town
records remain valid knowledge even where terrain is unexplored, matching the
existing shared baseline contract. That distinction preserves the earlier
aggregate-field and cross-generation ordering regressions.

Campaign movement/combat seals local terrain evidence through the existing scoped
observation mechanism. Reports and paid accounts retain observation/event,
dispatch and arrival dates; accounts repeat sender-known target facts and cannot
copy a later hidden capture/history. A final unseen conquest does not present
victory or stop the ruler before the required evidence arrives. Field cash,
central refunds and displayed authority keep the existing causal ledger rules.

All armed responsibilities reserve the entire supporting army, not only a named
expedition party. Both manual/autonomous assignment directions reject conflicting
authority. Older saves with one household expedition plus an appointment remain
loadable but pause both AP owners until the household expedition returns. Two
actual expedition contexts sharing an army/person/ruin are rejected atomically;
incomplete last-known contexts are not simultaneous world ownership.

Campaign directions are distinguished historically by advance/preserve priorities;
exploration directions retain their geometry. Old directions remain valid after
ended army-role changes; pending directions must match the current role. Old saves
gain no campaign automatically. Invalid future enums/targets/balances are rejected
before import replaces progress, including stale suppressed payloads. All earlier
mortality, partial-entity, succession, presence and alternative-menu guards remain.

## Verification and disclosures

```sh
npm ci --ignore-scripts
npm test
node --test tests/campaigners-model.test.mjs tests/campaigners-integration.test.mjs
git ls-files -z '*.mjs' | xargs -0 -n 1 node --check
git diff --check 6c75ec1580930333b0e1f1a91faa9c5328c1dc12 HEAD
npm run dev
# Another terminal, with compatible Playwright Chromium:
npm run test:browser:campaigners
# Every configured browser suite, preserving the existing campaign UI suite:
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {spawnSync} from "node:child_process"; const scripts=JSON.parse(readFileSync("package.json")).scripts; for(const name of Object.keys(scripts).filter(k=>k==="test:browser"||k.startsWith("test:browser:"))){if(spawnSync("npm",["run",name],{stdio:"inherit"}).status)process.exit(1)}'
```

The read-only Verify workflow includes `test:browser:campaigners` in dynasty and
retains the existing `test:browser:campaign` suite in world. It runs all model,
syntax and browser checks with the locked runtime. No standalone lint/typecheck/
build scripts are configured; those are not claimed as passing checks. Final
counts, exact frozen SHA, CI runs and independent verdict accompany the handoff.

Nine campaign browser journeys exercise actual controls: form/cost/treaty,
mobile departure/unseen capture/reload/dated receipt/physical recall, inert
inspection/manual guards, secured-target revision/account/removal, treaty wait,
atomic invalid imports, paired views and downloaded chronicle, supporting-army
exclusion in both directions, and older-overlap return/recovery. Desktop/mobile
screenshots are inspected; emulation is not physical-device testing.

Declared fixtures isolate mechanics using quiet NPCs, plain roads, initial funds,
known geometry and healthy existing armies. Rivergate is explicitly declared Reed
territory in treaty fixtures; default geography has no Reed-owned town. Mortality
and courier protocol tests declare their staged condition/clock inputs. They do
not establish organic balance or earned progression. Twenty seeded four-year
traces validate 400 pending, partial and annual save snapshots without rebuilding
knowledge on reload.

A separate ordinary public-action smoke trace used untouched Willow Valley,
standard pressure, ruthless mortality, 12 annual actions, fog disabled and seed
614923: recruit Ren, name him heir, issue an ordinary 30-gold campaign, leaving
5 central gold and zero court. No resources, positions, skills or enemy strength
were injected. By Year 2 Ren had 52 strength and had spent 15 field gold; he died
by Year 3, losing the remaining field purse. The dynasty continued with Hana,
and saves remained valid through Year 5. This demonstrates affordability, bounded
activity and real failure costs, not enjoyable balance or successful conquest.
