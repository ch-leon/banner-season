# Mentored childhood checkpoint 6b.1

Base: `5f723db71f9eaf7a79a4370156603cea74449b04` (PR #9 merged and independently
accepted). Branch: `codex/dynasty-mentored-childhood`. Independent review is a
separate required gate; this record does not claim human balance acceptance.

## Playable contract and provisional numbers

A ruler retires or appoints a physically present adult aged at least 35 as Mentor,
then names an available child aged 6–17. The pair must occupy the same physical
tile at/adjacent to a friendly settlement. One mentor supervises one named pupil;
one child has one active mentor. The pair survives a change of ruler without
silently choosing that ruler's children. Children under six have no autonomous
lesson actor; ages 6–11 use supervised lessons/local community visits; ages
12–17 can additionally attend the pre-existing paid court course. Age 16's heir
nomination rule and age 18's adult inheritance/office rules are unchanged.

Appointment/revision costs one court decision and reserves an explicit 0, 10 or
20 gold on the **child's** existing personal account, up to 40 unspent gold.
No implicit treasury access: a lesson spends 5 reserved gold and 2 AP from each
participant for two practice, or spends the same AP for one free practice.
Four practice yields one skill, with at most four experience gains on the same
lifelong personal record. Visits spend 1 AP each and add 5 reciprocal bond once
per year. Lessons-first or visits-then-lessons is explicit. A local community
visit is inside the shared settlement, not a disguised map journey. No child
army, expedition, office, unsafe travel or remote court authority is granted.

Both use the existing four-personal-AP cap and cumulative annual action ledger.
Failed participation spends one mentor AP, no pupil AP, funds or reward. Illness,
injury, missing contact, a hostile settlement or exhausted time prevents rewards.
An explicit pupil revision settles the mentor's old account before opening the
new one. A present former pupil settles at once; a distant former pupil retains
their reserve until the termination notice reaches them. Both records and the
mentor's remaining time are preserved. Ending costs one
court decision, requires local participants and refunds only unspent funds.

These numbers are provisional design assumptions. Tests establish execution and
conservation, not enjoyment, sensible pacing or human approval of the numbers.

## Learning and lifecycle boundaries

The free every-third-year Mentor bonus has been removed. Existing natural
childhood growth, coming-of-age, education choices and childhood events remain
separate causes with their existing rules. Court tuition for every child now consumes two personal AP in addition to its existing eight
gold and one court decision; its direct skill gain does not also increment lesson
practice. Changing education never silently relabels previously earned practice:
the personal record retains its named curriculum.

Both actors are anchored before the ruler departs. Retirement anchors a former
ruler even if no personal record existed, including a younger retiree not yet
eligible to mentor. A role/expedition/ward/terminal handoff immediately invalidates paired execution.
Each person settles their own account at their own location. A co-located witness
settles immediately; an unaware distant survivor retains their last-known plan
and reserved funds until a dated termination notice arrives, then pauses and
settles their own reserve. This is a correction to the first candidate's eager
shared settlement, which disclosed the distant participant's private evidence. Reconciliation resumes the same
eligible adult record without reopening an old pupil relationship or granting
money/time. Natural adulthood ends supervision and continues the child's same
personal record with the normal annual allowance. Succession preserves an
unaffected pair, or closes it if the successor was a participant. Every role
handoff retains cumulative spending; old-save reconstruction remains conservative.

## Knowledge and import contract

The mentor directive is an optional strict object inside that person's sealed
initiative: pupil identity, priority, start year and active/ended status. The
child uses the existing sealed actor, account and history schema. Observations
record each person's skills, bonds and activity; immutable courier payloads are
ordered using existing causal evidence. Neither the private action ledger nor the private `mentoringNotices` delivery
ledger is a received fact. A failed lesson report uses the mentor's own account, never the
unavailable pupil's actual private narrative. No load, view or migration creates
lessons, actors, rewards, current remote facts or a fresh resource allowance.

