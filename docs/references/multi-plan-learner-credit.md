# Multi-Plan Learner Credit Funding (admin portal)

Tracking doc for the admin portal part of Multi-Plan Learner Credit Funding
([PRD](https://2u-internal.atlassian.net/wiki/spaces/SOL/pages/3931177007/Multi-Plan+Learner+Credit+Funding),
[tech spec](https://2u-internal.atlassian.net/wiki/spaces/SOL/pages/4292345931/Multi-Plan+Learner+Credit+Funding+V1+Technical+Specification+Overview),
[Figma](https://www.figma.com/design/5QYkP63ETYojZMdSN3OF1S/Learner-credit-Multi-plan)). Epic ENT-12102; frontend
tickets ENT-12457 (flag, help links, tour), ENT-12445 (split-funded Spent details) and ENT-12446 (budget opt-in UI).

A "split-funded" enrollment is paid for by two budgets (subsidy access policies) when the learner's primary budget
can't cover it alone. Backend gates (KD-9): the global WaffleSwitch `enterprise_access.multi_plan_funding`, the
per-customer `enable_multi_plan_funding` on the enterprise-access customer configuration (set by ECS), and the
per-budget `is_multi_plan_eligible` (the opt-in).

## Feature gate

Gated entirely by enterprise-access. There is no edx-enterprise (LMS) waffle flag, frontend env var or URL override.

- The enterprise-access customer configuration endpoint (`SubsidyRequestCustomerConfigurationSerializer`) returns
  `enable_multi_plan_funding`, computed as the global `enterprise_access.multi_plan_funding` WaffleSwitch **and** the
  customer's own `enable_multi_plan_funding` setting (set by ECS in Django admin). Both default off.
- The portal already loads that configuration into `SubsidyRequestsContext` (camelCased), so read it through
  `useIsMultiPlanFundingEnabled()` (`learner-credit-management/data/hooks`), which returns
  `subsidyRequestConfiguration.enableMultiPlanFunding === true`. Missing or not exactly `true` means off.
- Turning the switch off hides the feature for every customer at once; the per-customer field rolls it out to
  selected customers.

With the gate off nothing below renders: no Spent column, modal, help links, Settings tab, plan page or tour steps.
Every new multi-plan surface must check `useIsMultiPlanFundingEnabled()`. There is deliberately only one hook:
do not wrap it in a per-surface alias, because a second name for the same predicate hides which surfaces a
gate change affects.

### Rollout consequences of a single gate

Before this change the opt-in surfaces needed two independent things to be true: the LMS-side frontend flag
**and** the enterprise-access customer setting. They now need only what enterprise-access returns, so:

- **Check before deploying.** Any customer who already has both `enterprise_access.multi_plan_funding` and their
  own `enable_multi_plan_funding` turned on sees the feature the moment this ships — there is no longer a
  frontend flag holding it back. Confirm with ECS that the intended set of customers is turned on.
- **Enabling is now a user-visible act.** Turning the switch or the customer setting on in Django admin takes
  effect on the admin's next page load; there is no second control to stage it behind.
- **QA has no frontend override.** `FEATURE_MULTI_PLAN_FUNDING` and the `?feature=MULTI_PLAN_FUNDING` URL
  parameter are gone, so the feature cannot be switched on from the browser or a build config. Testing on
  stage requires enterprise-access Django admin access (see "Testing locally" below for the same two controls).

## Spent table: "Funded from" column (ENT-12445)

- Data: the Spent table reads enterprise-subsidy `GET /api/v2/subsidies/<uuid>/admin/transactions/`, which
  carries a read-only `split_funding` per row (`null` for single-budget rows; KD-13). `split_funding` is **opt-in**:
  enterprise-subsidy only includes it when the request sends `include_split_funding=true`
  (see [enterprise-subsidy#101](https://github.com/edx/enterprise-subsidy/pull/101)). `useBudgetRedemptions` sends
  this parameter only when `useIsMultiPlanFundingEnabled()` is true, so there is no extra backend cost when the
  feature is off.
  `transformUtilizationTableSubsidyTransactionResults` (`data/utils.js`) passes it through as `splitFunding`.
- `getSplitFundingBreakdown(splitFunding, budgetNamesById)` orders legs by `legOrder`, converts cents to dollars and
  resolves budget names. It returns `null` unless there are at least two legs.
- `LearnerCreditAllocationTable` adds the column only when the gate is on **and** the budget is a subsidy access
  policy (UUID route param).
- `SpendTableFundedFromContents`: split rows show "View details", which opens `SplitFundingDetailsModal`
  ("Spent Details": funded-on date, per-budget amounts, total, help link). Single-budget rows show the current
  budget's name.
- Budget names are looked up per policy UUID with `useSubsidyAccessPolicyNames`, which shares
  `useSubsidyAccessPolicy`'s query key and fetcher (so the current budget is already cached). Don't use the
  `useEnterpriseBudgets` list for this: it holds only *active* budgets and only the first API page, so inactive
  budgets would lose their names. Legs that can't be resolved show "Another budget".

## Budget opt-in: Settings > Multi-plan funding (ENT-12446)

Code: `src/components/settings/SettingsMultiPlanFundingTab/`.

- Visible only when the gate is on (global switch **and** customer setting):
  `SubsidyRequestsContext.subsidyRequestConfiguration.enableMultiPlanFunding === true`
  (`useIsMultiPlanFundingEnabled`). Otherwise the tab is hidden and the plan route renders `NotFoundPage`.
- **Plans tab** (`/settings/multi_plan_funding`): active policies from `GET /api/v1/subsidy-access-policies/`
  with a pool badge: "In Pool" (`is_multi_plan_eligible`), "Not in Pool", or "Unavailable".
  `canJoinMultiPlanPool` treats a budget as unavailable unless it is a `PerLearnerSpendCreditAccessPolicy` with
  Browse & Request off and is active, not retired and not expired (tech spec candidate rules).
- **Plan page** (`/settings/multi_plan_funding/:planId`): plan details, a `Form.Switch` and "Save Changes".
  - Adding to the pool opens the "Add this plan to the multi-plan pool?" confirmation.
  - Removing saves directly.
  - Success shows a "Funding settings saved" toast. Once the plan is in the pool, a "How it works" alert appears.
- Save: `EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding` →
  `PATCH /api/v1/subsidy-access-policies/{uuid}/multi-plan-funding/` with `{"is_multi_plan_eligible": bool}`
  (`useUpdateMultiPlanFunding`). Data hooks and helpers are unit-tested in `data/tests/hooks.test.jsx`. On success it updates the budget detail cache and refetches the list.
  A 422 (customer switch off) shows a specific error; anything else shows a generic retry message.

## Help center links

`configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL` (env `ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL`).

- **Where they render:** the Spent Details modal footer, the Multi-plan funding tab intro, and the "How it works"
  alert.
- **Behavior:** opens in a new tab, with Paragon's "in a new tab" screen-reader text.
- **Missing URL:** if it's unset, links aren't rendered, so nothing broken ships before ECS/CS publishes the article.

## Admin onboarding tour

Two things happen here: multi-plan copy is swapped into **existing** steps, and the Settings tab gets its **own**
flow.

### Copy swapped into existing flows

- `AllocateLearningBudgetsFlow`: when the Spent table's "Funded From" header `#spent-budget-funded-from` is rendered,
  the existing Spent-table step (assignment budgets) and Activity step (browse & enroll and invite-only browse &
  enroll budgets, the only budgets that can be split-funded) also explain split funding.
- `SetUpPreferencesFlow`: no new step. The existing "Set up preferences" step swaps in copy that also mentions
  Multi-plan funding (`viewSetUpPreferencesWithMultiPlanFunding`) when `useIsMultiPlanFundingEnabled()` is true
  (the enterprise-access gate). That step points at the Settings **sidebar link**, so it is usually built from another
  page, before the tab is mounted — the decision is made from the gates, not from a DOM lookup.

### `useMultiPlanFundingSettingsFlow` (its own four-step flow)

A separate flow, started from the Quick Start Guide's "Fund enrollments across plans" entry (which opens
Settings > Multi-plan funding). It is registered in `AdminOnboardingTour.tsx` via
`MULTI_PLAN_FUNDING_SETTINGS_TARGETS`; every id it points at must be listed there, or the tour loses the flow when it
changes page. The page-rendered ids live in `MULTI_PLAN_FUNDING_TOUR_TARGETS`
(`settings/SettingsMultiPlanFundingTab/constants.js`) so settings never imports ProductTours; the tour spreads them
into its own map alongside `PLANS_TABLE`, which is only the Quick Start entry's key and is not rendered.
Step 2's popover sits above the switch and step 3's below the dialog: a right-hand popover on step 2 runs off-screen
at 1280-1440px, and a left-hand one on step 3 covers the copy it explains.

| Step | Page | Target | Covers |
| --- | --- | --- | --- |
| 1 | Plans tab | `#multi-plan-funding-settings-tab` | The "Multi-plan funding" tab. "Keep going" opens a plan |
| 2 | Plan page | `#multi-plan-funding-switch` | The funding settings switch |
| 3 | Plan page | `#multi-plan-funding-confirm-enable` | The confirmation dialog's Enable button (preview) |
| 4 | Plan page | `#multi-plan-funding-how-it-works` | The "How it works" alert (preview), and ends the flow |

Step 4's copy describes what happens **once the admin confirms**, not what has already happened: the tour only
previews the change, so claiming the plan is already pooled would send the admin away believing they had
enabled something they had not.

- **The tour never saves.** Steps 3 and 4 are previews: the flow sets `MultiPlanFundingTourPreviewContext`
  (`settings/SettingsMultiPlanFundingTab/data/tourPreview.tsx`, provided by `EnterpriseAppContextProvider`) and the
  plan page renders the switch on, the "How it works" alert, or `MultiPlanFundingConfirmPreview`. Because nothing
  is saved, the plan page **disables Save for the whole tour**, which keeps the real `ConfirmationModal` (and its
  focus trap) unreachable mid-tour. The switch stays usable on steps 2 and 3, since step 2 invites the admin to
  flip it, and is disabled only on step 4, where `checked` is forced on and a live switch would not move. When
  the tour leaves the plan the switch is reset to the saved value, so a flip made during the tour leaves nothing
  behind.
- **The preview is cleared on two paths, not one.** `ProductTours` clears it whenever the tour closes (Done, the
  close button or Escape), and the flow clears it whenever the tour is not on a plan page. The second path
  matters because leaving by browser Back or Forward never runs the close handler: without it the plan page
  would still hold a preview and, on the admin's return, render a floating confirmation card with no tour
  behind it.
- **Plan-page targets are hidden, never unmounted.** Paragon's `Checkpoint` looks up the *previous* step's target
  one render after the step changes and calls `getBoundingClientRect()` on it with no null guard, so a target that
  unmounts as the tour steps off it throws `Cannot read properties of null`. Step 2 therefore sets a `SWITCH`
  preview, which renders nothing extra but keeps the tour "on this plan", and the plan page keeps the confirmation
  copy and the "How it works" alert mounted for every plan-page step, hiding the inapplicable one with `d-none`.
- **Step 3 is a copy of the dialog, not the real `ConfirmationModal`.** The modal would trap keyboard focus away
  from the tour's buttons, and its Enable button would save. The copy is `aria-hidden`, can't be clicked or focused,
  and sits under the tour overlay (`settings.scss`).
- **Which plan is toured:** the first plan that can join the pool and isn't in it yet, else the first that can join.
  With no such plan the flow is just step 1, ending with "Done" - but only once the plans query has settled, or the
  tour flashes "1 of 1" with a Done button before resolving to "1 of 4". The flow loads that plan while step 1 shows, so the
  plan page renders its switch as soon as the tour moves there.
- **"N of 4" counter:** Paragon's `ProductTour` drops checkpoints whose target isn't in the DOM and counts only the
  rest. Every step therefore reuses the one target that is on the page, so all four stay counted across both pages.
- **Surviving the page change: the step comes from the pathname.** `ProductTours` renders `AdminOnboardingTours`
  only while the target is truthy, and `AdminOnboardingTours` clears the target during a page transition, so the
  tour **unmounts and remounts** and its `useState` `currentStep` goes back to 0. The three older multi-page flows
  are built for this - they call `setCurrentStep(0)` and start each page at index 0 - but this flow keeps one 0-3
  sequence, so it derives the step from the pathname instead:
  `activeStep = max(currentStep, isOnPlanPage ? 1 : 0)`, and syncs `currentStep` to it.

  Two earlier attempts failed and are worth not repeating. Anchoring every checkpoint to
  `steps[currentStep].target` breaks on the remount, because `currentStep` is 0 there and step 1's target is the
  settings tab, which the plan page does not render - Paragon prunes all four checkpoints and the tour silently
  vanishes with no error. Anchoring them to `` `#${targetSelector}` `` is worse: `AdminOnboardingTours` reads
  `steps[currentStep].target` to decide the next target, so the flow feeds its own anchor back in and the target
  sticks on the settings tab forever. Only the pathname is already correct on the render `navigate` causes, which
  is why it, and not `targetSelector` or `currentStep`, decides the page. The current step therefore keeps its own
  real target and only the other three borrow it.

  `MultiPlanFundingTourNavigation.test.jsx` locks this in by walking all four steps through a real router and a
  parent that unmounts the tour the way `ProductTours` does.

**`FLOW_MULTI_PLAN_FUNDING_UUID` is required.** The flow completes through
`configuration.ADMIN_ONBOARDING_UUIDS.FLOW_MULTI_PLAN_FUNDING_UUID` (env `FLOW_MULTI_PLAN_FUNDING_UUID`). Without
that value `AdminOnboardingTour.tsx` skips persisting completion, so the checklist item could never be completed
and the Quick Start Guide's "all steps completed" check (completed flows vs. visible steps) could never pass.
`TourCollapsible` therefore hides the "Fund enrollments across plans" step until the UUID is set. Set it alongside
the other `FLOW_*_UUID` values per environment, with a matching onboarding flow record in the LMS.

## Testing locally

To see the UI locally, the enterprise-access customer configuration response must return
`enable_multi_plan_funding: true`. In your devstack enterprise-access Django admin:

- turn on the `enterprise_access.multi_plan_funding` waffle switch, and
- set `enable_multi_plan_funding` on the customer's `SubsidyRequestCustomerConfiguration`.

## Rollout (stage and prod)

Two different kinds of control decide whether a multi-plan surface shows, and they are easy to confuse:

| | Where it lives | Scope | Changes without a deploy? |
| --- | --- | --- | --- |
| `enterprise_access.multi_plan_funding` WaffleSwitch | enterprise-access Django admin | All customers | Yes |
| `enable_multi_plan_funding` on the customer config | enterprise-access Django admin | One customer | Yes |
| `FLOW_MULTI_PLAN_FUNDING_UUID` | edx-internal `*_config.yml` | The whole environment | No, needs a build |
| `ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL` | edx-internal `*_config.yml` | The whole environment | No, needs a build |

The two env values are **constants, not gates**. They are identical for every customer in an environment and never
vary per enterprise. Once each is set, its presence check is permanently true and the only thing still deciding
visibility is the pair of Django flags. `FLOW_MULTI_PLAN_FUNDING_UUID` is the primary key of the LMS onboarding
flow record: the portal POSTs it to `complete_tour_flow/` when the admin finishes, and matches it against the
admin's `completed_tour_flows` to tick the checklist. It gates visibility only to avoid shipping a step that can
never be ticked (see above).

Both values are missing from `frontends/frontend-app-admin-portal/{stage,prod}_config.yml` in edx-internal, so
they must be added there before the pilot.

`FLOW_MULTI_PLAN_FUNDING_UUID` must match an `enterprise.OnboardingFlow` row (edx-enterprise), created in that
environment's LMS Django admin at `/admin/enterprise/onboardingflow/` with `title` set and `active` ticked. Its
`uuid` is the primary key, `editable=False` with a `uuid4` default, so **Django generates it and you cannot choose
it** - create the row first, then copy the generated UUID out of the changelist. Stage and prod UUIDs therefore
always differ, like every other `FLOW_*_UUID`. `complete_tour_flow/` resolves the UUID with `get_object_or_404`,
so a UUID with no matching row makes the tour render normally and then 404 on Done, leaving the step permanently
unticked.

Order to roll out, per environment:

1. Create the `OnboardingFlow` row in that environment's LMS Django admin; copy its generated UUID.
2. Merge the edx-internal config change adding both values, and let the MFE rebuild and deploy.
3. Turn the `enterprise_access.multi_plan_funding` WaffleSwitch on.
4. Set `enable_multi_plan_funding` on each pilot customer.

Steps 1-2 are once per environment; steps 3-4 are the dynamic controls. After step 2, turning a customer on or off
in Django admin takes effect on their next page load, with no deploy. Doing step 3 or 4 before step 2 is harmless
but the tour entry stays hidden, which reads as a bug.

## Companion PRs

- [enterprise-access#424](https://github.com/edx/enterprise-access/pull/424) — adds the
  `enterprise_access.multi_plan_funding` WaffleSwitch, `enable_multi_plan_funding` on the customer configuration,
  and the `is_multi_plan_enabled` gate helper.
- [enterprise-subsidy#101](https://github.com/edx/enterprise-subsidy/pull/101) — adds opt-in `split_funding`
  to the transactions endpoint (returned only when `include_split_funding=true`).

## Open items

- Backend: add `is_multi_plan_eligible` to the policy serializer (ENT-12435) and ship the
  `PATCH .../multi-plan-funding/` endpoint (ENT-12444).
- Settings → Multi-plan funding tab depends on the above endpoints; it may need to move to a follow-up PR or
  sit behind its own flag until they land. **Nothing in the frontend enforces this.** The tab shows as soon as the
  `enterprise_access.multi_plan_funding` switch and the customer’s `enable_multi_plan_funding` (enterprise-access#424)
  are both on —
  that switch does not depend on ENT-12435/ENT-12444. Turning a customer on before they ship means every plan shows
  "Not in Pool" (field missing) and Save fails with the generic error (endpoint missing). Do not turn a customer on
  until both land.
- Final help article URL per environment (ECS/CS).
- Tour checkpoint pruning: `AdminOnboardingTours.tsx` indexes the *unfiltered* flow for `CheckpointOverlay` while
  Paragon's `ProductTour` renders the *filtered* checkpoint list. When a target is absent (e.g. during a cold
  navigation while a page loads) the spotlight and the tooltip can point at different steps.
  `useMultiPlanFundingSettingsFlow` sidesteps this by keeping every step's target on the page (see above). The fix belongs in the shared tour components, since all
  seven flows share that indexing, so it is tracked separately rather than reworked here.
- Design sign-off on tour copy and the deviations listed in the ENT-12457 PR (single settings tab instead of
  Figma's inner "Plans / Multi plan funding" tabs; "Not in Pool" badge; "View details" instead of Figma's
  "2 Budgets" trigger).
