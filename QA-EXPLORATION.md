# Autonomous exploration checkpoint

29 October 2026. Candidate branch: `codex/dynasty-exploration`, based on verified
main `db4f12bd47933ec1255d3cf8e7447eb31ba2dac8` (governor PR #4).
This is checkpoint 3a of `DYNASTY_EXECUTION_PLAN.md`. Campaigning remains 3b;
no full F1/F2 completion, human balance acceptance or later-phase completion is
claimed. Independent review and exact-head CI are required before merge.

## Playable contract and provisional numbers

Raise an existing adult relative's army using the normal 25-gold/one-court action,
then choose **Area explorer** in their responsibility form. Specify a friendly
supply base, a centre coordinate, survey or discoveries priority, cautious/balanced/
bold risk, and lifetime gold authority (UI 0–300). The clipped square extends two
tiles in each direction. The base is a supply reference, never a conquest target.
Dispatch uses one court decision plus actual newly reserved authority. Ordinary
couriers cost zero, urgent couriers ten; sending grants no time or actions.

The explorer chooses routes using their own dated terrain, places, threats and
political knowledge. Actual terrain, collision, peace and resource rules still
validate attempts. Nearby threats can cause self-defence, retreat, refusal or an
honest inability; exploration never grants hostile-town conquest authority.
Traits, martial/leadership, wounds, stress, resentment and the ruler bond affect
those choices. Another ruler's sealed legacy cards do not inform this relative's
decisions or modify their expedition risk.

| Action | Actual costs and effects |
| --- | --- |
| Move | Existing army terrain/AP cost; no new army or annual AP reset on dispatch/revision |
| Survey | 2 AP + 5 reserved gold; seals locally observed radius-2 terrain and places; successful formal surveys accumulate toward the explicit objective |
| Visit known landmark | 2 AP + 5 reserved guide gold; existing shrine/caravan/watchtower effects and once-only rewards |
| Watchtower | Existing radius-4 terrain chart; mutable landmark state remains constrained to the actor's radius-2 observation |
| Enter ruin | 2 AP + 5 reserved guide gold; requires at least 4 AP for entry, one chamber and return; only the existing commander enters |
| Chamber | 1 AP; existing treasure/trap/wound/death mechanics, no new random rolls on reload |
| Return from ruin | 1 AP; banks existing loot/rewards once; retains a separate context from the ruler's party |
| Reinforce | Existing 2 AP + 15 reserved gold near a personally known friendly supply town |
| Wait, refuse or blocked attempt | At least 1 AP, at most one action per shared pulse |

Risk depths are provisionally 1/2/4. Thoughtful characters and average martial/
leadership below 3 each reduce the limit by one (minimum one). Forecast danger
thresholds are 35/55/80%. Wounds, high stress, a nearby threat, a revised direction,
removal/recall, the final AP or less than five gold remaining cause a return from
the ruin. That five-gold threshold is a reserve decision, not another chamber fee.
Existing traps can seriously wound a character even in an early chamber. Ruthless
expedition fatality begins in deeper chambers under the unchanged existing rules;
the UI separately explains conditional untreated serious-wound mortality. Safe
return is not immunity from a later wound outcome or hostile attack.

A completed formal survey remains an active responsibility with `completedYear`;
it waits without more spending until revised, removed or recalled. Changing the
objective resets progress only on delivered revision. Other changes preserve it.
A revision received inside a ruin requires a return before further exploration.
Removal returns from a ruin, refunds unused authority once, then holds at the real
position. Recall follows the dispatch-point coordinates and ends only upon physical
reunion with the ruler. Repeated orders cannot grant actions. Fatal loss disperses
the command and loses carried funds/unbanked loot. Immediate succession stops the
schedule; an inheriting explorer abandons unfinished chambers. Adult physical-return
eligibility and minor ineligibility are unchanged.

These numbers are bounded implementation assumptions for review, not human-tuned
balance. No landless opening, new courier simulation, illness/regency or military
campaigning was added.

## Knowledge, persistence and authority

Character and inherited court memories now include `places`. Existing campaigns
without that group receive an empty map, never a current-world reconstruction.
New personal observation records local facts; received directions transfer only
what their issuer knew at dispatch. Survey/tower evidence is sealed at observation
and persists through delay/reload. The ruler's chart, views, route APIs, objectives
and downloadable chronicle do not gain an unseen discovery before receipt.

Paid exploration accounts repeat sender-known terrain/landmarks with original
observation dates, not a current target-world snapshot. They acknowledge only
orders proven received by that character. Unavailable/dead/rebel/exiled senders
cannot fabricate replies; paid courier fees are not refunded. Court records merge
with a physically returned heir's personal evidence and retain dated landmarks
through subsequent generations without newer hidden-world reads.

Nested chamber reports arriving before their expedition context remain incomplete
evidence until a valid context arrives. A later null context suppresses stale child
fields. All future values, including suppressed ones, are validated before import;
malformed arrays, positions, parties, ledgers and payloads cannot replace progress.

Exploration uncovered an existing authority-cache ordering problem. New reports
seal budget/spent/funds together. Legacy same-event pairs are supported when the
third value is uniquely determined; impossible pairs and raw inconsistent snapshots
are rejected. Projection-only reconciliation cannot lower known authority below
known spending, but preserves the original authority clock so a legitimate delayed
grant is not suppressed. This creates no actual cash or treasury refund. Removal
pairs imply their same-event spending instead of inventing remaining money.

## Shared expedition authority correction

The first candidate `dc367b4514afdb5817b9b36972f21927d38bfcd3` passed its configured
CI (`40938400867`), but independent investigation established that a household
expedition could use a relative's army while the commander, outside the party,
was assigned exploration. A manual push could then spend the appointed army's AP.
The review stopped without a final acceptance verdict; its complete visible
sequence was unconfirmed. Implementation-side model and actual mobile controls
subsequently confirmed the conflict and the corrected behavior.

Both explorer and defender dispatch now reserve the entire supporting army:
a household expedition must return before it can receive either responsibility.
The reverse manual expedition path rejects appointed armies. Landmark visits
cannot borrow an army already supporting the household expedition. Both forms
explain the restriction, and rejected dispatch is atomic (court, gold, AP,
orders, knowledge and RNG remain unchanged).

For compatibility, an old save with one household expedition plus an appointment
can continue: autonomous actions and manual pushes using that army pause until
its household expedition returns through the existing free return action. No AP,
loot, authority or money is silently reconstructed. Two actual expedition contexts
sharing an army, party member or ruin are rejected atomically. Causal cached reports
can temporarily describe overlapping old contexts; projection validation preserves
that dated incomplete evidence rather than enforcing simultaneous world ownership
on the ruler's last-known state. All other shape/value validation remains active.

This correction requires a new exact-head CI run and independent acceptance; the
first candidate's green CI does not establish acceptance of this replacement.

## Reproducible verification

```sh
npm ci --ignore-scripts
npm test
node --test tests/exploration-model.test.mjs tests/exploration-integration.test.mjs
node --test --test-name-pattern='supporting army|reverse manual|legacy overlapping|dual actual' tests/exploration-integration.test.mjs
git ls-files -z '*.mjs' | xargs -0 -n 1 node --check
git diff --check db4f12bd47933ec1255d3cf8e7447eb31ba2dac8 HEAD
npm run dev
# In another terminal, with a compatible Playwright Chromium installed:
npm run test:browser:exploration
# Run every configured browser suite at the checkpoint:
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {spawnSync} from "node:child_process"; const scripts=JSON.parse(readFileSync("package.json")).scripts; for(const name of Object.keys(scripts).filter(k=>k==="test:browser"||k.startsWith("test:browser:"))){if(spawnSync("npm",["run",name],{stdio:"inherit"}).status)process.exit(1)}'
```

The existing read-only Verify workflow runs the full model/syntax job and all
browser suites in three groups, with the new exploration script in dynasty.
It uses the locked Node/Playwright versions and retains logs/screenshots as artifacts.
There are no configured standalone lint, typecheck or build scripts for this static
ES-module app; those are not claimed as passing checks.

Local implementation evidence before freeze: **442 model checks passed**. This
includes 25 exploration decision tests, 27 engine/integration tests, and 400
validated save snapshots across 20 seeded four-year traces. The prior 390 checks
remain enabled. All 15 browser suites passed (156 journeys: core 44, world 47,
dynasty 65). Desktop and mobile-emulation screenshots were inspected. All 74
ES modules passed `node --check`; changed-line whitespace passed. Remote CI and
independent acceptance are recorded separately with the frozen handoff.

Ten exploration browser journeys cover actual form validation/costs, mobile
unseen discovery/reload/dated receipt/physical recall, legacy menu rejection,
objective revision, independent ruin/account/removal state, atomic bad imports,
paired household/realm/chronicle output, inherited landmarks across a second succession, and shared supporting-army
reservation/recovery across the household and autonomous expedition paths. Screenshots are inspected at desktop and mobile emulation; physical
hardware and human balance/playtesting remain unperformed gates.

Fixtures explicitly quiet enemies and simplify terrain, resources, AP and landmark
positions to isolate mechanisms. The successor fixture declares adult eligibility.
Those injected scenarios do not establish earned-resource founder progression.