Current authority validation enforces valid age/role and unique executable pairing;
schema validation also checks historical ended pairs without demanding current
childhood. A pending private closure explicitly distinguishes an unaware
survivor's intention from execution authority. No executable tutor may coexist with
a pupil-targeted closure. A prior mentor's dated intention may remain active while
its termination is pending; it cannot authorize restoration, claim a new pairing
or block cleanup of a newer assignment. Notices have known distinct participants, an initiating
participant, an event year and the existing one/two-year ordinary courier delay.
They contain no positions, history, money or pupil facts. An explicit recipient
role change settles their own account and consumes the notice before new duty;
new arrangements cannot be cancelled by an obsolete notice. Repeated delivery
cannot refund money twice. Migration validates without delivering. A directive can legitimately wait after physical separation or changed
town ownership; an active directive is not proof that a lesson may execute.
Malformed IDs, self/duplicate pairs, future dates, invalid positions, forged AP
pools and private-field contamination reject before import commits. Historical
and partial received records are validated as evidence, not current authority.

## Requirement-to-test evidence

| Requirement | Reproducible checks |
| --- | --- |
| Pure local decisions, paired debit, finite child funds | `tests/mentoring-model.mjs` |
| Named pairing, free practice, visits, remote receipt/reload, hidden world noninterference | `tests/mentoring-model.mjs`, `tests/mentoring-browser.mjs` |
| 4/8/12 cumulative time through ending/reappointment/recruitment/governorship/accession | `tests/mentoring-lifecycle.test.mjs` |
| Age boundaries, natural adulthood, illness, death, exile, rebellion, pardon | Both model files and visible browser journeys |
| Meaningful skill consequence | Natural-age model journey: one earned stewardship point changes later actual governor income by one; browser controlled-adulthood counterfactual: the two recorded childhood leadership gains change actual battle damage |
| Corrupt import atomicity and private ledger rejection | Model corrupt-payload matrix and desktop/mobile real file import/reload |
| Separated pair cleanup, deferred settlement, role/death/adulthood interleavings, malformed notices | `tests/mentoring-cleanup.test.mjs`, six additional desktop/mobile browser journeys |
| Full regression coverage | `npm test`, all configured browser scripts, module syntax and `git diff --check`; CI runs the new browser suite as well |

## Qualification and corrections

Fresh retirement, appointment, funding and paid lessons use ordinary public
controls without injected money, age or AP. Remote activity journeys use declared
quiet enemies, truces and plain roads to isolate reporting. Natural adulthood is
covered separately from controlled age/resentment/death/extra-court transition
fixtures. Browser later-combat evidence uses a declared adult-age and enemy fixture;
it is not an earned full-life military playthrough.

Initial new tests had four setup errors: a court-course API name; treating an
extended-family minor as the current ruler's child for heir nomination; expecting
a founder with no parent to rebel under descendant rules; and attributing normal
age growth to mentorship. They were corrected to the existing semantics with
separate direct-child heir checks and an explicit age-35 descendant fixture.
Initial browser assertions navigated to hidden extended-family controls or
expected an old abbreviated report-date label; they were corrected to the visible
navigation and actual full date wording. No existing assertion was removed.

Adversarial tests also found and fixed two runtime integration defects before
publication: a ruler death could skip the paired actors' annual refresh, now
performed once at the next real step (or a first local court course); nested terminal cleanup could emit a death
location before the associated role/date/cause, now sealed together after cleanup.
The reporter-death test preserves immutable evidence through succession and
reordered arrival. Repeated delivery allows existing local eyewitness stamps to
refresh while requiring unchanged received state, sent facts and resources.

## First candidate verification (historical)

- All 78 new focused model/lifecycle checks pass, including 180 accepted snapshots
  across nine four-year seeded traces; all 863 previous baseline checks passed
  during integration.
- All 109 module syntax checks and changed-line whitespace pass.
- Nine new desktop/mobile browser journeys passed; screenshots were inspected
  at 1440px and 320px. No unexpected browser errors in that completed run.
