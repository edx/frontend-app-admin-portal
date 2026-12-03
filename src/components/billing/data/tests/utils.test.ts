import {
  formatCardBrand,
  getNextRenewalPaymentBannerChange,
  getRenewalPaymentBannerState,
  getRenewalPaymentSuccessSeenKey,
  isBillingEnabled,
  isRenewalPaymentGracePeriodState,
  RenewalPayment,
} from '../utils';
import { features } from '../../../../config';

// Mock the config module
jest.mock('../../../../config', () => ({
  features: {
    ENABLE_NATIVE_BILLING: false,
  },
}));

describe('isBillingEnabled', () => {
  beforeEach(() => {
    // Reset the feature flag before each test
    features.ENABLE_NATIVE_BILLING = false;
  });

  it('returns true when feature flag is ON and enterprise has active subscription', () => {
    features.ENABLE_NATIVE_BILLING = true;

    const result = isBillingEnabled(true);

    expect(result).toBe(true);
  });

  it('returns false when feature flag is OFF', () => {
    features.ENABLE_NATIVE_BILLING = false;

    const result = isBillingEnabled(true);

    expect(result).toBe(false);
  });

  it('returns false when enterprise has no active subscription', () => {
    features.ENABLE_NATIVE_BILLING = true;

    const result = isBillingEnabled(false);

    expect(result).toBe(false);
  });

  it('returns false when both feature flag is OFF and no active subscription', () => {
    features.ENABLE_NATIVE_BILLING = false;

    const result = isBillingEnabled(false);

    expect(result).toBe(false);
  });
});

describe('getRenewalPaymentBannerState', () => {
  const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
  const DAY_SECONDS = 24 * 60 * 60;
  const nowSeconds = NOW / 1000;
  const gracePeriod = (secondsUntilGraceEnd: number): RenewalPayment => ({
    state: 'grace_period',
    renewalDate: nowSeconds + secondsUntilGraceEnd - 7 * DAY_SECONDS,
    gracePeriodEndsAt: nowSeconds + secondsUntilGraceEnd,
    paymentMethodId: 'pm_123',
  });

  it.each([
    ['no renewal payment', null, null],
    ['undefined renewal payment', undefined, null],
    ['grace period, 5 days left', gracePeriod(5 * DAY_SECONDS), 'warning'],
    ['grace period, just over 48 hours left', gracePeriod(2 * DAY_SECONDS + 1), 'warning'],
    ['grace period, exactly 48 hours left', gracePeriod(2 * DAY_SECONDS), 'danger'],
    ['grace period, 1 hour left', gracePeriod(60 * 60), 'danger'],
    ['grace period ended', gracePeriod(0), null],
    ['grace period ended a day ago', gracePeriod(-DAY_SECONDS), null],
    ['recovered', { ...gracePeriod(-DAY_SECONDS), state: 'recovered' as const }, 'success'],
    ['unknown state', { ...gracePeriod(DAY_SECONDS), state: 'other' as any }, null],
  ])('%s -> %s', (_, renewalPayment, expected) => {
    expect(getRenewalPaymentBannerState(renewalPayment, NOW)).toBe(expected);
  });

  it.each([
    ['grace period, 5 days left: the 48-hour mark', gracePeriod(5 * DAY_SECONDS), NOW + 3 * DAY_SECONDS * 1000],
    ['grace period, 1 hour left: its end', gracePeriod(60 * 60), NOW + 60 * 60 * 1000],
    ['grace period ended', gracePeriod(0), null],
    ['recovered', { ...gracePeriod(DAY_SECONDS), state: 'recovered' as const }, null],
    ['no renewal payment', null, null],
  ])('next change, %s', (_, renewalPayment, expected) => {
    expect(getNextRenewalPaymentBannerChange(renewalPayment, NOW)).toBe(expected);
  });
});

describe('isRenewalPaymentGracePeriodState', () => {
  it.each([
    ['warning', true],
    ['danger', true],
    ['success', false],
    [null, false],
  ] as const)('%s -> %s', (state, expected) => {
    expect(isRenewalPaymentGracePeriodState(state)).toBe(expected);
  });
});

describe('getRenewalPaymentSuccessSeenKey', () => {
  it('is unique per enterprise and renewal', () => {
    expect(getRenewalPaymentSuccessSeenKey('ent-1', 100)).toBe('renewalPaymentSuccessSeen:ent-1:100');
    expect(getRenewalPaymentSuccessSeenKey('ent-1', 200)).not.toBe(getRenewalPaymentSuccessSeenKey('ent-1', 100));
  });
});

describe('formatCardBrand', () => {
  it.each([
    ['visa', 'Visa'],
    ['mastercard', 'Mastercard'],
    [undefined, 'Card'],
    [null, 'Card'],
    ['', 'Card'],
  ])('%s -> %s', (brand, expected) => {
    expect(formatCardBrand(brand)).toBe(expected);
  });
});
