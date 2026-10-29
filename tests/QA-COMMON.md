# Common F1/F2 checkpoint

Baseline: main `c13a0961a495193dd65803c4f75e57bf589a4e0f`, independently verified
first slice, all four CI jobs successful in run `40864626322`.
Branch: `codex/dynasty-common-knowledge`. This checkpoint does not implement the
later governor, explore or campaign responsibilities. F1/F2 remain partial until
those vertical slices and their acceptance journeys pass.

## Contract and traceability

- Per-character knowledge is independent of the ruler's rendered projection.
  Observations disclose local radius-two facts. Received records have dates,
  sources and causal sequence; migration does not observe live world state.
  `common-character-knowledge.test.mjs` covers paired hidden worlds, causal
  messages, corrupted records and reload.
- Political dispatches carry the ruler's received information, never unseen
  treaties from world truth. Local characters hear immediately; annual remote
  dispatches take one year, two during disruption. A pending dispatch is immutable.
  Direction couriers carry the source's known political facts at dispatch.
- Authority is still reserved at dispatch and spent under the previously received
  order until replacement arrives. Urgent directions cost ten real gold and arrive
  on the next shared pulse this year. Ordinary directions retain the existing
  zero messenger fee and one/two-year estimates. Fees are paid only if dispatch
  succeeds and are not refunded on death or removal. Budgets retain conservation
  through intervening spend; the four original review regressions stay enabled.
- Actual legal/spending checks remain authoritative. A character may attempt an
  action using stale information and learn that it cannot be completed; choosing
  an action cannot inspect an unreceived treaty first. Physical-return succession,
  immediate death pauses and minor ineligibility retain their existing rules.
- `common-authority.test.mjs` covers receipt/lifecycle/urgency interleavings;
  `common-infrastructure.test.mjs` tests engine fees, no dispatch AP, stale treasury,
  repeat rejection, pending reload and physical recall. `common-browser.mjs` uses
  actual urgent controls at desktop/mobile size and reloads a pending direction.
- New playable campaigns enable the ruler projection at setup, before first play.
  The low-level model constructor initializes character records; legacy campaigns
  retain already disclosed information and initialize missing records conservatively.

## Reproduction

Node version is `.node-version`; dependencies and Chromium are lockfile-pinned.
Run `npm ci --ignore-scripts`, `npx --no-install playwright install chromium`,
`npm test`, `git ls-files -z '*.mjs' | xargs -0 -n 1 node --check`, and
`git diff --check origin/main HEAD`. Serve `dist` on port 4173 with `npm run dev`.
Run all configured `test:browser` and `test:browser:*` scripts (now thirteen),
including `npm run test:browser:common`. CI runs every model and browser suite;
its read-only workflow uploads logs/screenshots for fourteen days.

## Gates

Implementation/model/browser/CI results are pending until recorded against the
exact checkpoint head. No test result from the baseline certifies this new code.
The parent-managed independent session must pass the exact new head before merge.
Human balance and physical-device testing are not replaced by browser emulation.
F0.8/F0.10, F4.7 and F6.5/F6.6 remain human/design gates in the execution plan.

## Independent review corrections, 2026-10-29

Independent review rejected `0a84326da7554abc939992aaf18a672e32895ffd`
despite its green automated suites and CI. Neither finding is an accepted deferral.

- A pending `cities/cedar-keep/guard = null` report, or a character's `attrs = null`,
  passed import, damaged the ruler cache on delivery and disabled Continue on
  reload. Import now validates immutable report value shapes, required fields,
  numeric ranges and entity identities, then replays pending complete report
  transactions on a private cache using normal causal suppression and the full
  campaign validator. Validation never changes the input or current progress.
  Stale valid reports about removed armies remain accepted; related changes are
  validated together, and legitimate nullable office/project/edict changes work.
  `common-infrastructure.test.mjs` exercises both exact malformed values and
  adjacent corruption, including suppression by newer stamps, plus valid imports,
  delivery and reload. The browser uses the actual file input for both failures,
  verifies unchanged campaign/profile, reloads Continue and advances normally.
  The adjacent audit also reproduced a pending `deeds: [null]` accepted by
  `30940c5`, which crashed the remote person dialog after delivery. That temporary
  candidate was withdrawn before independent acceptance. History/quirk entries and
  bond values now receive semantic validation, required whole-person history fields
  cannot disappear, and non-map indexed array writes are rejected (reports seal
  ordinary arrays as complete snapshots). Mixed string/object history entries
  remain supported. The actual browser import regression includes this value.
