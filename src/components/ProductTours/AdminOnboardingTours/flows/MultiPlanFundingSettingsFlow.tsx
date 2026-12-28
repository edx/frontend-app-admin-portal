import { useEffect } from 'react';
import { useIntl } from '@edx/frontend-platform/i18n';
import { useLocation, useNavigate } from 'react-router-dom';

import { ADMIN_TOUR_EVENT_NAMES, MULTI_PLAN_FUNDING_SETTINGS_TARGETS } from '../constants';
import messages from '../messages';
import { TourStep } from '../../types';
import { configuration } from '../../../../config';
import { useSubsidyAccessPolicy } from '../../../learner-credit-management/data';
import { useMultiPlanFundingPlans } from '../../../settings/SettingsMultiPlanFundingTab/data/hooks';
import {
  MULTI_PLAN_FUNDING_TOUR_PREVIEW,
  MultiPlanFundingTourPreview,
  MultiPlanFundingTourPreviewStep,
  useMultiPlanFundingTourPreview,
} from '../../../settings/SettingsMultiPlanFundingTab/data/tourPreview';
import {
  getMultiPlanFundingPlanPath,
  getMultiPlanFundingPlansPath,
} from '../../../settings/SettingsMultiPlanFundingTab/constants';

interface MultiPlanFundingSettingsFlowProps {
  currentStep: number;
  enterpriseId: string;
  enterpriseSlug: string;
  handleAdvanceTour: (advanceEventName: string) => void;
  handleBackTour: (backEventName: string) => void;
  handleEndTour: (endEventName: string, flowUuid?: string) => void;
  setCurrentStep: (currentStep: number) => void;
  targetSelector?: string;
}

const FLOW_TARGETS: string[] = Object.values(MULTI_PLAN_FUNDING_SETTINGS_TARGETS);

// Step 1 is on the plans tab; steps 2-4 are on a plan's page.
const FIRST_PLAN_PAGE_STEP = 1;

/**
 * Settings > Multi-plan funding tour: the tab, then one plan's funding settings switch, confirmation dialog and
 * "How it works" note. Steps 3 and 4 are previews on the plan page; the tour never changes a plan's pool status.
 */
