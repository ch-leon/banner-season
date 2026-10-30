# Banner Season: people, power and survival

Agreed direction, 29 October 2026. This supersedes the old build contract's
guaranteed combat survival for **new campaigns**. Earlier contracts describe
previous releases, not requirements to retain immortality or to publish changes.

The player directs their own character and gives other people responsibilities.
Relatives are independent characters, never extra player-controlled armies in the
planned autonomy system. They interpret instructions, respond to events and build
their own histories. Death is permanent; an unprepared dynasty can end early.
Chill mode is a later option, not the default design target.

## Delivery order and tasks

Each phase requires playable UI, honest costs/risks, save compatibility and
simulation plus browser evidence. Task IDs are stable planning references.

### F0 — Mortality and succession foundation (implemented in this branch)

- [x] F0.1 Default new campaigns to ruthless mortality, independently of enemy difficulty.
- [x] F0.2 Make army defeat fatal to its commander; critical battle wounds can kill immediately.
- [x] F0.3 Add fatal serious wounds at year transition and fatal deep-ruin traps, with visible forecasts and opportunities to rest or return.
- [x] F0.4 Resolve ruler death immediately through a designated, eligible adult successor; otherwise end the campaign permanently. Do not silently choose someone else.
- [x] F0.5 Allow eligible adult household members outside the direct line to inherit. Direct children can be named at 16 and inherit at 18. Former rulers cannot cycle back into power.
- [x] F0.6 Keep heirlooms, card transitions, settlements, surviving commands, notices and death history coherent through succession and reload.
- [x] F0.7 Preserve old saves' survival rules, reject malformed mortality records, and prevent a previous victory from reviving a defeated dynasty.
- [ ] F0.8 Human playtest early deaths, preparedness and recovery; tune the provisional rates against careful and reckless decisions. Passing automated tests does not establish enjoyable balance.
- [x] F0.9 Add illness and political violence as separate, signalled dangers with decisions and counterplay. Accepted through PRs #7 and #8; human balance remains F0.8.
- [ ] F0.10 Decide future minor-heir/regency rules. For now, a minor cannot rescue the campaign.

Playable acceptance: suffer a real fatal attack; with an eligible named adult the
banner passes immediately, and without one the campaign ends and remains ended
after reload. Neither reading a forecast nor reloading rerolls an outcome.

Current provisional rules: an exchange reducing army strength to zero kills its
commander; a damaging exchange leaving 1–25 strength has a 45% immediate death
chance. Serious wounds (injury >= 2) have min(45, injury × 10)% fatal risk at the
next transition, assessed before passive healing. Active care before transition
reduces that risk. From ruin chamber three, a trap has a 25% conditional chance
to kill one party member; the UI shows the total probability including trap risk.
A fatal expedition loses its unbanked loot and returns its survivors. Healthy
peaceful characters do not receive arbitrary annual early-death rolls.

### F1 — Appointments and independent judgement (bounded roles merged)

- [ ] F1.1 Add persistent responsibilities: govern a town, defend an area, explore, and campaign toward a settlement.
- [ ] F1.2 Express direction as an objective, priorities, spending authority and acceptable risk. No manual tile-by-tile steering of appointed characters.
- [ ] F1.3 Let appointees choose routes, spending and immediate actions from locally known information, existing AP and real resources.
- [ ] F1.4 Reevaluate when attacked, blocked, wounded, short of money, or affected by a treaty. Distinguish sensible adaptation, inability and deliberate refusal.
- [ ] F1.5 Use the existing traits, skills, bonds and resentment to influence choices. Record a concrete reason and outcome, not a generic obedience roll.
- [ ] F1.6 Let the ruler revise direction, request an account, remove an appointment or recall someone; delivery timing belongs to F2.
- [ ] F1.7 Add a bounded shared action schedule. Opening menus or issuing repeated directions must not grant extra friendly or enemy actions. Pause a journey on ruler death or succession.

First vertical slice: appoint one relative to defend one town. They travel,
respond to an attack using local judgement, and can survive, retreat or die.
The player chooses their responsibility and authority, not their individual steps.

### F2 — Messages and the ruler's knowledge (deliver with F1's first slice)

- [ ] F2.1 Separate world truth from what each character and the ruler know.
- [ ] F2.2 Store event year, dispatch year, arrival year and source for reports and directions.
- [ ] F2.3 Start with annual routine reporting; test one-year remote delays and exceptional two-year disruption. Locally witnessed events remain immediate.
- [ ] F2.4 Display last-reported remote locations, strength and ownership with dated confidence, rather than live friendly telemetry.
- [ ] F2.5 Support urgent messengers and requests for updates with explicit cost and delivery estimates.
- [ ] F2.6 Audit map labels, route previews, treasury displays, notices, objectives, chronicles and event scenes for leaks of unreceived information. Real spending still obeys the actual budget.
- [ ] F2.7 Define how an absent successor takes over on ruler death. Revisit F0's current unavailability rule explicitly rather than implicitly teleporting them into office.

Acceptance: a governor responds to an attack before the ruler knows it happened.
A dated report later explains the response. Saving and reloading preserves both
the actual outcome and the ruler's earlier information. Start with truthful delayed
reports; rumours and deliberate lies are later work.

### F3 — Household lives and initiative

