import React, {
  useContext, useEffect, useReducer, useState,
} from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button } from '@openedx/paragon';
import { CheckCircle, Error as ErrorIcon, WarningFilled } from '@openedx/paragon/icons';
import { FormattedMessage, useIntl } from '@edx/frontend-platform/i18n';

import { usePaymentMethods, useSubscription } from './data/hooks';
import {
  DATE_FORMAT,
  formatCardBrand,
  formatUnixTimestamp,
  getNextRenewalPaymentBannerChange,
  getRenewalPaymentBannerState,
  getRenewalPaymentSuccessSeenKey,
  getSubscriptionTypeLabelMessage,
  isBillingEnabled,
  isEssentialsProductType,
  isRenewalPaymentGracePeriodState,
  MAX_TIMEOUT_DELAY_MS,
  RENEWAL_PAYMENT_BANNER_STATES,
  RenewalPayment,
} from './data/utils';
import { PaymentMethod } from './PaymentMethodList';
import { ROUTE_NAMES } from '../EnterpriseApp/data/constants';
import { EnterpriseSubsidiesContext } from '../EnterpriseSubsidiesContext';
import { features } from '../../config';
import { getFromLocalStorage, saveToLocalStorage } from '../../utils';

interface RenewalPaymentBannerProps {
  enterpriseId: string;
  enterpriseSlug: string;
}

/**
 * The banner state, kept current while the page stays open: re-renders at the 48-hour mark and again when the
 * grace period ends, since the banner stays mounted across routes and a refetch with the same data doesn't
 * re-render it. The clock is read once per render, so the state shown and the next threshold scheduled always
 * agree; if the threshold passes before the effect runs, the delay is negative and the timer fires at once.
 * The delay is capped at the most `setTimeout` honors; a far-off threshold from bad data would otherwise fire at
 * once and loop. When capped, the timer fires early, finds nothing changed and (through `tick`) schedules again.
 */
const useRenewalPaymentBannerState = (renewalPayment: RenewalPayment | null | undefined) => {
  const [tick, rerender] = useReducer((count: number) => count + 1, 0);
  const now = Date.now();
  const nextChange = getNextRenewalPaymentBannerChange(renewalPayment, now);
  useEffect(() => {
    if (nextChange === null) {
      return undefined;
    }
    const timeoutId = setTimeout(rerender, Math.min(nextChange - Date.now(), MAX_TIMEOUT_DELAY_MS));
    return () => clearTimeout(timeoutId);
  }, [nextChange, tick]);
  return getRenewalPaymentBannerState(renewalPayment, now);
};

// The grace period ends at a set time (renewal time plus 7 days), so its deadline shows the time too.
const DEADLINE_FORMAT: Intl.DateTimeFormatOptions = {
  ...DATE_FORMAT,
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
};