const useMultiPlanFundingSettingsFlow = ({
  currentStep,
  enterpriseId,
  enterpriseSlug,
  handleAdvanceTour,
  handleBackTour,
  handleEndTour,
  setCurrentStep,
  targetSelector,
}: MultiPlanFundingSettingsFlowProps): Array<TourStep> => {
  const intl = useIntl();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { setPreview } = useMultiPlanFundingTourPreview();
  const isFlowSelected = FLOW_TARGETS.includes(targetSelector as string);

  // Which page the tour is on decides the step, because `currentStep` cannot be trusted across a page change:
  // clearing the target unmounts `AdminOnboardingTours` (see `ProductTours`), so its `useState` is back to 0 on
  // the remount. The pathname, unlike `targetSelector`, is already correct on the render `navigate` causes, so
  // the step's real target is the one the delayed `setTarget` picks up.
  const isOnPlanPage = pathname.startsWith(`${getMultiPlanFundingPlansPath(enterpriseSlug)}/`);
  const activeStep = Math.max(currentStep, isOnPlanPage ? FIRST_PLAN_PAGE_STEP : 0);
  useEffect(() => {
    if (isFlowSelected && activeStep !== currentStep) {
      setCurrentStep(activeStep);
    }
  }, [activeStep, currentStep, isFlowSelected, setCurrentStep]);

  // The preview belongs to the plan page, so it is cleared as soon as the tour is anywhere else. Leaving by
  // browser Back or Forward never runs `ProductTours`' close handler, which would otherwise strand the plan
  // page rendering a floating confirmation card with no tour behind it.
  useEffect(() => {
    if (!isOnPlanPage) {
      setPreview(null);
    }
  }, [isOnPlanPage, setPreview]);

  // Tour a plan the admin could add to the pool, so the plan page renders the switch the tour points at.
  const { data: plans, isLoading: arePlansLoading } = useMultiPlanFundingPlans(
    enterpriseId,
    { enabled: isFlowSelected },
  );
  const tourPlan = plans?.find(plan => plan.canJoinPool && !plan.isMultiPlanEligible)
    || plans?.find(plan => plan.canJoinPool);
  // Loaded ahead of time so the plan page renders straight away when the tour moves to it.
  useSubsidyAccessPolicy(isFlowSelected ? tourPlan?.id : undefined);

  const keepGoing = intl.formatMessage(messages.multiPlanFundingKeepGoing);
  const done = intl.formatMessage(messages.multiPlanFundingDone);
  const onEnd = () => handleEndTour(
    ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_COMPLETED_EVENT_NAME,
    configuration.ADMIN_ONBOARDING_UUIDS.FLOW_MULTI_PLAN_FUNDING_UUID,
  );
  const advance = (preview: MultiPlanFundingTourPreview) => {
    setPreview(preview);
    handleAdvanceTour(ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_ADVANCE_EVENT_NAME);
  };
  const back = (preview: MultiPlanFundingTourPreview) => {
    setPreview(preview);
    handleBackTour(ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_BACK_EVENT_NAME);
  };

  const tabStep: TourStep = {
    target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}`,
    placement: 'bottom',
    title: intl.formatMessage(messages.multiPlanFundingTitle),
    body: intl.formatMessage(messages.multiPlanFundingStepOneBody),
  };

  // Only fall back to the single step once the plans are known. While they load there is no toured plan yet, and
  // returning one step would flash "1 of 1" with a Done button before settling on "1 of 4".
  if (!tourPlan && !arePlansLoading) {
    return [{ ...tabStep, endButtonText: done, onEnd }];
  }

  const previewOf = (step: MultiPlanFundingTourPreviewStep): MultiPlanFundingTourPreview => (
    tourPlan ? { planId: tourPlan.id, step } : null
  );
  const switchPreview = previewOf(MULTI_PLAN_FUNDING_TOUR_PREVIEW.SWITCH);
  const confirmPreview = previewOf(MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM);
  const enabledPreview = previewOf(MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED);

  const steps: Array<TourStep> = [
    {
      ...tabStep,
      advanceButtonText: keepGoing,
      onAdvance: () => {
        if (!tourPlan) {
          return;
        }
        navigate(getMultiPlanFundingPlanPath(enterpriseSlug, tourPlan.id));
        advance(switchPreview);
      },
    },
    {
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FUNDING_SWITCH}`,
      // Not 'right': the switch spans the card, so a right popover lands off-screen on 1280-1440px laptops.
      placement: 'top',
      title: intl.formatMessage(messages.multiPlanFundingStepTwoTitle),
      body: intl.formatMessage(messages.multiPlanFundingStepTwoBody),
      advanceButtonText: keepGoing,
      onAdvance: () => advance(confirmPreview),
      onBack: () => {
        navigate(getMultiPlanFundingPlansPath(enterpriseSlug));
        back(null);
      },
    },
    {
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.CONFIRM_ENABLE}`,
      // Not 'left': that covers the confirmation copy this step is explaining.
      placement: 'bottom',
      title: intl.formatMessage(messages.multiPlanFundingStepThreeTitle),
      body: intl.formatMessage(messages.multiPlanFundingStepThreeBody),
      advanceButtonText: keepGoing,
      onAdvance: () => advance(enabledPreview),
      onBack: () => back(switchPreview),
    },
    {
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.HOW_IT_WORKS}`,
      placement: 'top',
      title: intl.formatMessage(messages.multiPlanFundingStepFourTitle),
      body: intl.formatMessage(messages.multiPlanFundingStepFourBody),
      endButtonText: done,
      onBack: () => back(confirmPreview),
      onEnd,
    },
  ];

  // Paragon counts only checkpoints whose target is on the page, which would show "1 of 1" on each page instead
  // of "2 of 4". The other steps therefore borrow the current step's target. The current step keeps its own,
  // because `AdminOnboardingTours` reads it to decide which element to point at next.
  const anchor = steps[activeStep]?.target;
  if (!anchor) {
    return steps;
  }
  return steps.map((step, index) => (index === activeStep ? step : { ...step, target: anchor }));
};

export default useMultiPlanFundingSettingsFlow;
