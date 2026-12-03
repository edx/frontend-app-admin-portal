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
- Missing or not exactly `true` means off. There is no frontend env var or URL override.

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

## Help center links

`configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL` (env `ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL`).

- **Where they render:** the Spent Details modal footer. Later tickets add the same link to the Multi-plan funding
  settings tab.
- **Behavior:** opens in a new tab, with Paragon's "in a new tab" screen-reader text.
- **Missing URL:** if it's unset, links aren't rendered, so nothing broken ships before ECS/CS publishes the article.

## Testing locally

The flag comes from edx-enterprise, so to see the UI locally either:

- have your devstack edx-enterprise return `enterprise_multi_plan_funding_enabled: true` in `enterprise_features`, or
- set `portalConfiguration.enterpriseFeatures.enterpriseMultiPlanFundingEnabled = true` with Redux DevTools.

## Companion PRs

- [edx-enterprise#2750](https://github.com/edx/edx-enterprise/pull/2750) — adds
  `enterprise_multi_plan_funding_enabled` to `enterprise_features`.
- [enterprise-access#424](https://github.com/edx/enterprise-access/pull/424) — adds the
  `enterprise_access.multi_plan_funding` WaffleSwitch, `enable_multi_plan_funding` on the customer configuration,
  and the `is_multi_plan_enabled` gate helper.
- [enterprise-subsidy#101](https://github.com/edx/enterprise-subsidy/pull/101) — adds opt-in `split_funding`
  to the transactions endpoint (returned only when `include_split_funding=true`).

## Follow-up tickets

- ENT-12446: budget opt-in UI (Settings > Multi-plan funding tab), which needs the backend
  `is_multi_plan_eligible` field (ENT-12435) and the `PATCH .../multi-plan-funding/` endpoint (ENT-12444).
- Admin onboarding tour coverage for the new surfaces.
- Final help article URL per environment (ECS/CS).
