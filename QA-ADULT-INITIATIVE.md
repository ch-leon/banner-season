# Checkpoint 6a: unassigned adult initiative

Implementation base: verified main `4ff2c857ab0addeadf8099f56c3c786a55f3cfe4`.
Branch: `codex/dynasty-adult-initiative`. Exact-head CI and separate independent
acceptance are required before merge. This file describes the review contract;
it does not claim human balance, physical-device or generational acceptance.

## Playable scope

A living unassigned adult chooses useful study or a real visit using personal
knowledge, their trait and any already chosen lifelong goal. The household and
person dialogs show the motive, dated activity, physical position, remaining
time, reserved money, practice and requests. The ruler can reserve money or
pause/resume only when the adult is physically present. Ordinary activities and
return journeys need no repeated approval. Remote developments arrive through
the existing immutable dated report queue.

An existing lifelong goal is never silently selected, replaced, reset or claimed.
A governorship proposal is only a request. Reviewing it opens the existing
objective/priorities/budget/risk form. Declining once costs a court decision and
creates an eight-point resentment grievance. Later role and child activities,
landless play, regency, calendar changes and Chill are out of scope.

## Provisional mechanics

- Four personal AP per year, consumed by the shared bounded schedule. End year
  drains ordinary activity even without enemies or appointments. Reads, imports,
  selection and funding do not advance time or initialize missing records.
- A study session costs two AP. Free practice gives one practice; a five-gold
  lesson gives two. Four practice earns one education-attribute point, at most
  four initiative gains per life and attribute ceiling twelve. Existing mentoring
  and court training remain separate sources; tests isolate initiative gains.
- A visit follows known passable terrain: road/plain one AP, forest two. Known
  hostile forces/towns are avoided. Actual obstruction spends the attempted time,
  gives a bounded failure account and adapts toward home; no unseen route oracle.
  Co-location earns reciprocal bond +5 once per year. Diplomacy-educated visitors
  also earn one practice. Return uses actual movement toward the recorded home.
- Default money is zero. Court grants reserve 10 or 20 real gold for one court
  decision, capped at 40 unspent gold per adult. This is spending authority held
  in the household accounts, not a simulated physical purse/courier economy.
  Spent gold stays spent. Local pause or terminal/role handoff revokes only unused
  authority once; remote revocation is reported through the normal knowledge path.
- Pause and resume each cost one court decision and preserve remaining AP.
  Recruitment and new governor authority receive at most configured annual AP
  minus personal AP already spent. A return from governor duty also limits the
  personal pool to the lesser remaining balance. No role loop refills money/time.
