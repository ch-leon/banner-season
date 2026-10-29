# Autonomous defence checkpoint verification

29 October 2026. This is implementation-session evidence, not the independent
parent-managed acceptance review. No remote CI or publication was performed.

## Exact revisions and results

Foundation: `2c29f4185477711723c52e484dd627960c0db457`.
First integrated checkpoint: `07612a62f262f5ddc153e90c7152b08f6a9c9f46`.
Current runtime checkpoint: `9f1a0719bb2cc01cd93bd74547a38b2c13f87b81`.
Any following documentation-only commit has the same runtime/test code.

| Check | Result | Revision |
| --- | --- | --- |
| Baseline `npm test` | 162 pass | Foundation |
| Current `npm test` | 204 pass, zero failures | `9f1a071` |
| `npm run test:browser` | 17 pass | `d3eb709f8ec56a65a1ed91749750226b17ba5fc0` |
| `npm run test:browser:cards` | 14 pass | `07612a6` |
| `npm run test:browser:realm` | 13 pass | `07612a6` |
| `npm run test:browser:3d` | 14 pass | `07612a6` |
| `npm run test:browser:campaign` | 17 pass | `07612a6` |
| `npm run test:browser:touch` | 11 pass | `07612a6` |
| `npm run test:browser:rollout` | 12 pass | `07612a6` |
| `npm run test:browser:movement` | 5 pass | `07612a6` |
| `npm run test:browser:milestones` | 6 groups pass | `07612a6` |
| `npm run test:browser:mortality` | 7 pass | `07612a6` |
| `npm run test:browser:defence` | 10 pass, no page/console errors | `9f1a071` |
| JavaScript syntax | All 49 `.mjs` modules checked | Current runtime |
| Whitespace | `git diff --check` passes | Current runtime |
| Lint/typecheck/build | Not configured / not applicable | Plain static ES modules served directly from `dist/` |
| Independent checkpoint review | Pending parent-managed session | Exact portable checkpoint provided |
| Human playtest and physical mobile device | Not run | F0.8/F4.7/F6.5 remain pending |

The first broad browser run at `07612a6` had one failure: the old setup assertion
omitted the foundation's `mortality: 'ruthless'` setting. No production setting was
removed to satisfy it. The assertion was corrected and all 17 general browser
checks passed at `d3eb709`. The other broad suites passed on that first run.
Later commits close appointment-only action/court bypasses and a projected-notice
save bug; the full model suite and focused defence/browser journey were rerun.
The unchanged broad browser suites were not all rerun after those narrow fixes.

## Exercised behaviour

- Actual recruitment and appointment through visible UI; escrow/court costs;
  repeated menus and directions never grant AP or reroll outcomes.
- Shared scheduled travel, care, reinforcement, local interception, retreat and
  fatal enemy combat. Appointed commanders cannot receive manual map, army,
  landmark or expedition orders. Neutral towns are not captured by travel.
- Traits/skills/bonds/resentment produce concrete deterministic decisions.
  Unseen distant town captures and friendly blockers do not alter route choice.
- Pending direction, partial travel, unreceived combat, ordinary/urgent accounts,
  received reports, recall and succession survive migration/reload.
- Two-year disruption, immutable dispatch payloads, additive financial accounts,
  older reports losing to newer eyewitness information and source/date display.
- Real-budget enforcement; no negative escrow or cap reset through revisions;
  removal refunds actual authority before its account arrives; death can lose
  carried funds; a present appointed heir releases authority on succession.
- Absent heirs cannot inherit. Recall follows dispatched coordinates and requires
  renewed direction after the ruler moves. Mortality/succession stops the remaining
  shared schedule and annual refresh. Minor/regency rules remain unchanged.
- Remote death and town capture remain absent from 2D/3D markers, strength,
  ownership models, family/person/army/town views, chronicle, summary, notices,
  counts and received-only report lists until delivery. 3D frames show no remote
  movement or death scene; links inspect the reported commander.
- Notice acknowledgment changes the actual notice record without writing the
  ruler projection as the save. Reload preserves both world truth and knowledge.
- Malformed caches, dates, report paths, appointments, dead active commanders,
  governors and expedition members are rejected without mutating the input.
  Real browser file-input tests preserve the current save after rejection.

## Reproduction

Run from the repository root:

```sh
npm ci --ignore-scripts
npx --no-install playwright install --with-deps chromium
npm test
npm run dev
# In another terminal, against http://127.0.0.1:4173:
npm run test:browser:defence
npm run test:browser
```

All other browser scripts are listed in `package.json`. The original checkpoint
used environment-provided Playwright and system Chromium. The subsequent CI-only
portability change uses locked development dependencies and the matching Playwright
browser; `CHROMIUM_PATH` can select an installed Chromium. Test assertions are
unchanged. The 3D tests use software WebGL. Runtime has no new dependency, remote
asset, API key or paid service. See `tests/QA-CI.md` for CI evidence.

## Evidence and limits

The review package contains the exact Git bundle, commit manifest and local test
logs. Browser results are also at `/tmp/banner-defence-browser-results.json` in
this environment. Screens reviewed here include mobile appointment/map/reports,
3D hidden-outcome presentation and import rejection, all under
`/tmp/banner-defence-*.png`. They are internal QA evidence, not a published Site.

Browser fixtures explicitly control geography, ownership, later circumstances,
army health and enemy placement to isolate the rules. They exercise real engine
combat and visible controls; they do not establish organic pacing, enjoyment or
balance. Mobile evidence is viewport/touch emulation, not hardware testing.

`DYNASTY_ACCEPTANCE.md` tracks the complete roadmap and remaining scope. The first
slice covers a military town defender. It does not deliver every F1 responsibility,
a complete per-character social knowledge model, human mortality balance, illness,
regency, landless origins, autonomous childhood, or later-generation consequences.
