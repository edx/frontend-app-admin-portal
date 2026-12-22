import MultiPlanFundingSettingsFlow from '../flows/MultiPlanFundingSettingsFlow';
import { ADMIN_TOUR_EVENT_NAMES, MULTI_PLAN_FUNDING_SETTINGS_TARGETS } from '../constants';
import messages from '../messages';
import { configuration } from '../../../../config';

const mockFormatMessage = jest.fn((message) => message.defaultMessage || message.id || 'Mocked message');

jest.mock('@edx/frontend-platform/i18n', () => ({
  ...jest.requireActual('@edx/frontend-platform/i18n'),
  useIntl: () => ({
    formatMessage: mockFormatMessage,
  }),
}));

const mockHandleAdvanceTour = jest.fn();
const mockHandleBackTour = jest.fn();
const mockHandleEndTour = jest.fn();

const buildFlow = () => MultiPlanFundingSettingsFlow({
  handleAdvanceTour: mockHandleAdvanceTour,
  handleBackTour: mockHandleBackTour,
  handleEndTour: mockHandleEndTour,
});

describe('MultiPlanFundingSettingsFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates the multi-plan funding flow with the correct structure', () => {
    const flow = buildFlow();

    expect(flow).toHaveLength(4);

    expect(flow[0]).toMatchObject({
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.PLANS_TABLE}`,
      placement: 'top',
      title: messages.multiPlanFundingTitle.defaultMessage,
      body: messages.multiPlanFundingStepOneBody.defaultMessage,
    });

    expect(flow[1]).toMatchObject({
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FIRST_ACTION}`,
      placement: 'left',
      body: messages.multiPlanFundingStepTwoBody.defaultMessage,
    });

    expect(flow[2]).toMatchObject({
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.POOL_STATUS_HEADER}`,
      placement: 'top',
      body: messages.multiPlanFundingStepThreeBody.defaultMessage,
    });

    expect(flow[3]).toMatchObject({
      target: `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB_DESCRIPTION}`,
      placement: 'bottom',
      body: messages.multiPlanFundingStepFourBody.defaultMessage,
    });
  });

  it('only offers Back after the first step and Advance before the last', () => {
    const flow = buildFlow();

    expect(flow[0]).toHaveProperty('onAdvance');
    expect(flow[0].onBack).toBeUndefined();

    expect(flow[1]).toHaveProperty('onAdvance');
    expect(flow[1]).toHaveProperty('onBack');

    expect(flow[2]).toHaveProperty('onAdvance');
    expect(flow[2]).toHaveProperty('onBack');

    expect(flow[3]).toHaveProperty('onBack');
    expect(flow[3]).toHaveProperty('onEnd');
    expect(flow[3].onAdvance).toBeUndefined();
  });

  it('tracks advancing with the multi-plan funding advance event', () => {
    const flow = buildFlow();

    flow[0].onAdvance();

    expect(mockHandleAdvanceTour).toHaveBeenCalledTimes(1);
    expect(mockHandleAdvanceTour).toHaveBeenCalledWith(
      ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_ADVANCE_EVENT_NAME,
    );
  });

  it('tracks going back with the multi-plan funding back event', () => {
    const flow = buildFlow();

    flow[1].onBack();

    expect(mockHandleBackTour).toHaveBeenCalledTimes(1);
    expect(mockHandleBackTour).toHaveBeenCalledWith(
      ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_BACK_EVENT_NAME,
    );
  });

  it('completes the flow against its own onboarding UUID so the checklist item is marked done', () => {
    const flow = buildFlow();

    flow[3].onEnd();

    expect(mockHandleEndTour).toHaveBeenCalledTimes(1);
    expect(mockHandleEndTour).toHaveBeenCalledWith(
      ADMIN_TOUR_EVENT_NAMES.MULTI_PLAN_FUNDING_COMPLETED_EVENT_NAME,
      configuration.ADMIN_ONBOARDING_UUIDS.FLOW_MULTI_PLAN_FUNDING_UUID,
    );
  });

  it('keeps every step pointed at a distinct target, in checkpoint order', () => {
    const flow = buildFlow();
    const targets = flow.map(step => step.target);

    expect(targets).toEqual([
      `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.PLANS_TABLE}`,
      `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FIRST_ACTION}`,
      `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.POOL_STATUS_HEADER}`,
      `#${MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB_DESCRIPTION}`,
    ]);
    expect(new Set(targets).size).toBe(targets.length);
  });
});