const RenewalPaymentBannerContent = ({ enterpriseId, enterpriseSlug }: RenewalPaymentBannerProps) => {
  const intl = useIntl();
  const { data: subscription } = useSubscription(enterpriseId);
  const renewalPayment: RenewalPayment | null | undefined = subscription?.renewalPayment;
  const bannerState = useRenewalPaymentBannerState(renewalPayment);
  const isGracePeriod = isRenewalPaymentGracePeriodState(bannerState);

  // Only the Warning copy names the card, and only when the subscription has its own (see below).
  const shouldNameCard = bannerState === RENEWAL_PAYMENT_BANNER_STATES.WARNING && !!renewalPayment?.paymentMethodId;
  const {
    data: paymentMethods,
    isLoading: isLoadingPaymentMethods,
    isFetched: isPaymentMethodsFetched,
    failureCount: paymentMethodsFailureCount,
  } = usePaymentMethods(enterpriseId, { enabled: shouldNameCard });
  // Hold only for the first attempt: retries and refetches after a failure also report isLoading (the query has
  // no data), and holding through those would hide the Warning for seconds, and again on every window focus.
  const isAwaitingCard = shouldNameCard && isLoadingPaymentMethods
    && !isPaymentMethodsFetched && !paymentMethodsFailureCount;

  // Success shows once per renewal: decided when it first appears, then remembered in localStorage.
  // It needs both term dates; without them it isn't shown, or marked as seen.
  const [showSuccess, setShowSuccess] = useState(false);
  const hasSuccessDates = !!formatUnixTimestamp(renewalPayment?.renewalDate, intl.locale)
    && !!formatUnixTimestamp(subscription?.currentPeriodEnd, intl.locale);
  const successSeenKey = renewalPayment && hasSuccessDates
    ? getRenewalPaymentSuccessSeenKey(enterpriseId, renewalPayment.renewalDate)
    : null;
  useEffect(() => {
    if (bannerState !== RENEWAL_PAYMENT_BANNER_STATES.SUCCESS || !successSeenKey) {
      return;
    }
    if (getFromLocalStorage(successSeenKey) !== true) {
      setShowSuccess(true);
      saveToLocalStorage(successSeenKey, true);
    }
  }, [bannerState, successSeenKey]);

  if (!bannerState || !renewalPayment) {
    return null;
  }

  const formatDate = (timestamp: number, format = DATE_FORMAT) => formatUnixTimestamp(timestamp, intl.locale, format);

  // Essentials includes the academy, so an admin with more than one plan knows which one it is.
  const planTypeLabel = intl.formatMessage(getSubscriptionTypeLabelMessage(subscription?.productType));
  const planName = isEssentialsProductType(subscription?.productType) && subscription?.academyName
    ? intl.formatMessage({
      id: 'admin.portal.billing.renewalPaymentBanner.planName.withAcademy',
      defaultMessage: '{planType} {academyName}',
      description: 'Plan name with its academy in the failed renewal payment banner, e.g. "Essentials Data Science"',
    }, { planType: planTypeLabel, academyName: subscription.academyName })
    : planTypeLabel;

  if (bannerState === RENEWAL_PAYMENT_BANNER_STATES.SUCCESS) {
    if (!showSuccess || !hasSuccessDates) {
      return null;
    }
    return (
      <Alert
        variant="success"
        icon={CheckCircle}
        dismissible
        onClose={() => setShowSuccess(false)}
        closeLabel={intl.formatMessage({
          id: 'admin.portal.billing.renewalPaymentBanner.success.dismiss',
          defaultMessage: 'Dismiss',
          description: 'Label for the button that dismisses the payment received banner',
        })}
        className="mb-0"
        data-testid="renewal-payment-banner"
      >
        <Alert.Heading>
          <FormattedMessage
            id="admin.portal.billing.renewalPaymentBanner.success.title"
            defaultMessage="Payment received"
            description="Title of the banner shown once after a failed renewal payment clears"
          />
        </Alert.Heading>
        <p>
          <FormattedMessage
            id="admin.portal.billing.renewalPaymentBanner.success.body"
            defaultMessage="Your {planName} subscription has renewed. Your new term runs from {renewalDate} to {newTermEndDate}."
            description="Body of the banner shown once after a failed renewal payment clears"
            values={{
              planName,
              renewalDate: formatDate(renewalPayment.renewalDate),
              newTermEndDate: formatDate(subscription.currentPeriodEnd),
            }}
          />
        </p>
      </Alert>
    );
  }

  // Hold the Warning until the card is known, so its text doesn't change while the admin reads it (and the
  // alert isn't announced twice). A disabled query also reports isLoading in React Query v4, hence shouldNameCard.
  // If the first attempt fails, the Warning shows with the generic "your payment method".
  if (!isGracePeriod || isAwaitingCard) {
    return null;
  }

  const graceEndDate = formatDate(renewalPayment.gracePeriodEndsAt, DEADLINE_FORMAT);
  const updatePaymentMethodButton = (
    <Button
      as={Link}
      to={`/${enterpriseSlug}/admin/${ROUTE_NAMES.billing}`}
      variant="danger"
    >
      <FormattedMessage
        id="admin.portal.billing.renewalPaymentBanner.updatePaymentMethod"
        defaultMessage="Update payment method"
        description="Button in the failed renewal payment banner that opens the Billing tab"
      />
    </Button>
  );

  if (bannerState === RENEWAL_PAYMENT_BANNER_STATES.DANGER) {
    return (
      <Alert
        variant="danger"
        icon={ErrorIcon}
        actions={[updatePaymentMethodButton]}
        className="mb-0"
        data-testid="renewal-payment-banner"
      >
        <Alert.Heading>
          <FormattedMessage
            id="admin.portal.billing.renewalPaymentBanner.danger.title"
            defaultMessage="Your subscription ends on {graceEndDate}"
            description="Title of the failed renewal payment banner in the last 48 hours of the grace period"
            values={{ graceEndDate }}
          />
        </Alert.Heading>
        <p>
          <FormattedMessage
            id="admin.portal.billing.renewalPaymentBanner.danger.body"
            defaultMessage="Your {planName} renewal payment still hasn't gone through. Update your payment method by {graceEndDate}, or your learners move to audit access."
            description="Body of the failed renewal payment banner in the last 48 hours of the grace period"
            values={{ planName, graceEndDate }}
          />
        </p>
      </Alert>
    );
  }

  // Warning: name the card Stripe charged when the subscription has its own. Without one Stripe charged the
  // customer's default, which the admin may have changed since, so the copy doesn't guess.
  const chargedPaymentMethod = renewalPayment.paymentMethodId
    ? (paymentMethods as PaymentMethod[] | undefined)?.find((method) => method.id === renewalPayment.paymentMethodId)
    : undefined;
  const paymentMethodLabel = chargedPaymentMethod?.last4
    ? intl.formatMessage({
      id: 'admin.portal.billing.renewalPaymentBanner.paymentMethod.card',
      defaultMessage: '{brand} ending in {last4}',
      description: 'Names the card that could not be charged, e.g. "Visa ending in 4242"',
    }, {
      brand: formatCardBrand(chargedPaymentMethod.brand),
      last4: chargedPaymentMethod.last4,
    })
    : intl.formatMessage({
      id: 'admin.portal.billing.renewalPaymentBanner.paymentMethod.fallback',
      defaultMessage: 'your payment method',
      description: 'Used in place of the card name when the charged card is unknown',
    });

  return (
    <Alert
      variant="warning"
      icon={WarningFilled}
      actions={[updatePaymentMethodButton]}
      className="mb-0"
      data-testid="renewal-payment-banner"
    >
      <Alert.Heading>
        <FormattedMessage
          id="admin.portal.billing.renewalPaymentBanner.warning.title"
          defaultMessage="Your renewal payment didn't go through"
          description="Title of the failed renewal payment banner during the grace period"
        />
      </Alert.Heading>
      <p>
        <FormattedMessage
          id="admin.portal.billing.renewalPaymentBanner.warning.body"
          defaultMessage="We couldn't charge {paymentMethod} for your {planName} renewal. Update your payment method by {graceEndDate} to keep your learners' full access. After that, they move to audit access."
          description="Body of the failed renewal payment banner during the grace period"
          values={{ paymentMethod: paymentMethodLabel, planName, graceEndDate }}
        />
      </p>
    </Alert>
  );
};

