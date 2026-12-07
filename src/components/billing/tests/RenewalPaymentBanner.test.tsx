import React from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { IntlProvider } from '@edx/frontend-platform/i18n';
import { renderWithRouter } from '@2uinc/frontend-enterprise-utils';
import { axe } from 'jest-axe';

import RenewalPaymentBanner from '../RenewalPaymentBanner';
import * as hooks from '../data/hooks';
import { getRenewalPaymentSuccessSeenKey, MAX_TIMEOUT_DELAY_MS } from '../data/utils';
import { features } from '../../../config';
import { EnterpriseSubsidiesContext } from '../../EnterpriseSubsidiesContext';
import { accessibilitySettings } from '../../../../tests/accessibility-settings';

jest.mock('../data/hooks');

const ENTERPRISE_ID = 'test-enterprise-uuid';
const ENTERPRISE_SLUG = 'test-enterprise';
const DAY_SECONDS = 24 * 60 * 60;
// Noon UTC, so formatted dates don't shift a day in any test timezone.
const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const NOW_SECONDS = NOW / 1000;
const HOUR_MS = 60 * 60 * 1000;

const paymentMethods = [
  {
    id: 'pm_default', brand: 'mastercard', last4: '5555', isDefault: true,
  },
  {
    id: 'pm_subscription', brand: 'visa', last4: '4242', isDefault: false,
  },
];

const gracePeriodPayment = (daysUntilGraceEnd: number, paymentMethodId: string | null = 'pm_subscription') => ({
  state: 'grace_period',
  renewalDate: NOW_SECONDS + (daysUntilGraceEnd - 7) * DAY_SECONDS,
  gracePeriodEndsAt: NOW_SECONDS + daysUntilGraceEnd * DAY_SECONDS,
  paymentMethodId,
});

const recoveredPayment = {
  state: 'recovered',
  renewalDate: Date.UTC(2026, 10, 20, 12) / 1000,
  gracePeriodEndsAt: Date.UTC(2026, 10, 27, 12) / 1000,
  paymentMethodId: null,
};

const setupMocks = (subscriptionOverrides: Record<string, unknown> = {}) => {
  (hooks.useSubscription as jest.Mock).mockReturnValue({
    data: {
      status: 'past_due',
      productType: 'teams',
      academyName: null,
      currentPeriodEnd: Date.UTC(2027, 10, 20, 12) / 1000,
      renewalPayment: null,
      ...subscriptionOverrides,
    },
  });
  (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: paymentMethods });
};

const renderBanner = ({ hasBillingSubscription = true } = {}) => renderWithRouter(
  <IntlProvider locale="en">
    <EnterpriseSubsidiesContext.Provider value={{ hasBillingSubscription } as any}>
      <RenewalPaymentBanner enterpriseId={ENTERPRISE_ID} enterpriseSlug={ENTERPRISE_SLUG} />
    </EnterpriseSubsidiesContext.Provider>
  </IntlProvider>,
);