- A second legitimate accession replaced the sole partial-memory snapshot, losing
  an unknown patrol previously carried into court by Ren. Accessions now accumulate
  persisted court evidence and the incoming ruler's memories. Canonical observation
  stamps select fields; legacy same-year ties preserve court evidence. Mixed facts
  retain per-field dates and sources, displayed in Messages received. No distant
  world state is read, no partial force becomes a synthetic simulation army, and
  observing absence does not redate an older strength or living-role observation.
  `common-character-knowledge.test.mjs` covers the reviewer's seed-614923 ordinary
  annual Ren-to-Aki reproduction, unknown contact strength 44, omitted raw character
  records, older/newer conflicting observations, a third accession, witnessed death,
  absence, coherent town/terrain facts and corrupt field provenance. The browser
  physically returns Ren, passes the banner, advances a normal year, names adult
  Aki through Extended household and passes again. The original Year-1 Ren source,
  contact strength and unknown composition persist on mobile and after reload.

Local integrated validation before publication: **308 model checks, zero failures
or skips; all 58 module syntax checks and whitespace checks; all four targeted
common browser journeys pass**. All thirteen browser suites passed during
integration (134 PASS entries); the targeted common journey reruns after the final
history guard. Fresh CI must exercise every suite at the exact replacement head.
Record terminal results against the published SHA; local results do not replace
independent re-review.

## Remote identities and incomplete evidence, 2026-10-29

Independent re-review rejected `9258145609955ca8aad0d69f5b34f760925dba21`:
an unappointed distant revolt was falsely witnessed at court, and an ordinary
strength report arriving before the complete rebel-force report invalidated the
save. The prior malformed-import and repeated-succession fixes remain required.

The bounded correction distinguishes three things:

1. The actual world remains authoritative for physical actions and spending.
2. `knowledge.state` retains complete, dated last-known entities. A rebel's actual
   physical command determines their location; explicit travel/exile and a refuted
   known banner position cannot invent court presence. A Commander appointment
   before army recruitment does not itself establish absence. Locally observed changes
   of identity remove incompatible received commands/offices as a coherent bundle,
   without copying distant replacement commanders or town ownership.
3. Received field updates for an entirely unknown entity remain optional bounded
   `knowledge.fragments`, never incomplete simulation entities. They retain event
   year, dispatch/receipt dates, source and canonical sequence independently of the
   report-retention queue. Materialized facts retain the original receipt metadata.
   A complete causal base allows their later application in original order. Newer
   complete evidence supersedes older fragments; confirmed-deletion stamps prevent
   resurrection, and later partial fields alone cannot establish presence. Receipt
   is announced once, even when the evidence becomes usable later. The received
   view exposes partial facts in **Incomplete accounts**, with unknown details
   explicitly preserved.

An empty visible position is evidence about that coordinate, not global destruction.
Optional bounded `knowledge.absences` records hide the refuted position in the
received view while preserving the complete dated base privately. This keeps
appointment dependencies valid and allows credible delayed scalar movement reports
to relocate the known entity elsewhere. It neither copies a hidden destination nor
blocks reports about a different location. Absence/source/sequence schemas validate
on import, and old saves may omit both new stores. Succession retains these court
records. Report application stages a complete transaction privately, including at
the incomplete-evidence capacity boundary. Import replay uses the same merge path
and still rejects malformed values atomically. Legacy whole-map reports continue
to merge per tile rather than suppressing an entire map for one newer observation.

Portable reviewer reproduction (all reports are generated by ordinary gameplay):

```sh
node --input-type=module <<'JS'
import * as E from './dist/engine.mjs';
import {revoltFixture} from './tests/revolt-fixtures.mjs';
for (const appointed of [false, true]) {
  const s = revoltFixture(appointed);
  E.endYear(s);
  E.migrate(s);
  console.log({appointed, year:s.year, reload:'accepted'});
}
JS
node --test tests/remote-revolt-regression.test.mjs tests/partial-report-regression.test.mjs
```

The new suites cover the exact two portable failures, local/distant identity
conversion, reconciliation/exile, unknown locations, paired hidden destinations,
coordinate-specific absence, old/new full and scalar reports, deletion ordering,
fragment pruning/reload/succession, corrupt metadata and transactional capacity.
The common browser suite adds mobile **End year → reload** for distant revolt and
early partial-force arrival. Exhausted armies in the second declared fixture isolate
courier receipt from later combat; all payloads and courier dates are ordinary engine
output. The earlier import/succession/browser assertions remain enabled.

Integrated local gate before freezing: **326 model checks, zero failures/skips,
six common browser journeys passing**. All thirteen browser suites and syntax
checks run again for the replacement candidate. Exact-head CI and independent
re-review remain mandatory before merge; no human balance/device/generational gate
is claimed complete.

## Court Commander presence correction, 2026-10-29