- The first full browser sweep encountered mixed cached module versions in the
  campaign and rollout suites while a shared export was being added:
  `SyntaxError: The requested module './adult-initiative.mjs' does not provide an
  export named 'refreshPersonalActivityTime'`, followed by navigation timeouts.
  Fresh-context reruns passed 17 campaign and 12 rollout journeys unchanged.
- Final complete local checks: **941 models passed, zero failures/skips; 109
  module syntax checks; whitespace clean; 20 browser suites / 221 journeys passed**,
  including the two disclosed fresh-context reruns. No existing tests were removed.
- Commands: `npm test`; `git ls-files -z '*.mjs' | xargs -0 -n 1 node --check`;
  `git diff --check`; every `test:browser*` script in `package.json` with
  `CHROMIUM_PATH=/usr/bin/chromium` and the static `dist` server on port 4173.
  No separate lint, typecheck or build command is configured.
- CI runs these full checks on the exact PR head, including the new mentoring
  browser script. Its terminal result and run URL accompany the frozen handoff;
  this pre-publication record does not claim an unobserved CI outcome.
- Local evidence: `/tmp/banner-mentoring-final-model.log`,
  `/tmp/banner-mentoring-final-evidence.json`, the per-suite logs named there and
  `/tmp/banner-mentoring-*.png`. CI uploads reproducible logs, JSON and screenshots
  as workflow artifacts, avoiding dependency on this environment's local paths. Human balance, physical-device testing and earned
generational playtesting remain open; 6b.2 and F4–F6 are not implemented here.


## Independent review remediation — separated pair cleanup

