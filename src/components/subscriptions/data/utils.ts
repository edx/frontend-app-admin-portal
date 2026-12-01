import dayjs from 'dayjs';
import { logError } from '@edx/frontend-platform/logging';
import { camelCaseObject } from '@edx/frontend-platform';

import { features } from '../../../config';
import EnterpriseAccessApiService from '../../../data/services/EnterpriseAccessApiService';
import { transformActionToAuditTrailRow } from '../../AuditTrail/data/utils';
import type { AuditTrailAction, AuditTrailAuthenticatedUser, AuditTrailRow } from '../../AuditTrail/data/types';
import {
  ASSIGNED, ACTIVE, CANCELED, ENDED, ENROLLABLE_STATUSES, PENDING_CANCELLATION, REVOCABLE_STATUSES,
  SCHEDULED, SEEN_SUBSCRIPTION_EXPIRATION_MODAL_COOKIE_PREFIX, SELF_SERVICE_PAID, SELF_SERVICE_TRIAL,
} from './constants';

interface SubscriptionExpiringCookieNameParams {
  expirationThreshold: number;
  enterpriseId: string;
}

export const getSubscriptionExpiringCookieName = ({
  expirationThreshold, enterpriseId,
}: SubscriptionExpiringCookieNameParams): string => {
  const cookieName = `${SEEN_SUBSCRIPTION_EXPIRATION_MODAL_COOKIE_PREFIX}${expirationThreshold}-${enterpriseId}`;
  return cookieName;
};

interface SelfServicePlanTitleParams {
  subscription: { title: string; planType: string; expirationDate: string };
  enterpriseName?: string | null;
  licenseCount?: number | null;
  academyName?: string | null;
  formatDate: (date: Date, options: Intl.DateTimeFormatOptions) => string;
}

/**
 * Returns the heading for a self-service plan: "[Company] [# licenses] SUBS [Month YYYY] - Essentials [Academy]
 * TRIAL|PAID", the naming enterprise-access gives renewed plans. The month and year are when this plan ends, and
 * TRIAL/PAID is this plan's type, so the trial and each paid year get their own heading; the Stripe subscription's
 * current period and status are shared by all of them. Falls back to the plan's own title when anything is missing.
 */
