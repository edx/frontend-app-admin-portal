import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button } from '@openedx/paragon';
import { CheckCircle, Error as ErrorIcon, WarningFilled } from '@openedx/paragon/icons';
import { FormattedMessage, useIntl } from '@edx/frontend-platform/i18n';

import { usePaymentMethods, useSubscription } from './data/hooks';
import {
  formatCardBrand,
  getRenewalPaymentBannerState,
  getRenewalPaymentSuccessSeenKey,
  isBillingEnabled,
  RENEWAL_PAYMENT_BANNER_STATES,
  RenewalPayment,
} from './data/utils';
import { PaymentMethod } from './PaymentMethodList';
import { ROUTE_NAMES } from '../EnterpriseApp/data/constants';
import { EnterpriseSubsidiesContext } from '../EnterpriseSubsidiesContext';
import { SUBSCRIPTION_TYPE_LABEL_MAP } from '../subscriptions/data/constants';
import { features } from '../../config';

interface RenewalPaymentBannerProps {
  enterpriseId: string;
  enterpriseSlug: string;
}

const readSuccessSeen = (key: string) => {
  try {
    return globalThis.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
};

const writeSuccessSeen = (key: string) => {
  try {
    globalThis.localStorage.setItem(key, 'true');
  } catch {
    // Storage unavailable (e.g. private mode): the Success banner may show again, which is harmless.
  }
};

const RenewalPaymentBannerContent = ({ enterpriseId, enterpriseSlug }: RenewalPaymentBannerProps) => {
  const intl = useIntl();
  const { data: subscription } = useSubscription(enterpriseId);
  const renewalPayment: RenewalPayment | null | undefined = subscription?.renewalPayment;
  const bannerState = getRenewalPaymentBannerState(renewalPayment);
  const isGracePeriod = bannerState === RENEWAL_PAYMENT_BANNER_STATES.WARNING
    || bannerState === RENEWAL_PAYMENT_BANNER_STATES.DANGER;

  // Only the Warning copy names the card, so only fetch payment methods then.
  const { data: paymentMethods } = usePaymentMethods(enterpriseId, {
    enabled: bannerState === RENEWAL_PAYMENT_BANNER_STATES.WARNING,
  });

  // Success shows once per renewal: decided when it first appears, then remembered in localStorage.
  const [showSuccess, setShowSuccess] = useState(false);
  const successSeenKey = renewalPayment
    ? getRenewalPaymentSuccessSeenKey(enterpriseId, renewalPayment.renewalDate)
    : null;
  useEffect(() => {
    if (bannerState !== RENEWAL_PAYMENT_BANNER_STATES.SUCCESS || !successSeenKey) {
      return;
    }
    if (!readSuccessSeen(successSeenKey)) {
      setShowSuccess(true);
      writeSuccessSeen(successSeenKey);
    }
  }, [bannerState, successSeenKey]);

  if (!bannerState || !renewalPayment) {
    return null;
  }

  const formatDate = (timestamp: number) => intl.formatDate(new Date(timestamp * 1000), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Essentials includes the academy, so an admin with more than one plan knows which one it is.
  const isEssentials = subscription?.productType?.toLowerCase() === 'essentials';
  const planTypeLabel = intl.formatMessage(
    isEssentials ? SUBSCRIPTION_TYPE_LABEL_MAP.essentials : SUBSCRIPTION_TYPE_LABEL_MAP.teams,
  );
  const planName = isEssentials && subscription?.academyName
    ? intl.formatMessage({
      id: 'admin.portal.billing.renewalPaymentBanner.planName.withAcademy',
      defaultMessage: '{planType} {academyName}',
      description: 'Plan name with its academy in the failed renewal payment banner, e.g. "Essentials Data Science"',
    }, { planType: planTypeLabel, academyName: subscription.academyName })
    : planTypeLabel;

  if (bannerState === RENEWAL_PAYMENT_BANNER_STATES.SUCCESS) {
    if (!showSuccess) {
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

  if (!isGracePeriod) {
    return null;
  }

  const graceEndDate = formatDate(renewalPayment.gracePeriodEndsAt);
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
            defaultMessage="Your {planName} renewal payment still hasn't gone through. Update your payment method before {graceEndDate}, or your learners move to audit access."
            description="Body of the failed renewal payment banner in the last 48 hours of the grace period"
            values={{ planName, graceEndDate }}
          />
        </p>
      </Alert>
    );
  }

  // Warning: name the card Stripe charged — the subscription's own one, else the customer's default.
  const chargedPaymentMethod = (paymentMethods as PaymentMethod[] | undefined)?.find(
    (method) => (renewalPayment.paymentMethodId
      ? method.id === renewalPayment.paymentMethodId
      : method.isDefault),
  );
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
 * State comes from `renewal_payment` on `GET billing-management/subscription/` (enterprise-access).
 * Behind ENABLE_SSP_PAID_RENEWAL, and only when the Billing tab the button opens is available
 * (ENABLE_NATIVE_BILLING plus a self-service subscription). Checking `hasBillingSubscription` first also
 * skips the subscription request for enterprises without one (e.g. sales-provisioned), where it 404s.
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
