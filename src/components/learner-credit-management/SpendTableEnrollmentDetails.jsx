import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { Stack, Hyperlink } from '@openedx/paragon';
import { getConfig } from '@edx/frontend-platform';
import { defineMessages, useIntl } from '@edx/frontend-platform/i18n';
import { sendEnterpriseTrackEvent } from '@2uinc/frontend-enterprise-utils';

import EmailAddressTableCell from './EmailAddressTableCell';
import {
  formatDate,
  formatPrice,
  getSplitFundingBreakdown,
  useBudgetId,
  useIsMultiPlanFundingEnabled,
  useSubsidyAccessPolicyNames,
} from './data';
import EVENT_NAMES from '../../eventTracking';

const messages = defineMessages({
  splitFundingNote: {
    id: 'lcm.budget.detail.page.spent.table.split.funding.note',
    defaultMessage: 'Split-funded: {fundingSources}.',
    description: 'Note on a Spent table row whose enrollment was paid for by more than one budget. {fundingSources} is a locale-formatted list such as "$60.00 from this budget and $40.00 from Marketing budget".',
  },
  currentBudgetSource: {
    id: 'lcm.budget.detail.page.spent.table.split.funding.note.current.budget',
    defaultMessage: '{amount} from this budget',
    description: 'Part of the split-funded note: the amount paid by the budget whose Spent table is being viewed',
  },
  otherBudgetSource: {
    id: 'lcm.budget.detail.page.spent.table.split.funding.note.other.budget',
    defaultMessage: '{amount} from {budgetName}',
    description: 'Part of the split-funded note: the amount paid by another budget, followed by that budget\'s name',
  },
  refundedSource: {
    id: 'lcm.budget.detail.page.spent.table.split.funding.note.refunded',
    defaultMessage: '{fundingSource} (refunded)',
    description: 'Marks one part of the split-funded note whose amount was refunded to its budget',
  },
  unknownBudgetName: {
    id: 'lcm.budget.detail.page.spent.table.split.funding.note.unknown.budget',
    defaultMessage: 'another budget',
    description: 'Fallback in the split-funded note when the name of a contributing budget is unavailable',
  },
});

const SplitFundingNote = ({ breakdown }) => {
  const intl = useIntl();
  const { subsidyAccessPolicyId } = useBudgetId();
  const budgetNamesById = useSubsidyAccessPolicyNames(breakdown.legs.map(leg => leg.subsidyAccessPolicyUuid));

  const isCurrentBudget = leg => leg.subsidyAccessPolicyUuid === subsidyAccessPolicyId;
  // List this budget's share first, so the note reads "...from this budget and ...from <other budget>".
  const orderedLegs = [
    ...breakdown.legs.filter(isCurrentBudget),
    ...breakdown.legs.filter(leg => !isCurrentBudget(leg)),
  ];
  const fundingSources = orderedLegs
    .map(leg => {
      const amount = formatPrice(leg.amount, { minimumFractionDigits: 2 });
      const fundingSource = isCurrentBudget(leg)
        ? intl.formatMessage(messages.currentBudgetSource, { amount })
        : intl.formatMessage(messages.otherBudgetSource, {
          amount,
          budgetName: budgetNamesById[leg.subsidyAccessPolicyUuid] || intl.formatMessage(messages.unknownBudgetName),
        });
      return leg.reversed ? intl.formatMessage(messages.refundedSource, { fundingSource }) : fundingSource;
    });

  return (
    <div className="x-small text-gray-700" data-testid="spent-split-funding-note">
      {intl.formatMessage(messages.splitFundingNote, {
        fundingSources: intl.formatList(fundingSources, { type: 'conjunction' }),
      })}
    </div>
  );
};

SplitFundingNote.propTypes = {
  breakdown: PropTypes.shape({
    legs: PropTypes.arrayOf(PropTypes.shape({
      subsidyAccessPolicyUuid: PropTypes.string,
      amount: PropTypes.number.isRequired,
      reversed: PropTypes.bool,
    })).isRequired,
  }).isRequired,
};

