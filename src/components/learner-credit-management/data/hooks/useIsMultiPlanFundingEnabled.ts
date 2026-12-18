import { useSelector } from 'react-redux';

import { features } from '../../../../config';
import { MULTI_PLAN_FUNDING_FEATURE_FLAG } from '../constants';

type PortalConfigurationState = {
  portalConfiguration?: {
    enterpriseFeatures?: Record<string, unknown>;
  };
};

/**
 * Returns whether multi-plan learner credit funding UI is enabled for the current enterprise customer.
 * Reads the backend-controlled `enterprise_multi_plan_funding_enabled` flag (see `MULTI_PLAN_FUNDING_FEATURE_FLAG`).
 * Defaults to false when the flag is missing, so the UI stays dark until the backend turns it on.
 */
export const selectIsMultiPlanFundingEnabled = (state: PortalConfigurationState): boolean => (
  state?.portalConfiguration?.enterpriseFeatures?.[MULTI_PLAN_FUNDING_FEATURE_FLAG] === true
);

const useIsMultiPlanFundingEnabled = (): boolean => {
  const isEnabledForCustomer = useSelector(selectIsMultiPlanFundingEnabled);
  // TEMPORARY (ENT-12457): the LMS waffle flag that drives the customer flag is not on stage yet
  // (openedx/edx-enterprise#2771), so the env/query-param override unblocks QA. Drop the fallback once it ships.
  return isEnabledForCustomer || features.MULTI_PLAN_FUNDING;
};

export default useIsMultiPlanFundingEnabled;
