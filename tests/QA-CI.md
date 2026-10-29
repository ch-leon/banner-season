# Continuous verification and integration

The `Verify` GitHub Actions workflow runs on pull requests (including drafts,
stacked branches and base-branch/metadata edits) and pushes to `main`. Retargeting
a PR therefore starts a fresh run against its new merge result. There are no
deployment events or steps.
The token has only `contents: read`, checkout credentials are not persisted, and
no repository secrets are required. All actions are pinned to verified commit
SHAs. CI uses Ubuntu 24.04, Node 24.19.0, locked Playwright 1.64.1 / pngjs 7.0.0,
and Playwright's matching Chromium with its documented Linux system dependencies.

The `Model and syntax` job runs every `.mjs` syntax check, changed-line whitespace,
and `npm test`, including appointments, defence integration, knowledge and mortality.
Three browser jobs cover every existing suite exactly once without filtering:

| Job | Commands |
| --- | --- |
| core | `npm run test:browser`; `npm run test:browser:cards`; `npm run test:browser:realm` |
| world | `npm run test:browser:3d`; `npm run test:browser:campaign`; `npm run test:browser:touch`; `npm run test:browser:movement` |
| dynasty | `npm run test:browser:rollout`; `npm run test:browser:milestones`; `npm run test:browser:mortality`; `npm run test:browser:defence`; `npm run test:browser:review` |

Browser jobs serve `dist/` locally at port 4173, check server readiness, run each
suite with a five-minute bound (ten minutes for the software-rendered 3D preview)
and fail the job if any suite fails or times out.
They continue the remaining suites to preserve diagnostics, without retries or
ignored failures. The jobs have an overall 25-minute timeout. Logs, result JSON
and screenshots are uploaded on success or failure and retained for 14 days.
No artifact is a deployed game or a human playtest result.

## Reproduction

Use the Node version from `.node-version`:

```sh
npm ci --ignore-scripts
npx --no-install playwright install --with-deps chromium
git ls-files -z '*.mjs' | xargs -0 -n 1 node --check
git diff --check
npm test
npm run dev
# In another terminal, run each browser command from the table above.
```

CI additionally checks the entire proposed diff with
`git diff --check "$BASE_SHA" HEAD`, using the PR base SHA or the preceding main
commit. Linux Chromium dependencies are installed following the
[Playwright CI instructions](https://playwright.dev/docs/ci).

The portability commits `523048e` and `0053b33` only replace absolute test-library imports and browser
path defaults, adds the locked development dependencies and CI configuration, and
update reproduction documentation. At those commits all browser assertions,
fixtures and game files under `dist/` remain unchanged from `37437bd`. Subsequent
runtime corrections and added regressions are recorded in `QA-REVIEW-FIXES.md`.

Local pre-publication checks use Node 24.19.0, the locked packages and installed
Chromium 154 via `CHROMIUM_PATH=/usr/bin/chromium`. GitHub CI uses the packaged
Chromium 156; its result must be checked independently. All 204 model checks,
10 defence browser checks and 14 3D browser checks pass locally. Module syntax,
diff whitespace, YAML parsing, all six workflow shell-step syntax checks and
exact coverage of all 11 browser suites pass. A comparison confirms that test
assertions/fixtures and runtime files were not changed. The initial local browser
attempt failed before assertions because an old preview server returned empty
responses; restarting that server was an environment repair, not a test change.
Run `40853908088` passed model/core/dynasty jobs, but its five-minute suite limit
terminated the still-progressing software-rendered 3D preview. The world job then
ran and passed campaign, touch and movement; the aggregate job correctly failed.
Only the outer 3D process allowance was raised to ten minutes. Assertions and
Playwright's per-operation timeouts remain unchanged. The new review regression
suite brings current browser coverage to 12 suites. Exact final publication/run
results are recorded separately after execution.

The first runtime-fix run at `a190f52` exposed an import-test synchronization race:
the realm test read an empty dialog title before `await file.text()` finished.
The test now waits for the visible rejection dialog before checking the original
error text and unchanged campaign assertions. It does not retry or accept a
different outcome; an accepted/unfinished import still fails the bounded wait.

## Current integration status — 29 October 2026

PR #2 passed independent review and fresh main-base CI, then merged at `c13a096`.
Post-merge run `40864626322` passed all four jobs. GitHub automatically marked
PR #1 merged. Checkpoint 1 now targets main on a new branch and includes the
thirteenth browser suite, common infrastructure. Every new head requires fresh
CI and separate independent verification before merge.

## Historical proposed integration boundary

PR #1 remains open from `codex/ruthless-dynasty-foundation` into `main`.
PR #2 currently targets that foundation and contains both malformed-import fixes.
The safe proposed integration is to retarget the completed, independently verified
PR #2 to `main`, preserving its foundation ancestor and fixes in one combined PR.
This avoids placing the known malformed-import defects on main by merging #1
alone. Do not merge PR #2 into its foundation branch as an intermediate shortcut.

Before retargeting, refresh both branches and verify that main's changes are
preserved. Recheck the expanded diff and run CI against the new main merge result;
review must explicitly cover the combined mortality foundation and defence work.
The parent coordinates retargeting and PR #1's disposition. Neither PR is merged,
closed, formally approved or deployed by adding this workflow. A successful CI
run supplements the separate independent review; both remain merge conditions.
