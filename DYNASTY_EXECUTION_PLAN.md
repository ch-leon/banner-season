# Remaining dynasty roadmap execution

Planning record, 29 October 2026. Read with `DYNASTY_ROADMAP.md` and
`DYNASTY_ACCEPTANCE.md`; their task IDs remain authoritative. Its current-status section records completed technical gates; historical planning
text does not independently establish acceptance. Reviewed checkpoint `bb3b99f66d8b653575fb637f823330f564cc40a0`
and its portable package remain immutable.

## Current status — 30 October 2026

Checkpoint 0 passed independent re-review at `6123d78587047fe42ead1e7b076bdccac8925615`
and merged through PR #2 into main `c13a0961a495193dd65803c4f75e57bf589a4e0f`.
Main-base CI `40861075305`, readiness CI `40862866550` and post-merge CI
`40864626322` passed all four jobs. GitHub automatically marked PR #1 merged.
The original checkpoint/package statements above are historical evidence.

Checkpoint 1 common knowledge, lifecycle and messaging infrastructure merged through
PR #3 into verified main `c5d36a37129101d4a351cf508353125170865410`.
Independent acceptance covered exact head `f891658b4f8de2b431cccde7121eb7af1e27a6a1`:
354 model checks, 64 syntax checks and all 13 browser suites (140 journeys).
Main-base readiness CI `40905784909` and post-merge CI `40908226366` passed all
four jobs. The merge tree exactly matched the independently reviewed tree.

Checkpoint 2, town governance, merged through PR #4 into verified main
`db4f12bd47933ec1255d3cf8e7447eb31ba2dac8`. Independent acceptance covered exact
head `78347e5f06cf03df2e15eb615fdd86636b0280ed`: 390 model checks, 68 syntax
checks, all 14 browser suites (146 journeys), and 400 validated snapshots across
20 seeded four-year traces. Readiness CI `40924480316` and post-merge CI
`40925958257` passed all four jobs. Main's tree matched the reviewed tree.

Checkpoint 3a, autonomous exploration, merged through PR #5 into verified main
`6c75ec1580930333b0e1f1a91faa9c5328c1dc12`. Independent acceptance covered exact
head `379c36fe7e5ebe014bc6af0ab0bf49ba862de1a1`: 442 model checks, 74 syntax
checks, all 15 browser suites (156 journeys), and 60 seeded runs with 704 validated
snapshots. Readiness CI `40949258698` and post-merge CI `40951042188` passed all
four jobs. The merge preserved the exact independently reviewed tree and branch.

Checkpoint 3b, autonomous military campaigning, merged through PR #6 into
verified main `b522e6f8694aa5d98536ba0f0023c75acb9253da`. Independent acceptance
covered exact head `b793d1a25198cb286a124c8b0b8f3062e5034c84`: 493 model checks,
79 syntax checks and all 16 browser suites (165 journeys), including all earlier
role and knowledge regressions. Two concurrent reviewer browser runs timed out
and passed unchanged when rerun alone; this qualification remains evidence.
Readiness CI `40964005425` and post-merge CI `40965603487` passed all four jobs.
Main's tree exactly matched the reviewed tree; the feature branch was preserved.
All four bounded responsibility types are independently accepted and merged.
Remaining human, absent-successor policy and broader roadmap gates are separate.

Checkpoint 4, signalled illness, merged through PR #7 into verified main
`6bc4c80daad53b755634b9381e60e7ff283ac8e7`. Independent acceptance covered
`355cc7509592597d021b95755a27facdaefccc27`, tree
`d3a51c2b5fd283136257087536d3e79076889c28`: 566 model checks, 85 syntax checks,
17 browser suites / 179 journeys, plus 226 independent saved-state validations
and five additional desktop/mobile journeys. Constructed partial death-memory
fixtures remain qualified; natural generation was not established. Readiness CI
`40993149329` and post-merge CI `40994432598` passed all four jobs on first
attempt. Main's tree matched the reviewed tree; the branch was preserved.

