import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import useMultiPlanFundingSettingsFlow from '../flows/MultiPlanFundingSettingsFlow';
import { ADMIN_TOUR_EVENT_NAMES, MULTI_PLAN_FUNDING_SETTINGS_TARGETS } from '../constants';
import messages from '../messages';
import { configuration } from '../../../../config';
import { useSubsidyAccessPolicy } from '../../../learner-credit-management/data';
import { useMultiPlanFundingPlans } from '../../../settings/SettingsMultiPlanFundingTab/data/hooks';
import {
  MULTI_PLAN_FUNDING_TOUR_PREVIEW,
  MultiPlanFundingTourPreviewContext,
} from '../../../settings/SettingsMultiPlanFundingTab/data/tourPreview';

const mockFormatMessage = jest.fn((message) => message.defaultMessage || message.id || 'Mocked message');
const mockNavigate = jest.fn();

jest.mock('@edx/frontend-platform/i18n', () => ({
  ...jest.requireActual('@edx/frontend-platform/i18n'),
  useIntl: () => ({
    formatMessage: mockFormatMessage,
  }),
}));
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));
jest.mock('../../../learner-credit-management/data', () => ({
  ...jest.requireActual('../../../learner-credit-management/data'),
  useSubsidyAccessPolicy: jest.fn(),
}));
jest.mock('../../../settings/SettingsMultiPlanFundingTab/data/hooks', () => ({
  ...jest.requireActual('../../../settings/SettingsMultiPlanFundingTab/data/hooks'),
  useMultiPlanFundingPlans: jest.fn(),
}));

const ENTERPRISE_ID = 'test-enterprise-uuid';
const ENTERPRISE_SLUG = 'test-enterprise';
const mockHandleAdvanceTour = jest.fn();
const mockHandleBackTour = jest.fn();
const mockHandleEndTour = jest.fn();
const mockSetPreview = jest.fn();
const mockSetCurrentStep = jest.fn();

const plan = (id, overrides = {}) => ({
  id, name: id, canJoinPool: true, isMultiPlanEligible: false, ...overrides,
});
const PLAN_PAGE = (planId) => `/${ENTERPRISE_SLUG}/admin/settings/multi_plan_funding/${planId}`;

const PLANS_PAGE = `/${ENTERPRISE_SLUG}/admin/settings/multi_plan_funding`;

const renderFlow = ({
  plans = [plan('plan-1')],
  currentStep = 0,
  targetSelector = MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB,
  pathname = PLANS_PAGE,
} = {}) => {
  useMultiPlanFundingPlans.mockReturnValue({ data: plans });
  const wrapper = ({ children }) => (
    <MemoryRouter initialEntries={[pathname]}>
      <MultiPlanFundingTourPreviewContext.Provider value={{ preview: null, setPreview: mockSetPreview }}>
        {children}
      </MultiPlanFundingTourPreviewContext.Provider>
    </MemoryRouter>
  );
  const { result } = renderHook(() => useMultiPlanFundingSettingsFlow({
    currentStep,
    enterpriseId: ENTERPRISE_ID,
    enterpriseSlug: ENTERPRISE_SLUG,
    handleAdvanceTour: mockHandleAdvanceTour,
    handleBackTour: mockHandleBackTour,
    handleEndTour: mockHandleEndTour,
    setCurrentStep: mockSetCurrentStep,
    targetSelector,
  }), { wrapper });
  return result.current;
};

describe('useMultiPlanFundingSettingsFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('walks the tab, the plan switch, the confirmation and "How it works", with the designed copy', () => {
    const flow = renderFlow();

    expect(flow).toHaveLength(4);
    expect(flow[0]).toMatchObject({
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}`,
      placement: 'bottom',
      title: messages.multiPlanFundingTitle.defaultMessage,
      body: messages.multiPlanFundingStepOneBody.defaultMessage,
      advanceButtonText: 'Keep going',
    });
    expect(flow[1]).toMatchObject({
      placement: 'right',
      title: 'Add a plan to the pool',
      body: messages.multiPlanFundingStepTwoBody.defaultMessage,
      advanceButtonText: 'Keep going',
    });
    expect(flow[2]).toMatchObject({
      placement: 'left',
      title: 'Confirm before it\'s live',
      body: messages.multiPlanFundingStepThreeBody.defaultMessage,
      advanceButtonText: 'Keep going',
    });
    expect(flow[3]).toMatchObject({
      placement: 'top',
      title: 'You\'re all set',
      body: messages.multiPlanFundingStepFourBody.defaultMessage,
      endButtonText: 'Done',
    });
  });

  it.each([
    [1, MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FUNDING_SWITCH],
    [2, MULTI_PLAN_FUNDING_SETTINGS_TARGETS.CONFIRM_ENABLE],
    [3, MULTI_PLAN_FUNDING_SETTINGS_TARGETS.HOW_IT_WORKS],
  ])('keeps step %i on its own target and the rest counted alongside it', (currentStep, target) => {
    const flow = renderFlow({ currentStep, pathname: PLAN_PAGE('plan-1') });

    expect(flow).toHaveLength(4);
    expect(flow[currentStep].target).toBe(`#${target}`);
    // The rest borrow it so Paragon doesn't drop them for being on another page.
    flow.forEach(step => expect(step.target).toBe(`#${target}`));
  });

  it('resumes on the plan page when the tour remounts with the step reset', () => {
    // Clearing the target unmounts the tour, so currentStep is back to 0 on a page it does not belong to.
    const flow = renderFlow({ currentStep: 0, pathname: PLAN_PAGE('plan-1') });

    expect(mockSetCurrentStep).toHaveBeenCalledWith(1);
    expect(flow[1].target).toBe(`#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FUNDING_SWITCH}`);
    // Never the settings tab, which the plan page does not render.
    flow.forEach(step => expect(step.target).not.toBe(`#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}`));
  });

  it('leaves the step alone on the plans tab', () => {
    const flow = renderFlow({ currentStep: 0 });

    expect(mockSetCurrentStep).not.toHaveBeenCalled();
    flow.forEach(step => expect(step.target).toBe(`#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}`));
  });

  it('only offers Back after the first step and Done on the last', () => {
    const flow = renderFlow();

    expect(flow[0].onBack).toBeUndefined();
    [1, 2, 3].forEach(index => expect(flow[index]).toHaveProperty('onBack'));
    [0, 1, 2].forEach(index => expect(flow[index]).toHaveProperty('onAdvance'));
    expect(flow[3].onAdvance).toBeUndefined();
    expect(flow[3]).toHaveProperty('onEnd');
  });

  it('opens the toured plan from the tab step', () => {
    renderFlow()[0].onAdvance();

    expect(mockNavigate).toHaveBeenCalledWith(PLAN_PAGE('plan-1'));
    // Marks the tour as being on the plan page, which keeps both previews mounted for every plan-page step.
    expect(mockSetPreview).toHaveBeenCalledWith({
      planId: 'plan-1', step: MULTI_PLAN_FUNDING_TOUR_PREVIEW.SWITCH,
    });
    expect(mockHandleAdvanceTour).toHaveBeenCalledWith(ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_ADVANCE_EVENT_NAME);
  });

  it('returns to the plans tab when going back from the switch step', () => {
    renderFlow({ currentStep: 1 })[1].onBack();

    expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/settings/multi_plan_funding`);
    expect(mockSetPreview).toHaveBeenCalledWith(null);
    expect(mockHandleBackTour).toHaveBeenCalledWith(ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_BACK_EVENT_NAME);
  });

  it.each([
    ['advancing to the confirmation', 1, 'onAdvance', MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM],
    ['advancing to "How it works"', 2, 'onAdvance', MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED],
    ['going back to the confirmation', 3, 'onBack', MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM],
  ])('previews the plan page when %s, without saving', (_, currentStep, handler, step) => {
    renderFlow({ currentStep })[currentStep][handler]();

    expect(mockSetPreview).toHaveBeenCalledWith({ planId: 'plan-1', step });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('returns to the switch preview when going back from the confirmation', () => {
    renderFlow({ currentStep: 2, pathname: PLAN_PAGE('plan-1') })[2].onBack();

    expect(mockSetPreview).toHaveBeenCalledWith({
      planId: 'plan-1', step: MULTI_PLAN_FUNDING_TOUR_PREVIEW.SWITCH,
    });
  });

  it('completes the flow against its own onboarding UUID so the checklist item is marked done', () => {
    renderFlow({ currentStep: 3 })[3].onEnd();

    expect(mockHandleEndTour).toHaveBeenCalledWith(
      ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_COMPLETED_EVENT_NAME,
      configuration.ADMIN_ONBOARDING_UUIDS.FLOW_MULTI_PLAN_FUNDING_UUID,
    );
  });

  it('tours a plan that can join the pool, preferring one not in it yet', () => {
    renderFlow({
      plans: [
        plan('unavailable', { canJoinPool: false }),
        plan('in-pool', { isMultiPlanEligible: true }),
        plan('not-in-pool'),
      ],
    })[0].onAdvance();

    expect(mockNavigate).toHaveBeenCalledWith(PLAN_PAGE('not-in-pool'));
    expect(useSubsidyAccessPolicy).toHaveBeenLastCalledWith('not-in-pool');
  });

  it('falls back to a plan already in the pool', () => {
    renderFlow({ plans: [plan('in-pool', { isMultiPlanEligible: true })] })[0].onAdvance();

    expect(mockNavigate).toHaveBeenCalledWith(PLAN_PAGE('in-pool'));
  });

  it('ends on the tab step when no plan can join the pool', () => {
    const flow = renderFlow({ plans: [plan('unavailable', { canJoinPool: false })] });

    expect(flow).toHaveLength(1);
    expect(flow[0]).toMatchObject({ target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}`, endButtonText: 'Done' });
    flow[0].onEnd();
    expect(mockHandleEndTour).toHaveBeenCalledTimes(1);
  });

  it('does not load plans while another tour flow is selected', () => {
    renderFlow({ targetSelector: 'learner-progress-sidebar' });

    expect(useMultiPlanFundingPlans).toHaveBeenCalledWith(ENTERPRISE_ID, { enabled: false });
    expect(useSubsidyAccessPolicy).toHaveBeenLastCalledWith(undefined);
  });

  // Leaving the plan page by browser Back or Forward never runs `ProductTours`' close handler, so without
  // this the plan page would be left rendering a floating confirmation card with no tour behind it.
  it('clears the preview whenever the tour is not on a plan page', () => {
    renderFlow({ currentStep: 2, pathname: PLANS_PAGE });

    expect(mockSetPreview).toHaveBeenCalledWith(null);
  });

  it('leaves the preview alone while the tour is on the plan page', () => {
    renderFlow({ currentStep: 2, pathname: PLAN_PAGE('plan-1') });

    expect(mockSetPreview).not.toHaveBeenCalled();
  });
});