const SpendTableEnrollmentDetailsContents = ({
  row,
  enableLearnerPortal,
  enterpriseSlug,
  enterpriseId,
}) => {
  const isMultiPlanFundingEnabled = useIsMultiPlanFundingEnabled();
  const splitFundingBreakdown = isMultiPlanFundingEnabled ? getSplitFundingBreakdown(row.original.splitFunding) : null;

  return (
    <Stack gap={1}>
      {row.original.reversal && (
        <div className="text-success font-weight-bold text-uppercase x-small">
          Refunded on {formatDate(row.original.reversal.created)}
        </div>
      )}
      <EmailAddressTableCell
        tableId="spent"
        userEmail={row.original.userEmail}
        enterpriseEnrollmentId={row.original.enterpriseEnrollmentId}
        fulfillmentIdentifier={row.original.fulfillmentIdentifier}
      />
      <div>
        {(enableLearnerPortal && row.original.courseKey) ? (
          <Hyperlink
            className="x-small"
            destination={`${getConfig().ENTERPRISE_LEARNER_PORTAL_URL}/${enterpriseSlug}/course/${row.original.courseKey}`}
            onClick={() => {
              sendEnterpriseTrackEvent(
                enterpriseId,
                EVENT_NAMES.LEARNER_CREDIT_MANAGEMENT.BUDGET_DETAILS_SPENT_DATATABLE_VIEW_COURSE,
                {
                  courseKey: row.original.courseKey,
                  courseListPriceInCents: row.original.courseListPrice * 100,
                },
              );
            }}
            target="_blank"
            isInline
          >
            {row.original.courseTitle || 'View course'}
          </Hyperlink>
        ) : (
          <span className="x-small text-light-900">{row.original.courseTitle}</span>
        )}
      </div>
      {splitFundingBreakdown && <SplitFundingNote breakdown={splitFundingBreakdown} />}
    </Stack>
  );
};

const rowPropType = PropTypes.shape({
  original: PropTypes.shape({
    uuid: PropTypes.string.isRequired,
    courseKey: PropTypes.string.isRequired,
    courseTitle: PropTypes.string,
    courseListPrice: PropTypes.number,
    userEmail: PropTypes.string,
    enterpriseEnrollmentId: PropTypes.number,
    fulfillmentIdentifier: PropTypes.string,
    reversal: PropTypes.shape({
      created: PropTypes.string,
    }),
    splitFunding: PropTypes.shape({
      totalQuantity: PropTypes.number,
      legs: PropTypes.arrayOf(PropTypes.shape({
        legOrder: PropTypes.number,
        subsidyAccessPolicyUuid: PropTypes.string,
        quantity: PropTypes.number,
        reversed: PropTypes.bool,
      })),
    }),
  }).isRequired,
}).isRequired;

const mapStateToProps = state => ({
  enableLearnerPortal: state.portalConfiguration.enableLearnerPortal,
  enterpriseSlug: state.portalConfiguration.enterpriseSlug,
  enterpriseId: state.portalConfiguration.enterpriseId,
});

const ConnectedSpendTableEnrollmentDetailsContents = connect(mapStateToProps)(SpendTableEnrollmentDetailsContents);

SpendTableEnrollmentDetailsContents.propTypes = {
  row: rowPropType,
  enableLearnerPortal: PropTypes.bool.isRequired,
  enterpriseSlug: PropTypes.string.isRequired,
  enterpriseId: PropTypes.string.isRequired,
};

const SpendTableEnrollmentDetails = ({ row }) => <ConnectedSpendTableEnrollmentDetailsContents row={row} />;

SpendTableEnrollmentDetails.propTypes = {
  row: rowPropType,
};

export default SpendTableEnrollmentDetails;