Checkpoint 5, fictional political threats, merged through PR #8 into verified
main `4ff2c857ab0addeadf8099f56c3c786a55f3cfe4`. Independent acceptance covered
`86594c99c31c1c4aa708e514072cb7d0c14d16c4`, tree
`b46088b47ba09c0d9bc9156550dbcf7e00e1fa8c`: 614 model checks, 90 syntax checks,
18 browser suites / 190 journeys, 571 additional save checks and four independent
desktop/mobile UI runs. Exact-head CI `41003115793`, readiness `41005514389`
and post-merge `41006412980` passed. The merged tree matched the reviewed tree.
F0.9's technical implementation is accepted; human balance remains open.

Checkpoint 6a, unassigned adult initiative, merged through PR #9 into verified
main `5f723db71f9eaf7a79a4370156603cea74449b04`, preserving reviewed tree
`75e7dde811006ec478a1ec81ed553db76c2df74a`. Independent acceptance covered head
`10d7872b05feb6623a40bf1067251d43c7d8382c`: 863 model checks, 103 syntax checks,
19 browser suites / 212 journeys, 1,565 save validations and 16 additional UI
journeys. Exact-head CI `41041261480`, readiness `41044795029` and post-merge
`41046437556` passed. PR #9's description remains stale after an unclassified
metadata-write failure; committed QA and these verified identities supersede it.
That metadata operation was not retried.

Checkpoint 6b.1 implements mentored childhood and local activity from that
verified main. `QA-MENTORING.md` defines the bounded mentor portion of F3.2 and
age-appropriate F3.3, with earned-skill/bond consequences from F3.4. Technical
independent acceptance remains required: PR #10's first candidate was rejected
for separated-pupil cleanup leaking evidence, and its replacement uses per-person
settlement and private dated termination notices. The first cleanup replacement
then failed minor-pardon acceptance; its successor separates executable authority
from stale intentions and retained accounts (`QA-MENTORING.md`). Independent
review of `846576d` then closed both original findings but found received mentor
ambiguity and an accepted fabricated notice cycle. The current replacement adds
dated pupil agreement evidence and whole-notice graph validation; exact-head CI
and independent re-review remain required. The `080c815` review closed those
findings but retained prior-head agreement compatibility; the next replacement
resolves unique dated received agreements without load mutation and offers
explicit paid local confirmation for tied legacy evidence.
Governor/diplomat role extensions and
remaining reputation stay in 6b.2; F4–F6 and human gates remain separate.

## Sequence and review gates

Each numbered checkpoint ends with playable UI, migration/corruption/reload tests,
simulation evidence, desktop/mobile browser evidence and a local commit. Proceed
to the next checkpoint after its applicable technical review; do not accumulate
all phases into one unreviewed change. Human gates are tracked separately below.

