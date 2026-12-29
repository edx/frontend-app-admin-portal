import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import {
  Alert, Badge, Breadcrumb, Card, Container, Form, Skeleton, Stack, StatefulButton, Toast, useToggle,
} from '@openedx/paragon';
import { Error as ErrorIcon, Info } from '@openedx/paragon/icons';
import { FormattedMessage, useIntl } from '@edx/frontend-platform/i18n';

import NotFoundPage from '../../NotFoundPage';
import ConfirmationModal, { CONFIRM_BUTTON_STATES } from '../../ConfirmationModal';
import {
  formatDate, useBudgetDetailHeaderData, useIsMultiPlanFundingEnabled, useSubsidyAccessPolicy,
} from '../../learner-credit-management/data';
import BudgetDetail from '../../learner-credit-management/BudgetDetail';
import {
  canJoinMultiPlanPool,
  isMultiPlanFundingDisabledError,
  transformMultiPlanFundingPlan,
  useUpdateMultiPlanFunding,
} from './data/hooks';
import { MULTI_PLAN_FUNDING_TOUR_PREVIEW, useMultiPlanFundingTourPreview } from './data/tourPreview';
import MultiPlanFundingHelpLink from '../../learner-credit-management/MultiPlanFundingHelpLink';
import MultiPlanFundingConfirmPreview from './MultiPlanFundingConfirmPreview';
import { getMultiPlanFundingPlansPath, MULTI_PLAN_FUNDING_TOUR_TARGETS } from './constants';
import messages from './messages';

// Shares status and totals with the budget detail page (`useBudgetDetailHeaderData`, `BudgetDetail`) so the same
// budget can't show a different status badge or an opposite-filled progress bar depending on which page is open.
const PlanDetailsCard = ({ plan, policy }) => {
  const intl = useIntl();
  const {
    status, badgeVariant, term, date, budgetTotalSummary,
  } = useBudgetDetailHeaderData({ intl, subsidyAccessPolicy: policy });
  return (
    <Card className="mb-4">
      <Card.Section>
        <Stack direction="horizontal" className="justify-content-between align-items-start mb-3">
          {/* h3, not h2: BudgetDetail (below) renders its own h4 ("Available"/"Spent"), so this must stay one
              level above it to keep the heading order valid (axe `heading-order`). */}
          <h3 className="h3 mb-0">{plan.name}</h3>
          <Badge variant={badgeVariant}>{status}</Badge>
        </Stack>
        <p className="mb-1"><FormattedMessage {...messages.planDetails} /></p>
        <BudgetDetail
          available={budgetTotalSummary.available}
          utilized={budgetTotalSummary.utilized}
          limit={budgetTotalSummary.limit}
          status={status}
        />
        {date && (
          <p className="small mb-0 mt-2">{term} {formatDate(date, 'MMMM D, YYYY')}</p>
        )}
      </Card.Section>
    </Card>
  );
};

PlanDetailsCard.propTypes = {
  plan: PropTypes.shape({
    name: PropTypes.string.isRequired,
  }).isRequired,
  policy: PropTypes.shape({}).isRequired,
};

/**
 * Settings > Multi-plan funding > {plan} (ENT-12446). Lets an admin add a plan to, or remove it from, the
 * multi-plan pool. Adding asks for confirmation first; removing saves directly.
 */