- [x] F3.1 Let unassigned adults pursue personal goals, training, visits and relationships with bounded resources.
- [ ] F3.2 Give governors, diplomats and mentors meaningful independent activities within their appointments.
- [ ] F3.3 Give children age-appropriate learning, local visits and relationships.
- [ ] F3.4 Turn experiences into skills, bonds, deeds, grievances and reputations that matter in later decisions.
- [ ] F3.5 Let people propose plans and request responsibilities. Report significant developments without requiring approval of every activity.

Acceptance: a relative left without detailed instructions develops an understandable
history over several years. Movement represents actual activity, never cosmetic
wandering. Autonomous decisions respect the same mortality and resource rules.

### F4 — A playable rise from nobody

- [ ] F4.1 Support landless survival, a small company and an eligible chosen successor before owning a town.
- [ ] F4.2 Add recruitment, wages, supplies and recovery at accessible settlements; remove owned-town assumptions from those routes.
- [ ] F4.3 Provide small repeatable opportunities: escort, delivery, bandit contracts, training and simple trade.
- [ ] F4.4 Earn reputation, relationships, companions and military capability through actual activity.
- [ ] F4.5 Obtain a first holding through service, negotiation or conquest; ownership, recognition and kingship are different milestones.
- [ ] F4.6 Distinguish losing a company or land from losing the player character and from ending a dynasty. Recoverable defeat must still have costs.
- [ ] F4.7 Playtest whether annual advancement makes the early rise consume too much of a life. Keep tactical action steps within years initially; reconsider calendar granularity only with evidence.

Acceptance: sustain a company and acquire a first holding using earned resources.
The first leader may die along the way; a prepared successor continues with what
survived. No mandatory quest chain or full crafting economy is required initially.

### F5 — Three origins in a shared world

- [ ] F5.1 The Unknown: little money, no land, build a following and a livelihood.
- [ ] F5.2 The Dispossessed Heir: a claim, loyal supporters and ancestral lands controlled by others; regain support and decide how to reclaim power.
- [ ] F5.3 The New Sovereign: an inherited realm, existing officials, obligations and rival claims; establish authority over people you did not appoint.
- [ ] F5.4 Give each origin concrete relationships, resources, eligibility for succession and early events, rather than introductory text alone.
- [ ] F5.5 Keep origin separate from difficulty, geography and long-term ambition. All three origins are selectable without unlock requirements.

Acceptance: each opening can survive, fail and enter the common dynasty loop.
The dispossessed claim does not automatically confer money, armies or legitimacy.

### F6 — Consequences across generations

- [ ] F6.1 Carry appointments, promises, relationships, reputations and unfinished goals across succession.
- [ ] F6.2 Make taking territory different from retaining it and establishing durable authority.
- [ ] F6.3 Test military, commercial and diplomatic routes to lasting power.
- [ ] F6.4 Extend stewardship and dynasty ambitions without forcing artificial waiting periods or removing conquest victory.
- [ ] F6.5 Play an earned-resource founder-to-successor journey; record death rates, heir readiness, recovery, conquest timing and reasons to keep playing.
- [ ] F6.6 Add a separate Chill mode after the ruthless loop has been evaluated.

## Research informing the plan

- [Warband's official description](https://store.steampowered.com/app/48700/Mount__Blade_Warband/): become a ruler, recruit vassals, and grant land to companions.
- [Bannerlord's official description](https://store.steampowered.com/app/261550/Mount__Blade_II_Bannerlord/): a character-led sandbox of recruitment, trade, politics, conquest and settlement management.
- [PC Gamer's October 2022 review](https://www.pcgamer.com/mount-and-blade-2-bannerlord-review/): the rise from mercenary to king, independent companion parties and caravans, and the limits of opaque management systems. This is historical release evidence, not current patch documentation.
- [TaleWorlds' August 2026 v1.5.0 beta notes](https://store.steampowered.com/news/app/261550/view/1841579228662390): role-based starts, world scenarios, trait/relationship influences and explicit clan-party permissions. These are documented beta features, not a claim about every released platform version.

Banner Season's proposed delayed reporting and character judgement are its own
design choices. The research does not establish that Mount & Blade implements
the same information delays or personality system.


Execution status (30 October 2026): common F1/F2 infrastructure merged through
PR #3 at `c5d36a3`; governor checkpoint 2 merged through PR #4 at `db4f12bd`,
both after independent verification and CI. Exploration checkpoint 3a merged
through PR #5 at `6c75ec1` after independent acceptance and post-merge CI.
Military campaigning checkpoint 3b merged through PR #6 at `b522e6f` after
independent acceptance, fresh CI and successful post-merge CI. All four bounded
roles and their shared infrastructure are accepted and merged. Checkpoint 4 illness
merged through PR #7 at `6bc4c80` after independent acceptance and successful
post-merge CI. Checkpoint 5 political threats merged through PR #8 at `4ff2c857`
after independent acceptance and successful post-merge CI, completing technical
F0.9. Checkpoint 6a unassigned adult initiative merged through PR #9 at
`5f723db` after independent acceptance and green post-merge CI. Checkpoint 6b.1
adds the mentor/child portion of F3.2/F3.3 for separate review; remaining role
extensions and reputation stay in 6b.2. F3.4/F3.5 are partially delivered by adult
initiative, not complete across all roles. F3–F6 and human/design gates remain scheduled in
`DYNASTY_EXECUTION_PLAN.md`. Phase checkboxes above intentionally
remain open until their complete acceptance gates pass.