| Checkpoint | Deliverable and scope | Evidence required before advancing |
| --- | --- | --- |
| 0. Close the defence review | Resolve independent findings against the exact reviewed checkpoint. Retain regressions for both malformed-mortality import defects. Establish the final shared schedule/message contract. | Reviewer reproduces fixes; full model suite and all configured browser suites run on the resulting runtime commit. All findings receive fixed/deferred-with-reason status. No unresolved save loss, knowledge leak, resource duplication or death/succession defect advances. |
| 1. Complete common F1/F2 foundations | F1.2–F1.7 and F2.1–F2.7: general appointment lifecycle, local knowledge for each active character, received directions/treaties, factual reports, request/urgent delivery estimates and costs, bounded schedule and physical absence rules. Extend the defence implementation without changing its role silently. | Two otherwise identical worlds differing only in an unreceived event produce the same visible views and informed decisions. Test every knowledge reader and persisted message stage. Repeated inputs cannot spend beyond authority, grant actions, change an already resolved outcome or reveal an undelivered message. |
| 2. Govern a town | F1.1: governor travels to the post, handles local administration and recovery, chooses permitted spending, and responds to attack through local defensive authority. No free army or replacement troops. Shares all direction, removal, recall and reporting controls. | The roadmap's governor acceptance journey: attack occurs, governor adapts before the ruler knows, save/reload retains both states, dated report later explains response and cost. Include insufficient funds, blockade, wounds, refusal, capture and death. |
| 3. Explore and campaign | Complete F1.1 with two separate integrated role increments: bounded exploration, then campaigning toward a named settlement. Discoveries and objectives update only on receipt. Route choice responds to locally known threats; failed or obsolete objectives lead to a stated adaptation/inability/refusal. | Each role completes an objective through actual travel/actions/resources. Test blocked routes, unknown obstacles, loss of supplies/funds, treaty changes, wounded retreat, recall and fatal outcomes. No manual appointed-character control through map, army, expedition, court or legacy action APIs. Final F1/F2 review covers all four roles together. |
| 4. Illness | First half of F0.9: persist an exposed/ill/treated/recovered or fatal progression with visible warning, forecast and a meaningful care/rest decision before a fatal resolution. Healthy peaceful characters retain protection from arbitrary annual early-death rolls. | Deterministic warning-to-decision-to-outcome fixtures; treatment has real time/resource costs and changes the documented risk. Save/reload at every stage cannot reroll. Remote illness knowledge follows messages. Death uses the common immediate succession/end path and halts the schedule. |
| 5. Political violence | Second half of F0.9: distinct political threat tied to concrete relationships/actions, warning and protective/conciliatory counterplay. Persist causes, opportunity and resolution; do not disguise wound or illness rolls as politics. | Threat can be anticipated and affected by actual choices; unavailable or unaffordable counterplay is reported honestly. Tests cover prevention, nonfatal loss, death, absent/heir eligibility, remote information, repeat-input and reload invariants. Independent mortality review before adding household exposure to these systems. |
| 6. Household initiative | F3.1–F3.5 in two increments: unassigned adult goals/training/visits/relationships, then governors/diplomats/mentors and age-appropriate child activity. Extend the same responsibility/schedule contract. Significant proposals and developments become received reports. | A multi-year trace links actual activity, spent resources and opportunities to skills, bonds, deeds, grievances and reputation that affect later choices. Children cannot acquire adult authority or unsafe adult tasks through this system. No cosmetic wandering, duplicate goal rewards or approval needed for every ordinary activity. |
| 7. Landless survival | F4.1/F4.2/F4.6: company, eligible successor, accessible settlement recruitment/wages/supplies/recovery, and recovery from losing land or a surviving company. Remove owned-town prerequisites from these routes. | Start with no land and a finite recorded budget; sustain the company through actual play. Test unaffordable wages, inaccessible settlements, supply loss, retreat, lost holdings and heir continuation. Preserve F0's fatal zero-strength defeat: recovery applies to survivors/retreat/land loss, never resurrects a dead commander. |
| 8. Earn a holding | F4.3–F4.5: repeatable escort, delivery, bandit work, training and simple trade; earned relationships/reputation; first holding through service, negotiation or conquest. Ownership, recognition and kingship remain separate state. | Earn costs and rewards in real journeys without injected money, troops or progress. Complete each holding route; reject duplicate contract rewards and impossible deliveries. A prepared successor continues with what survived. Record years/actions/resources to first sustainable company and first holding for F4.7 human evaluation. |
| 9. Three selectable origins | F5.1–F5.5: Unknown, Dispossessed Heir and New Sovereign as concrete shared-world initial states and early events. Keep origin independent of difficulty, geography and ambition. | Every origin has survival, failure and succession scenarios and can enter the common loop. Check settings combinations and migration from saves without origin data. A claim alone grants no income, troops, ownership or legitimacy. All origins selectable without unlocks. |
| 10. Generational consequences | F6.1–F6.4 in two increments: persist appointments/promises/relationships/reputation/unfinished goals through succession; then durable authority, commercial/diplomatic routes and stewardship/dynasty ambitions alongside conquest. | Succession preserves valid obligations and reports, resolves impossible authority explicitly and never repeats rewards or revives a predecessor. Separate territory capture from retention/recognition. Earn lasting power through military, commercial and diplomatic journeys; ambition completion follows meaningful conditions without artificial waiting. |
| 11. Evaluate, then Chill | Instrument and conduct F6.5 earned-resource founder-to-successor playtesting; implement F6.6 only after the ruthless loop evaluation and a recorded Chill design decision. | Human evidence records deaths, heir readiness, recovery, conquest timing and reasons to continue. Chill receives a separate explicit settings/migration/forecast test matrix; does not silently alter existing ruthless or legacy-survival saves. |

