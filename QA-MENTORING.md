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
An explicit pupil revision settles/refunds the old pair before opening the new
one, preserving both records and the mentor's remaining time. Ending costs one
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
eligible to mentor. A role/expedition/ward/terminal handoff ends the pairing,
settles both accounts and pauses the survivor. Reconciliation resumes the same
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
ordered using existing causal evidence. The private action ledger is never a
received fact. A failed lesson report uses the mentor's own account, never the
unavailable pupil's actual private narrative. No load, view or migration creates
lessons, actors, rewards, current remote facts or a fresh resource allowance.

Current authority validation enforces valid age/role and unique active pairing;
schema validation also checks historical ended pairs without demanding current
childhood. A directive can legitimately wait after physical separation or changed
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

## Verification checkpoint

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
