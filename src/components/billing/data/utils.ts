import { features } from '../../../config';

/**
 * Determines if billing management features are enabled.
 *
 * Billing is enabled when BOTH of the following conditions are met:
 * 1. The ENABLE_NATIVE_BILLING global feature flag is ON
 * 2. The enterprise has an active subscription
 *
 * Note: This function is called within the enterprise admin portal context where
 * all users are already authenticated enterprise admins. Role-based access control
 * is handled at the authentication/routing layer.
 *
 * @param hasActiveSubscription - Whether the enterprise has an active billing subscription
 * @returns true if billing is enabled, false otherwise
 */
export function isBillingEnabled(hasActiveSubscription: boolean): boolean {
  return features.ENABLE_NATIVE_BILLING && hasActiveSubscription;
}

/**
 * Failed renewal payment data from `GET billing-management/subscription/` (`renewal_payment`, camelCased).
 * Set while a failed paid-to-paid renewal charge is in its grace week, and for a week after it is paid.
 */
export interface RenewalPayment {
  state: 'grace_period' | 'recovered';
  /** Unix timestamp (seconds) when the new term starts. */
  renewalDate: number;
  /** Unix timestamp (seconds): the renewal date plus 7 days. Learners move to audit access after it. */
  gracePeriodEndsAt: number;
  /** The subscription's own payment method; null when Stripe charges the customer's default one. */
  paymentMethodId: string | null;
}

export const RENEWAL_PAYMENT_BANNER_STATES = {
  WARNING: 'warning',
  DANGER: 'danger',
  SUCCESS: 'success',
} as const;

export type RenewalPaymentBannerState =
  typeof RENEWAL_PAYMENT_BANNER_STATES[keyof typeof RENEWAL_PAYMENT_BANNER_STATES];

/** The banner switches from Warning to Danger for the last 48 hours of the grace week. */
export const RENEWAL_PAYMENT_DANGER_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * Returns which failed renewal payment banner to show, or null for none.
 *
 * - `grace_period`: Warning, then Danger in the final 48 hours. None once the grace week has ended
 *   (the backend stops sending it too; the banner re-renders at each threshold so a page
 *   left open moves on without a refetch).
 * - `recovered`: Success. Showing it only once is the caller's job.
 */
export function getRenewalPaymentBannerState(
  renewalPayment: RenewalPayment | null | undefined,
  now: number = Date.now(),
): RenewalPaymentBannerState | null {
  if (!renewalPayment) {
    return null;
  }
  if (renewalPayment.state === 'recovered') {
    return RENEWAL_PAYMENT_BANNER_STATES.SUCCESS;
  }
  if (renewalPayment.state !== 'grace_period' || !renewalPayment.gracePeriodEndsAt) {
    return null;
  }
  const gracePeriodEndsAtMs = renewalPayment.gracePeriodEndsAt * 1000;
  if (now >= gracePeriodEndsAtMs) {
    return null;
  }
  if (gracePeriodEndsAtMs - now <= RENEWAL_PAYMENT_DANGER_WINDOW_MS) {
    return RENEWAL_PAYMENT_BANNER_STATES.DANGER;
  }
  return RENEWAL_PAYMENT_BANNER_STATES.WARNING;
}

/** Whether the banner is warning about an unpaid renewal (Warning or Danger), as opposed to Success or nothing. */
export const isRenewalPaymentGracePeriodState = (state: RenewalPaymentBannerState | null): boolean => (
  state === RENEWAL_PAYMENT_BANNER_STATES.WARNING || state === RENEWAL_PAYMENT_BANNER_STATES.DANGER
);

/**
 * When `getRenewalPaymentBannerState` next changes its answer on its own (Warning to Danger, then Danger to none),
 * as a millisecond timestamp, or null if it never will.
 */
export function getNextRenewalPaymentBannerChange(
  renewalPayment: RenewalPayment | null | undefined,
  now: number = Date.now(),
): number | null {
  if (renewalPayment?.state !== 'grace_period' || !renewalPayment.gracePeriodEndsAt) {
    return null;
  }
  const gracePeriodEndsAtMs = renewalPayment.gracePeriodEndsAt * 1000;
  const dangerStartsAtMs = gracePeriodEndsAtMs - RENEWAL_PAYMENT_DANGER_WINDOW_MS;
  if (now < dangerStartsAtMs) {
    return dangerStartsAtMs;
  }
  if (now < gracePeriodEndsAtMs) {
    return gracePeriodEndsAtMs;
  }
  return null;
}

/**
 * localStorage key recording that an admin has seen the Success banner for one renewal.
 * Keyed by renewal date so a later renewal's Success banner still shows.
 */
export const getRenewalPaymentSuccessSeenKey = (enterpriseId: string, renewalDate: number) => (
  `renewalPaymentSuccessSeen:${enterpriseId}:${renewalDate}`
);

/**
 * Display name for a Stripe card brand, e.g. "visa" -> "Visa". Falls back to "Card" when unknown.
 */
export const formatCardBrand = (brand?: string | null): string => (
  brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : 'Card'
);
