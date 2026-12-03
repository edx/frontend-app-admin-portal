# Failed renewal payment banner (ENT-12494)

When the charge for a paid-to-paid self-service renewal (Teams or Essentials) fails, the plan gets a one-week
grace period. `RenewalPaymentBanner` (`src/components/billing/RenewalPaymentBanner.tsx`) warns every admin about
it at the top of every admin portal page. It is rendered in `EnterpriseAppContent`, above the routes.

## Data

The banner reads `renewal_payment` from `GET /api/v1/billing-management/subscription/` (enterprise-access,
edx/enterprise-access#431), through the shared `useSubscription` React Query hook. `EnterpriseSubsidiesContext` reads the same query to set
`hasBillingSubscription`, so one request serves the context, the banner and the Billing page.

```json
"renewal_payment": {
  "state": "grace_period",            // or "recovered"; the whole object is null otherwise
  "renewal_date": 1795885149,          // new term start (Unix seconds)
  "grace_period_ends_at": 1796489949,  // renewal_date + 7 days
  "payment_method_id": "pm_..."        // the subscription's own card; null => Stripe charged the customer's default
}
```

The backend returns the `past_due` subscription only during a renewal grace period. Other `past_due` cases
(trial-to-paid failures, mid-term invoices) still return `{}`, so they never show this banner.

## States

`getRenewalPaymentBannerState` in `src/components/billing/data/utils.ts` decides the state from the current time.
`useRenewalPaymentBannerState` (in `RenewalPaymentBanner.tsx`) wraps it with a timer for the next threshold (the 48-hour mark, then
`grace_period_ends_at`), so a tab left open moves from Warning to Danger and then hides without a refetch.

| API `state` | Time | Banner | Dismissible |
| --- | --- | --- | --- |
| `grace_period` | more than 48h before `grace_period_ends_at` | Warning | No |
| `grace_period` | last 48h | Danger | No |
| `grace_period` | after `grace_period_ends_at` | none (expiration messaging takes over) | — |
| `recovered` | — | Success, shown once | Yes |
| `null` | — | none | — |

- Warning and Danger link to the Billing tab (`/:slug/admin/billing`).
- The Warning copy names the card matching `payment_method_id`. When `payment_method_id` is null (or the card is no
  longer listed) it says "your payment method": Stripe charged the customer's default, but the admin may have
  changed the default since, so naming today's default could blame the wrong card. Payment methods are only fetched
  in the Warning state with a `payment_method_id`. Naming the card in every case needs the backend to send the card
  that was actually charged (e.g. from the failed invoice's payment intent).
- The deadline shows the date and time in the admin's time zone ("by December 7, 2026 at 1:00 AM EST"), since
  the grace period ends at the renewal time plus 7 days, not at the end of a day.
- The plan name is "Teams", or "Essentials {academyName}" so admins with more than one plan know which one failed.
- "Shown once" is per browser: the first time Success renders, a `renewalPaymentSuccessSeen:<enterpriseId>:<renewalDate>`
  key is written to `localStorage`. The backend stops sending `recovered` a week after the grace period ends.
- The Billing page hides its generic past-due alert only while the banner shows Warning or Danger. In any other
  `past_due` case (grace period over, `recovered`, an unknown state) the generic alert still shows.

## Flags

The banner needs `ENABLE_SSP_PAID_RENEWAL` and the Billing tab the button opens: `isBillingEnabled`, i.e.
`ENABLE_NATIVE_BILLING` plus `hasBillingSubscription` from `EnterpriseSubsidiesContext`. The banner adds no
request of its own: the context already requests the subscription for every enterprise (it 404s for those
without a self-service one, e.g. sales-provisioned), and the banner reads that cached query. The backend also gates
`renewal_payment` on its `ssp_paid_renewal` waffle switch.