Checkpoints 2 and 3 are vertical slices, not just backend role names. A checkpoint
that needs two implementation commits still receives review before the next role
expands its scope. F3 starts after the remaining F1/F2 and F0.9 technical gates.
F4 precedes origin balancing, and origins precede the complete generational journey.

## Common implementation assumptions

These are reversible choices to document and test, not requests for approval:

- Keep annual time and bounded tactical steps. Use the existing one-year remote
  and exceptional two-year disruption baseline until evidence supports a change.
  Finish urgent message support for both requests and directions: show cost and
  estimated arrival before dispatch; sending alone never delivers or advances time.
  A physical courier simulation is not required by F2 and is not an extra gate.
- Persist a character's observed/received terrain, people, ownership, threats and
  political facts needed for their decisions. An appointment decision cannot query
  an unseen world fact merely because the engine stores it. Actual collision,
  resource and legality checks remain authoritative; any learned failure comes
  from the attempted action, not a live route preview.
- Begin knowledge tracking at new-campaign creation once the generalized model
  is ready. Migrate existing saves from their already disclosed facts, retaining
  an existing knowledge cache and queued messages. Never retroactively erase known
  information or rebuild a stale cache from current world truth on reload.
- Use truthful immutable message payloads, causal ordering and dated confidence.
  Lies, rumours and a full courier economy remain outside this roadmap's initial
  scope. Include directions' dispatch/arrival and origin in the same audit.
- Reuse reserved, bounded authority across roles; no free remote troop spawning,
  duplicated rewards or budget reset on revision. New spending increases require
  real funds at dispatch. All autonomous tasks consume existing finite time/AP.
- Campaign authority authorizes the named hostile objective; transit does not
  authorize neutral conquest or a new war. Inaccessible/peaceful objectives lead
  to a bounded wait, adaptation or request for direction with a concrete reason.
- Preserve old mortality settings, immediate designated-adult succession and the
  current no-minor-rescue rule. Do not infer that the reviewed defence policy has
  approved a future remote-accession or regency system.
- Keep balancing constants provisional and visible. A deterministic green suite
  establishes rule execution, not sensible difficulty or enjoyable play.

## Human and owner gates