export const getSelfServicePlanTitle = ({
  subscription, enterpriseName, licenseCount, academyName, formatDate,
}: SelfServicePlanTitleParams): string => {
  const { title, planType, expirationDate } = subscription;
  const planEndDate = new Date(expirationDate);
  const isSelfServicePlan = [SELF_SERVICE_PAID, SELF_SERVICE_TRIAL].includes(planType);
  if (!isSelfServicePlan || !enterpriseName || licenseCount == null || !academyName
    || Number.isNaN(planEndDate.getTime())) {
    return title;
  }
  const planEndMonth = formatDate(planEndDate, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const planKind = planType === SELF_SERVICE_TRIAL ? 'TRIAL' : 'PAID';
  return `${enterpriseName} ${licenseCount} SUBS ${planEndMonth} - Essentials ${academyName} ${planKind}`;
};

export const canRevokeLicense = (licenseStatus: string): boolean => REVOCABLE_STATUSES.includes(licenseStatus);

export const canRemindLicense = (licenseStatus: string): boolean => licenseStatus === ASSIGNED;

export const canEnrollLicense = (licenseStatus: string): boolean => ENROLLABLE_STATUSES.includes(licenseStatus);

interface Subscription {
  startDate: string;
  expirationDate: string;
  title: string;
  [key: string]: any;
}

/**
 * Returns the display status of a subscription plan.
 *
 * `canceledDate` is when the cancellation takes effect (the period end). Before it, the plan is
 * Pending Cancellation, or Ended if it already expired (e.g. the trial). With
 * ENABLE_SSP_PAID_RENEWAL off, any `canceledDate` means Canceled.
 */
export const getSubscriptionStatus = (subscription: Subscription, canceledDate?: string | null): string => {
  const now = dayjs();
  if (canceledDate) {
    if (features.ENABLE_SSP_PAID_RENEWAL && now.isBefore(canceledDate)) {
      return now.isAfter(subscription.expirationDate) ? ENDED : PENDING_CANCELLATION;
    }
    return CANCELED;
  }

  if (now.isBefore(subscription.startDate)) {
    return SCHEDULED;
  } if (now.isAfter(subscription.expirationDate)) {
    return ENDED;
  }
  return ACTIVE;
};

/**
 * Sort subscription plans by:
 *   - Statuses (active -> scheduled -> ended)
 *   - Plans within same status, sorted by expiration date (ascending)
 *   - Plans within same status and expiration date, sorted by title (ascending)
 *
 * @param subscriptions - List of subscription plans.
 *
 * @returns Ordered list of subscription plans.
 */
export const sortSubscriptionsByStatus = (subscriptions: Subscription[]): Subscription[] => {
  const statusOrder: Record<string, number> = {
    [ACTIVE]: 0,
    [SCHEDULED]: 1,
    [ENDED]: 2,
  };
  return subscriptions.slice().sort(
    (sub1, sub2) => {
      const sub1Status = getSubscriptionStatus(sub1);
      const sub2Status = getSubscriptionStatus(sub2);

      if (statusOrder[sub1Status] !== statusOrder[sub2Status]) {
        return statusOrder[sub1Status] - statusOrder[sub2Status];
      }

      if (sub1.expirationDate !== sub2.expirationDate) {
        return sub1.expirationDate.localeCompare(sub2.expirationDate);
      }

      return sub1.title.localeCompare(sub2.title);
    },
  );
};

interface Filter {
  name: 'emailLabel' | 'statusBadge';
  filterValue: string;
}

interface TransformedFilter {
  name: string;
  filter_value: string;
}

export const transformFiltersForRequest = (filters: Filter[]): TransformedFilter[] => {
  const nameMappings: Record<Filter['name'], string> = {
    emailLabel: 'user_email',
    statusBadge: 'status_in',
  };
  return filters.map(
    (filter) => ({
      name: nameMappings[filter.name],
      filter_value: filter.filterValue,
    }),
  );
};

/**
 * Opens an external link to a Stripe billing portal session.
 * @param enterpriseUuid - The UUID of the Enterprise Customer.
 * @returns The resulting StatefulButton state: 'default' on success, 'error' on failure.
 */
export const openStripeBillingPortal = async (enterpriseUuid: string): Promise<'default' | 'error'> => {
  const DEFAULT = 'default';
  const ERROR = 'error';
  try {
    const response = await EnterpriseAccessApiService.fetchStripeBillingPortalSession(enterpriseUuid);
    const results: { url?: string } = camelCaseObject(response.data);
    if (results.url) {
      window.open(results.url, '_blank', 'noopener,noreferrer');
      return DEFAULT;
    }
    return ERROR;
  } catch (error) {
    logError('Failed to open Stripe billing portal session.');
    logError(error);
    return ERROR;
  }
};

/** A (camelCased) license-manager audit history action (``LicenseAction`` record), with its resolved actor. */
type LicenseAuditTrailAction = AuditTrailAction & {
  actor?: { email?: string | null, fullName?: string | null } | null;
};

/**
 * Transforms (camelCased) license-manager audit history actions (``LicenseAction`` records) into audit trail
 * table rows. license-manager resolves each action's `actor` (email and full name); when it can't (e.g. a learner
 * activating their own license), the actor falls back to the learner, as for learner credit audit actions.
 *
 * @param actions License actions from the subscription plan audit history API.
 * @param authenticatedUser The authenticated user, from `getAuthenticatedUser()`.
 * @returns Audit trail rows (see `AuditTrail`).
 */
export const transformLicenseActionsToAuditTrailRows = (
  actions: LicenseAuditTrailAction[],
  authenticatedUser?: AuditTrailAuthenticatedUser | null,
): AuditTrailRow[] => actions.map(
  (action) => {
    const row = transformActionToAuditTrailRow(action, { learnerEmail: action.learnerEmail }, authenticatedUser);
    return {
      ...row,
      actorName: action.actor?.fullName || row.actorName,
      actorEmail: action.actor?.email || row.actorEmail,
    };
  },
);
