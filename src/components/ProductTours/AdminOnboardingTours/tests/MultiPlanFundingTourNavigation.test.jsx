import React, { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { IntlProvider } from '@edx/frontend-platform/i18n';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AdminOnboardingTours from '../AdminOnboardingTours';
import { MULTI_PLAN_FUNDING_SETTINGS_TARGETS } from '../constants';
import { MultiPlanFundingTourPreviewProvider } from '../../../settings/SettingsMultiPlanFundingTab/data/tourPreview';
import { useMultiPlanFundingPlans } from '../../../settings/SettingsMultiPlanFundingTab/data/hooks';
import { useSubsidyAccessPolicy } from '../../../learner-credit-management/data';
import useFetchCompletedOnboardingFlows from '../data/useFetchCompletedOnboardingFlows';
import { SubsidyRequestsContext } from '../../../subsidy-requests';
import { EnterpriseSubsidiesContext } from '../../../EnterpriseSubsidiesContext';

jest.mock('../../../settings/SettingsMultiPlanFundingTab/data/hooks', () => ({
  ...jest.requireActual('../../../settings/SettingsMultiPlanFundingTab/data/hooks'),
  useMultiPlanFundingPlans: jest.fn(),
}));
jest.mock('../../../learner-credit-management/data', () => ({
  ...jest.requireActual('../../../learner-credit-management/data'),
  useSubsidyAccessPolicy: jest.fn(),
}));
jest.mock('../data/useFetchCompletedOnboardingFlows', () => jest.fn());
jest.mock('../data/useHydrateAdminOnboardingData', () => jest.fn(() => ({
  data: { hasEnterpriseMembers: false, hasEnterpriseGroups: false },
})));
jest.mock('../../../EnterpriseSubsidiesContext/data/hooks', () => ({
  ...jest.requireActual('../../../EnterpriseSubsidiesContext/data/hooks'),
  useEnterpriseBudgets: jest.fn(() => ({ data: { budgets: [] } })),
}));
jest.mock('../../CheckpointOverlay', () => jest.fn(() => <div data-testid="checkpoint-overlay" />));

const SLUG = 'test-enterprise';
const PLAN_ID = 'plan-1';
const PLANS_PATH = `/${SLUG}/admin/settings/multi_plan_funding`;
const PLAN_PATH = `${PLANS_PATH}/${PLAN_ID}`;

const mockStore = configureStore([]);

/** The settings tab page: renders the tab the first step points at. */
const PlansPage = () => (
  <div>
    <div id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.TAB}>Multi-plan funding</div>
    <div id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.PLANS_TABLE}>Plans</div>
  </div>
);

/** The plan page: no settings tab bar, which is what makes the tour's targets page-specific. */
const PlanPage = () => (
  <div>
    <div id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.FUNDING_SWITCH}>Funding settings</div>
    <div id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.CONFIRM_ENABLE}>Enable</div>
    <div id={MULTI_PLAN_FUNDING_SETTINGS_TARGETS.HOW_IT_WORKS}>How it works</div>
  </div>
);

/** Mirrors `ProductTours`: the tour unmounts whenever the target is cleared. */
const Harness = () => {
  const [target, setTarget] = useState(MULTI_PLAN_FUNDING_SETTINGS_TARGETS.PLANS_TABLE);
  return target ? (
    <AdminOnboardingTours
      isOpen
      onClose={jest.fn()}
      setTarget={setTarget}
      targetSelector={target}
    />
  ) : null;
};

const renderTour = () => {
  const store = mockStore({
    portalConfiguration: {
      enterpriseSlug: SLUG,
      enterpriseId: 'enterprise-uuid',
      enablePortalLearnerCreditManagementScreen: true,
      enterpriseFeatures: {},
    },
    enterpriseCustomerAdmin: { uuid: 'admin-uuid' },
  });
  return render(
    <IntlProvider locale="en">
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Provider store={store}>
          <MemoryRouter initialEntries={[PLANS_PATH]}>
            <SubsidyRequestsContext.Provider value={{ subsidyRequestConfiguration: {} }}>
              <EnterpriseSubsidiesContext.Provider value={{}}>
                <MultiPlanFundingTourPreviewProvider>
                  <Routes>
                    <Route path={PLANS_PATH} element={<PlansPage />} />
                    <Route path={PLAN_PATH} element={<PlanPage />} />
                  </Routes>
                  <Harness />
                </MultiPlanFundingTourPreviewProvider>
              </EnterpriseSubsidiesContext.Provider>
            </SubsidyRequestsContext.Provider>
          </MemoryRouter>
        </Provider>
      </QueryClientProvider>
    </IntlProvider>,
  );
};

describe('multi-plan funding tour navigation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ advanceTimers: true });
    useFetchCompletedOnboardingFlows.mockReturnValue({ data: undefined, refetch: jest.fn() });
    useSubsidyAccessPolicy.mockReturnValue({ data: undefined });
    useMultiPlanFundingPlans.mockReturnValue({
      data: [{
        id: PLAN_ID, name: 'QA budget A', canJoinPool: true, isMultiPlanEligible: false,
      }],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /** Advancing leaves the page, so the tour unmounts and is restored ~200ms later. */
  const advance = async (user, name) => {
    await user.click(screen.getByRole('button', { name }));
    jest.advanceTimersByTime(400);
  };

  it('walks all four steps across the page change', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    renderTour();

    expect(await screen.findByText('1 of 4')).toBeInTheDocument();

    await advance(user, 'Keep going');
    await waitFor(() => expect(screen.getByText('2 of 4')).toBeInTheDocument());

    await advance(user, 'Keep going');
    await waitFor(() => expect(screen.getByText('3 of 4')).toBeInTheDocument());

    await advance(user, 'Keep going');
    await waitFor(() => expect(screen.getByText('4 of 4')).toBeInTheDocument());

    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('steps back from the plan page to the tab', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    renderTour();

    expect(await screen.findByText('1 of 4')).toBeInTheDocument();
    await advance(user, 'Keep going');
    await waitFor(() => expect(screen.getByText('2 of 4')).toBeInTheDocument());

    await advance(user, 'Back');
    await waitFor(() => expect(screen.getByText('1 of 4')).toBeInTheDocument());
  });
});