Independent review rejected `ea76f3fe58a086a71b042f6eb41258aabda038a6`:
a separated pupil's normal death cleanup copied their actual position, sealed
history and refund into an observation at the local mentor. The separation is a
valid constructed fixture; untouched gameplay generating it is not established.
The minimal reproduction changes only the pupil's position, with no money, age,
time, skills or history injection. The reviewer otherwise passed 941 models,
109 syntax checks, 20 suites / 221 browser journeys and exact-head CI
[41052931000](https://github.com/ch-leon/banner-season/actions/runs/41052931000).
Prior regressions also passed 1,565 independent save validations and 16 extra UI
journeys; mentoring probes added 187 validations across 64 cases.

A split observation alone was rejected during implementation audit: immediately
pausing the local mentor would itself reveal an unseen pupil death. The final
contract above therefore separates invalid execution from an unaware survivor's
own plan. Death, separation, explicit termination, role change, reappointment and
adulthood are checked through save/reload; new pair actions cannot spend the dead
or absent participant's time, funds or rewards. The dying/initiating participant's
own reserve settles immediately; an uninformed survivor's reserve stays held
until their own notice is received. Each settlement's treasury delta, position and
history follow that participant's located evidence. Old received reports remain
immutable and causal ordering prevents stale replacement of newer records.

During the focused audit, a forged pupil notice from a different actor was found
to cancel a still-live pair on the next year. Validation now rejects any such
notice while an active tutor claims the pupil and requires a source mentor record.
The exact corrupted-import reproduction and desktop/mobile atomic-rejection
variants are retained. This was deliberate imported corruption, not natural play.

The original nine mentoring browser journeys and all existing assertions remain.
Six additional journeys compare fatal/surviving and different hidden position or
history worlds, exercise actual import/reload and dated receipt, and inspect both
1440px and 320px screenshots. One initial test fixture appended an invalid zero-AP
wait row; it was corrected to alter an existing narrative only. New model
comparisons omit internal causal sequence counters (ordinary eyewitness refresh
changes these) while comparing received gameplay facts; browser comparisons
retain visible evidence labels, controls, reports and downloaded prose.

First cleanup replacement `b94e59c` local verification (historical): **973 models passed, zero failures/skips; 110
module syntax checks; clean changed-line whitespace; all 20 browser suites / 227
journeys passed without retries**. The 32 new cleanup models supplement the
original 78 mentoring checks. The final full model run follows the additional
notice validator regression; the first interim full run passed 971 checks.
The desktop/mobile malformed-import loop also rejects forged live-pupil closure
and private received-notice contamination while preserving the prior save.

Commands remain `npm test`, all configured `test:browser*` scripts with
`CHROMIUM_PATH=/usr/bin/chromium`, syntax checking every repository `.mjs`, and
`git diff --check`. No separate lint/typecheck/build script exists. Local evidence:
`/tmp/banner-pair-final-model.log`, `/tmp/banner-pair-full-browser.log`,
`/tmp/banner-mentored-childhood-browser-all.json`,
`/tmp/banner-mentoring-browser-results.json` and the per-suite logs/screenshots.
Exact-head CI and the frozen commit/tree are reported in the handoff; independent
verification remains required. The accepted main hosting copy is isolated and
contains none of this unmerged replacement.
No independent acceptance, human balance or physical iPhone test is claimed here.


## Independent review remediation — minor pardon authority

Independent review rejected `b94e59cd4b592779e141400a790b6c80cb376826`:
Aki naturally ages from 16 to 17, rebels while Hana's termination notice is
pending, and receives a paid pardon. The previous `activeTutor` lookup interpreted
Hana's stale intention as actual authority and resumed the minor's activity,
creating an invalid autosave. The original evidence leak is closed in both
participant directions. Review otherwise passed 973 models, 110 syntax checks,
20 suites / 227 journeys and [CI 41063479332](https://github.com/ch-leon/banner-season/actions/runs/41063479332),
plus a 480-save / 48-case cleanup matrix and prior 1,565 save checks / 16 UI runs.

The replacement separates three meanings explicitly:

- **Executable pair:** both participants have eligible current roles, active
  accounts and no pending closure. Only this relationship authorizes lessons or
  a minor's activity restoration, and only these pairs compete for a pupil.
- **Unclosed assignment:** cleanup follows the non-pending assignment even after
  age/role change makes execution ineligible. An older pending intention cannot
  intercept cleanup of a newer pairing.
- **Retained account:** an unaware pupil can retain their reserved funds and annual
  ledger binding while awaiting notice. This does not authorize lessons or Resume.

Paid pardon restores a minor's same account as **paused**, without restoring the
old pair, refreshing money/time, losing history or changing lifelong rewards.
Natural adulthood makes ordinary independent Resume available under its existing
local-presence/court-cost rules. An adult pardoned after receipt can resume their
independent activity with the existing shared-time ceiling. Unaware mentors still
make bounded attempted/wait decisions from personal evidence until receipt.

Notice validation allows the former pupil to have a distinct newer executable
pair, or their own valid pending closure after that newer mentor is lost. It
continues rejecting forged cancellation of current authority, unrelated source
records, mutual same-pair closures and private-field contamination. Reports and
private notices are neither reconstructed nor delivered by migration.

`tests/mentoring-pardon-fixtures.mjs` provides the portable public-action
reproduction. Its separation and resentment/warning/RNG inputs are controlled;
no age, money, AP, lifecycle status or ledger is injected. End year naturally
ages Aki, and an actual ruler move plus the ordinary scheduler witnesses the
rebel before the paid pardon is enabled. Six new desktop/mobile journeys at
4/8/12 annual actions assert the normal 20-gold / one-court cost, autosave/reload,
no minor authority or rewards, repeated rejection, natural adulthood and receipt.
All previous 15 browser journeys remain intact.

`tests/mentoring-authority.test.mjs` adds 20 cases, including newer-assignment
cleanup, consecutive remote losses, retained annual accounting and forged mutual
closures. Its extra mentor/age/return/extra-court/injury transitions are explicitly
constructed boundary fixtures, separate from the natural-aging pardon journey.
An initial second-mentor setup placed the mentor at the ruler's actual tile rather
than with the returned pupil; it now walks the ruler back through public movement
before appointment. An initial Yui age assertion was off by one; it now checks the
actual starting age plus one. These corrected setup assumptions without changing
runtime or weakening conservation/reload assertions.

The first browser reproduction run loaded the pre-fix modules and reproduced all
six disabled-Continue failures after the normal charge. The fresh-context run
passed all 21 journeys with zero page errors. Monitoring was interrupted by
`Failed to create unified exec process: exec-server transport disconnected`;
a subsequent supported environment-status read reported running/connected and
the executor recovered. Source files were verified intact, and complete passing
browser JSON/logs were recovered. No push or external mutation was attempted
during the interruption. A focused read-only audit separately passed all 52
cleanup/authority cases; it does not substitute for parent-managed acceptance.

At candidate freeze, the complete local model suite passed **993 checks**, with
zero failures/skips; all **112 module syntax checks** and whitespace passed.
The focused mentoring browser run passed **21 journeys** with no page errors,
and the additional focused implementation audit passed 52 model cases.
The full configured 20-suite browser sweep and exact-head CI continue on the
unchanged frozen source; their terminal outcomes and exact replacement identity
are recorded in the handoff. The initial fixture/setup and transport failures
above remain disclosed; no existing substantive assertion was removed. Accepted-main hosting remains paused awaiting the owner's specific
permission for a temporary Site-scoped source credential; no credential or
publication operation has been attempted and this candidate must not be deployed.


## Independent review remediation — received agreement and notice cycles

Independent review rejected `846576d1bff6a38dd4473455b665b340263a27d5` for two
P2 findings. After a witnessed Yui appointment, the received pupil card still
selected Hana's stale intention and wrongly disabled Yui's revision. Separately,
four fabricated private notices across two valid pairs formed a cancellation
cycle accepted on import; ordinary annual processing ended both pairs and
refunded their reserves. Neither finding is claimed as untouched gameplay.
The original leakage and paid-pardon autosave failures remained closed. Review
otherwise passed 993 models, 112 syntax, 20 browser suites / 233 journeys,
667 additional mentoring save checks and CI 41072087014. The independent browser
run required one unchanged campaign-suite rerun after a route-selection timeout;
this differs from the prior implementation-side sweep, which needed no retries.

The replacement preserves a pupil's own explicit agreement as optional
`initiative.tutorId`, inside the already atomic, dated activity fact. Appointment
sets it alongside the mentor's agreement. Only the pupil's own settlement clears
it to null; the old mentor's unreceived intention is not rewritten. Thus received
UI can identify the witnessed new mentor without consulting the private notice
ledger. Absent is legacy unknown, null is explicit unassigned, and string identity
must be valid and match actual executable or retained authority. Migration never
invents an agreement from distant truth. Reports retain existing causal ordering.

Notice validation now checks the whole recipient-to-source graph for cycles and
backwards causal event years after checking each envelope. A real originator
consumes their own pending notice first; a cycle cannot arise from these actions.
Legitimate newer-pair chains, independent notices and reversed object/report
ordering are preserved. The explicit public agreement does not replace private
notice graph validation; legacy records without agreements get the same check.

`tests/mentoring-received-fixtures.mjs` provides portable fixtures. Reassignment
uses the prior separation/rebellion fixture, declared Yui age35, Aki return
position and court decisions; pardon, ruler return, role appointment and mentor
assignment use public actions. The two-pair graph fixture uses a public birth
and appointments with declared funds/court/age thresholds. Only the four private
notices are changed to create the corrupted import. These are controlled
mechanism/validation cases, not naturally earned developmental play.

`tests/mentoring-received.test.mjs` covers received revision, stale-source report
arrival, paired unseen deaths, legacy no-mutation, malformed actual/projection/
report/personal-memory agreements, and valid/invalid reordered notice graphs.
Six additional desktop/mobile browser journeys cover witnessed new appointment,
paid revision, reload, hidden-history/position noninterference and atomic actual
file-import rejection. All prior assertions remain in place. Final local counts,
exact frozen SHA/tree and CI run are supplied in the handoff. Independent review,
human balance and physical-device gates remain open; hosting is still paused
pending specific temporary-credential permission.

At this replacement freeze, **1,013 model checks**, **114 module syntax
checks** and whitespace passed, with zero model failures/skips. All **27 focused
mentoring browser journeys** passed without retries or page errors, including
the six new desktop/mobile cases; screenshots were inspected at 1440px and
320px. A focused read-only implementation audit passed 85 checks and 180 saved
snapshots across nine four-year traces; it is not independent acceptance.
The full configured browser sweep and exact-head CI run against the unchanged
frozen source; terminal totals and identities are recorded in the handoff and
CI artifacts. No existing assertion was removed or weakened.


## Independent review remediation — prior-head mentoring compatibility

Review rejected `080c815c5775e9a5aebbbde30cda70731a79ac4f` for one P2 legacy
compatibility case. Importing the unchanged valid prior-head reassignment without
`tutorId` selected Hana's Year-1 intention over Yui's Year-2 agreement and disabled
Yui's valid revision. New assignments and cycle rejection passed. Review otherwise
passed 1,013 models, 114 syntax, all 20 browser suites / 239 journeys without
retries, CI 41079645485, 2,368 supplemental save checks and 26 UI journeys.

The parent supplied the verifier's portable construction, verified structurally
equal to the entire original saved input. `tests/mentoring-legacy-fixtures.mjs`
preserves that exact sequence and legacy conversion. Before the fix it reproduced
actual Yui versus received Hana, with two court decisions and a disabled zero-gold
revision. The construction after the runtime change was also compared with the
complete saved pre-fix input and remained deep-equal. It is a constructed
compatibility fixture: quiet map, separation/rebellion thresholds, Yui age35,
pupil return and court allowance are declared. No untouched-gameplay claim.

Received interpretation is deliberately distinct from actual authority:

- An explicit pupil agreement takes precedence. When absent, a unique latest
  dated received agreement identifies the mentor; latest ended evidence cannot
  revive an earlier active intention. These are existing received facts, not a
  reconstruction from private notices or current distant truth.
- Equal-year legacy agreements remain unresolved. The pupil card names the
  conflicting recorded accounts rather than selecting the first person.
- An existing pair may be explicitly confirmed together at court for one decision,
  including unchanged priority and zero funding. Actual current authority and
  presence are checked before mutation. Confirmation writes the pupil agreement
  through the ordinary local observation, preserves stale remote intentions and
  grants no AP or money. Repeated unchanged confirmation rejects.
- Actual duplicate-active validation still inspects every non-pending pair; the
  received chronology rule cannot make a contradictory imported world valid.
  Loading never writes an inferred agreement or closes a notice.

Twelve new model cases cover the exact unchanged import/reload, chronology and
record ordering, latest ended evidence, tied-year recovery, actual conflict
rejection, remote refusal, hidden-world noninterference, immutable old reports
and single-pair confirmation. Two initial assertions in these new tests compared
more than their intended contract: migration already clears transient `lastNpc`
animations, and repeated receipt already refreshes local observation stamps. The
assertions now explicitly permit only those established effects while retaining
input immutability, no new agreement on load, identical received facts/reports
and unchanged resources. No runtime change was made for those test corrections.
All previous model/browser assertions remain intact.

Six additional desktop/mobile journeys cover real file import and reload of the
exact input, visible Yui revision, tied-date confirmation, repeated-input safety
and paired hidden histories/positions. The tie case separately declares a
same-year timestamp boundary; it is not conflated with the exact legacy input.
Final counts, frozen head/tree and CI are reported in the handoff. Independent
acceptance and human balance/physical-device/generational gates remain open.
Accepted-main hosting is still paused pending specific credential permission.

At this replacement freeze, **1,025 model checks**, **116 module syntax checks**
and whitespace passed, with zero model failures/skips. All **33 focused mentoring
browser journeys** passed without retries or page errors; desktop/mobile dated,
ambiguous and confirmed screens were inspected. The focused 84-case model matrix
and read-only terminal-authority probes passed. The complete configured browser
sweep and exact-head CI continue on the unchanged frozen source; terminal totals
and identities are supplied with the handoff. The two new-test assertion
corrections above remain disclosed; prior substantive assertions are unchanged.
