# Generations gameplay rollout

Implement the six agreed prototype phases: map legibility, linked yearly notices, succession settlements, escalating claimants, personal goals, and an optional stewardship objective spanning succession. Preserve existing11/17 campaigns, cards, touch navigation, saves and old objectives. No art redesign or balance overhaul. Root integrates, commits, synchronizes GitHub and publishes existing private Site.

## Ownership
- map_legibility: dist/scene-3d.mjs, dist/map-view.mjs only; new overlay styles may be embedded in module, avoid other CSS ownership.
- succession_politics: dist/family.mjs, new dist/succession.mjs if helpful, tests/succession.test.mjs. Own both negotiation and claimant escalation. Coordinate engine initialization/export hooks with realm_objective.
- personal_ambitions: new dist/personal-goals.mjs, tests/personal-goals.test.mjs only. Coordinate engine/campaign hooks with realm_objective and UI with gameplay_interface.
- realm_objective: dist/engine.mjs, dist/campaign.mjs, tests/stewardship.test.mjs. Also central initialization/migration/year hooks requested by other model owners and root notices. Never edit family or personal modules.
- gameplay_interface: dist/app.mjs, dist/index.html, dist/game-shell.css, dist/game-shell.mjs, dist/campaign-view.mjs as needed. Own all new feature controls and dialogs; communicate API contracts directly to model owners. Root owns notices data module and sends API.
- rollout_qa: tests/rollout-browser.mjs, tests/QA-ROLLOUT.md and independent cross-feature tests as needed; coordinate any old-test updates. No production edits without root coordination.
- root: dist/notices.mjs, docs/package/test entry point, review and release.

## Shared rules
Send named APIs and expected state shapes immediately, before implementation. Gameplay mutations return success/false, shared guards expose cost/reason, rejected actions leave state/resources unchanged. Read/render APIs must not award rewards or consume RNG. All rewards idempotent across reload, render and repeated calls. Optional new fields migrate old saves safely and reject malformed imported data. All new UI must be reachable and useful, not hidden engines. Keep one modal open, restore focus, preserve busy locks and bounded mobile viewport.

Succession must remain optional; ordinary passing of the banner still works. Claimants retain warning time and existing reconcile/grant/exile actions, with meaningful demand/supporter progression. Personal goals should be small, clear, character-specific and reward once. Stewardship is a NEW opt-in objective, not a replacement or timed delay for existing conquest; target developed towns held across an actual succession and subsequent annual review. Map labels/borders/alerts must respect fog and not interfere with touch/picking. Borders should clearly represent settlement influence rather than claiming an unimplemented territory mechanic.

Root notices API (new dist/notices.mjs): ensureNotices(s,{validate=false}={}); recordNotices(s,beforeState) after a resolved action/year; noticesView(s) returns stable records; markNoticeRead(s,id). State s.notices is a bounded list of records with id/year/kind/title/detail/priority/target/read. target={type:'person'|'city'|'panel',id:string}. Engine owner initializes/migrates and snapshots at start of endYear then records after all outcomes. UI owner records after mutation/NPC results using existing before.state and renders linked notices in year report, Journal and compact map alerts. Duplicate events across nested hooks are deduplicated. A linked notice marks read then opens related detail; map alert can focus its visible town/army. No notice may reveal an unknown enemy location.

## Verification
All current100 simulation checks, new rule tests, independent browser flows through six new phases, 390x844/desktop bounds, touch and old-save regression. Test negotiated succession and claimant demand/rebellion/reconciliation; personal goal reward once; stewardship across real transition/lost-town reset; notices deep-links and persistence; label visibility/zoom/fog. Clearly disclose browser fixtures. No unsupported claims about fun or hardware phone performance. Root reviews screenshots before publication.