- Two earned skill gains (or an Ambitious adult's existing governor goal) allow
  one request to govern a personally known friendly unoccupied town. This consumes
  one AP and grants no authority. Refusal is remembered; the request is not reissued.
- Injury/active illness spends bounded recovery waits, never free care or new
  mortality. Existing signalled dangers, witness-specific grief, death and
  physically present designated-adult succession remain authoritative.

## Persistence and evidence

`person.initiative` is optional for old saves and is created only before a real
simulation action or paid management. Its actor anchors physical presence before
ruler movement. It is a sealed causal fact: actor/home/activity/practice/funds/
proposal/history travel together. History is bounded to twenty rows, per-year
personal AP to four, funds to `budget - spent`. Invalid actual, personal-memory,
complete or partial future report payloads reject without mutating the input.

Personal observations now include independently dated complete attribute/bond
maps and the sealed activity, when physically observed. Successor promotion uses
those persisted facts and causal ordering. It never fills missing remote values
from the actual world. Ordinary court reports retain per-field effects, while
activity reports remain sealed; older arriving activity cannot refund spending
or erase newer experience. No global activity/proposal array can disclose other
remote actors. Existing incomplete lifecycle/force evidence semantics remain.

Office assignment, succession settlement, foreign ward, expedition party,
recruitment, governor direction, replacement command, death and accession all
stop the independent pool before taking new authority. A paused actor remains at
its physical position. Local menus require presence; recruiting additionally
requires the adult within one tile of the recruiting town. A former ruler's
existing activity location is updated at retirement, without inventing travel.

## Traceability and reproduction

Run `npm test`, `node --check` for all tracked `.mjs`, `git diff --check`, and every
package `test:browser`/`test:browser:*` script. The CI workflow uses Node 24 and
locked Playwright Chromium; no lint, typecheck or build script is configured for
this static ES-module application.

- `initiatives-model.test.mjs`: finite planner, real route costs, partial local
  evidence, funds, capped experience, once-only visits/proposals and corruption.
- `initiatives-integration.test.mjs`: quiet years; simultaneous adults; repeated
  funding/pause/resume; recruitment/governor time handoff; real visits/returns;
  proposal/grievance; preserved lifelong goal and unclaimed reward; death and
  accession; paired hidden worlds; atomic malformed actual/personal/report rejection.
- Its consequence test spends ten actual gold on two lessons, earns martial +1,
  recruits through the public action and fights a declared adjacent enemy.
  Removing only that earned point lowers both forecast and actual battle damage.
  Quiet terrain/enemy fixtures isolate mechanics; they are not human balance.
- `initiatives-lifecycle.test.mjs`: remote menu and distant-town recruitment
  rejection; foreign ward/expedition/settlement/death-command handoff; pending
  direction and removal; sealed out-of-order receipt through repeated reload.
- `initiatives-browser.mjs`: desktop/mobile visible household management and
  physical visit, unseen development, reload, dated receipt and local authority.
  The fixture file declares artificial layout/adult conditions; activity and
  resource changes are exercised through ordinary game actions.

Historical assertions are retained. Two fixture adjustments are intentional:
illness/political minor-heir tests pause Aki's already-created adult activity before
artificially setting his age back below eighteen. Remote political-death fixtures
now give Ren a paid Diplomat office, or recruit his witness army before departure,
because unassigned adults stay at their recorded court instead of implicitly
following the ruler. This prevents a now-present eligible Ren replacing Hana's
army in tests that specifically require no replacement. The partial-death matrix
retains all unknown-date/cause, accession, direction and reload assertions.

## Remaining gates

This checkpoint is not full F3 completion. F3.2/F3.3 and wider reputation remain
for the next bounded increment; F4–F6 remain in the execution plan. Human F0.8,
F0.10 policy, physical-device checks, F4.7 pacing and F6.5/F6.6 remain open.

## Initial candidate evidence — superseded by succession correction

30 October 2026 implementation verification: `npm test` passed all 666 checks
with zero failures/skips; all 97 tracked/new module syntax checks and changed-line
whitespace passed. The new initiative browser suite passed all ten journeys with
no page errors. Five desktop/mobile screenshots were inspected. Earlier fixture
and test-locator corrections are disclosed above; they do not count as runtime
failures on the final candidate. The full existing browser sweep and exact-head
remote CI are recorded in the PR/final handoff when terminal; neither is inferred
from targeted passes. Independent review remains a separate merge gate.

The completed local sweep passed all 19 browser suites / 200 journeys. One old
illness browser fixture initially failed because it directly de-aged an active
adult Aki to seventeen; migration correctly rejected that contradictory fixture.
The replacement pauses his activity before the declared age override, exactly
as the model boundary fixtures do, and retains every succession/age/reload
assertion. All fourteen illness browser journeys then passed. This replacement
changes tests and this evidence note only; runtime files are identical to the
initial published `05cb416` candidate. The new ten-journey initiative suite and
all other eighteen-suite assertions remain intact. Exact-head remote CI and
independent acceptance are still separate gates.


## Independent succession finding and bounded replacement

Independent review blocked `75b5b96`: choose four annual actions in a fresh
campaign, designate Ren, wait twice, then pass the banner. Ren had spent all four
personal AP, yet the inherited army retained two usable AP across reload. The
same violation was reproduced with eight/twelve actions and at 1440px/320px.

The correction captures `remainingRoleActions` before terminal cleanup or role
changes. The common authority ceiling is configured annual AP minus already
spent personal AP, further bounded by any current-year governor balance. The
surviving army keeps the lesser of its own remaining AP and that ceiling. This
applies to direct inheritance and merging the heir's existing banner, in both
voluntary and forced succession. No army or time is fabricated when the existing
physical-court rule makes succession unavailable. Recruitment, new governance
and local replacement command share the same helper.

Capturing first matters at an annual death: previous-year personal expenditure
must not be relabelled current-year spending by terminal cleanup. The established
stop-before-annual-refresh behavior remains; succession does not refill the old
army. Unused money is revoked once, independently of the time calculation.

`initiative-succession-time.test.mjs` adds twenty-nine regression cases covering
fresh 4/8/12-action openings with zero/one/two waits, voluntary and declared forced
battle death, old/existing/missing banners, governor accession, annual fatal
illness, repeated requests, actual movement, visible projection and reload.
`initiatives-browser.mjs` adds desktop/mobile fresh-play reproductions using real
heir, wait and succession controls and checks that no movement authority returns
after reload. Existing assertions remain intact. Full configured checks and
replacement exact-head CI must pass before independent re-review; this note
records the contract, not an acceptance verdict.

Replacement-local checks: `npm test` passed 692 checks with zero failures/skips;
all 98 module syntax checks and whitespace checks passed. The complete initiative
browser suite passed twelve journeys with no page errors, including fresh desktop
and mobile succession reproductions; both new screenshots were inspected. The
full nineteen-suite browser sweep and exact-head CI run are tracked to terminal
results in the handoff. No existing assertion was removed or weakened for this
correction, and no further runtime expansion is included.


A subsequent adjacent model audit withdrew intermediate `7cd9fd4`: ordinary
replacement could give a deceased commander's army to an adult with a pending
or holding governorship, producing conflicting authority and an unloadable save.
The correction excludes any live responsibility from ordinary replacement;
legitimate governor-to-ruler accession still ends that responsibility normally.
Three additional cases cover pending, holding and physically returned governors,
including preserved role AP and duplicate-death/reload behavior. The reproduction
uses declared adult Aki and public recruitment/direction/death actions. This new
case is model-verified; a visible fatal-combat reproduction is not claimed.
The earlier full 692-check / 202-journey results belong to the intermediate
candidate; the replacement is rerun separately and its exact evidence is in the
handoff. No existing assertion is removed or weakened.

## Cumulative duty-time correction after independent review of `5d597b4`

That candidate closed the exhausted-heir exploit but failed a natural sequential
handoff: with eight annual actions, governor travel/return spent two AP, personal
study spent two more, and recruitment incorrectly granted six army AP. Twelve
actions granted ten instead of eight. The former minimum of two remaining pools
did not accumulate distinct work. The previous 695-model / 202-journey pass is
historical evidence, not acceptance of that candidate.

`action-time.mjs` now keeps a private, persisted account per person: calendar
year, settled total expenditure, settled personal expenditure, and the identity
and AP baseline of the currently tracked actor. A read adds only the decrease
since that baseline. A handoff settles it before replacing the actor, then binds
the new actor's already-capped allowance. Repeated reads, migration and repeated
rejected commands cannot debit or credit time. A transferred ceiling is not a
second expenditure. Personal activity still has its separate four-AP annual cap;
it also cannot exceed the remaining common annual allowance. Army movement and
combat retain their actual AP costs and existing army capacity.

The same account spans recruitment, governor appointment/reappointment, personal
start/resume, existing-army succession, voluntary/forced succession and ordinary
replacement. Death, revolt, exile and retirement settle an outgoing actor before
it disappears or changes owner. The calendar boundary grants the next allowance;
terminal cleanup and annual fatal succession do not refill an old army.

The optional ledger preserves old saves. Without it, authority reads use actual
current-year costs retained in personal/governor histories, bounded by existing
pool deficits; transferred ceilings are combined by maximum, not added as costs.
This compatibility inference uses recorded execution evidence only and does not
rewrite a save on read or migration. If an old save has already discarded its
historical costs, they cannot be recovered exactly; retained AP ceilings remain
bounds. New ledgers keep cumulative costs independently of narrative pruning.
Malformed ledger shapes, dates, counters and pool types reject atomically.

The ledger is excluded from all knowledge snapshots and report paths. Sealed
reports, personal memories, their dates and arrival order remain unchanged;
received AP stays dated evidence, not a live authority reconstruction.

`cumulative-action-time.test.mjs` adds forty cases: 4/8/12-action recruitment,
renewed governance, voluntary/forced accession, ordinary replacement, existing
heir movement, reverse/multiple transitions, no double counting, annual refresh,
old saves, narrative pruning, private-report exclusion and corruption rejection.
The natural governor→recall→study→recruit path changes no fixture resources.
Voluntary multi-duty cases explicitly add a court-decision allowance to isolate
the AP invariant; replacement declares adult Aki, forced cases declare a death,
and annual refresh uses a quiet-world fixture. Those are mechanism checks, not
claims of naturally earned play.

Four additional visible journeys cover desktop 1440px and mobile 320px at eight
and twelve actions. Real appointment, wait, recall and recruitment controls grant
exactly four/eight AP; reinforcement, scouting and travel exhaust that authority.
Reload preserves both intermediate and exhausted balances, repeated blocked
commands preserve state, and Hana retains only her own separate remaining time.
All twelve previous initiative journeys and their assertions remain intact.
The focused forty model cases and sixteen initiative browser journeys passed;
the full configured local sweep and exact-head CI are recorded in the candidate
handoff. Separate independent re-review remains mandatory. No merge, deployment,
formal approval, human balance or physical-device acceptance is claimed.

One existing assertion needs an explicit semantic correction: the former-governor
recruitment case in `governor-integration.test.mjs` expected the saved governor
balance (five AP) even though that same return pulse also performs two AP of
personal study. The first full replacement run exposed it (734 pass, one fail).
The case retains return, recruitment and reload checks, explicitly asserts the
two study AP, and now requires three army AP before and after reload. Keeping
five would retain the reviewed defect. No other pre-existing assertion is removed
or weakened; independent review must assess this documented expectation change.

## Import integrity after independent review of `ef0bae5`

Independent review confirmed both natural AP exploits closed at 4/8/12 actions,
including the justified five-to-three governor-test correction. Acceptance still
failed on deliberately corrupted imports: Ren's pending study expenditure could
be erased by replacing his tracked pool with Hana's army, a nonexistent army or
an impossible baseline. This was reproduced through file import/recruit/reload
at desktop and mobile sizes. No new naturally generated failure was found.

Ledger validation now requires every non-null pool to identify an existing actor
owned by that person. Personal IDs must match the person, governor IDs must match
their governorship and recorded year, and army IDs must identify their own banner.
An active actor must remain bound to its matching pool, including when the ledger
is forged with an older year or detached pool. A baseline cannot be below the
actor's remaining AP or exceed its annual/personal allowance when combined with
settled expenditure. Retained personal/governor cost histories are independent
lower bounds: lowering a baseline cannot erase already recorded work. Pruned
history is not reconstructed, and valid settled terminal records need no dead
actor. Cross-year terminal cleanup settles a tracked personal actor before
changing its date; it does not refill time or disturb another tracked role.

Received knowledge rejects `actionTime` properties anywhere in its structured
state, fragments, memories or report values. This is a representation-integrity
rule: the corrupted file already contained those data, so the earlier acceptance
was not a newly generated leak from hidden world truth. Private execution time
continues to be excluded from normal snapshots and reports.

`action-time-import.test.mjs` adds 38 model cases for every pool kind, foreign and
missing IDs, active/detached mismatches, impossible/forged baselines and dates,
private-field contamination, atomic rejection, terminal cleanup, valid old saves
at 4/8/12 actions and unchanged delayed/partial knowledge. Two additional actual
file-import browser journeys at 1440px and 320px reject all four reported forms,
preserve the exact previous campaign/autosave through Continue/reload, and then
recruit legitimately with four AP. All sixteen earlier initiative journeys and
all prior assertions remain intact.

The focused 114-case run passed. Preliminary full verification runs were stopped
before candidate freeze after additional declared older-year corruption and legacy-overdraw probes;
full verification restarted on the final validator. Exact candidate SHA, complete
model/browser results and CI are recorded in the handoff. Separate independent
re-review is still required. PR #9 remains draft; the earlier unclassified
PR-description write failure is not retried. No merge, deployment, formal
approval, human balance or physical-device acceptance is claimed.

A declared ledgerless legacy-overdraw fixture is also covered: retained costs
above the annual cap exhaust the current allowance, rather than creating an
unloadable save after the next valid handoff. No past action is undone, no extra
AP is granted, and natural generation of this constructed history is not claimed.

The first completed full model run passed 770 checks and exposed three old
constructed fixtures that removed an army directly without settling its new
private ledger: stale entity reports, explicit absence/exile and the rebel-away
presence row. Each fixture now calls the same `checkpointRoleTime` cleanup used
by actual death/revolt paths before its declared army removal. Every existing
assertion is preserved: delayed reports, non-recreation, physical presence,
succession eligibility and reload still have their original expectations. These
are fixture setup corrections; no runtime validator exception was added.

Final replacement-local verification: all 773 model checks passed with zero
failures/skips; all 101 module syntax checks and whitespace checks passed; all
19 configured browser suites passed 208 journeys. The initiative suite includes
18 journeys with zero page errors and inspected desktop/mobile import evidence.
Exact-head CI and independent re-review remain separate gates, recorded in the
handoff after publication. No source assertion was weakened for import validation.

## Terminal responsibility cleanup after review of `3539ad6`

Independent review rejected `3539ad6`: an appointed governor could be exiled
through enabled controls, leaving the responsibility live after its action-time
binding was closed. The resulting autosave failed strict import validation.
The desktop/mobile reproduction uses a declared resentment-80 threshold after
ordinary appointment and two Waits; naturally earning that threshold was not
demonstrated. It does not edit a ledger or inject a malformed save. Previous
natural AP and corrupted-import findings remained closed in that review.

Exile now ends the person's live responsibility in the same transition that
removes their household authority. The same audit closes revolt responsibilities
at the faction change and includes defenders in immediate death cleanup, alongside
the already handled governors, explorers and campaigners. The shared unavailable
command handler settles a still-bound governor actor before ending it. This does
not relax any import or private-knowledge validation. Ordinary recall/return,
reconciliation, succession eligibility and army replacement keep their established
rules; no new automatic return or remote court action is introduced.

Terminal cleanup retains physical actor coordinates and already spent AP. Carried
appointment funds become spent/lost, exactly as in the existing unavailable-command
policy; succession returns unused authority instead. Pending directions retain
their dispatch snapshots and central reserves until delivery detects the ended
command and cancels/refunds once. They cannot revive the responsibility. Local
exile is observed at court; remote death/revolt remain in the existing observation
and delayed-report pipeline. No current distant facts are copied to the ruler.

`terminal-responsibility.test.mjs` adds 62 checks: governor pending, active, holding,
recall-pending, recalling and completed-return states at 4/8/12 actions for exile
and death; voluntary/fatal succession; central reserve settlement; all three army
responsibilities on exile/death; all governor states on rebellion; and unseen
governor death through sealed dated receipt and reload. Setup uses public direction
and delivery transitions. Warning/resentment thresholds, direct annual-family
invocation, isolated plain-road travel and fatal deaths are declared mechanism
fixtures, not earned political play or human balance evidence. The first focused
run caught test setup issues (unobserved recruitment and an invalid exploration
radius); fixing those setups preserved the intended invariants. Completed-return
rebellion uses the person's current position rather than the historical governor
actor, and the distant-travel test starts with fog disabled. The final focused
62-check run passes. No existing assertion was changed.

Two additional browser journeys use real appointment, Wait and exile controls at
1440px and 320px, with only the explicitly declared observed resentment threshold.
They verify the enabled action, ended authority, cleared office, lost carried funds,
settled ledger, exact live/autosave equality and Continue through two reloads. All
20 initiative journeys pass with zero page errors; desktop/mobile screenshots were
inspected. Full configured checks and exact-head CI are reported in the final
candidate handoff. Separate independent acceptance is still required. PR #9 remains
draft/unmerged, and the unclassified PR-description update is not retried.

Full replacement model verification passed **835 checks, zero failures/skips**
(`npm test`), with **102 module syntax checks** and whitespace validation passing.
Nine additional local prior-study → governor → exile roundtrip probes passed at
4/8/12 actions and zero/one/two study turns. They use the same declared resentment
threshold and do not alter ledger data. No lint, typecheck or build script exists
in this static-module repository; these are not claimed as completed checks.

The complete local browser sweep passed **19 suites / 210 journeys**, including
all 20 initiative journeys, without rerunning a failed suite. The final full
model run likewise passed on its first completed run for this replacement.
Commands: `npm test`; `git ls-files -z --cached --others --exclude-standard
'*.mjs' | xargs -0 -n1 node --check`; `git diff --check`; and each of the 19
`test:browser*` scripts listed in `.github/workflows/verify.yml`, using
`CHROMIUM_PATH=/usr/bin/chromium` against the local static server on port 4173.
Local evidence: `/tmp/banner-terminal-model.log`,
`/tmp/banner-terminal-browser-all.json`, and per-suite
`/tmp/banner-terminal-test-browser*.log`. Exact published SHA/tree and CI run
are supplied in the handoff; independent acceptance remains pending.

## Reconciliation lifecycle after review of `7263088`

Independent review found that rebellion correctly ended an existing activity but
paid pardon did not reopen it. A reconciled Child could remain eligible yet show
Study · Ended through later years and reloads. That reproduction uses a declared
resentment/advance-warning threshold; naturally earned rebellion is not claimed.
All earlier terminal-save, natural AP and corrupted-import findings stayed closed.

Paid reconciliation now reopens the **same** activity record. An eligible adult
resumes with remaining personal/shared annual time; an adult receiving an estate
keeps the record paused while holding that office. Experience, practice, proposals, lifelong goal/reward records and the
spent/funded allowance are not reset. Earned skills/deeds are retained; the
existing pardon relationship and grievance settlement still applies. The existing 20-gold pardon or 30-gold estate settlement and court cost
still apply. No returned personal allowance is granted again. The actor keeps the
physical rebel-banner position rather than returning to an earlier study position.
Rebel-banner time already used that year is charged to the person's shared annual
account before activity is rebound; personal study still has its separate four-AP
cap. Repeated pardon or resume cannot repeat the transition or regenerate time.

Previously saved, already-reconciled eligible adults with ended records can use
the existing **Resume activity · 1 court** decision. The UI exposes that explicit
action, while other activity decisions remain blocked until resume. Migration,
reads and annual refresh do not silently reactivate an ended record. Recovery
conservatively retains the stored same-year AP ceiling when no rebel banner
remains to establish its spent time; the next genuine annual boundary refreshes
normally. Dead/exiled people, the current ruler, remote people and assigned adults
retain their eligibility/presence restrictions. An attempted rebellion with no
legal banner position now leaves the activity intact, since no faction transition
has actually occurred. This fixes a second reversible-versus-terminal edge without
relaxing validation or automatically rebuilding knowledge.

`initiative-reconciliation.test.mjs` adds 28 checks: 4/8/12-action pardon after
rebel turns, partial/exhausted same-year study, repeated rebellion and pardon,
estate-to-unassigned handoff, an actually claimed study reward, explicit recovery
of the previously generated ended-record shape, read/migration purity, terminal
and remote rejection, and a failed rebellion. Unrelated opening enemies are
removed for this model matrix so ordinary ruler death does not obscure the
lifecycle assertions; thresholds, direct same-year family processing and the
compatibility shape are declared fixtures. The final focused 28-check run passes.

Two additional desktop/mobile journeys use the untouched seed-614923 opening,
real study-goal selection, funding, Waits, annual advance, paid pardon, protective
reinforcement and new study through Year 3. Only the rebellion threshold is
injected into that main journey. Each also tests a separately disclosed old-build
compatibility copy with ended activity/accounting, an explicit paid Resume and
reload; that copy supplies no time/resources to the main earned-progression trace.
The first browser attempt passed the prior 20 journeys but lost the ruler to
ordinary combat in both extended new traces. The corrected strategy buys real
reinforcement rather than altering NPCs/resources/positions or weakening the
activity assertions. All 22 initiative journeys then passed, with no page errors.
Screenshots at 1440px and 320px show preserved Year-3 study, two earned skill gains,
remaining AP and finite funds. Year-4 natural survival, human balance and physical
devices are not claimed. All pre-existing assertions remain unchanged.

Full configured local checks and exact-head CI are recorded in the final candidate
handoff. PR #9 remains draft/unmerged until independent acceptance. The previous
unclassified metadata-write failure is not retried; no deployment or formal PR
approval is authorized by this checkpoint.

The final full local model run passed **863 checks, zero failures/skips**. All
**103 module syntax checks** and whitespace validation passed. Commands remain
`npm test`, the tracked/new-module `node --check` sweep, and all 19 browser scripts
listed in `.github/workflows/verify.yml` with `CHROMIUM_PATH=/usr/bin/chromium`.
Evidence is retained in `/tmp/banner-reconciliation-model.log` and the
`/tmp/banner-reconciliation-test-browser*.log` suite logs; the final browser
aggregate and exact-head CI are reported at candidate freeze/handoff.

The final whole-source browser sweep passed **19 suites / 212 journeys**,
including all 22 initiative journeys, with no failed-suite retry in that sweep.
Aggregate: `/tmp/banner-reconciliation-browser-all.json`. The earlier new-journey
strategy failures described above remain disclosed. No prior regression assertion
was weakened. The published head/tree, completed CI result and remaining independent
review gate are recorded in the exact-candidate handoff.
