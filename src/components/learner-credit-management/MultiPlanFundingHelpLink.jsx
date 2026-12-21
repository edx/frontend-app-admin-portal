import React from 'react';
import PropTypes from 'prop-types';
import { Hyperlink } from '@openedx/paragon';
import { FormattedMessage } from '@edx/frontend-platform/i18n';

import { configuration } from '../../config';

/**
 * Link to the multi-plan funding help center article, shared by the Spent Details modal and the Settings >
 * Multi-plan funding tab. Opens in a new tab (Paragon announces this to screen readers). Renders nothing until
 * `ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL` is configured, so no broken link ships.
 */
const MultiPlanFundingHelpLink = ({ label }) => {
  const helpCenterUrl = configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL;
  if (!helpCenterUrl) {
    return null;
  }
  return (
    <Hyperlink destination={helpCenterUrl} target="_blank">
      {label || (
        <FormattedMessage
          id="lcm.budget.detail.page.spent.split.funding.modal.help.center.link"
          defaultMessage="Help center: Multi-plan funding"
          description="Link to the help center article that explains multi-plan (split-funded) learner credit enrollments"
        />
      )}
    </Hyperlink>
  );
};

MultiPlanFundingHelpLink.propTypes = {
  label: PropTypes.node,
};

MultiPlanFundingHelpLink.defaultProps = {
  label: null,
};

export default MultiPlanFundingHelpLink;
