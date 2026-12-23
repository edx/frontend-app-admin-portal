import { useContext } from 'react';

import { SubsidyRequestsContext } from '../../../subsidy-requests';

/**
 * Returns whether multi-plan learner credit funding is enabled for the current enterprise customer.
 * Single source of truth: enterprise-access's `enable_multi_plan_funding`, true only when both the
 * `enterprise_access.multi_plan_funding` waffle switch and this customer's own `enable_multi_plan_funding`
 * setting (SubsidyRequestCustomerConfiguration) are on.
 */
const useIsMultiPlanFundingEnabled = (): boolean => {
  const { subsidyRequestConfiguration } = useContext(SubsidyRequestsContext) || {};
  return subsidyRequestConfiguration?.enableMultiPlanFunding === true;
};

export default useIsMultiPlanFundingEnabled;
