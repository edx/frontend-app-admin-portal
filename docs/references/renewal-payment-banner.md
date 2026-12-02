# Failed renewal payment banner (ENT-12494)

When the charge for a paid-to-paid self-service renewal (Teams or Essentials) fails, the plan gets a one-week
grace period. `RenewalPaymentBanner` (`src/components/billing/RenewalPaymentBanner.tsx`) warns every admin about
it at the top of every admin portal page. It is rendered in `EnterpriseAppContent`, above the routes.

## Data

The banner reads `renewal_payment` from `GET /api/v1/billing-management/subscription/` (enterprise-access,
edx/enterprise-access#431), through the shared `useSubscription` React Query hook, so the Billing page reuses the
same cached response.

```json
"renewal_payment": {
  "state": "grace_period",            // or "recovered"; the whole object is null otherwise
  "renewal_date": 1795885149,          // new term start (Unix seconds)
  "grace_period_ends_at": 1796489949,  // renewal_date + 7 days
  "payment_method_id": "pm_..."        // null => Stripe charged the customer's default card
}
```

The backend returns the `past_due` subscription only during a renewal grace period. Other `past_due` cases
(trial-to-paid failures, mid-term invoices) still return `{}`, so they never show this banner.

## States

`getRenewalPaymentBannerState` in `src/components/billing/data/utils.ts` decides the state.

| API `state` | Time | Banner | Dismissible |
| --- | --- | --- | --- |
| `grace_period` | more than 48h before `grace_period_ends_at` | Warning | No |
| `grace_period` | last 48h | Danger | No |
| `grace_period` | after `grace_period_ends_at` | none (expiration messaging takes over) | — |
| `recovered` | — | Success, shown once | Yes |
| `null` | — | none | — |

- Warning and Danger link to the Billing tab (`/:slug/admin/billing`).
- The Warning copy names the card: the payment method matching `payment_method_id`, else the `isDefault` one,
  else "your payment method". Payment methods are only fetched in the Warning state.
- The plan name is "Teams", or "Essentials {academyName}" so admins with more than one plan know which one failed.
- "Shown once" is per browser: the first time Success renders, a `renewalPaymentSuccessSeen:<enterpriseId>:<renewalDate>`
  key is written to `localStorage`. The backend stops sending `recovered` a week after the grace period ends.
- While the banner covers a grace period, the Billing page hides its generic past-due alert.

## Flags

The banner needs `ENABLE_SSP_PAID_RENEWAL` and the Billing tab the button opens: `isBillingEnabled`, i.e.
`ENABLE_NATIVE_BILLING` plus `hasBillingSubscription` from `EnterpriseSubsidiesContext`. Checking
`hasBillingSubscription` first means enterprises without a self-service subscription (e.g. sales-provisioned)
never make the subscription request, which would 404 for them. The backend also gates `renewal_payment` on its
`ssp_paid_renewal` waffle switch.
