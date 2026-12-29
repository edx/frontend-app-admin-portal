import React from 'react';
import PropTypes from 'prop-types';
import { ProgressBar, Stack } from '@openedx/paragon';
import { defineMessages, useIntl } from '@edx/frontend-platform/i18n';

import { formatPrice } from './data';
import { BUDGET_STATUSES } from '../EnterpriseApp/data/constants';
import { isBudgetRetiredOrExpired } from './data/utils';

const messages = defineMessages({
  progressBarLabel: {
    id: 'learner.credit.management.budget.detail.progress.bar.label',
    defaultMessage: '{available} available of {limit} limit',
    description: 'Accessible name for the budget progress bar showing funds available against the total limit.',
  },
});

const BudgetDetail = ({
  available, utilized, limit, status,
}) => {
  const intl = useIntl();
  const currentProgressBarLimit = (available / limit) * 100;

  if (isBudgetRetiredOrExpired(status)) {
    return (
      <Stack className="border border-light-400 p-4">
        {/* h3, on the real page this renders under the plan/budget name (h2), so it must stay one level
            below that to keep the heading order valid (axe `heading-order`); `className="h4"` keeps the look. */}
        <h3 className="h4">Spent</h3>
        <Stack direction="horizontal" gap={4} className="mt-1">
          <span className="display-1 text-dark" data-testid="budget-detail-spent">{formatPrice(utilized)}</span>
          {status !== BUDGET_STATUSES.retired && (
            <span className="mt-auto small text-monospace" data-testid="budget-detail-unspent">
              Unspent {formatPrice(available)}
            </span>
          )}
        </Stack>
      </Stack>
    );
  }

  return (
    <Stack className="border border-light-400 p-4">
      {/* h3, not h4: see the comment on the "Spent" heading above for why. */}
      <h3 className="h4">Available</h3>
      <Stack direction="horizontal" gap={4} className="mt-1">
        <span className="display-1 text-dark" data-testid="budget-detail-available">{formatPrice(available)}</span>
        <span className="mt-auto small text-monospace" data-testid="budget-detail-utilized">
          Utilized {formatPrice(utilized)}
        </span>
      </Stack>
      <Stack gap={2} className="mt-3">
        {/* The accessible name has to go on the inner `role="progressbar"` element, which Paragon/react-bootstrap's
            top-level <ProgressBar> never forwards extra props to (anything besides a few known props lands on the
            outer, role-less wrapper div instead). react-bootstrap's documented "stacked" composition is the only
            way to reach that inner element, even with a single bar. */}
        <ProgressBar>
          <ProgressBar
            isChild
            now={currentProgressBarLimit}
            variant="info"
            aria-label={intl.formatMessage(messages.progressBarLabel, {
              available: formatPrice(available),
              limit: formatPrice(limit),
            })}
          />
        </ProgressBar>
        <span className="ml-auto small text-monospace" data-testid="budget-detail-limit">
          {formatPrice(limit)} limit
        </span>
      </Stack>
    </Stack>
  );
};

BudgetDetail.propTypes = {
  available: PropTypes.number.isRequired,
  utilized: PropTypes.number.isRequired,
  limit: PropTypes.number.isRequired,
  status: PropTypes.string.isRequired,
};

export default BudgetDetail;
