# Dynasty roadmap execution and acceptance

Roadmap source: `DYNASTY_ROADMAP.md` at foundation commit
`2c29f4185477711723c52e484dd627960c0db457` (29 October 2026).
First-slice implementation branch: `codex/dynasty-defence-knowledge` (merged).
Common infrastructure: PR #3 merged at `c5d36a37129101d4a351cf508353125170865410`.
Governor: PR #4 merged at `db4f12bd47933ec1255d3cf8e7447eb31ba2dac8`.
Exploration: PR #5 merged at `6c75ec1580930333b0e1f1a91faa9c5328c1dc12`.
Military campaigning: PR #6 merged at `b522e6f8694aa5d98536ba0f0023c75acb9253da`.
Illness: PR #7 merged at `6bc4c80daad53b755634b9381e60e7ff283ac8e7`.
Political threats: PR #8 merged at `4ff2c857ab0addeadf8099f56c3c786a55f3cfe4`.
Adult initiative: PR #9 merged at `5f723db71f9eaf7a79a4370156603cea74449b04`.
Current checkpoint 6b.1 branch: `codex/dynasty-mentored-childhood`.

## Current technical status — 30 October 2026

All four bounded role types and the common causal knowledge/lifecycle system are
independently accepted and merged. Campaign PR #6 reviewed `b793d1a`, merged
`b522e6f`, and passed fresh readiness `40964005425` plus post-merge `40965603487`.
Its 493 model / 79 syntax / 165 browser-journey coverage includes all prior roles.
Two concurrent reviewer browser runs timed out and passed unchanged in isolation.
The following first-slice tracker and decisions are historical; later checkpoint
contracts and `DYNASTY_EXECUTION_PLAN.md` describe current scope. Illness PR #7
is independently accepted and merged: 566 model / 85 syntax / 179 browser
journeys, readiness CI `40993149329` and post-merge CI `40994432598` green.
Political threats is independently accepted and merged: 614 model / 90 syntax /
190 browser journeys, readiness CI `41005514389` and post-merge `41006412980`
green. Adult initiative 6a is independently accepted and merged: 863 models,
103 syntax checks, 212 browser journeys; readiness `41044795029` and post-merge
`41046437556` green. Mentored childhood 6b.1 is the current candidate. F0.8/F0.10 and later
human/design gates remain open.

## Historical first-slice delivery boundaries

This checkpoint implements the first F1/F2 slice: appoint an existing adult
relative's banner to defend one town, let them act, and receive dated accounts.
It is a checkpoint for independent review, not a claim that F1/F2 or the full
roadmap are finished. F3–F6 remain sequenced below. The original local authorization was later expanded to push/draft PR and merge after independent verification and CI. Deployment and formal approval submission remain outside scope.
`DYNASTY_EXECUTION_PLAN.md` expands the remaining work into delivery checkpoints,
technical evidence, independent verification and explicit human/design gates.

The clean starting checkout was `work` at `9beff27`. The requested foundation
was fetched and inspected before creating the new branch. No AGENTS.md or
repository .agents/skills were found. Existing saves and unrelated files were
not replaced. The foundation's 162 model checks passed before implementation.
Parent-managed independent baseline review also passed mortality, rollout and
milestone browser suites, and identified two malformed-import defects now fixed.

Implementation sessions: coordinating architecture/integration session, GPT-6.1
Sol high for the bounded appointment domain and integration tests, GPT-6.1 Sol
high for UI and browser journeys. Neither implementation session substitutes for
the parent-managed independent verification session. No paid API/model service
was invoked by the application; the game remains self-contained static code.

## Historical first-slice phase tracker

| Phase/task | This checkpoint | Acceptance still required |
| --- | --- | --- |
| F0.1–F0.7 mortality foundation | Audited; baseline passed; import validation tightened | Independent regression verification of checkpoint |
| F0.8 human balance playtest | Pending | Humans compare careful/reckless deaths, preparedness and recovery; automated fixtures cannot establish enjoyment |
| F0.9 illness/political violence | Pending | Separate signalled dangers, decisions and counterplay |
| F0.10 minor/regency policy | Unchanged | Design decision; minors still cannot rescue the campaign |
| F1.1 persistent responsibilities | Defend-town slice implemented | Govern/explore/campaign responsibilities remain |
| F1.2 objective/priority/budget/risk | Implemented for defence | Extend to other responsibilities after review |
| F1.3 local autonomous actions | Defence travel, intercept, retreat, care, escrow reinforcement | Broader roles, hostile-town recovery and fuller path policy |
| F1.4 adaptation/inability/refusal | Concrete deterministic reasons recorded | Human clarity and balance checks |
| F1.5 traits/skills/bonds/resentment | Affect defence risk/refusal | Longer-term behaviour evaluation |
| F1.6 revise/account/remove/recall | Implemented with scheduled delivery | Broader roles and narrative tuning |
| F1.7 bounded shared schedule | AP-bounded pulses and annual drain; death/succession pause | Independent stress/repetition verification |
| F2.1 world vs ruler knowledge | Persisted ruler projection; appointee local map and remembered towns | General per-character social/political knowledge deferred |
| F2.2 dated/source messages | Orders and reports persist dates/source | Broader message types |
| F2.3 annual delays | One-year remote reports; two-year wound/occupied-post disruption; immediate local witness | Human pacing check; calendar remains annual |
| F2.4 dated remote displays | Map, army/person/town views use received projection | Independent cross-surface leak audit |
| F2.5 accounts/urgent | Ordinary 5 gold; urgent 10 gold; processed by next pulse | Longer-distance courier model deferred |
| F2.6 information and real budgets | Projection boundary and escrow; tests cover known leak surfaces | Independent audit required, especially legacy systems |
| F2.7 absent successor | Explicit recall requirement; no teleportation; existing minor rules retained | Review policy before expanding absence/regency |
| F3.1–F3.5 household initiative | F3.1 and adult F3.4/F3.5 merged in PR #9; mentor/child slice in 6b.1 review; governor/diplomat/reputation in 6b.2 | Bounded resources, causal history and meaningful later consequences |
| F4.1–F4.7 rise from nobody | Pending after F3 | Earned-resource landless survival, work, recovery and first holding; human lifetime pacing |
| F5.1–F5.5 three origins | Pending after F4 | Unknown, Dispossessed Heir and New Sovereign, all playable/selectable independently of difficulty |
| F6.1–F6.6 generations | Pending after origins | Inherited obligations/authority, military/trade/diplomatic routes, founder-to-heir playtest; Chill only after ruthless loop evaluation |

