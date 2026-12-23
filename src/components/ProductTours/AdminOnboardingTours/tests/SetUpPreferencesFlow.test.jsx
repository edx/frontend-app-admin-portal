import React from 'react';
import { renderHook } from '@testing-library/react';
import { IntlProvider } from '@edx/frontend-platform/i18n';
import messages from '../messages';
import SetUpPreferencesFlow from '../flows/SetUpPreferencesFlow';
import { TOUR_TARGETS } from '../../constants';
import { ADMIN_TOUR_EVENT_NAMES } from '../constants';
import { SubsidyRequestsContext } from '../../../subsidy-requests';

const mockFormatMessage = jest.fn((message) => message.defaultMessage || message.id || 'Mocked message');

jest.mock('@edx/frontend-platform/i18n', () => ({
  ...jest.requireActual('@edx/frontend-platform/i18n'),
  useIntl: () => ({
    formatMessage: mockFormatMessage,
  }),
}));

const mockHandleEndTour = jest.fn();

const renderWithMock = ({
  enableMultiPlanFunding = false,
  props = { handleEndTour: mockHandleEndTour },
} = {}) => {
  const wrapper = ({ children }) => (
    <IntlProvider locale="en" messages={{}}>
      <SubsidyRequestsContext.Provider value={{ subsidyRequestConfiguration: { enableMultiPlanFunding } }}>
        {children}
      </SubsidyRequestsContext.Provider>
    </IntlProvider>
  );
  return renderHook(() => SetUpPreferencesFlow(props), { wrapper });
};

const renderMultiPlanFundingTab = () => {
  const tab = document.createElement('span');
  tab.id = 'multi-plan-funding-settings-tab';
  document.body.appendChild(tab);
};

describe('useSetUpPreferencesFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('creates set up preferences flow with correct structure', () => {
    const { result } = renderWithMock();
    const flow = result.current;

    expect(flow).toHaveLength(1);
    expect(flow[0]).toMatchObject({
      target: `#${TOUR_TARGETS.SETTINGS_SIDEBAR}`,
      placement: 'right',
      body: messages.viewSetUpPreferences.defaultMessage,
    });
  });

  it('uses correct target selectors for set up preferences flow', () => {
    const { result } = renderWithMock();
    const flow = result.current;

    expect(flow[0].target).toBe(`#${TOUR_TARGETS.SETTINGS_SIDEBAR}`);
  });

  describe('multi-plan funding copy', () => {
    it('mentions Multi-plan funding in the existing step when the customer switch is on and the tab is rendered', () => {
      renderMultiPlanFundingTab();
      const { result } = renderWithMock({ enableMultiPlanFunding: true });
      const flow = result.current;

      expect(flow).toHaveLength(1);
      expect(flow[0].body).toBe(messages.viewSetUpPreferencesWithMultiPlanFunding.defaultMessage);
      expect(flow[0].body).toContain('Multi-plan funding');

      flow[0].onEnd();
      expect(mockHandleEndTour).toHaveBeenCalledTimes(1);
      expect(mockHandleEndTour.mock.calls[0][0]).toBe(ADMIN_TOUR_EVENT_NAMES.SET_UP_PREFERENCES_COMPLETED_EVENT_NAME);
    });

    // The step points at the Settings sidebar link, so it is normally built from another page, before the tab is
    // mounted. The copy must still match what the admin will find once they follow the step.
    it('mentions Multi-plan funding even when the tab is not in the DOM yet', () => {
      const { result } = renderWithMock({ enableMultiPlanFunding: true });
      const flow = result.current;

      expect(flow).toHaveLength(1);
      expect(flow[0].body).toBe(messages.viewSetUpPreferencesWithMultiPlanFunding.defaultMessage);
    });

    it('keeps the original copy when the customer switch is off', () => {
      const { result } = renderWithMock({ enableMultiPlanFunding: false });
      const flow = result.current;

      expect(flow).toHaveLength(1);
      expect(flow[0].body).toBe(messages.viewSetUpPreferences.defaultMessage);
    });
  });
});
