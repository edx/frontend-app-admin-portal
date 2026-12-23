import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { ActionRow, Button, Card } from '@openedx/paragon';
import { FormattedMessage } from '@edx/frontend-platform/i18n';

import { MULTI_PLAN_FUNDING_SETTINGS_TARGETS } from '../../ProductTours/AdminOnboardingTours/constants';
import messages from './messages';

/**
 * What the "Add this plan to the multi-plan pool?" confirmation looks like, shown while the admin tour explains it.
 * Not the real modal: that would trap focus away from the tour's buttons, and its Enable button would save. It is
 * purely visual, so it is hidden from assistive technology and can't be clicked; the tour step describes it.
 */
const MultiPlanFundingConfirmPreview = ({ planName, isHidden }) => (
  <div
    className={classNames('multi-plan-funding-confirm-preview', { 'd-none': isHidden })}
    aria-hidden="true"
    data-testid="multi-plan-funding-confirm-preview"
  >
    <Card className="shadow">
      <Card.Section>
        <p className="h3 mb-3"><FormattedMessage {...messages.confirmModalTitle} /></p>
        <p><FormattedMessage {...messages.confirmModalBody} values={{ planName }} /></p>
        <ActionRow>
          <Button variant="outline-primary" tabIndex={-1}>
            <FormattedMessage {...messages.confirmModalCancel} />
          </Button>
          <Button variant="primary" tabIndex={-1} id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.CONFIRM_ENABLE}>
            <FormattedMessage {...messages.confirmModalEnable} />
          </Button>
        </ActionRow>
      </Card.Section>
    </Card>
  </div>
);

MultiPlanFundingConfirmPreview.propTypes = {
  planName: PropTypes.string.isRequired,
  // Kept mounted but hidden on the tour's other plan-page steps; see MultiPlanFundingPlanPage.
  isHidden: PropTypes.bool,
};

MultiPlanFundingConfirmPreview.defaultProps = {
  isHidden: false,
};

export default MultiPlanFundingConfirmPreview;