## Explicit slice decisions

- Existing campaigns gain an empty appointments extension; existing mortality
  rules remain. The persisted ruler-knowledge layer begins when the first defence
  appointment is issued. It snapshots the currently available campaign record;
  it does not retroactively erase previously supplied information.
- Raise an army through the existing 25-gold/one-court flow, then issue defence
  direction for one court decision and a reserved lifetime budget. The target
  town, priority (town/people), risk (cautious/balanced/bold) and total budget are
  directions. Appointed banners cannot be steered tile by tile or manually
  reinforced, scouted, rested or sent into expeditions.
- Escrow is removed from actual central money at dispatch. Reinforcement consumes
  15 escrow and 2 AP; revisions cannot erase prior spending. Increases reserve
  additional actual money immediately; reductions/removal refund unused authority
  on delivery. The ruler learns remote refunds through a report. Actual spending
  checks the actual treasury even when accounts are stale.
- Every scheduled pulse gives each appointed banner at most one action and each
  rival at most one action, using existing AP. Waiting costs ruler AP. A successful
  ruler movement/response or annual drain drives the same schedule. Menus, repeated
  directions and account requests do not grant actions. Battle/care retain their
  existing AP costs. Waiting/blocked/refused actions consume at least 1 AP.
- Report payloads are captured at dispatch and never read live world state when
  opened. Remote events arrive next year; serious wounds or an occupied dispatch
  post add a year. Multiple tactical entries may arrive together at the annual
  boundary. Urgent accounts cost 10 gold and return at the next pulse in the same
  year; ordinary accounts cost 5 and normally return the following year. These are
  explicit prototype timings, not physical courier simulation.
- Local witness radius is two tiles. Enemies outside any friendly observation do
  not send omniscient reports. The appointee remembers disclosed terrain/town
  ownership, observes nearby forces and uses their own judgement. They do not
  change course because of an unseen distant town capture or army blocker. Defence
  travel never invades a neutral town. Landmark/expedition APIs also enforce the
  appointment lock; distant appointees do not receive instant court-festival care.
- Removal ends the task but leaves the commander holding locally. Recall follows
  the ruler's location sent in that instruction. If the ruler moves, send a renewed
  recall; the appointee does not track the ruler's live position across the map.
  Direct control returns only after the banner actually reaches the ruler.
- An absent named adult cannot take over. They must physically return within the
  local witness area before death; there is no remote accession or regency. A
  nearby eligible adult inherits through existing F0 rules. The shared schedule
  stops immediately on ruler death or generation change, including annual drain.