Independent re-review rejected `410c45a8264369c473aec48238dda12be6f70f5f`:
its unconditional Commander-without-army guard treated an ordinary employment
appointment as departure. Naming Ren heir and assigning Commander at court, before
army recruitment, blocked succession and Return to court; normal ruler death then
ended the dynasty incorrectly. The prior revolt/partial-report corrections passed.

Presence now follows physical assignments, travel and faction evidence, not the
Commander title. An unraised Commander remains at court. A physically located
friendly or rebel command still determines location; explicit away/foreign-court/
exile and death records retain their rules. In the received view only, a hidden
known banner derives an unlocated-person marker from the retained complete record
and its coordinate-specific absence. That transient marker prevents the old
position from being replaced by invented court presence. It is rebuilt solely from
persisted received evidence, does not read distant world truth and is not stored
as a new world/save domain. A physically returned banner takes precedence.

`presence-regression.test.mjs` is a table-driven matrix for a court Commander before
recruitment, a banner at court, a banner away, a rebel banner away, explicit departure,
foreign-court custody/ward absence (the existing `guestOf`/`awayUntil` representation),
exile, death, a returning heir still travelling and an heir physically returned.
Every row checks location/readiness, reload and the actual `resolveDeath` succession
path. Separate cases verify Return to court and the derived projection marker.
No new captivity system, travel calendar, minors or regency rule is introduced.

Two common browser journeys use actual mobile controls: name Ren heir, appoint
Commander without recruiting, check prepared succession, reload and return to court;
then repeat the appointment in a declared lethal-battle fixture and confirm that
the real attack kills Hana and transfers to Ren, including after reload. The earlier
remote revolt, incomplete account, corruption and repeated-succession journeys stay
enabled. Screenshot evidence is uploaded by the existing dynasty CI artifact.

Portable reproduction:

```sh
node --test tests/presence-regression.test.mjs
node --input-type=module <<'JS'
import * as E from './dist/engine.mjs';
const s = E.fresh({fog:false, seed:614923});
E.startKnowledge(s);
E.observe(s, () => E.chooseHeir(s, 'ren'), {remote:false});
E.observe(s, () => E.assignRole(s, 'ren', 'Commander'), {remote:false});
console.log({ready:E.successionReadiness(s).ready}); // true
const loaded = E.migrate(s);
E.resolveDeath(loaded, 'hana', 'battle');
console.log({ruler:loaded.ruler, ended:loaded.campaign.ended}); // ren, false
console.log({returnToCourt:E.assignRole(s, 'ren', 'Child')}); // true
JS
```

The integrated local model gate is **338 checks, zero failures/skips**; all eight
common browser journeys pass. All 62 modules receive syntax checking. Full browser
coverage and CI must certify the replacement head, followed by independent review;
no prior green run certifies this correction and no human gate is closed.

## Shared manual heirloom authority, 2026-10-29

Independent re-review rejected `3d0c857414c406bbf18fec0779435872bd998713` for an
in-scope, pre-existing alternative-menu bypass: ordinary heirloom transfer rejected
a distant recipient, but succession settlement and a peaceful petition transferred
the same physical item and leadership bonus immediately. All prior findings passed.

All three manual heirloom paths now use `familyActionInfo('transferHeirloom', …)`
before spending or changing anything. Settlement and petition retain their additional
context checks, local costs and benefits. No courier, remote transfer or delivery
feature is added. The family tree updates the selected recipient's availability and
visible reason; succession options and claimant responses use the same source guard
and display the reason. UI reads use received knowledge; actual mutations revalidate
real presence and authority, so a stale enabled preview cannot authorize the action.

The equivalent-path audit found and closed remote ceremonial-title and recognition-
demand concessions too. The council requires its named heir and recipient present;
all peaceful concessions require the claimant present. Existing ordinary personal
actions (`honor`, education, role assignment, promises, marriage, recovery, manual
heirloom transfer, memorials and claim reconciliation) continue through `pay` and
`familyActionInfo`. Remote heir nomination remains its explicit exception, while
succession still requires an eligible physically returned adult. Automatic heirloom
inheritance/recovery inside validated succession and death processing remains a
lifecycle effect, not a manual transfer menu, and retains its established behavior.

The new `heirloom-authority-regression.test.mjs` covers all three manual paths with
public-action remote recipients, unavailable recipients/holders, exhausted court
authority, stale previews, exact local costs/bonuses/once-only history and reload.
Rejection compares the complete campaign before/after, including when the optional
settlement domain was omitted. Views remain pure. The distant fixture uses the
reviewer's public actions with no injected resources, ages or positions; peaceful
petition fixtures declare already received schema-valid claims explicitly.