| Gate | What can proceed without new input | What needs human evidence or an owner decision |
| --- | --- | --- |
| F0.8 mortality balance | Add reproducible scenarios, record outcomes and finish the authorized systems. | Humans play careful and reckless openings, preparedness and recovery. Record sample/conditions and feedback; only then claim rates were evaluated or tuned for enjoyment. |
| F0.10 minors/regency | Preserve minor ineligibility and test it through every subsequent phase. | Explicit choice to retain that rule or define guardianship, authority, duration and failure before implementing regency. This does not block adult-based F1–F6 work. |
| F2.7 absent adult successor | Continue the documented physical-return requirement and its tests while preserving the reviewed checkpoint. | Owner review of this material policy before changing it to remote accession. Any alternative must define who controls the court, when authority/knowledge transfers and what can end the dynasty; no teleportation. |
| F4.7 lifetime pacing | Build landless play using tactical actions within the annual calendar, instrument years and actions, and continue origin implementation. | Human evidence that the early rise consumes too much of a life before a calendar redesign. Calendar granularity is an explicit follow-up decision, not a speculative refactor. |
| F6.5 earned journey | Supply playable journeys, logs and automated deterministic regression coverage. | A person actually plays the earned-resource founder-to-successor journey and records the specified measures and reasons to continue. Scripted/fixture progress cannot satisfy this gate. |
| F6.6 Chill | Document candidate differences and preserve settings compatibility. | Ruthless-loop evaluation first, then record what Chill changes before implementation. Separate its mortality/forgiveness choices from enemy difficulty and origins. |
| Publication | Implementation, push and draft PR are authorized. | Merge each checkpoint only after CI and independent verification pass. Deployment and formal approval submission are not authorized. |

The unresolved material design choices are regency, any replacement of the
physical-return succession policy, any evidence-led calendar change, and the
specific Chill contract. Political-violence triggers/counterplay and provisional
costs can be implemented conservatively within the already approved signalled-
danger requirement, then reviewed with concrete playable evidence.

## Verification and session allocation

- Use one integration owner and at most two bounded implementation sessions when
  their files/contracts are independent. GPT-6.1 Sol high is the implementation
  default. Use Astra for an actual cross-system design dispute (knowledge schema,
  succession or calendar), not each routine change. Terra is optional for an
  isolated UI task after its engine contract is settled. Do not fill idle slots.
- Keep an independent verification session separate from implementation for each
  consequential checkpoint. Its input is an exact local commit/package, roadmap
  IDs, implementation claims and raw evidence. Reviewer writes adversarial tests
  or reproductions independently; implementation tests do not replace acceptance.
- Always run `npm test`, changed-role integration tests, `node --check` for changed
  modules, `git diff --check`, and relevant existing browser scripts. At phase
  boundaries run `npm run test:browser` and every configured `test:browser:*`
  script on the final runtime commit. Browser scripts currently require compatible
  Playwright/Chromium; lack of those tools is a recorded blocker, not a pass.
  Lint/typecheck/build are currently unconfigured for this static ES-module app.
- Extend the existing appointment/knowledge/defence tests with role-specific
  regressions. Every role gets partial travel, pending direction, unseen outcome,
  arrival, removal/recall, death and succession reload cases. Cover legacy migration,
  malformed caches/messages/actors and failed-import preservation of the current
  save. Include bounded multi-year runs, repeated input, AP exhaustion, exactly-once
  resolution, budget conservation, causal stale-message ordering and immediate
  death/succession interruption, including annual transition.
- Use paired-world hidden-information checks across labels, 2D/3D models and
  animation, route previews, treasury, costs/eligibility text, notices/counts,
  objectives, chronicles/downloads, links, event scenes and non-appointed legacy
  systems. Require explicit coverage for every new reader. Authoritative save
  exports/debug data remain continuation/test artifacts, not in-world reports.
- Exercise actual visible controls at desktop and touch/mobile viewports, inspect
  screenshots and console/page errors. Distinguish emulation from physical-device
  testing. Earned-resource journeys disclose all fixtures; injected-resource tests
  may isolate a rule but cannot substantiate an organic progression claim.
- Keep requirement-to-test traceability and evidence tied to the exact runtime
  commit. Record pass/fail/not-run, unresolved findings and human gates separately.
  Re-run impacted checks after fixes; do not apply earlier broad-suite results to
  changed runtime code. No remote CI is claimed without an actual remote run.

The current runtime action is checkpoint 6a, unassigned adult initiative. Common
infrastructure, all four roles, illness and political threats are merged and
independently accepted. The next increment after 6a review is appointed-role and
age-appropriate child initiative, followed by the landless sequence above.
This plan keeps all later roadmap work scheduled; it does not replace execution
or authorize crossing the explicitly pending human/design/review gates.


