# Multi-plan funding: temporary stage override (ENT-12457)

**This is scaffolding. Delete it once `openedx/edx-enterprise#2771` is deployed to stage.**

## Why it exists

Multi-plan funding is gated in three places:

| Gate | Service | Status |
| --- | --- | --- |
| `enterprise_access.multi_plan_funding` waffle switch | enterprise-access | Merged, live on stage |
| `SubsidyRequestCustomerConfiguration.enable_multi_plan_funding` | LMS | Per-customer, settable |
| `enterprise.multi_plan_funding_enabled` waffle flag | LMS | **PR #2771 unmerged** |

The admin portal reads `enterprise_features.enterprise_multi_plan_funding_enabled` off the
`enterprise-customer/dashboard_list/` response. PR #2771 is what puts that key in the response, so
until it merges the key is absent, the hook returns `false`, and every multi-plan surface stays dark —
even though enterprise-subsidy already returns populated `split_funding` payloads on stage.

The override lets QA exercise the UI against real stage data without local bypass patches.

## What it does

`features.MULTI_PLAN_FUNDING` (`src/config/index.js`) is OR'd into
`useIsMultiPlanFundingEnabled`, the single chokepoint every consumer goes through
(Spent table, settings tab, budget redemptions, onboarding tour).

It can be turned on two ways, both already supported by the existing `features` plumbing:

- `FEATURE_MULTI_PLAN_FUNDING='true'` in the env file for the target build
- `?feature=MULTI_PLAN_FUNDING` appended to any admin portal URL — no rebuild, no deploy

The second works against deployed stage today and is the fastest path for QA.

## Semantics differ from the real flag

The backend flag is **per enterprise customer**. The override is **global for the build**, so with
it on, every customer in that environment gets the UI. That is acceptable for stage QA.

**The URL parameter also works in production builds.** `prod_config.yml` leaving
`FEATURE_MULTI_PLAN_FUNDING` empty only turns off the env-var route; any admin can still append
`?feature=MULTI_PLAN_FUNDING`. That exposes read-only UI only (the Spent table's Funded From column and
split funding data). The Settings tab and saving still require the customer's `enable_multi_plan_funding`
switch. Remove the override as soon as `openedx/edx-enterprise#2771` is on stage.

## How to revert

Four edits, all additive, so removal is mechanical:

1. `src/config/index.js` — delete the `MULTI_PLAN_FUNDING` entry and its two comment lines.
2. `src/components/learner-credit-management/data/hooks/useIsMultiPlanFundingEnabled.ts` — restore
   the one-liner and drop the `features` import:
   ```ts
   const useIsMultiPlanFundingEnabled = (): boolean => useSelector(selectIsMultiPlanFundingEnabled);
   ```
3. `.env.development` and `.env.development-stage` — delete the `FEATURE_MULTI_PLAN_FUNDING` lines.
4. `src/components/learner-credit-management/data/hooks/tests/useIsMultiPlanFundingEnabled.test.jsx` —
   delete the two tests marked with the ENT-12457 comment and the `features` import/`afterEach` reset.
   Keep the four customer-flag tests; they cover the permanent behaviour.

Then delete this file, and revert the edx-internal config entry (below).

Verify with:

```bash
npm run lint && npm run check-types
npx jest src/components/learner-credit-management src/components/settings/SettingsMultiPlanFundingTab src/components/ProductTours
grep -rn "MULTI_PLAN_FUNDING" src/config src/components/learner-credit-management/data/hooks .env.*
```

The last command should return only `MULTI_PLAN_FUNDING_FEATURE_FLAG` hits.

## edx-internal counterpart

`frontends/frontend-app-admin-portal/stage_config.yml`:

```yaml
  FEATURE_MULTI_PLAN_FUNDING: 'true'
```

`frontends/frontend-app-admin-portal/prod_config.yml`:

```yaml
  FEATURE_MULTI_PLAN_FUNDING: ''
```

Place both next to `FEATURE_AUDIT_TRAIL`. These are build-time values, so they only take effect
after the stage MFE is rebuilt and redeployed — the `?feature=` query param does not wait on that.
Revert by deleting both lines.