/**
 * RenewalPaymentBanner - shown at the top of every admin portal page when a paid-to-paid
 * renewal charge fails (ENT-12494).
 *
 * - Warning during the one-week grace period, Danger in its final 48 hours. Not dismissible.
 *   The button opens the Billing tab.
 * - Success once after the payment clears.
 * - Nothing once the week ends unpaid; the existing expiration messaging takes over.
 *
 * State comes from `renewal_payment` on `GET billing-management/subscription/` (enterprise-access), read
 * through `useSubscription`. That is the same cached query `EnterpriseSubsidiesContext` uses to set
 * `hasBillingSubscription`, so the banner adds no request of its own.
 * Behind ENABLE_SSP_PAID_RENEWAL, and only when the Billing tab the button opens is available
 * (ENABLE_NATIVE_BILLING plus a self-service subscription).
 */
const RenewalPaymentBanner = (props: RenewalPaymentBannerProps) => {
  const { hasBillingSubscription } = useContext(EnterpriseSubsidiesContext);
  if (!isBillingEnabled(hasBillingSubscription) || !features.ENABLE_SSP_PAID_RENEWAL || !props.enterpriseId) {
    return null;
  }
  // eslint-disable-next-line react/jsx-props-no-spreading
  return <RenewalPaymentBannerContent {...props} />;
};

export default RenewalPaymentBanner;