describe('RenewalPaymentBanner', () => {
  const originalFlags = {
    ENABLE_NATIVE_BILLING: features.ENABLE_NATIVE_BILLING,
    ENABLE_SSP_PAID_RENEWAL: features.ENABLE_SSP_PAID_RENEWAL,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    features.ENABLE_NATIVE_BILLING = true;
    features.ENABLE_SSP_PAID_RENEWAL = true;
    globalThis.localStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
    features.ENABLE_NATIVE_BILLING = originalFlags.ENABLE_NATIVE_BILLING;
    features.ENABLE_SSP_PAID_RENEWAL = originalFlags.ENABLE_SSP_PAID_RENEWAL;
  });

  describe('feature flags', () => {
    it.each([
      ['ENABLE_NATIVE_BILLING', 'ENABLE_SSP_PAID_RENEWAL'],
      ['ENABLE_SSP_PAID_RENEWAL', 'ENABLE_NATIVE_BILLING'],
    ])('renders nothing with %s off', (offFlag) => {
      features[offFlag] = false;
      setupMocks({ renewalPayment: gracePeriodPayment(5) });

      renderBanner();

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
      expect(hooks.useSubscription).not.toHaveBeenCalled();
    });

    it('renders nothing without a billing subscription', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });

      renderBanner({ hasBillingSubscription: false });

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
      expect(hooks.useSubscription).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['no subscription data', undefined],
    ['no renewal payment', null],
    ['a grace period that has ended', gracePeriodPayment(-1)],
  ])('renders nothing with %s', (_, renewalPayment) => {
    if (renewalPayment === undefined) {
      (hooks.useSubscription as jest.Mock).mockReturnValue({ data: undefined });
      (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: undefined });
    } else {
      setupMocks({ renewalPayment });
    }

    renderBanner();

    expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
  });

  describe('Warning state (grace days 1 to 5)', () => {
    it('names the card, plan and grace end date, and links to the Billing tab', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });

      renderBanner();

      expect(screen.getByText("Your renewal payment didn't go through")).toBeInTheDocument();
      expect(screen.getByText(
        "We couldn't charge Visa ending in 4242 for your Teams renewal. Update your payment method by "
        + "December 7, 2026 at 12:00 PM UTC to keep your learners' full access. After that, they move to audit access.",
      )).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Update payment method' }))
        .toHaveAttribute('href', `/${ENTERPRISE_SLUG}/admin/billing`);
      expect(screen.getByRole('alert')).toHaveClass('alert-warning');
    });

    it('is not dismissible', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });

      renderBanner();

      expect(screen.queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();
    });

    it("names the subscription's own card even when another card is the default", () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5, 'pm_subscription') });

      renderBanner();

      expect(screen.getByText(/We couldn't charge Visa ending in 4242/)).toBeInTheDocument();
      expect(screen.queryByText(/Mastercard/)).not.toBeInTheDocument();
    });

    it("doesn't guess the card when the subscription has no payment method of its own", () => {
      // Stripe charged the customer's default at renewal, but the admin may have changed the default since.
      setupMocks({ renewalPayment: gracePeriodPayment(5, null) });

      renderBanner();

      expect(screen.getByText(/We couldn't charge your payment method for your Teams renewal/)).toBeInTheDocument();
      expect(screen.queryByText(/Mastercard ending in 5555/)).not.toBeInTheDocument();
      expect(hooks.usePaymentMethods).toHaveBeenCalledWith(ENTERPRISE_ID, { enabled: false });
    });

    it('falls back to generic copy when the card is unknown', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5, 'pm_removed') });

      renderBanner();

      expect(screen.getByText(/We couldn't charge your payment method for your Teams renewal/)).toBeInTheDocument();
    });

    it('waits for payment methods before showing, so the text does not change', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });
      (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: undefined, isLoading: true });

      renderBanner();

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
    });

    it('shows the generic copy when payment methods fail to load', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });
      (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, isError: true });

      renderBanner();

      expect(screen.getByText(/We couldn't charge your payment method for your Teams renewal/)).toBeInTheDocument();
    });

    it.each([
      ['while retrying after a failure', { failureCount: 1, isFetched: false }],
      ['while refetching after a failed request, e.g. on window focus', { failureCount: 0, isFetched: true }],
    ])('shows the generic copy %s, instead of hiding', (_, queryState) => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });
      (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: undefined, isLoading: true, ...queryState });

      renderBanner();

      expect(screen.getByText(/We couldn't charge your payment method for your Teams renewal/)).toBeInTheDocument();
    });

    it('does not wait when it does not name a card', () => {
      // A disabled query reports isLoading in React Query v4.
      setupMocks({ renewalPayment: gracePeriodPayment(5, null) });
      (hooks.usePaymentMethods as jest.Mock).mockReturnValue({ data: undefined, isLoading: true });

      renderBanner();

      expect(screen.getByText(/We couldn't charge your payment method for your Teams renewal/)).toBeInTheDocument();
    });

    it('fetches payment methods only for the Warning state', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(5) });

      renderBanner();

      expect(hooks.usePaymentMethods).toHaveBeenCalledWith(ENTERPRISE_ID, { enabled: true });
    });

    it('names the academy for an Essentials plan', () => {
      setupMocks({
        renewalPayment: gracePeriodPayment(5),
        productType: 'essentials',
        academyName: 'Data Science',
      });

      renderBanner();

      expect(screen.getByText(/for your Essentials Data Science renewal/)).toBeInTheDocument();
    });

    it('names an Essentials plan without an academy', () => {
      setupMocks({
        renewalPayment: gracePeriodPayment(5),
        productType: 'essentials',
        academyName: null,
      });

      renderBanner();

      expect(screen.getByText(/for your Essentials renewal/)).toBeInTheDocument();
    });

    it('has no accessibility violations', async () => {
      jest.useRealTimers();
      setupMocks({ renewalPayment: gracePeriodPayment((Date.now() / 1000 - NOW_SECONDS) / DAY_SECONDS + 5) });

      const { container } = renderBanner();

      expect(screen.getByTestId('renewal-payment-banner')).toBeInTheDocument();
      expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
    });
  });

  describe('Danger state (final 48 hours)', () => {
    it('shows the end date and links to the Billing tab', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(1) });

      renderBanner();

      expect(screen.getByText('Your subscription ends on December 3, 2026 at 12:00 PM UTC')).toBeInTheDocument();
      expect(screen.getByText(
        "Your Teams renewal payment still hasn't gone through. Update your payment method by "
        + 'December 3, 2026 at 12:00 PM UTC, or your learners move to audit access.',
      )).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Update payment method' }))
        .toHaveAttribute('href', `/${ENTERPRISE_SLUG}/admin/billing`);
      expect(screen.getByRole('alert')).toHaveClass('alert-danger');
      expect(screen.queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();
      expect(hooks.usePaymentMethods).toHaveBeenCalledWith(ENTERPRISE_ID, { enabled: false });
    });
  });

  describe('a page left open', () => {
    it('moves from Warning to Danger at the 48-hour mark, then hides when the grace period ends', () => {
      setupMocks({ renewalPayment: gracePeriodPayment(3) });

      renderBanner();
      expect(screen.getByRole('alert')).toHaveClass('alert-warning');

      act(() => { jest.advanceTimersByTime(24 * HOUR_MS - 1); });
      expect(screen.getByRole('alert')).toHaveClass('alert-warning');

      act(() => { jest.advanceTimersByTime(1); });
      expect(screen.getByRole('alert')).toHaveClass('alert-danger');

      act(() => { jest.advanceTimersByTime(48 * HOUR_MS); });
      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
    });
  });

  it('moves to Danger when the 48-hour mark passes between render and the timer being set', () => {
    // Render 1 ms before the mark; by the time the effect reads the clock, the mark has passed.
    setupMocks({ renewalPayment: { ...gracePeriodPayment(2), gracePeriodEndsAt: (NOW + 48 * HOUR_MS + 1) / 1000 } });
    let calls = 0;
    const dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      calls += 1;
      return calls === 1 ? NOW : NOW + 2;
    });

    renderBanner();
    dateNowSpy.mockRestore();
    act(() => { jest.advanceTimersByTime(2); });

    expect(screen.getByRole('alert')).toHaveClass('alert-danger');
  });

  it('caps the timer delay for a far-off grace period end, so it does not loop', () => {
    // e.g. a timestamp sent in milliseconds instead of seconds.
    setupMocks({ renewalPayment: { ...gracePeriodPayment(5), gracePeriodEndsAt: NOW } });
    const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout');

    renderBanner();
    act(() => { jest.advanceTimersByTime(1000); });

    const delays = setTimeoutSpy.mock.calls.map(([, delay]) => delay ?? 0);
    expect(delays).toContain(MAX_TIMEOUT_DELAY_MS);
    expect(Math.max(...delays)).toBeLessThanOrEqual(MAX_TIMEOUT_DELAY_MS);
    // Without the cap the timer fires at once and schedules itself again; with it, only one is set.
    expect(delays.filter((delay) => delay === MAX_TIMEOUT_DELAY_MS)).toHaveLength(1);
    expect(screen.getByTestId('renewal-payment-banner')).toBeInTheDocument();
    setTimeoutSpy.mockRestore();
  });

  describe('Success state', () => {
    it('shows the new term dates once, then remembers it was seen', () => {
      setupMocks({ status: 'active', renewalPayment: recoveredPayment });

      const { unmount } = renderBanner();

      expect(screen.getByText('Payment received')).toBeInTheDocument();
      expect(screen.getByText(
        'Your Teams subscription has renewed. Your new term runs from November 20, 2026 to November 20, 2027.',
      )).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveClass('alert-success');
      expect(screen.queryByRole('link', { name: 'Update payment method' })).not.toBeInTheDocument();

      unmount();
      renderBanner();

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
    });

    it.each([
      ['the new term end', { currentPeriodEnd: null }],
      ['the renewal date', { renewalPayment: { ...recoveredPayment, renewalDate: undefined } }],
    ])('renders nothing, and is not marked seen, without %s', (_, overrides) => {
      setupMocks({ status: 'active', renewalPayment: recoveredPayment, ...overrides });

      renderBanner();

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
      expect(Object.keys(globalThis.localStorage)).toHaveLength(0);
    });

    it('can be dismissed', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      setupMocks({ status: 'active', renewalPayment: recoveredPayment });

      renderBanner();
      await user.click(screen.getByRole('button', { name: 'Dismiss' }));

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
    });

    it('shows again for a later renewal', () => {
      const earlierRenewalDate = recoveredPayment.renewalDate - 365 * DAY_SECONDS;
      globalThis.localStorage.setItem(getRenewalPaymentSuccessSeenKey(ENTERPRISE_ID, earlierRenewalDate), 'true');
      setupMocks({ status: 'active', renewalPayment: recoveredPayment });

      renderBanner();

      expect(screen.getByText('Payment received')).toBeInTheDocument();
    });

    it('stays hidden once seen for this renewal', () => {
      globalThis.localStorage.setItem(
        getRenewalPaymentSuccessSeenKey(ENTERPRISE_ID, recoveredPayment.renewalDate),
        'true',
      );
      setupMocks({ status: 'active', renewalPayment: recoveredPayment });

      renderBanner();

      expect(screen.queryByTestId('renewal-payment-banner')).not.toBeInTheDocument();
    });
  });
});
