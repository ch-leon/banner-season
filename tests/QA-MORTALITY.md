# Ruthless mortality foundation verification

29 October 2026. Local source branch `codex/ruthless-dynasty-foundation`.

## Results

- Baseline before changes: all 145 existing model checks passed.
- `npm test`: 162 model checks passed, including 17 mortality checks.
- `npm run test:browser:mortality`: seven browser journeys passed with no page errors.
- `npm run test:browser:rollout`: 12 existing mechanics/UI checks passed with no unexpected browser errors or remote runtime assets.
- `CHROMIUM_PATH=/usr/bin/chromium npm run test:browser:milestones`: six existing presentation groups passed, including actual birth, succession, construction, ambition and revolt outcomes plus all five normal-motion animation lifecycles.
- Syntax checks for changed runtime modules and `git diff --check` passed.

The runtime uses the existing local static server on port 4173, system Chromium,
and the environment's existing Playwright installation. No new runtime dependency
or externally loaded game asset was added.

## What was exercised

Model coverage includes actual fatal combat initiated by the player and enemy,
critical wound survival and death branches, immediate adult inheritance, lack of
an automatic fallback heir, unavailable/minor/dead/rebellious/exiled heirs, adult
extended-household eligibility, former-ruler exclusion, fatal wound timing and
active rest, dead commanders and governors, deep-expedition death and lost loot,
death during the remaining enemy turns, permanent loss after a previous victory,
read-only forecasts, deterministic reload, legacy saves and malformed imports.

Browser journeys use visible controls to start a new campaign, name a successor,
attack, rest, inspect a deceased ruler through the family tree, appoint an extended
household successor, inspect expedition risk and reload the campaign. Fatal battles
run through the actual attack confirmation flow; the tests do not inject resolved
deaths. The map's keyboard tile selection is used so rendered unit meshes do not
intercept the test's tile click. The new journeys use the 2D fallback and disable
optional presentations; existing rollout and milestone suites exercise the 3D
campaign and event scenes separately.

Near-fatal army strength, enemy placement, injury, later-generation character age,
and expedition depth are declared test fixtures. These checks demonstrate rule and
UI correctness, not that ordinary play naturally reaches each situation. Existing
earned-resource campaign journeys still pass in the full model suite.

One existing teaching-bonus comparison now explicitly uses legacy mortality:
it deliberately starts both compared rulers with four injury years and needs to
isolate teaching effects from fatality rolls. The rest of that suite continues to
use fresh campaigns. Existing rollout browser mechanics now explicitly suppress
optional scenes so their idle waits do not wait forever for a player to dismiss a
milestone; the separate milestone suite verifies those presentations.

## Screens reviewed

At 390 × 844: the map displays the absent-successor and serious-wound warning;
the character dialog displays the wound percentage and scrolls internally. Both
have bounded document dimensions. Screenshots were reviewed locally at
`/tmp/banner-mortality-map-mobile.png` and
`/tmp/banner-mortality-person-mobile.png`. The new browser journeys also run at
1440 × 900. This is emulated viewport evidence, not physical-device testing.

## Limits and follow-up

Death probabilities are provisional: 100% on army defeat, 45% on a damaging
exchange leaving 1–25 strength, injury × 10% (capped at 45%) for serious wounds at
year transition, and 25% conditional mortality when a deep-ruin trap strikes.
Damage forecasts describe the selected exchange; subsequent rival attacks can
add danger, which the UI explicitly notes.

Healthy peaceful characters do not receive arbitrary early-death rolls. Illness,
political murder, regencies, delayed messages, autonomous appointments and the
three origins are future tasks in `DYNASTY_ROADMAP.md`. An heir currently must be
an available adult; F2 must explicitly revisit absent-heir accession rather than
assuming communication or travel is instant. There is no new Chill mode.

Automated coverage does not establish fun, overall early-death frequency or
whether players feel adequately informed. Human playtests should compare careful
and reckless decisions before tuning these probabilities. No live Site was
published as part of this branch.
