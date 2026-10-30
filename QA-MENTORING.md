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

Current authority validation enforces valid age/role and unique active pairing;
schema validation also checks historical ended pairs without demanding current
childhood. A pending private closure explicitly distinguishes an unaware
survivor's intention from execution authority. No active tutor may coexist with
a pupil-targeted closure. Notices have known distinct participants, an initiating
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

Replacement local verification: **973 models passed, zero failures/skips; 110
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