```sh
node --test tests/heirloom-authority-regression.test.mjs
node --input-type=module <<'JS'
import * as E from './dist/engine.mjs';
import {remoteHeirloomFixture} from './tests/heirloom-fixtures.mjs';
const s = remoteHeirloomFixture();
console.log({remote:E.remotePerson(s,'ren')}); // true
console.log(E.familyActionInfo(s,'transferHeirloom','willow-standard','ren').allowed); // false
console.log(E.settlementActionInfo(s,'ren','heirloom','willow-standard').allowed); // false
console.log(E.offerSettlement(s,'ren','heirloom','willow-standard')); // false
JS
```

Two common mobile journeys check all three menus' explanations, unchanged progress
through rejection/reload, and successful local ordinary/settlement/petition handoffs
with exactly one court decision and one leadership/history transfer. The existing
eight common journeys remain enabled. Integrated local gates: **354 model checks,
zero failures/skips; ten common browser journeys passing; all 64 modules receive
syntax checking**. Full configured browser CI and independent exact-head review
remain merge gates. No human/design gate or later role phase is closed by this fix.

## Integration findings closed before final CI

The first full browser pass exposed a real persistence defect: reconciling cards
against a cloned ruler projection updated the browser collection but not the
campaign's unlocked collection. `reconcileReceivedCards` now derives unlocks only
from received evidence, then persists that public collection in the actual save
and projection while retaining hidden counters/loadouts. The additional model
regression covers an unseen remote shrine achievement, receipt, reload and repeated
reconciliation. The original fourteen card-browser assertions remain enabled.
Its declared setup mutations now use a witnessed observation transaction so the
fixture's intended visible setup is represented in the ruler cache.

A valid nonpolitical enemy faction such as `raiders` could also be observed but
then rejected by character-memory validation on reload. Enemy faction names now
accept bounded nonempty strings, matching existing save compatibility; settlement
owners remain strictly validated. A new regression retains both a live sighting
and the memory of a subsequently defeated/removed force across reloads.

The first local capture browser check timed out on a disabled Inspect control;
its focused rerun passed. The full campaign suite is repeated before acceptance.
No timeout or gameplay assertion is weakened. Full remote CI on the final head
and independent review remain the gate; earlier runs do not certify later fixes.

A further corruption probe removed the optional character extension while leaving
modern immutable directions. Reload accepted it with a clock below those stored
payloads, causing delivery to fail. Missing-domain migration now restores the
causal clock from persisted direction metadata (including the ruler cache), without
receiving a pending message or observing the actual world. Existing malformed
clocks still fail validation. Regression coverage includes pending/delivered
orders, repeated reload, paired unseen changes and invalid numeric counters.

Final CI exposed an asynchronous import-test race in the unchanged malformed-card
assertion: it read an empty dialog title before `File.text()` completed. The test
now waits, within its existing operation timeout, for the visible rejection title
before asserting that title and unchanged campaign/profile. Accepted or unfinished
imports still fail; no assertion or timeout is relaxed.


## Successor knowledge acceptance

The earlier candidate's court-only projection was not accepted as a deferral.
The successor now carries existing personal evidence into the court, ordered by
original per-field observation clocks. Tests cover same-year older/newer reports,
field-mixed received facts, independent terrain updates including legacy whole-map
reports, clock restart and malformed stamps, and repeated transfer/reload.
Only coherent known fields update the main projection. Unknown forces and
incomplete people/life-status facts remain dated partial memories visible in
Messages received, with no fabricated actions, troops or death/office changes.
Known living people's safe name/age/injury/stress fields retain their source order.

The new browser journey places an adult heir at a distant observation, returns
them physically, then uses the actual succession control. A witnessed town owner
beats the former ruler's stale account even when the actual town has changed
again without receipt. An unknown patrol's remembered location/strength appears
in the memory surface, with composition/actions explicitly unknown. Reload retains
these facts. This is controlled setup for the knowledge rule, not earned-resource
travel or human generational acceptance. A mobile screenshot checks the new surface.

The scalar terrain merge also exposed a malformed pending-report case: a legacy
whole-map payload `[null]` passed structural validation, then failed at delivery.
Map report validation now requires the existing coordinate set, valid terrain and
optional boolean roads, or valid nondeleting per-tile terrain/road patches. A new
import regression rejects malformed maps/scalars without input mutation and keeps
valid report delivery/reload passing. This is checked before any pending report runs.

The parent-requested cancellation audit now distinguishes receipt from settlement.
When a recipient inherits, or a courier reaches a dead/ended command, the order is
cancelled with its own year/reason and no received year. Original dispatch and
estimated arrival remain unchanged. Central reserves refund once; field-fund loss
and courier fees retain their original rules. Issuer death does not cancel or
forward a living recipient's direction. The original real-succession budget test
retains its exact conservation/no-repeat assertions and now checks truthful
cancellation metadata. A separate returning-heir test confirms their present local
position immediately, rather than waiting for an older travel report to arrive.