Historical 30 October 2026 checkpoint-5 review update (closed by the accepted replacement above): PR #8's initial `d934ed8` candidate
failed independent acceptance on selection after an unreceived remote death.
The bounded replacement separates received selection from actual command
authority, with paired desktop/mobile reload and negative command regressions.
It remains unmerged pending fresh exact-head CI and independent review. See the
replacement contract in `QA-POLITICAL-THREATS.md`; no later phase is bundled here.

Checkpoint 6a review update: `75b5b96` was blocked by a reproduced succession AP
handoff defect. Its other 666 model / 97 syntax / 200 browser checks and 682
independent save validations passed; these do not override that blocker. The
replacement unifies remaining-time caps across role and succession handoffs and
requires full configured checks plus independent re-review before merge. Paid
study and the defect were reproduced from fresh play; travel remains a declared
controlled fixture, not an earned-resource or human pacing claim.

The intermediate `7cd9fd4` replacement was withdrawn for an adjacent confirmed
model-only command-handoff conflict: pending/holding governors must not receive
a second live army responsibility. The final replacement includes that eligibility
guard and separate regressions; independent acceptance is still pending.

Checkpoint 6a cumulative-time review update: independent re-review rejected
`5d597b4` despite its passing configured checks. Governor duty followed by study
could regenerate AP at recruitment, reappointment or succession. The current
replacement records cumulative annual expenditure through actor handoffs and
keeps personal activity's four-action cap distinct from the shared annual limit.
See `QA-ADULT-INITIATIVE.md` for migration, private knowledge, conservation and
fixture contracts. Forty model cases plus four visible desktop/mobile journeys
extend the preserved regressions. Publication is authorized, but merge stays
blocked until the frozen replacement passes exact-head CI and independent review.
Later appointed-role/child initiative and the remaining roadmap gates are unchanged.

Checkpoint 6a import-integrity update: `ef0bae5` closed both natural time exploits
but remains rejected for deliberately corrupted ledger pool references and
private-ledger contamination of received knowledge. The next replacement adds
strict actor/baseline validation and private-field rejection, preserving valid
old saves and causal reports. The new 38-case model matrix and two visible import
journeys distinguish corrupted fixtures from natural play. PR #9 remains draft
pending exact-head CI and independent re-review. Its description update is not
retried because the earlier write error could not be classified; committed QA
and the exact candidate handoff carry current evidence. Later roadmap scope and
human acceptance gates remain unchanged.

Checkpoint 6a terminal-lifecycle update: independent review rejected `3539ad6` for
governor exile leaving contradictory live authority and an unloadable autosave.
The declared resentment-80 threshold is separate from the ordinary exile/autosave
failure. The next replacement ends unavailable responsibilities immediately on
exile, revolt and every commander death; it preserves physical positions, spent
time, existing financial settlement and delayed report/reserve semantics. A
62-case model lifecycle matrix and two desktop/mobile exile journeys cover this
without weakening import validation or prior assertions. PR #9 remains draft for
full exact-head checks and independent review. The earlier description-write
failure remains unclassified and is not retried. Later roadmap and human gates
remain unchanged.

Checkpoint 6a reconciliation update: `7263088` fixed terminal authority/autosave
cleanup but independent review found paid pardon never reopened ended adult
activity. The replacement restores existing progress with conserved personal,
rebel and shared time; office settlements stay paused. An explicit paid Resume
supports valid older reconciled-ended records without load-time mutation. The
28-case model matrix and desktop/mobile paid-pardon, earned study and reload
journeys extend all prior assertions. The browser trace reaches Year 3 using real
reinforcement; rebellion thresholds and old-build compatibility copies are
qualified fixtures. PR #9 remains draft pending full exact-head CI and independent
re-review. The metadata-write failure is not retried; later phases and human gates
are unchanged.