const MultiPlanFundingPlanPage = ({ enterpriseId, enterpriseSlug }) => {
  const intl = useIntl();
  const { planId } = useParams();
  const isMultiPlanFundingEnabled = useIsMultiPlanFundingEnabled();
  const { data: policy, isLoading, isError } = useSubsidyAccessPolicy(isMultiPlanFundingEnabled ? planId : undefined);
  const updateMultiPlanFunding = useUpdateMultiPlanFunding(enterpriseId);
  const [isConfirmOpen, openConfirm, closeConfirm] = useToggle(false);
  const [isToastShown, setIsToastShown] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const { preview: tourPreview } = useMultiPlanFundingTourPreview();
  const tourPreviewStep = tourPreview?.planId === planId ? tourPreview.step : null;
  const isTourPreviewEnabled = tourPreviewStep === MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED;
  // Both previews stay mounted for every plan-page step and are only hidden, because Paragon's `Checkpoint`
  // looks up the previous step's target one render after the step changes and does not guard against it having
  // gone. Unmounting one as the tour steps off it throws on `getBoundingClientRect` of null.
  const isTourOnThisPlan = tourPreviewStep !== null;

  const savedValue = !!policy?.isMultiPlanEligible;
  const [isInPool, setIsInPool] = useState(savedValue);
  // `planId` is a dependency because React Router reuses this component across plans: without it an unsaved
  // toggle, or a confirmation left open on another plan, would carry over and be applied to this budget.
  // `isTourOnThisPlan` resets the switch when the admin tour leaves the plan, so flipping it during the tour
  // leaves nothing behind: the tour never changes a plan.
  useEffect(() => {
    setIsInPool(savedValue);
    setSaveError(null);
    closeConfirm();
  }, [savedValue, planId, closeConfirm, isTourOnThisPlan]);

  if (!isMultiPlanFundingEnabled) {
    return <NotFoundPage />;
  }

  const plansPath = getMultiPlanFundingPlansPath(enterpriseSlug);
  const breadcrumbs = (activeLabel) => (
    <Breadcrumb
      ariaLabel={intl.formatMessage(messages.breadcrumbPlans)}
      links={[{ label: intl.formatMessage(messages.breadcrumbPlans), to: plansPath }]}
      linkAs={Link}
      activeLabel={activeLabel}
      className="mb-4"
    />
  );

  if (isLoading) {
    return (
      <Container className="py-4" size="md">
        <Skeleton height={200} className="mb-4" />
        <Skeleton height={160} />
        <div className="sr-only"><FormattedMessage {...messages.loading} /></div>
      </Container>
    );
  }

  if (isError || !policy) {
    return (
      <Container className="py-4" size="md">
        {breadcrumbs('')}
        <Alert variant="danger" icon={ErrorIcon}>
          <FormattedMessage {...messages.planNotFound} />
        </Alert>
      </Container>
    );
  }

  // `planId` comes straight from the URL: without this check, an admin of multiple enterprises (or staff) could
  // open another customer's budget by UUID while viewing this customer's portal and change its pool status.
  if (policy.enterpriseCustomerUuid !== enterpriseId) {
    return <NotFoundPage />;
  }

  const plan = transformMultiPlanFundingPlan(policy);
  const canJoinPool = canJoinMultiPlanPool(policy);
  const hasChanges = isInPool !== savedValue;
  const isSaving = updateMultiPlanFunding.isLoading;

  const save = async (isMultiPlanEligible) => {
    setSaveError(null);
    try {
      await updateMultiPlanFunding.mutateAsync({ policyId: plan.id, isMultiPlanEligible });
      setIsToastShown(true);
    } catch (error) {
      setSaveError(isMultiPlanFundingDisabledError(error) ? messages.customerDisabledError : messages.saveError);
    } finally {
      closeConfirm();
    }
  };

  const handleSave = () => {
    if (isInPool) {
      openConfirm();
      return;
    }
    save(false);
  };

  return (
    <Container className="py-4" size="md">
      {breadcrumbs(plan.name)}
      <PlanDetailsCard plan={plan} policy={policy} />
      <Card className="mb-4">
        <Card.Section>
          <h3 className="h4 mb-3"><FormattedMessage {...messages.fundingSettingsHeading} /></h3>
          {saveError && (
            <Alert variant="danger" icon={ErrorIcon} className="mb-3">
              <FormattedMessage {...saveError} />
            </Alert>
          )}
          {canJoinPool || savedValue ? (
            <>
              <div id={MULTI_PLAN_FUNDING_TOUR_TARGETS.FUNDING_SWITCH}>
                <Form.Switch
                  className="mb-3 justify-content-between w-100"
                  checked={isInPool || isTourPreviewEnabled}
                  onChange={(e) => setIsInPool(e.target.checked)}
                  // Live during the tour, as step 2 invites the admin to flip it, except on the last step:
                  // there `checked` is forced on, so a live switch would not move when clicked.
                  disabled={isSaving || isTourPreviewEnabled}
                  isInline={false}
                >
                  <FormattedMessage {...messages.fundingSettingsSwitchLabel} />
                </Form.Switch>
              </div>
              <StatefulButton
                variant="primary"
                state={isSaving && !isConfirmOpen ? 'pending' : 'default'}
                labels={{
                  default: intl.formatMessage(messages.saveChanges),
                  pending: intl.formatMessage(messages.saving),
                }}
                disabledStates={['pending']}
                // Never during the tour: saving opens the real confirmation modal, whose focus trap would take
                // the keyboard away from the tour, and the tour must not change the plan.
                disabled={!hasChanges || isTourOnThisPlan}
                onClick={handleSave}
              />
            </>
          ) : (
            <p className="mb-0"><FormattedMessage {...messages.unavailableDescription} /></p>
          )}
        </Card.Section>
      </Card>
      {(savedValue || isTourOnThisPlan) && (
        <Alert
          variant="info"
          icon={Info}
          id={MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS}
          className={savedValue || isTourPreviewEnabled ? undefined : 'd-none'}
        >
          <Alert.Heading><FormattedMessage {...messages.howItWorksHeading} /></Alert.Heading>
          <p className="mb-2"><FormattedMessage {...messages.howItWorksBody} /></p>
          <MultiPlanFundingHelpLink label={<FormattedMessage {...messages.helpCenterLink} />} />
        </Alert>
      )}
      {isTourOnThisPlan && (
        <MultiPlanFundingConfirmPreview
          planName={plan.name}
          isHidden={tourPreviewStep !== MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM}
        />
      )}
      <ConfirmationModal
        isOpen={isConfirmOpen}
        title={intl.formatMessage(messages.confirmModalTitle)}
        body={<p><FormattedMessage {...messages.confirmModalBody} values={{ planName: plan.name }} /></p>}
        confirmButtonLabels={{
          [CONFIRM_BUTTON_STATES.default]: intl.formatMessage(messages.confirmModalEnable),
          [CONFIRM_BUTTON_STATES.pending]: intl.formatMessage(messages.saving),
        }}
        confirmButtonState={isSaving ? CONFIRM_BUTTON_STATES.pending : CONFIRM_BUTTON_STATES.default}
        cancelText={intl.formatMessage(messages.confirmModalCancel)}
        cancelDisabled={isSaving}
        onConfirm={() => save(true)}
        onClose={() => { setIsInPool(savedValue); closeConfirm(); }}
        hasCloseButton={false}
        isBlocking={isSaving}
      />
      <Toast show={isToastShown} onClose={() => setIsToastShown(false)}>
        {intl.formatMessage(messages.savedToast)}
      </Toast>
    </Container>
  );
};

MultiPlanFundingPlanPage.propTypes = {
  enterpriseId: PropTypes.string.isRequired,
  enterpriseSlug: PropTypes.string.isRequired,
};

const mapStateToProps = state => ({
  enterpriseId: state.portalConfiguration.enterpriseId,
  enterpriseSlug: state.portalConfiguration.enterpriseSlug,
});

export default connect(mapStateToProps)(MultiPlanFundingPlanPage);
