# Independent review corrections

The parent-managed independent review of `37437bd` reproduced four interaction
defects despite passing the then-existing model/browser suite. This follow-up
changes runtime code in appointments, knowledge, campaign objectives and annual
enemy observation. It therefore requires independent re-review of the new exact
head; the earlier review is not an approval.

| Finding | Correction | Regression evidence |
| --- | --- | --- |
| P1: in-flight budget reduction can refund spent money and invalidate saves | Retain old authority until delivery. The delivered lifetime ceiling is at least already consumed spending; return only cash still held. Persist dispatch authority for reservation validation and prevent late orders reviving ended commands. | 30 `appointment-budget-regression.test.mjs` cases: reduction/spend combinations, conservation, repeated delivery, increases, removal, death, inheritance, old pending saves and real engine reloads. Browser uses visible reduction, Wait and reload before/after delivery. |
| P1: paid account leaks unseen target ownership/history | Store dated observations within the sender's two-tile radius. Paid town facts come from that memory; no distant live town/history copy. Older observations retain causal sequence/year and cannot overwrite newer eyewitness facts. | Seven `sender-knowledge-regression.test.mjs` cases include urgent/ordinary travel, stale memory, history exclusion, reload, malformed records and sent-direction reconciliation. Browser checks Realm and an actual downloaded chronicle. |
| P1: unreceived remote income opens victory | Keep an earned achievement private while its supporting reports are pending. Play remains available. Confirm once received evidence supports it, retaining the event year even after later spending; only then announce victory and award campaign completion. | Six objective cases in `annual-knowledge-regression.test.mjs`: 226→250 actual versus 234 reported, pending reload, delivery, idempotence, later spending, immediate local completion, stale known riches, death and corruption. Browser verifies 384/400 with no victory, reload, then dated confirmation and 400/400. |
| P2: annual rival refresh generates omniscient intelligence | Use the same real friendly-observer gate for annual recovery/AP refresh and ordinary rival actions. Unobserved changes produce no report; remote witnesses still send delayed reports. | Two annual enemy cases test eight-tile absence, repeated years/reload and a real nearby town witness. Browser confirms actual recovery remains absent from received state/reports after reload. |

The additional sent-direction fix prevents a stale cached initial order and a
newly sent revision from making the ruler's cached save invalid. It infers only
receipt of previously sent facts from the existing successful-send precondition;
it does not copy the remote commander's actions or spending from world truth.

Targeted checks passed locally: 249 model checks (204 existing plus 45 new) and
all four new browser journeys, with no browser page/console errors. Fixtures
explicitly control geography, budgets and later circumstances; they are not a
human pacing or earned-resource playtest. Mobile screenshots were captured for
budget revision and confirmed victory. The full browser/CI rerun is a separate
gate and must be tied to the final pushed head.

```sh
npm test
npm run test:defence
npm run dev
# Another terminal; optionally set CHROMIUM_PATH to an installed Chromium:
npm run test:browser:review
```

All existing browser assertions remain intact. CI also runs this new suite. The
software-WebGL preview's outer process limit is ten minutes after a measured
five-minute termination on GitHub; other suites retain five minutes and every
browser job retains its 25-minute overall limit. There is no retry-to-pass logic.

F0 human balance/regency decisions and the remaining F1–F6 delivery boundaries
are unchanged. No merge, deployment or formal PR approval is part of this fix.
