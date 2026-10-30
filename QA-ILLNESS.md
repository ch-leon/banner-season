# Signalled illness checkpoint

Checkpoint 4 / first half of F0.9, based on verified main
`b522e6f8694aa5d98536ba0f0023c75acb9253da` (military PR #6).
Illness is fictional game risk. These provisional numbers require human balance
review; this is not a real disease or medical simulation.

## Playable rules

- A living loyal character with stress at least 70 at an annual transition gets an
  **exposure warning**, before passive stress relief. There is no random onset roll
  for healthy peaceful characters, and wounds do not silently stand in for illness.
- Exposure has no illness fatal risk. The player has a complete year to rest or
  arrange care. If ignored, the next transition records illness with another full
  decision window. Its outcome is due two transitions after the warning.
- At the due transition, ruthless illness has 20% fatal risk untreated, 5% with
  rest, and 0% after paid care. Enemy difficulty does not change these rates.
  Legacy survival remains nonfatal. These forecasts do not include independent
  battle, wound, expedition or age dangers; their existing rules remain.
- Early rest or care prevents progression and recovers at the next transition.
  Established illness is resolved once, with the normal persisted seeded RNG;
  successful care guarantees this episode's recovery, not immunity from other risks.
- Court rest costs one court decision; a commander also spends 2 actual army AP.
  Paid illness care costs 12 gold, one court decision and the same 2 army AP when
  applicable. Upgrading rest to care pays that full additional price. Illness care
  does not heal wounds. Existing ordinary wound/stress rest remains available after either plan for its original one-court cost, without extra army AP or a second illness benefit.
- Army rest keeps its existing 2 AP / once-per-year / friendly-town requirement.
  Autonomous appointees use that real local rest path; governors spend their own
  2 personal AP at an actual friendly town. Every role adapts toward care using
  its own known friendly places. No remote court menu grants care or new actions.
  Active appointments require removal/physical recall before personal court care.
- A recovered character cannot begin another episode for three years. Overdue
  episodes resuming after an excluded faction/absence are safely resolved without
  a new uncounterable late fatal roll; normal due-year risk remains unchanged.

## Persistence, knowledge and mortality

Optional `person.illness` is one sealed causal snapshot:
`{stage,onsetYear,changedYear,resolveYear,plan}`. Stages are exposed, ill, treated,
recovered or fatal; plans are none, rest or care. No record in an old save or
character memory means **unknown/no recorded illness**, not a live health query.
Migration never fabricates old episodes or observes current distant health.

Whole health snapshots travel through existing dated local observations and
ordinary/paid accounts. Personal memories and repeated inheritance retain them
by existing causal clocks. No nested future patch can splice a phase into an
unrelated plan. The UI labels the original forecast year and received confidence;
a stale exposure report is not a current-risk forecast. Expected progression and outcomes use absolute observation dates, not a moving future window. On or after an expected progression/outcome year, the view says the condition/outcome is unconfirmed. Paid care or early rest can resolve in onset+1 rather than the untreated hard onset+2 deadline; display expiry follows that earlier expected recovery. These presentation clocks never change the actual due-year 20%/5%/0% roll. Report inspection,
requests, save/reload and duplicate care cannot reroll a sealed outcome.

The common death transaction commits fatal illness and deceased person together,
cleans offices/commands/appointments and reserves, then immediately succeeds or
ends the dynasty. Everyone ages and receives coming-of-age changes before transition illness resolves, matching the existing 18-year succession boundary. Annual progression then stops on ruler/generation change before passive healing, income or AP refresh. A named adult must physically be available; minors,
remote accession, regency and calendar changes remain outside this checkpoint.
A replacement commander must also be physically present at a deceased commander's
post; illness cannot teleport a court relative to a distant surviving army.

Actual imports, ruler projections, personal memories, incomplete evidence and all
future report values validate the health shape and dates. Malformed imports must
preserve current progress. Full-person fatal snapshots require matching lifecycle
fields, even when stale. Legitimate delayed or out-of-order evidence stays loadable.

## Traceability and reproducible checks

| Requirement | Evidence |
| --- | --- |
| Warning, two decision windows, forecast and real choices | `illness-model.test.mjs`, `illness-integration.test.mjs`, mobile illness browser |
| Seeded outcome, no rerolls, plan costs and bounded cooldown | Pure matched-seed tests; integration duplicate/upgrade/AP/gold/court checks |
| Local autonomy and no remote care | All four role integration cases; remote menu/army rejection; paired-world browser and downloaded chronicle |
| Causal reports, ordering, personal inheritance and reload | Whole-snapshot reports, pending/arrival reload, older-after-newer account, returning-heir knowledge |
| Knowledge of death and grief | Stress changes only when each relative witnesses or receives the death; once-only mourning survives duplicate/out-of-order accounts, report pruning and reload; paired hidden deaths cannot change ruler illness or care eligibility |
| Death/succession and old mortality | Prepared/unprepared/minor/absent heirs; remote death and cleanup; independent wound risk, battle-death identity and legacy nonfatal checks |
| Save safety | Actual, memory, full-person, scalar/future patch corruption; browser import atomicity and Continue/reload |
| Bounded simulations | 12 five-year declared mechanism traces, with every annual snapshot compared against a migrated copy |
| Visible journey | Fourteen desktop/mobile-emulation journeys; warning → paid care/rest → outcome → reload; screenshots and page-error checks |

```sh
npm ci --ignore-scripts
npm test
node --test tests/illness-model.test.mjs tests/illness-integration.test.mjs
git ls-files -z '*.mjs' | xargs -0 -n 1 node --check
node --check dist/illness.mjs
node --check tests/illness-model.test.mjs
node --check tests/illness-integration.test.mjs
node --check tests/illness-fixtures.mjs
node --check tests/illness-browser.mjs
git diff --check
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser:illness
```

The static server serves `dist` on 4173. All configured `test:browser` and
`test:browser:*` scripts must run on the final runtime; Verify includes the new
illness script, locked Playwright Chromium and all old suites. No standalone lint,
typecheck or build script exists. Fixtures explicitly quiet NPCs, set stress or
positions and sometimes funds to isolate rules. These are mechanism checks, not
an earned-resource founder journey, physical-device test or human balance verdict.

Independent acceptance and exact-head CI remain separate merge gates. Political
violence is the next bounded F0.9 slice; broader family initiative and F3–F6 remain
sequenced in the execution plan. No deployment or formal approval is included.

The first independent illness review at `c827257` found a stale-forecast defect:
a Year-2 exposure arriving in Year 4 still offered future care; early care also
resolved before its original hard deadline. `delayedIllnessOutcomePair` reproduces
the exact two-year envelopes, and `earlyCareOutcomePair` pays through the real care
or rest action before departure. New model/mobile paired-world regressions require
identical received guidance and prose for unreceived fatal/recovered outcomes,
absolute dates, no new care window, and reload safety. This is a replacement
acceptance gate; implementation evidence is not an independent PASS.

A one-year rebellion pause can be followed by public reconciliation and new rest.
The rest decision now updates its own changed year, so expected recovery is the
following transition; older early-rest snapshots remain valid. A public-action
model/mobile regression covers this resumption without changing mortality rates.

The second independent review at `0d58cf0` found a distinct information leak:
the old immediate household-wide mourning stress could start ruler illness before
a remote death report arrived. That head and the intervening rest-date correction
`97e07d9` are superseded acceptance candidates. The replacement must preserve local
witness reactions, apply grief only when each recipient learns the death, and
retain once-only acknowledgement across reload and repeated accounts. A death
received after the annual illness phase can affect the next transition; it must
not retroactively create an illness warning for a completed phase. Independent
re-review of the final exact replacement remains required.

Grief uses private `grief.version: 1` bookkeeping. `acknowledged` holds each
recipient's already-applied or legacy-suppressed death identities; `notices` holds
only causally learned identities with observation year, source and receipt year.
The private ledger never enters ruler projections or report patches. Existing
immutable intelligence can carry optional identity-only `deaths` evidence, dated
from sender knowledge. Legacy acknowledgements cannot supply that evidence. A
related available recipient gains the existing 12 stress only on first witnessed
or received knowledge, with no new RNG, resource reward or replay after pruning.
Full-world campaigns without delayed knowledge retain their disclosed-world
behavior. Invalid ledgers, notice dates or future courier identities reject an
import atomically.

Independent review at `446251e` found a further accession interaction: a returning
successor had personally witnessed a death, but the court projection retained the
old Commander. A legitimate governor direction carried the successor's death
notice, which cached validation incorrectly checked against that stale role and
made the autosave unloadable. The replacement gate covers causal promotion of
recorded lifecycle evidence, strict actual versus stale-projection notice
validation, all four responsibility directions, legacy minimal/unknown death
fields, witnessed allegiance changes and the complete mobile succession →
governor direction → autosave → reload journey. Migration must preserve a
legitimate older projection rather than reconstruct distant world truth.

The former common-knowledge assertion that deliberately retained Commander after
a witnessed death is updated to require the recorded death facts. Its partial
enemy-strength test still forbids fabricated AP/troops, and its personal source
record must remain unchanged. Separate legacy tests require unknown cause/date
to stay unknown when only death identity was recorded.

An inherited Commander sighting can retain a dated position even when no army is
known at court. This remains personal evidence for presentation and absence
guards; it never creates an army, current attributes or fresh world observations.

Replacement local verification on 2026-10-30: 563 model/integration checks, 85
module syntax checks and all 17 browser suites / 178 journeys passed. Targeted
coverage is 30 illness-domain plus 40 integration checks and 13 illness browser
journeys; 60 reload-equivalent snapshots remain covered. The first full run found
the obsolete common assertion described above; the corrected complete rerun
passed. Exact-head CI and independent acceptance remain separate gates.

Independent review at `1d763031` found an admitted partial-memory shape: known
battle death cause with unknown death year. Accession copied the cause into a
complete court record requiring a year, so reload failed. This was a declared
partial-evidence import fixture; the reviewer did not establish that untouched
play generated it, and its browser impact was unverified in that review.

The replacement plans health/cause/date promotion as a causal group and keeps
the largest representable coherent subset. Unsupported facts remain in original
inherited memory, with the known cause and unknown date visible in Messages
received. Fatal-health deductions use the health fact's original sequence, never
a fresh sequence that overrides a newer court fact. Actual-state validation stays
strict; no world lookup supplies a missing date. Table coverage includes all 192
cause/date/location/health combinations: 152 admitted roundtrips and 40 rejected
incompatible combinations, plus six newer/older dependency interleavings.

Partial-lifecycle replacement local verification on 2026-10-30: all 566 model
checks, 85 syntax checks and 17 browser suites / 179 journeys passed. Targeted
coverage is 30 domain +43 integration checks and 14 illness browser journeys.
The new mobile import-fixture journey confirms the unknown date remains visible
as unconfirmed and succession/direction autosaves reload. This is implementation
verification, not an independent or untouched-gameplay reproduction. Exact-head
CI and independent re-review remain separate gates.
