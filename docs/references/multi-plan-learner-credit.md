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

## Feature flag

Backend-controlled, following the Invite Admins precedent (`enterprise_invite_admins_enabled`, ENT-11267 / ENT-11231):

- edx-enterprise exposes `enterprise_features.enterprise_multi_plan_funding_enabled` on the enterprise customer
  response (default off).
- `LmsApiService.fetchEnterpriseBySlug` **camelCases** `enterprise_features`, so Redux holds
  `state.portalConfiguration.enterpriseFeatures.enterpriseMultiPlanFundingEnabled`. Read it through
  `useIsMultiPlanFundingEnabled()` (`learner-credit-management/data/hooks`), never by the snake_case key.
  (The Invite Admins code read `enterprise_invite_admins_enabled` in snake_case, which is always `undefined` in
  Redux; don't copy that.)
- The key lives in one constant, `MULTI_PLAN_FUNDING_FEATURE_FLAG` (`learner-credit-management/data/constants.js`).
- Missing or not exactly `true` means off.
- **Temporary (ENT-12457):** `useIsMultiPlanFundingEnabled()` also returns true when `features.MULTI_PLAN_FUNDING`
  is on, via the `FEATURE_MULTI_PLAN_FUNDING` env var or the `?feature=MULTI_PLAN_FUNDING` URL parameter. The URL
  parameter works in every build, production included. It only reveals read-only UI (Spent column, split funding
  data); the Settings tab and saving still need the customer's `enable_multi_plan_funding` switch. See
  `ent-12457-multi-plan-funding-stage-flag.md` for why it exists and how to remove it.

With the flag off nothing below renders: no Spent column, modal, help links, Settings tab, plan page or tour steps.
Every new multi-plan surface must check it.

## Spent table: "Funded from" column (ENT-12445)

- Data: the Spent table reads enterprise-subsidy `GET /api/v2/subsidies/<uuid>/admin/transactions/`, which
  carries a read-only `split_funding` per row (`null` for single-budget rows; KD-13). `split_funding` is **opt-in**:
  enterprise-subsidy only includes it when the request sends `include_split_funding=true`
  (see [enterprise-subsidy#101](https://github.com/edx/enterprise-subsidy/pull/101)). `useBudgetRedemptions` sends
  this parameter only when `useIsMultiPlanFundingEnabled()` is true, so there is no extra backend cost when the
  feature is off.
  `transformUtilizationTableSubsidyTransactionResults` (`data/utils.js`) passes it through as `splitFunding`.
- `getSplitFundingBreakdown(splitFunding)` orders legs by `legOrder` and converts cents to dollars. It returns
  `null` unless there are at least two legs. It deliberately doesn't resolve budget names; see below.
- `LearnerCreditAllocationTable` adds the column only when the flag is on **and** the budget is a subsidy access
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

- Visible only when the flag is on **and** the customer switch is on:
  `SubsidyRequestsContext.subsidyRequestConfiguration.enableMultiPlanFunding === true`
  (`useIsMultiPlanFundingOptInVisible`). Otherwise the tab is hidden and the plan route renders `NotFoundPage`.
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

- `AllocateLearningBudgetsFlow`: when the flag is on **and** the budget is a subsidy access policy (the same
  condition `LearnerCreditAllocationTable` uses to show the "Funded From" column), the existing Spent-table step
  (assignment budgets) and Activity step (browse & enroll and invite-only browse & enroll budgets) also explain split
  funding. The decision is made from those gates, not by looking for the column header in the DOM, so it doesn't
  depend on whether the table has rendered yet.
- `SetUpPreferencesFlow`: no new step. The existing "Set up preferences" step swaps in copy that also mentions
  Multi-plan funding (`viewSetUpPreferencesWithMultiPlanFunding`) when `useIsMultiPlanFundingOptInVisible()` is true
  (flag + customer switch). That step points at the Settings **sidebar link**, so it is usually built from another
  page, before the tab is mounted — the decision is made from the gates, not from a DOM lookup.

### `MultiPlanFundingSettingsFlow` (its own four-step flow)

A separate flow for the Settings > Multi-plan funding tab, registered in `AdminOnboardingTour.tsx` via
`MULTI_PLAN_FUNDING_SETTINGS_TARGETS`:

| Step | Target | Covers |
| --- | --- | --- |
| 1 | `#multi-plan-funding-plans-table` | The plans table |
| 2 | `#multi-plan-funding-first-action` | The first row's "Funding settings" button |
| 3 | `#multi-plan-funding-pool-status` | The pool status column header |
| 4 | `#multi-plan-funding-tab-description` | The tab intro, and ends the flow |

**`FLOW_MULTI_PLAN_FUNDING_UUID` is required.** The flow completes through
`configuration.ADMIN_ONBOARDING_UUIDS.FLOW_MULTI_PLAN_FUNDING_UUID` (env `FLOW_MULTI_PLAN_FUNDING_UUID`). Without
that value `AdminOnboardingTour.tsx` skips persisting completion, so the checklist item could never be completed
and the Quick Start Guide's "all steps completed" check (completed flows vs. visible steps) could never pass.
`TourCollapsible` therefore hides the "Fund enrollments across plans" step until the UUID is set. Set it alongside
the other `FLOW_*_UUID` values per environment, with a matching onboarding flow record in the LMS.

Step 2's target only exists when the table has at least one row. Paragon's `ProductTour` prunes checkpoints whose
targets aren't in the DOM, so an empty table drops that step; see "Known gaps" below.

## Testing locally

The flag comes from edx-enterprise, so to see the UI locally either:

- have your devstack edx-enterprise return `enterprise_multi_plan_funding_enabled: true` in `enterprise_features`, or
- set `portalConfiguration.enterpriseFeatures.enterpriseMultiPlanFundingEnabled = true` with Redux DevTools.

The opt-in UI also needs `enable_multi_plan_funding: true` in the enterprise-access customer configuration response.

## Companion PRs

- [edx-enterprise#2750](https://github.com/edx/edx-enterprise/pull/2750) — adds
  `enterprise_multi_plan_funding_enabled` to `enterprise_features`.
- [enterprise-access#424](https://github.com/edx/enterprise-access/pull/424) — adds the
  `enterprise_access.multi_plan_funding` WaffleSwitch, `enable_multi_plan_funding` on the customer configuration,
  and the `is_multi_plan_enabled` gate helper.
- [enterprise-subsidy#101](https://github.com/edx/enterprise-subsidy/pull/101) — adds opt-in `split_funding`
  to the transactions endpoint (returned only when `include_split_funding=true`).

## Open items

- Backend: add `is_multi_plan_eligible` to the policy serializer (ENT-12435) and ship the
  `PATCH .../multi-plan-funding/` endpoint (ENT-12444).
- The Settings → Multi-plan funding tab depends on the above endpoints. **Nothing in the frontend enforces this.**
  The tab shows as soon as the frontend flag and the customer’s `enable_multi_plan_funding` switch
  (enterprise-access#424) are both on — that switch does not depend on ENT-12435/ENT-12444. Turning a customer on before they ship means every plan shows
  "Not in Pool" (field missing) and Save fails with the generic error (endpoint missing). Do not turn a customer on
  until both land.
- Final help article URL per environment (ECS/CS).
- Tour checkpoint pruning: `AdminOnboardingTours.tsx` indexes the *unfiltered* flow for `CheckpointOverlay` while
  Paragon's `ProductTour` renders the *filtered* checkpoint list. When a target is absent (e.g. step 2 of
  `MultiPlanFundingSettingsFlow` with an empty plans table, or during a cold navigation while plans load) the
  spotlight and the tooltip can point at different steps. The fix belongs in the shared tour components, since all
  seven flows share that indexing, so it is tracked separately rather than reworked here.
- Design sign-off on tour copy and the deviations listed in the ENT-12457 PR (single settings tab instead of
  Figma's inner "Plans / Multi plan funding" tabs; "Not in Pool" badge; "View details" instead of Figma's
  "2 Budgets" trigger; no "Approved by/on" in Spent Details).
