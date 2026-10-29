# Governor checkpoint verification

Baseline: merged main `c5d36a37129101d4a351cf508353125170865410`, independently
accepted common infrastructure and successful post-merge CI `40908226366`.
Branch: `codex/dynasty-governor`. This checkpoint remains subject to independent
review and does not authorize merge or deployment by itself.

## Playable contract and provisional balance

A governor is a civilian actor attached to the existing appointment, not a new
army. The named town is the objective. Priorities are strengthening the town or
protecting people; risk is cautious/balanced/bold. The shared lifetime budget,
immutable directions, cancellation, extra central reserves, annual schedule,
accounts, removal and dispatch-point recall remain the same lifecycle as defence.

These bounded numbers are implementation assumptions for later human review:

| Action | Cost / limit |
| --- | --- |
| Appointment / revision / removal / recall | 1 court decision; urgent messenger 10 gold; additional lifetime authority escrowed immediately |
| Personal actions | Same configured yearly allowance as an army (4–12); reset only at a calendar boundary; no refill from menus, orders, removal/reappointment or same-year recruitment after return |
| Travel / installation | Plain or road 1 AP, forest without road 2 AP; installation at the exact town tile takes 1 AP; no mountain/water/hostile-town crossing or free army |
| Project | 2 personal AP plus existing cost: granary 20, watchpost 25, market/infirmary 30 reserved gold; existing two project slots and two annual transitions |
| Fortify | 2 AP + 10 reserved gold; add 8 + floor(stewardship / 2) actual garrison, capped at 40 (60 fortress); no replacement field troops |
| Administer | 2 AP, at most once per calendar year; actual treasury +1 + floor(stewardship / 3); new autonomous governors receive no additional legacy passive governor bonus |
| Personal rest | 2 AP once/year, near a known friendly town: injury −1, stress −15; no strength/army created |
| Garrison response | 2 AP; use the existing combat calculation with actual town guard and governor skills, actual enemy strength and casualties; legal peace prevents a stale attack |
| Capture / defeat | A physically present governor dies on lethal garrison defeat/capture under ruthless rules; legacy mode retains an injured survivor at the actual town, never teleports them home |
| Account | Ordinary 5 gold, urgent 10; dispatched at the next shared step, using sender-observed facts, original event/dispatch/arrival dates |

Traits, skills, priorities and acceptable risk shape project selection and threat
judgement. Resentment and a poor ruler bond can cause explicit refusal of a
dangerous bold order. Wounded, outmatched or travelling governors seek known safe
refuge. Delivered removal/recall releases town authority immediately, allowing direct town
management or a replacement governor once that release is known to the ruler. The
former governor remains physically absent until return. A removed governor can
flee personal danger but cannot administer, build,
fortify or direct a garrison. Town loss, blockade, an occupied office and unknown
routes produce recorded inability/adaptation. Direction delivery cannot steal an
office that changed hands in transit. Past static civil offices in old saves retain
their legacy behavior until adopted as a persistent responsibility.

## Reproducible checks

```sh
npm ci --ignore-scripts
npm test
git ls-files -z '*.mjs' | xargs -0 -n 1 node --check
git diff --check origin/main HEAD
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
# In a second shell, with a compatible installed Chromium:
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser:governor
```

CI uses the locked Node/Playwright versions and installs Playwright Chromium with
system dependencies. The read-only Verify workflow runs all model checks, module
syntax/whitespace and all 14 browser suites, including governance. No build,
linter or type checker is configured for this static ES-module repository.

The governor model suite exercises local choices, resources, terrain, blockade,
refusal, wounds, delivered revisions, conflicts, removal/recall, death/inheritance,
annual AP, guest suspension and strict actor validation. Engine integration adds
paired hidden worlds, actual siege/garrison combat, treaty legality, pending-report
reload, actor corruption, stale positions, alternate action guards and same-year
recruitment conservation. All pre-existing corruption, partial report,
cross-generation knowledge, physical presence and alternative-menu regressions
remain in `npm test`.

The six new browser journeys use visible controls for appointing, waiting,
revision, requests, removal, recall, ruler movement and year transitions. Declared
fixtures provide a quiet plain road map, 200 gold and 12 yearly AP; they establish
an adult Aki for the replacement-governor case, and an unseen raider force whose normal NPC siege runs before the response. They do
not claim an organically earned campaign. The owner-visible journey verifies
that the ruler actually departs, the siege removes real garrison, the governor
responds while the ruler's view stays stale, pending reports survive mobile reload,
and the dated account arrives later. Paired worlds render the same household and
realm accounts before receipt. Malformed imports leave current progress intact.

Desktop and 390×844 emulated mobile screenshots are retained by the browser
suite and CI artifacts. Physical-device, human balance/enjoyment and long-term
family playtests are not established by these checks.

## Local evidence

The final local result and exact frozen PR head are recorded in the handoff and
remote CI links. The full browser run initially exposed three obsolete instant-
governor journeys in core/rollout/milestones. Those now require dispatch, physical arrival
and the same one-time personal-goal reward; they do not bypass the new lifecycle.
Independent review is a separate gate, not an implementation-session assertion.