- A dead appointed commander is not replaced by teleporting a household member.
  Their surviving soldiers disperse locally; carried field funds are lost and count
  against the consumed lifetime authority (the ledger's spent total). An appointment
  inherited by a present successor ends and refunds its remaining authority.
  Death location remains persisted so
  ending the appointment cannot make an unreported death appear at court.
- Visible objectives, notices/counts, chronicles/downloads, map labels/models,
  transitions and scenes are rendered from the same ruler projection. Existing
  save exports/debug diagnostics intentionally retain actual simulation state for
  continuation/testing; they are not in-world intelligence screens.

## Requirement-to-test traceability

| Requirement | Reproducible evidence |
| --- | --- |
| F0 import consistency | `defence-integration.test.mjs`: invalid living death date and dead commander/governor/party rejection, no input mutation |
| F1.1–F1.3 travel/defence/real spend | `appointments.test.mjs` escrow/path/local threat tests; `defence-integration.test.mjs` actual travel, reinforcement and combat |
| F1.4–F1.5 judgement | Module tests for traits/skills/bonds/resentment, blocked routes, wounds, treaty and refusal; engine retreat/death checks |
| F1.6 directions/recall | Module delayed directions/removal; integration pending reload, moving-ruler recall destination and actual succession |
| F1.7 schedule | Integration repeated read/input/AP exhaustion and annual death/succession pause |
| F2.1/F2.4/F2.6 knowledge | `knowledge.test.mjs` nested transactions, unobserved enemy, all-reader projection, stale report ordering, additive money; defence browser hidden remote death/town loss |
| F2.2/F2.3 persistence | Integration partial travel/pending direction/unreceived battle/arrival/reload, immutable report payload, two-year serious-wound delay |
| F2.5 accounts | Integration and browser ordinary/urgent costs, duplicate request guard, no instant click reveal, scheduled delivery |
| F2.7 absent heir | Integration absent fatal failure, physical recall then succession, dispatched recall destination |
| Browser/mobile interaction | `tests/defence-browser.mjs`, plus existing browser regression scripts |

## Merged checkpoint 1

The first slice passed independent re-review at `6123d785` and merged into main
`c13a096` through PR #2; all four post-merge CI jobs passed (`40864626322`).
The phase table above describes the first slice and retains its historical scope.
Checkpoint 1 adds shared character knowledge and received political/direction
facts, urgent directions with real fees/estimates, and lifecycle regressions.
That checkpoint introduced no govern/explore/campaign responsibility. Independent
review passed exact `f891658b4f8de2b431cccde7121eb7af1e27a6a1` (354 model,
64 syntax, 13 browser suites / 140 journeys). PR #3 merged at `c5d36a3`;
ready CI `40905784909` and post-merge CI `40908226366` passed all four jobs.

## Historical first-slice review gate

Independent review of `37437bd` reproduced four blocking interaction defects:
in-flight budget reductions, unseen town information in paid accounts, premature
victory from remote income, and annual unobserved-enemy reports. Corrections and
new regressions are described in `tests/QA-REVIEW-FIXES.md`; their exact follow-up
commit `6123d785` passed independent re-review before the gate was accepted.

Do not mark later phases complete from this slice. Current next step: implement and independently verify common F1/F2 infrastructure, then govern a town.
Human F0.8/F4.7/F6.5 acceptance remains explicitly outstanding.

## Checkpoint 1 review contract — 29 October 2026

Candidate runtime includes the causal reconstruction fix `e2f50ce` and the subsequent successor-memory transfer; see PR #3.
These are the implemented rules submitted for independent verification.

- **Creation and sources:** every existing person receives a character record.
  The ruler starts with disclosed terrain/towns and initial political facts;
  other living, physically placed characters observe only radius-two physical
  facts and hear initial politics when co-located with the ruler. Away/guest/exiled
  people without a physical banner have no invented court location. Routine town
  and friendly-watch reports may have named settlement/watch sources; they are not
  synthetic people with omniscient character records. Enemy observation retains
  the friendly-observer gate. New playable campaigns start the ruler projection
  before their first appointment.
- **Migration:** existing character records are validated and retained verbatim.
  A missing extension is seeded only from persisted ruler-cache facts, explicit
  legacy appointment-known coordinates/town owners and sender memories. The clock
  is recovered from immutable actual/cached direction payloads. Pending facts do
  not become received facts. An existing malformed clock fails validation. Saves
  without a ruler projection preserve their legacy disclosed-information contract;
  first-slice reporting still begins when such a campaign appoints its first banner.
- **Treaties:** actual legal peace takes effect immediately in authoritative action
  and NPC checks. An appointee chooses from received treaty facts, including known
  expiry dates. A stale attempted attack can fail the actual legality check; receipt
  changes informed decisions, never retroactively legalizes an attack. Annual
  political dispatches carry the ruler's received facts, not unseen world politics.
- **Death, office and cancellation:** sent directions keep their original named
  source and recipient/appointment, even if the issuer dies or changes office;
  they are not forwarded to a new commander. There is no user in-flight cancellation.
  New revision/removal/recall waits for a prior pending direction to settle.
  A dead/dispersed recipient loses carried field funds; unreceived extra reserves
  still held centrally return when the late direction is processed. No late order
  revives a command. A commander who inherits ends their autonomous appointment
  and returns remaining field authority; undelivered increases settle separately.
  Removing a responsibility leaves a holding commander; only physical recall
  restores direct controls. Normal source/recipient changes do not duplicate fees,
  spending authority or already-resolved effects.
- **Successor knowledge — court plus personal evidence:** succession settles the
  court transaction, snapshots the physically present adult successor's existing
  memories, and merges eligible facts by original canonical observation order.
  Direct observations carry per-field ruler-clock anchors; receipts retain those
  anchors. Court-derived aggregate facts retain each field's source stamp. An
  older pending report cannot overwrite a newer memory, while a genuinely newer
  report can update it. Legacy unanchored ties retain court data and remain
  available as dated personal memories. Restarted clocks establish a baseline
  above surviving anchors rather than reusing an incompatible zero clock.
  Terrain updates merge per tile and exploration accumulates. Existing towns,
  living known people's safe personal fields and existing enemy sightings can
  update without reading current distant truth. Life-status changes and previously
  unknown forces remain explicit partial contacts in the received-memory surface;
  no AP, troop mix, death cause or replacement commander is invented to fill a
  simulation-shaped cache. Personal and court records are combined without
  silently erasing either account. The snapshot and ordering survive reload;
  repeating the transfer cannot duplicate rewards, actions or effects. A local
  eyewitness refresh immediately confirms the returned ruler’s present position
  and nearby conditions, without reading distant world truth.
- **Urgency:** ordinary direction courier fee is zero, costs one court decision,
  and uses the disclosed local/one-year/two-year estimate. Urgent directions cost
  ten actual gold plus court and any new reserve, all atomically on successful
  dispatch. They arrive this year at the next shared step; sending grants no AP
  or immediate delivery. Paid accounts remain five ordinary/ten urgent gold.
  Delivered orders record actual received year. Fees pay for a dispatch and are
  not refunded by later death/removal; unused field authority follows its ledger.
- **Cards:** browser collection, campaign unlocked mirror and ruler projection
  reconcile only received evidence; known unlocks persist to both save and profile.
  Hidden actual counters/loadouts are not copied into the projection. A sealed
  loadout remains persisted for that ruler and is not resealed or stacked by
  collection reconciliation. Prior ruler loadouts remain archived after succession.
  Card browser fixtures mark their injected setup changes as witnessed; original
  gameplay/persistence assertions remain enabled. The paired remote-achievement
  regression verifies no unlock before receipt, then exactly-once persistence.

This paragraph originally described the common-infrastructure checkpoint. Defence
and governance now exercise the merged shared lifecycle; exploration is the current
review candidate and campaigning remains next. No full F1/F2 completion is asserted.
Independent review and green final-head CI remain merge conditions. Successor acceptance includes visible inherited facts and partial contacts, not merely retention of raw save records.

The independent rejection of `0a84326` added two explicit regression gates. Every
pending report must pass semantic value validation before import can replace
progress, and complete report delivery must retain a reloadable ruler cache.
Court partial contacts accumulate across subsequent legitimate accessions, not
only the first handover. Original field dates/sources and canonical ordering must
survive conflicting successor memories, absent sightings and reload (including
omitted optional character records). Green automation at the rejected head is
historical evidence only; the replacement head requires independent re-review.

The `9258145` re-review added remote faction transitions and out-of-order evidence
as merge gates. Complete last-known entities must remain coherent when a distant
commander revolts. Physical rebel commands establish location; loss of a friendly
army never implies court presence. A received partial field update for an unknown
entity remains dated incomplete court evidence until a complete base is received.
It cannot fabricate mandatory fields or establish presence after confirmed deletion.
Receipt dates and sources survive report pruning, reload and accession. Empty visible
coordinates refute only that position; they reveal no hidden destination and do not
invalidate a retained complete record or its appointment dependencies. Old-location
and different-location delayed reports must respect this distinction. The exact
portable/mobile reproductions and all earlier corruption and succession cases must
pass on the next frozen head, followed by fresh CI and independent re-review.

The `410c45a` presence regression adds a distinction between employment and travel:
a Commander appointed at court before recruiting an army is present and remains an
eligible adult heir. Explicit travel/foreign-court/exile, physical friendly/rebel
commands and received evidence of a disproved banner position determine absence;
the title alone does not. The table-driven presence matrix must verify readiness,
reload and actual ruler-death succession for court, away, hostile, departed,
foreign-court custody, deceased and returning cases. Actual mobile controls must
retain prepared succession and Return to court after an unraised Commander
appointment, and a real fatal battle must transfer to that available heir. Earlier
remote-revolt/partial-report, malformed-import, repeated-succession and budget gates
remain required. This correction adds no regency, captivity or calendar system.

The `3d0c857` legacy-action finding adds shared manual heirloom authority as a gate:
ordinary transfer, succession settlement and petition response must all reject a
distant/unavailable recipient or holder before charging court, changing leadership,
history, ownership, agreements or claimant state. Their additional context rules
and successful local costs/effects remain intact. Equivalent ceremonial title and
recognition concessions cannot bypass personal presence; the council's named heir
must also be present. UI explanations use received knowledge and real actions
revalidate actual authority. Automatic death/succession inheritance retains its
existing lifecycle rules. The public-action distant fixture, all three mobile menu
rejections and successful once-only local transfers/reload must pass alongside every
earlier finding before fresh CI and independent review can permit merge.


## Checkpoint 2 governor contract — 29 October 2026

This bounded slice extends the merged common lifecycle with `kind: govern`.
It does not complete F1/F2: exploration and campaigning remain next, followed by
the separately sequenced F0.9 and F3–F6 checkpoints. Human balance, physical-device,
regency, family/playtest and calendar design gates stay open.

| Requirement | Implementation / evidence |
| --- | --- |
| Governor purpose, priorities, budget, risk | Shared appointment and immutable directions; civilian actor; governor form and received account |
| Physical travel, AP conservation | Personal coordinates; exact-tile installation; real terrain costs; annual AP only; removal holds position; dispatch-point recall; former-governor army recruitment retains remaining same-year AP |
| Local judgement | Personal terrain/town/enemy/political memories; risk, trait, skill, resentment and bond affect project/defence/refuge/refusal; paired hidden-world checks |
| Real management | Existing town projects/slots/completion; escrow and 2 personal AP; bounded annual administration; no passive new-governor windfall or created army |
| Attack response | Existing town garrison, deterministic combat and actual casualties; legal peace checked separately from received politics; no replacement troops; lethal capture uses actual location |
| Complete owner journey | Visible appointment, travel/installation, ruler departure, unobserved attack, autonomous response, mobile reload and dated receipt in `tests/governor-browser.mjs` |
| Lifecycle | Existing revise/account/remove/recall dispatches; conflicts fail with conserved funds; holding governor has no town management authority or town reservation; replacement waits for received release; death/inheritance stop actions |
| Knowledge and corruption | Actor-based observation/account; dated sealed reports; stale position may become unconfirmed; malformed actor reports rejected before import; old C1/C2 and all earlier regressions retained |
| Legacy authority | Direct office/land-grant paths require local presence and cannot steal reserved towns; appointed governor cannot be recruited/reassigned/expeditioned; direct town spending cannot bypass governor AP/escrow |

Model traceability is in `tests/governor-model.test.mjs` (bounded domain) and
`tests/governor-integration.test.mjs` (engine, reports, migration and guards).
Browser traceability and provisional numeric rules are recorded in `QA-GOVERNOR.md`.
A candidate is not independently accepted merely because implementation tests pass.


## Checkpoint 3a exploration contract — 29 October 2026

Governance is independently accepted and merged through PR #4 at `db4f12bd`.
This candidate adds exploration only; campaigning, F0.9 and F3–F6 remain scheduled.
The earlier phase table records the first slice, not current completion of all roles.

| Requirement | Implementation / evidence |
| --- | --- |
| Objective, priority, budget, risk | Existing raised adult relative's army; centre plus fixed radius 2; survey/discoveries priority; shared escrow and immutable directions; actual visible form |
| Physical travel and bounded action | Personally known routes, real army AP and terrain costs, paid surveys/visits, one action per pulse, no control via map/army/manual expeditions; no conquest authorization |
| Independent judgement | Personal terrain/places/threats/politics, traits, skills, wounds, resentment and bond; paired hidden-world and ruler-only-card fixtures |
| Discovery and risk | Existing landmark rewards and ruin rolls; separate expedition context per appointee, exclusive occupancy, reserved return AP, signalled wounds/death, no replacement troops |
| Dated causal evidence | Terrain and landmark facts sealed at observation; no mutable distant place state from a tower; immutable dispatch, paid accounts repeat sender memories with original observation dates; receiver charts enable manual routing only after receipt |
| Shared lifecycle | Revised objective resets survey progress on delivery, revision inside ruin returns first, remove exits then holds, recall physically returns, death/succession abandons unbanked loot and refunds unused authority once |
| Partial ordering and money | Deferred nested ruin fields do not fabricate a missing context; reports seal complete authority triplets; uniquely determined legacy same-event pairs remain valid; projection budget floors never change actual funds or overwrite authority clocks |
| Migration and corruption | Old character records/court memories gain empty landmark maps, never reconstructed from world truth; malformed future targets rejected atomically even if stale; old saves and all earlier findings retained |
| Inheritance | Received court landmarks merge with personal evidence; original dates and partial contacts survive subsequent succession, ordinary year and reload; physical adult-return requirement unchanged |
| Owner-visible journey | Mobile appoint, depart, unreceived discovery, reload, dated receipt and physical recall; separate ruin/removal/account and inherited-landmark browser journeys |

`tests/exploration-model.test.mjs` covers bounded role decisions;
`tests/exploration-integration.test.mjs` covers engine, causal reports, migration,
authority, mortality and 20 seeded four-year traces (400 validated snapshots).
`tests/exploration-browser.mjs` exercises eight desktop/mobile journeys, including
paired received views and downloaded chronicle. `QA-EXPLORATION.md` records numeric
assumptions, commands and test limits. Implementation tests do not establish
independent acceptance, physical-device compatibility or human balance.


The first exploration review established a supporting-army ownership conflict at
`dc367b4`; no independent acceptance verdict was issued. The replacement gate
requires atomic refusal of explorer/defender dispatch while that army supports a
household expedition, refusal in the reverse manual direction, actual mobile
explanations, and a safe return path for older one-context overlaps. Multiple
actual expeditions cannot share an army, person or ruin on import; stale causal
projections remain distinct from actual resource ownership. Four engine regressions
and two mobile journeys cover these conditions alongside every earlier finding.


## Checkpoint 3b military campaigning contract — 29 October 2026

Exploration is independently accepted and merged through PR #5 at `6c75ec1`.
This candidate completes the set of bounded responsibility types for integrated
F1/F2 review; it does not claim that review, human balance, F0.9 or F3–F6 complete.
Minor/regency, physical-return succession and calendar policies remain unchanged.

| Requirement | Implementation / evidence |
| --- | --- |
| Explicit military mandate | Existing adult relative's army; named settlement in `cityId`; advance/preserve priority, risk and lifetime authority; no incidental neutral conquest or next-target selection |
| Local judgement | Persisted actor terrain/towns/enemies/politics and intrinsic own army/character condition; risk/skills/traits/bond/resentment produce concrete reasons; unknown equipment is not read for estimates |
| Real actions and resources | Existing movement/combat/retreat/care; 5 reserved gold and 2 AP per target assault, 15 gold/2 AP reinforcement, 2 AP local self-defence; bounded shared pulses and no AP reset |
| Treaty authority | Received politics guide choices; actual treaty law independently rejects prohibited combat; a blocked prepaid attempt refunds its supplies and consumes bounded time without disclosing an unreceived treaty |
| Complete owner journey | Actual mobile assignment, departure, unseen action, pending-save reload, dated receipt and physical recall in `tests/campaigners-browser.mjs` |
| Shared lifecycle | Revised target/risk/priority/budget uses immutable directions; same secured objective remains revisable; removal holds physically; recall follows dispatched coordinates; no manual map/army/expedition/role bypass |
| Exclusive resource ownership | Entire army reservation in both appointment/household-expedition directions; older one-context overlaps pause until return; dual actual contexts rejected atomically; stale causal projections remain distinct |
| Mortality and succession | Supplies precharged before potentially fatal combat, lost purse and closure once, pending central reserve refunded once, immediate adult succession or defeat halts schedule; no absent-heir teleport |
| Causal reporting | Observation snapshots, original dates, source-known paid accounts and terrain; target capture, treasury and victory remain unreceived until evidence; malformed future values rejected even when suppressed |
| Cross-role and generational compatibility | Old campaign/defence/exploration direction histories and spent authority survive role changes and reload; previous repeated-succession/partial-contact/corruption/presence/menu findings remain covered |
| Issuer knowledge | Pure `issuerKnowledgeView` merges the ruler's personal evidence with already-received court records by causal clocks, leaving saves unchanged; shared UI/eligibility uses that same view |

The established creation-time court baseline includes settlement records while
terrain can remain unexplored. It is persisted evidence, not permission to rebuild
from current distant ownership. All later changes require observation or receipt.
A proposed new fog filter was reverted because it discarded valid prior court
facts and broke two existing causal-order regressions; those assertions remain.

Traceability: `tests/campaigners-model.test.mjs` covers the bounded domain;
`tests/campaigners-integration.test.mjs` covers actual combat, accounts, imports,
late budgets, death/succession, faction transitions, role cycling and 400 validated
snapshots across 20 seeded four-year traces. `tests/campaigners-browser.mjs` covers
nine visible journeys. See `QA-CAMPAIGNERS.md` for provisional mechanics, commands,
fixture disclosures and final checkpoint evidence. Independent acceptance remains
a separate gate from implementation tests and CI.


Implementation inspection superseded campaign candidate `a1b1224`: an active
`allianceUntil` without a matching truce was valid on reload but missing from the
actual peace gate. The replacement must honour all four existing pact forms
(`truceUntil`, `allianceUntil`, `allied`, `alliance`) before character receipt,
refund a failed prepaid assault, preserve unknown politics, and reject malformed
expiry/boolean imports and future report values atomically. Model parameter cases
and the actual mobile wait/reload journey cover this gate. No independent verdict
is claimed for either candidate by the implementation session.


## Checkpoint 4 signalled illness contract — 29 October 2026

Military campaigning is independently accepted and merged through PR #6 at
`b522e6f`. This candidate implements the illness half of F0.9 only. Political
violence, regency, calendar redesign and later household goals are not included.

| Requirement | Implementation and evidence |
| --- | --- |
| Signalled risk and counterplay | Stress-triggered exposure, full warning year, illness decision year, then bounded seeded resolution; explicit dated numeric forecasts and care/rest controls |
| Actual costs and authority | 12 gold/one court for care, one court for a new illness rest plan, 2 existing army AP for commanders arranging a plan; ordinary wound/stress rest keeps its original cost; autonomous role recovery uses 2 actual local AP; atomic unavailable/remote/duplicate rejection |
| Knowledge and factual accounts | One sealed health snapshot with original dates, local witness or existing couriers; paired worlds, stale exposure before receipt, out-of-order accounts and remembered successor evidence |
| Persistence and corruption | Optional additive illness record; no live reconstruction; actual/memory/future malformed values rejected; nested health patches forbidden; atomic browser import preservation and reload at every stage |
| Mortality and succession | Common atomic death, physically present adult inheritance or permanent defeat, no minor rescue; annual pause before income/AP refresh; no teleported replacement commander |
| Existing rules | Legacy survival nonfatal; enemy difficulty independent; independent wound/battle/age/ruin rules remain; healthy peaceful people have no arbitrary annual death roll |
| Visible evidence | Fourteen desktop/mobile-emulation warning → care/rest → outcome → reload journeys; remote paired views and downloaded chronicle; page errors and bounded screenshots checked |

Pure domain tests cover matched seeds, forecasts, validation, cooldown and retry
invariants. Integration tests cover costs, all four roles, personal inheritance,
reports, authority, corrupt saves and 12 five-year reload-equivalent traces.
`QA-ILLNESS.md` records the complete provisional numeric contract, commands,
fixture disclosures and independent/human gates. Passing implementation tests
cannot establish independent acceptance or enjoyable balance.

Independent review of initial illness head `c827257` failed for a P2 stale
forecast: outcome-year exposure still described future care, and early paid care
needed its own earlier presentation deadline. Replacement coverage requires
absolute event years, unconfirmed state at equality, care/rest onset+1 recovery,
paired hidden outcomes and unchanged actual due-year mortality. The intervening
implementation corrections also preserve wound recovery after a care plan and
the existing 17→18 inheritance threshold. Only the final replacement head is a
valid target for the next independent review.

A one-year rebellion pause can be followed by public reconciliation and new rest.
The rest decision now updates its own changed year, so expected recovery is the
following transition; older early-rest snapshots remain valid. A public-action
model/mobile regression covers this resumption without changing mortality rates.

The subsequent independent review at `0d58cf0` found that immediate mourning could
change ruler stress and illness before a remote death report. Both that head and
the intervening rest-date correction `97e07d9` are superseded for acceptance. The
replacement gate includes recipient-specific witnessed/received grief, persistent
once-only application through duplicate/out-of-order accounts and reload, and
paired-world ruler illness/action eligibility before receipt. Local witnesses
still react immediately; late-year receipt must not rerun a completed illness
phase. No independent PASS or merge is claimed for these replacement changes.

The third independent illness review at `446251e` closed prior grief/forecast
findings but found a successor-personal death versus court-projection mismatch.
A valid outgoing governor direction then made the save unloadable. That head is
superseded; the next gate includes causal lifecycle promotion on accession,
strict actual/stale-projection validation separation, all-role direction/reload
coverage and the mobile autosave journey. Minimal legacy evidence must preserve
unknown dates/causes; no live distant cache reconstruction is allowed.

The accession replacement passes local 563 model/integration, 85 syntax and
17 browser suites / 178 journeys, including the 13-journey illness suite. This is
implementation evidence; exact-head CI and independent re-review are still
required. Human balance, physical-device and generational gates remain open.

The fourth independent illness review at `1d763031` found that an admitted
cause-only partial memory could produce a complete death record without its
required date. That head is superseded. The replacement gate requires closure
across all admitted lifecycle field combinations and causal interleavings, while
retaining unknown dates and original partial evidence. The independent finding
was a declared import fixture; its UI impact was not independently verified.

The partial-lifecycle replacement passes local 566 model checks, 85 syntax checks
and 17 browser suites /179 journeys, including 73 targeted checks and 14 illness
journeys. The 192-combination matrix yields 152 admitted roundtrips and 40 atomic
rejections; six dependency interleavings retain causal ordering. The new mobile
check uses a declared partial-memory fixture. Independent acceptance remains open.


## Checkpoint 5 political threat contract — 30 October 2026

Base: verified main `6bc4c80`; implementation branch
`codex/dynasty-political-threats`. See `QA-POLITICAL-THREATS.md` for full rules,
numeric assumptions and reproduction paths. This slice completes the technical
implementation of the second F0.9 danger, pending independent acceptance.

| Requirement | Implemented contract and evidence |
| --- | --- |
| Concrete political cause | Nearby adult claimant, active claim, >=70 resentment, unresolved dated grievance; warning only targets current adult ruler |
| Opportunity and counterplay | Fixed local opportunity in warning year+2; paid guard or local conciliation, actual travel escape; no immediate or generic peaceful death roll |
| Costs and guards | Actual gold/court/AP, duplicate/insufficient/remote/appointed/expedition rejection, no borrowed appointment authority |
| Deterministic resolution | One seeded due-year outcome, separate nonfatal injury, cooldown/new-grievance gate, reload and repeated-input invariants |
| Mortality | Common atomic political death, physically present designated adult inheritance or permanent defeat; schedule halts before income/AP |
| Truthful knowledge | Sealed dated personal/remote evidence, overdue outcome unconfirmed, no remote grief/illness/selection/prose leak; paired-world model/mobile checks |
| Partial evidence and persistence | Strict actual records; dated older warning can coexist with later partial death cause; coherent accession subset, unknowns retained; malformed imports atomic |
| Playable UI | Warning/person/annual views; nine desktop/mobile control journeys, protection/conciliation/outcome/reload, succession, remote receipt and import recovery |

The independent review target and final test/CI totals are recorded in the frozen
commit handoff. No independent PASS is claimed before that review. Human balance,
physical-device and earned generational journeys remain uncompleted. Political
threats do not implement F3 household goals, regency, calendar redesign or Chill.

Initial candidate `d934ed8` local evidence: 610 model/integration checks, 90 module syntax
checks, whitespace and base ancestry passed. All 18 browser suites / 188 journeys
passed. The first complete browser run found three assertions in two older suites
whose fixtures changed only live `selectedArmy`; four fixture assignments now use
the public `selectArmy` action. Both affected suites passed in full afterward,
with their guard/ownership assertions unchanged and no runtime change during
rechecks. New coverage includes 44 political checks, 6,000 seeded pure outcomes,
48 reload-equivalent snapshots across 12 bounded traces, eight partial-death
accession/direction combinations and nine new browser journeys. Desktop/mobile
screenshots were inspected. Actual CI and independent review are separate gates.


### Independent selection finding and replacement contract — 30 October 2026

Independent review of `d934ed8` found that clicking a still-reported army after
its unreceived death consulted the actual army list. The earlier preselected
regression did not exercise this interaction. The replacement makes switcher and
map-marker selection depend solely on received army records, including after
reload. An unreported actual army cannot be discovered by selecting its ID.
Local recruitment explicitly records its new selection as part of that action.

Selection is not command authority. Movement, preparation, visits and expedition
entry resolve the received selected ID against actual armies and commander
eligibility. A missing selected army never redirects a command to a surviving
banner, even if live death cleanup selected that survivor internally. Once a loss
report arrives, received selection falls back normally and the lost ID rejects.
No report, death, cost or lifecycle validation is relaxed.

Four added model checks cover paired selection after reload, receipt, unknown
armies, recruitment, absent-army commands and dead/rebel/exiled commanders. Two
added browser journeys at 1440px and 320px exercise the switcher, reload, map
marker activation and an unavailable actual command through its stale visible
control. Prior assertions remain intact. Final replacement counts and exact CI
are supplied with the frozen commit handoff; independent acceptance is pending.


Replacement local verification: 614 model/integration checks, 90 module syntax
checks, whitespace and unchanged-base ancestry passed. All 18 browser suites /
190 journeys passed on the complete replacement run without retries. The four
new model checks include explicit and default command targeting; desktop/mobile
journeys attempt a stale troop-order control and confirm no actual state changes.
Screenshots at 1440px and 320px were inspected. This closes the implementation
finding but does not claim independent acceptance; the exact frozen SHA and CI
result accompany the review handoff.


## Checkpoint 6a adult initiative contract — 30 October 2026

Base: verified main `4ff2c857ab0addeadf8099f56c3c786a55f3cfe4`.
Scope: F3.1 and the unassigned adult portions of F3.4/F3.5. Independently
accepted and merged through PR #9 at `5f723db`; this is not full F3 acceptance.

| Requirement | Implementation and acceptance evidence |
| --- | --- |
| Independent purpose | Existing lifelong goals remain court-costed, immutable and once-rewarded. Trait/goal/local opportunity chooses study or a physical visit; useful experience can propose a known governorship. |
| Bounded time and money | Four personal AP/year, shared schedule including quiet years; reserved gold only, default zero. No menu or repeated command grants time. Recruitment/governor handoff subtracts spent personal time; office/party/death handoffs close personal authority. |
| Physical presence | Persisted actor location precedes legacy court fallback. Movement, observations, care, recruitment and succession use it. Recruitment also requires a nearby recruiting town. Unavailable remote actions reject atomically. |
| Causal consequences | Earned skill changes actual later battle damage compared with removal of only that earned point. Visits require actual co-location and alter bonds; one-time rejected proposals create dated grievances. No claim that generic mentoring gains came from this feature. |
| Truthful accounts | Per-person sealed activity record; no new global replacement array. Dated reports, self/local observations and causal accession preserve skills/bonds/activity without distant truth reconstruction. Unknown activity stays absent on migration. |
| Authority boundaries | Pending/active responsibilities, armies, expedition parties, foreign wards, death and succession prevent concurrent activity. Proposals grant no office; existing governor direction pays real court/budget/courier costs. |
| Review scope | Pure, integration, lifecycle, paired-world, delayed/out-of-order, corruption and browser tests are listed in `QA-ADULT-INITIATIVE.md`. All older regression assertions remain, with explicit physical-presence fixture corrections documented there. |

Governors/diplomats/mentors receive no new autonomous initiative in this slice;
children receive no new activity pool. Wider reputation and cross-generation
ambition work remains scheduled. Numeric choices, balance, physical devices and
earned founder-to-successor play need their separate human gates.

Checkpoint 6a independent review of `75b5b9633c02ce4c1858becfa681ecfa6ca6f61a`
found one P2 time-conservation defect: a successor who had exhausted personal
activity could inherit unused army AP beyond their own annual authority. Merge
was held. The bounded correction captures the heir's remaining role time before
terminal cleanup, then caps the surviving command in the common succession path.
Recruitment, governorship and ordinary replacement use the same calculation.
It respects personal expenditure, current-year governor expenditure and the
surviving army's own remaining AP; merging banners never replenishes time.
Voluntary/forced succession, existing heir armies, absent court, annual death,
refunds, repeated inputs and reload are covered. Fresh desktop/mobile four-action
journeys exercise the original reproduction through visible controls. Independent
re-review of the replacement remains required; no human gate is claimed.

Adjacent command-replacement audit: intermediate `7cd9fd4` was withdrawn after a
model reproduction showed a pending/holding governor could also inherit a dead
commander's army and invalidate the save. Ordinary replacement now skips people
with live responsibilities. Valid governor accession and returned-governor command
remain covered, with current-year time preserved. This adjacent case is a declared
adult fixture, not a claimed visible combat or naturally earned journey.

Independent re-review of `5d597b4` found another P2: sequential governor and
personal spending were compared as remaining pools instead of accumulated.
The replacement uses a persisted private execution ledger with per-actor debit
baselines, shared across appointment, recruitment, replacement and succession.
Forty cumulative-time cases and four additional desktop/mobile journeys cover
4/8/12-action transitions, exact conservation without double counting, annual
refresh, old saves and corrupted ledgers. The natural eight/twelve-action
recruitment reproduction is separate from declared death/court/adult fixtures.
Previous assertions and report semantics are preserved. Full exact-head checks
and independent re-review remain gates; PR #9 is not accepted or merged.
The existing former-governor recruitment assertion is corrected from five AP to
three: it had omitted two AP of study on the return pulse. Study cost, recruitment
and both reload balances are now explicit assertions. This is a documented
semantic correction for independent review, not removal of the regression.

Independent review of `ef0bae5` accepted the natural cumulative-time fix and the
five-to-three governor assertion correction, but found corrupted-import ledger
references could discard unsettled work. The replacement validates ownership,
existence, active binding, recorded years, AP baselines and retained cost-history
bounds for all pool types, and rejects private `actionTime` fields inside received
knowledge. Thirty-eight model cases and two desktop/mobile atomic-import journeys
cover the declared corruptions and valid save/knowledge cases. Prior assertions
remain intact. These findings concern deliberately edited imports, not a new
natural-play failure; the knowledge-field concern is representation integrity.
Exact-head full checks and independent re-review remain mandatory before merge.
Three pre-existing manual army-removal fixtures now settle the private ledger
before removing their actor, matching normal terminal cleanup. All prior stale
report, presence, succession and reload assertions are unchanged; the correction
keeps those fixtures valid under the new import contract rather than adding a
validator exception. See QA evidence for the initial 770-pass/three-fixture-fail
run and targeted confirmation before the full rerun.

Independent review of `3539ad6` found a normal exile transition could leave an
appointed governor's authority live after closing its time ledger. The reproduction
uses a declared resentment threshold, not ledger corruption or naturally earned
resentment. The replacement closes responsibilities immediately on exile/revolt
and all commander deaths, settling a bound governor actor without weakening
validation. Existing fund-loss, succession-refund, delayed reserve-cancellation and
causal reporting policies remain explicit in `QA-ADULT-INITIATIVE.md`. The 62-case
lifecycle matrix and two additional desktop/mobile autosave/reload journeys extend
all preserved regressions. Exact-head full checks and independent re-review remain
gates; this checkpoint is not accepted or merged.

Independent review of `7263088` found successful pardon stranded eligible adults
with ended activity. The replacement restores the same activity on paid
reconciliation, preserves progress/rewards/funds, accounts for spent rebel time,
and keeps estate holders paused until eligible. Previously saved reconciled-ended
records have an explicit paid Resume path with a conservative same-year AP ceiling;
loads and reads do not resurrect activity. Failed rebellion without a legal banner
position is nonterminal. The 28-case model matrix and two desktop/mobile journeys
cover these transitions, true terminal rejection, repeated inputs and reload.
Threshold/compatibility fixtures and the natural browser trace through Year 3
remain explicitly qualified in `QA-ADULT-INITIATIVE.md`. Prior assertions and strict
import validation remain intact. Exact-head checks and independent re-review are
still mandatory; no merge acceptance is inferred from local tests.

## Checkpoint 6b.1 mentored childhood contract — 30 October 2026

Base: verified main `5f723db71f9eaf7a79a4370156603cea74449b04`.
Scope: the mentor portion of F3.2 and supervised age-appropriate F3.3, with
meaningful earned skill/bond consequences. See `QA-MENTORING.md` for numeric
assumptions, transitions, test traceability and fixture qualifications. Exact-head
CI and separate independent acceptance are required; no full F3 claim.

- One explicit child aged 6–17 per available mentor aged 35+, one mentor per child.
  The pair is named, not recalculated from the ruler's children at succession.
- Both persistent actors start at their actual shared friendly settlement. The
  ruler can depart independently. Local community visits stay within that
  settlement; this slice authorizes no child expedition or distant movement.
- Four personal AP/year each, inside existing shared role time. Lessons debit
  2 AP each atomically. Paid lessons debit 5 gold from the pupil's reserved
  allowance; free practice grants half the progress. Local visits debit 1 AP
  each, at most once/year. No repeated command creates time or duplicates rewards.
- Ending/revising a pair, role changes, absence, illness, adulthood, rebellion,
  reconciliation, exile, death and succession retain causal history and consumed
  time. Ending returns only unspent funds. Terminal cleanup immediately invalidates
  paired execution. Each participant settles their own account from their own
  location: a distant unaware survivor retains their plan and reserve until a
  private dated notice arrives, then pauses. No partner position, private history
  or refund is published through the other participant. Pending notices are
  consumed by explicit role changes and cannot cancel a newly appointed pair.
- Sealed per-person activity facts follow the existing observation and courier
  machinery. Migration creates no activity or rewards and never reconstructs
  current distant knowledge. Strict import validation rejects malformed pairs,
  invalid pools and private-ledger contamination atomically.
- Old free every-third-year mentor rewards are removed. Natural childhood and
  coming-of-age growth, education choices and household events remain distinct.
  Paid court tuition for children consumes two shared AP, including before a first mentorship;
  it does not also increase mentoring progress or claim its reward.

Governor/diplomat extensions, remaining reputation, physical-device tests,
human balance and the earned founder-to-successor evaluation remain open.


The first 6b.1 candidate `ea76f3f` failed independent review for separated-pupil
cleanup disclosure. `QA-MENTORING.md` records the corrected causal contract,
constructed-fixture qualification and replacement tests. PR #10 remains draft;
replacement exact-head CI and independent acceptance are required before merge.


The first cleanup replacement `b94e59c` closed that leak but failed independent
acceptance for a pardoned 17-year-old resuming through stale mentor intention.
The replacement explicitly separates executable tutoring, unclosed assignment
cleanup and retained personal accounts. A pardoned minor remains paused; new
assignments and natural adulthood preserve history and cumulative time without
reviving old authority. `tests/mentoring-authority.test.mjs` and the six added
4/8/12 desktop/mobile journeys cover these transitions. Independent acceptance
of the new exact head remains required; prior green CI is not reused as approval.


Independent review of `846576d` closed the separated-evidence and minor-pardon
findings, but rejected stale received mentor authority and cyclic private notice
imports. The replacement adds an optional pupil `initiative.tutorId` agreement
to the existing dated activity snapshot. A witnessed appointment writes it; the
pupil's own settlement clears it to null. Unseen remote termination leaves the
received agreement intact. Missing means legacy unknown and is not synthesized
on load. Mentor UI and competing-authority checks use this received agreement,
not hidden notices or world truth.

Private termination envelopes must form an acyclic recipient-to-source graph.
An originator consumes their own notice before sending another; legitimate
chains, independent notices and insertion/report reordering remain loadable.
A source's subsequent pending notice cannot predate the notice they originated.
Malformed agreement fields and impossible notice graphs reject atomically,
including sealed snapshots, personal memories and future report payloads.
Tests and constructed-fixture qualifications are recorded in `QA-MENTORING.md`.


The `080c815` independent review retained one legacy compatibility blocker: the
valid prior-head reassignment has no pupil-side agreement, so first-match lookup
picked the old mentor despite a newer witnessed appointment. Received lookup now
uses the explicit pupil agreement when present, otherwise only a unique latest
dated received agreement. Ended records participate in chronology so an older
active intention cannot revive. Equal-year legacy evidence stays ambiguous.
Neither inference nor migration writes a new agreement or reads private notices.

An existing pair can be confirmed together at court for one decision, including
a zero-gold, unchanged-priority confirmation when the pupil agreement is absent.
Execution still validates actual existing authority and physical presence; it
cannot steal another current pair, operate remotely, or restore time/funds. The
normal witnessed action records the explicit agreement. Repetition then follows
ordinary no-op rejection. Actual duplicate-authority validation remains separate
from received interpretation. Exact compatibility and additional tie fixtures
are distinguished in `tests/mentoring-legacy-fixtures.mjs` and `QA-MENTORING.md`.
