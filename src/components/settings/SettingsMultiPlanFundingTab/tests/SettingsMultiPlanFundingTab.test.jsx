import React, { useState } from 'react';
import {
  act, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import {
  MemoryRouter, Route, Routes, useNavigate,
} from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { IntlProvider } from '@edx/frontend-platform/i18n';
import dayjs from 'dayjs';

import SettingsMultiPlanFundingTab from '..';
import MultiPlanFundingPlanPage from '../MultiPlanFundingPlanPage';
import EnterpriseAccessApiService from '../../../../data/services/EnterpriseAccessApiService';
import { SubsidyRequestsContext } from '../../../subsidy-requests';
import { MULTI_PLAN_FUNDING_TOUR_PREVIEW, MultiPlanFundingTourPreviewContext } from '../data/tourPreview';
import { MULTI_PLAN_FUNDING_TOUR_TARGETS } from '../constants';
import { queryClient } from '../../../test/testUtils';
import { configuration } from '../../../../config';
import { accessibilitySettings } from '../../../../../tests/accessibility-settings';

jest.mock('../../../../data/services/EnterpriseAccessApiService');
jest.mock('@edx/frontend-platform/logging', () => ({ logError: jest.fn(), logInfo: jest.fn() }));

const mockStore = configureMockStore([thunk]);
const enterpriseId = 'test-enterprise-uuid';
const enterpriseSlug = 'test-enterprise';
const HELP_CENTER_URL = 'https://help.example.com/multi-plan-funding';
const future = dayjs().add(1, 'year').toISOString();
const past = dayjs().subtract(1, 'year').toISOString();

const makePolicy = (overrides = {}) => ({
  uuid: 'a1b2c3d4-0000-4000-8000-000000000001',
  enterprise_customer_uuid: enterpriseId,
  display_name: 'Lakshy Team BNR',
  policy_type: 'PerLearnerSpendCreditAccessPolicy',
  bnr_enabled: false,
  retired: false,
  active: true,
  is_multi_plan_eligible: false,
  subsidy_active_datetime: past,
  subsidy_expiration_datetime: future,
  spend_limit: 4000000,
  aggregates: { spend_available_usd: 23791, amount_redeemed_usd: 209, amount_allocated_usd: 0 },
  ...overrides,
});

const inPoolPolicy = makePolicy({
  uuid: 'a1b2c3d4-0000-4000-8000-000000000002', display_name: 'ACME - LC - 2026', is_multi_plan_eligible: true,
});
const assignmentPolicy = makePolicy({
  uuid: 'a1b2c3d4-0000-4000-8000-000000000003',
  display_name: 'Assignment budget',
  policy_type: 'AssignedLearnerCreditAccessPolicy',
});

// Lets a test end the tour part-way, as `ProductTours` does by clearing the preview.
const tourPreviewControls = {};
const TestTourPreview = ({ initialPreview, children }) => { // eslint-disable-line react/prop-types
  const [preview, setPreview] = useState(initialPreview);
  tourPreviewControls.setPreview = setPreview;
  return (
    <MultiPlanFundingTourPreviewContext.Provider value={{ preview, setPreview }}>
      {children}
    </MultiPlanFundingTourPreviewContext.Provider>
  );
};

const renderWithProviders = (ui, {
  initialEntries = ['/'],
  path = '/',
  enableMultiPlanFunding = true,
  tourPreview = null,
} = {}) => {
  const store = mockStore({
    portalConfiguration: {
      enterpriseId,
      enterpriseSlug,
    },
  });
  return render(
    <IntlProvider locale="en">
      <QueryClientProvider client={queryClient()}>
        <Provider store={store}>
          <SubsidyRequestsContext.Provider value={{ subsidyRequestConfiguration: { enableMultiPlanFunding } }}>
            <TestTourPreview initialPreview={tourPreview}>
              <MemoryRouter initialEntries={initialEntries}>
                <Routes>
                  <Route path={path} element={ui} />
                  <Route path="*" element={<div>Other page</div>} />
                </Routes>
              </MemoryRouter>
            </TestTourPreview>
          </SubsidyRequestsContext.Provider>
        </Provider>
      </QueryClientProvider>
    </IntlProvider>,
  );
};

describe('<SettingsMultiPlanFundingTab />', () => {
  const originalHelpCenterUrl = configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL = HELP_CENTER_URL;
  });

  afterAll(() => {
    configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL = originalHelpCenterUrl;
  });

  const renderTab = () => renderWithProviders(
    <SettingsMultiPlanFundingTab enterpriseId={enterpriseId} enterpriseSlug={enterpriseSlug} />,
  );

  it('shows a loading state while plans load', () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockReturnValue(new Promise(() => {}));
    renderTab();
    expect(screen.getByText('Plans')).toBeInTheDocument();
    // Paragon's DataTable renders its own spinner (with screen-reader text) while `isLoading` is true.
    expect(screen.getByTestId('data-table-spinner')).toBeInTheDocument();
    expect(screen.queryByText('Lakshy Team BNR')).not.toBeInTheDocument();
    expect(screen.queryByText('No active learner credit plans found.')).not.toBeInTheDocument();
  });

  it('shows an empty state when the customer has no active learner credit plans', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockResolvedValue({ data: { results: [] } });
    renderTab();

    expect(await screen.findByText('No active learner credit plans found.')).toBeInTheDocument();
    expect(screen.queryByTestId('data-table-spinner')).not.toBeInTheDocument();
    expect(screen.queryByText(/We couldn’t load your learner credit plans/)).not.toBeInTheDocument();
  });

  it('lists plans with their pool status and links to their funding settings', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockResolvedValue({
      data: { results: [makePolicy(), inPoolPolicy, assignmentPolicy] },
    });
    renderTab();

    expect(await screen.findByText('Lakshy Team BNR')).toBeInTheDocument();
    expect(EnterpriseAccessApiService.listSubsidyAccessPolicies).toHaveBeenCalledWith(enterpriseId, { page: 1 });

    const rowFor = (name) => screen.getByText(name).closest('tr');
    expect(within(rowFor('Lakshy Team BNR')).getByText('Not in Pool')).toBeInTheDocument();
    expect(within(rowFor('Lakshy Team BNR')).getByText('$23,791')).toBeInTheDocument();
    expect(within(rowFor('ACME - LC - 2026')).getByText('In Pool')).toBeInTheDocument();
    expect(within(rowFor('Assignment budget')).getByText('Unavailable')).toBeInTheDocument();

    const settingsLink = screen.getByRole('link', { name: 'Funding settings for Lakshy Team BNR' });
    expect(settingsLink).toHaveAttribute(
      'href',
      `/${enterpriseSlug}/admin/settings/multi_plan_funding/a1b2c3d4-0000-4000-8000-000000000001`,
    );

    const planNameLink = screen.getByRole('link', { name: 'Lakshy Team BNR' });
    expect(planNameLink).toHaveAttribute(
      'href',
      `/${enterpriseSlug}/admin/learner-credit/a1b2c3d4-0000-4000-8000-000000000001`,
    );
  });

  it('shows the help center link, opening in a new tab', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockResolvedValue({ data: { results: [] } });
    renderTab();
    const helpLink = screen.getByRole('link', { name: /Learn more about multi-plan funding/ });
    expect(helpLink).toHaveAttribute('href', HELP_CENTER_URL);
    expect(helpLink).toHaveAttribute('target', '_blank');
    expect(within(helpLink).getByText(/in a new tab/i)).toBeInTheDocument();
    expect(await screen.findByText('No active learner credit plans found.')).toBeInTheDocument();
  });

  it('hides the help center link when no URL is configured', () => {
    configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL = undefined;
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockReturnValue(new Promise(() => {}));
    renderTab();
    expect(screen.queryByRole('link', { name: /Learn more/ })).not.toBeInTheDocument();
  });

  it('shows an error when plans fail to load', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockRejectedValue(new Error('boom'));
    renderTab();
    expect(await screen.findByText(/We couldn’t load your learner credit plans/)).toBeInTheDocument();
  });

  it('has no accessibility violations with plans listed', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockResolvedValue({
      data: { results: [makePolicy(), inPoolPolicy, assignmentPolicy] },
    });
    const { container } = renderTab();
    await screen.findByText('Lakshy Team BNR');

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });

  it('has no accessibility violations in the empty state', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockResolvedValue({ data: { results: [] } });
    const { container } = renderTab();
    await screen.findByText('No active learner credit plans found.');

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });

  it('has no accessibility violations in the error state', async () => {
    EnterpriseAccessApiService.listSubsidyAccessPolicies.mockRejectedValue(new Error('boom'));
    const { container } = renderTab();
    await screen.findByText(/We couldn’t load your learner credit plans/);

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });
});

describe('<MultiPlanFundingPlanPage />', () => {
  const planId = 'a1b2c3d4-0000-4000-8000-000000000001';

  const renderPage = (options = {}) => renderWithProviders(<MultiPlanFundingPlanPage />, {
    initialEntries: [`/settings/multi_plan_funding/${planId}`],
    path: '/settings/multi_plan_funding/:planId',
    ...options,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    configuration.ENTERPRISE_SUPPORT_MULTI_PLAN_FUNDING_URL = HELP_CENTER_URL;
  });

  it('renders the not found page and makes no request unless enabled', () => {
    renderPage({ enableMultiPlanFunding: false });
    expect(screen.queryByText('Funding Settings')).not.toBeInTheDocument();
    expect(EnterpriseAccessApiService.retrieveSubsidyAccessPolicy).not.toHaveBeenCalled();
  });

  it('renders the not found page when the plan belongs to a different enterprise', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({ enterprise_customer_uuid: 'some-other-enterprise-uuid' }),
    });
    renderPage();

    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(screen.queryByText('Funding Settings')).not.toBeInTheDocument();
  });

  it('shows a loading state while the plan loads', () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText('Loading plans')).toBeInTheDocument();
  });

  it('shows an error when the plan fails to load', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockRejectedValue(new Error('boom'));
    renderPage();
    expect(await screen.findByText('We couldn’t find this plan.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plans' })).toBeInTheDocument();
  });

  it('uses the spend limit as the total and counts reserved funds as utilized, like the budget page', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({
        policy_type: 'AssignedLearnerCreditAccessPolicy',
        assignment_configuration: { uuid: 'config-1' },
        spend_limit: 4000000,
        aggregates: { spend_available_usd: 38980, amount_redeemed_usd: 920, amount_allocated_usd: 100 },
      }),
    });
    renderPage();

    expect(await screen.findAllByText('Utilized $1,020')).not.toHaveLength(0);
    expect(screen.getByTestId('budget-detail-limit')).toHaveTextContent('$40,000 limit');
  });

  it('shows a Scheduled badge, not Active, for a plan that has not started yet', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({
        subsidy_active_datetime: future,
        subsidy_expiration_datetime: dayjs().add(2, 'year').toISOString(),
      }),
    });
    renderPage();

    expect(await screen.findByText('Scheduled')).toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  it('renders plan details, breadcrumbs and the funding settings switch', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Lakshy Team BNR' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plans' })).toHaveAttribute(
      'href',
      `/${enterpriseSlug}/admin/settings/multi_plan_funding`,
    );
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('$23,791')).toBeInTheDocument();
    expect(screen.getAllByText('Utilized $209').length).toBeGreaterThan(0);
    const switchInput = screen.getByRole('switch', { name: /Add this plan to the shared pool/ });
    expect(switchInput).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
    // "How it works" only shows once the plan is in the pool.
    expect(screen.queryByText('How it works')).not.toBeInTheDocument();
  });

  it('asks for confirmation before adding the plan to the pool, then saves and shows a toast', async () => {
    const user = userEvent.setup();
    // The save invalidates the cached policy instead of merging the PATCH response into it, so the mock must
    // reflect the save on refetch, the way the real backend would.
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding.mockImplementation(async () => {
      EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
        data: makePolicy({ is_multi_plan_eligible: true }),
      });
      return { data: makePolicy({ is_multi_plan_eligible: true }) };
    });
    renderPage();

    await user.click(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    const modal = await screen.findByRole('dialog', { name: 'Add this plan to the multi-plan pool?' });
    expect(within(modal).getByText(/If your Lakshy Team BNR balance isn’t enough/)).toBeInTheDocument();
    expect(EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding).not.toHaveBeenCalled();

    await user.click(within(modal).getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(
      EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding,
    ).toHaveBeenCalledWith(planId, true));
    expect(await screen.findByText('Funding settings saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('How it works')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  });

  it('closes an open confirmation when the route switches to another plan', async () => {
    const user = userEvent.setup();
    const otherPlanId = 'a1b2c3d4-0000-4000-8000-000000000009';
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockImplementation(
      uuid => Promise.resolve({ data: makePolicy({ uuid, display_name: `Plan ${uuid.slice(-1)}` }) }),
    );
    // Captured so the route can change without in-page UI, as browser Back does while the modal has the
    // rest of the page aria-hidden.
    let navigate;
    const CaptureNavigate = () => {
      navigate = useNavigate();
      return null;
    };
    // Both sit on the same route, so React Router reuses the page across the `planId` change.
    renderWithProviders(
      <>
        <MultiPlanFundingPlanPage />
        <CaptureNavigate />
      </>,
      {
        initialEntries: [`/settings/multi_plan_funding/${planId}`],
        path: '/settings/multi_plan_funding/:planId',
      },
    );

    await user.click(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await act(async () => { navigate(`/settings/multi_plan_funding/${otherPlanId}`); });

    expect(await screen.findByRole('heading', { name: 'Plan 9' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding).not.toHaveBeenCalled();
  });

  it('does not save when the confirmation is cancelled and reverts the toggle', async () => {
    const user = userEvent.setup();
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    renderPage();

    const switchInput = await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
    expect(switchInput).not.toBeChecked();
    await user.click(switchInput);
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding).not.toHaveBeenCalled();
    expect(switchInput).not.toBeChecked();
  });

  it('removes the plan from the pool without a confirmation', async () => {
    const user = userEvent.setup();
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({ is_multi_plan_eligible: true }),
    });
    EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding.mockResolvedValue({
      data: makePolicy({ is_multi_plan_eligible: false }),
    });
    renderPage();

    const switchInput = await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
    expect(switchInput).toBeChecked();
    expect(screen.getByText('How it works')).toBeInTheDocument();
    await user.click(switchInput);
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(
      EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding,
    ).toHaveBeenCalledWith(planId, false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Funding settings saved')).toBeInTheDocument();
  });

  it('explains when multi-plan funding is turned off for the customer (422)', async () => {
    const user = userEvent.setup();
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({ is_multi_plan_eligible: true }),
    });
    EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding.mockRejectedValue(
      Object.assign(new Error('Unprocessable'), { customAttributes: { httpErrorStatus: 422 } }),
    );
    renderPage();

    await user.click(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText(/Multi-plan funding isn’t turned on for your organization/)).toBeInTheDocument();
    expect(screen.queryByText('Funding settings saved')).not.toBeInTheDocument();
  });

  it('shows a generic error when saving fails', async () => {
    const user = userEvent.setup();
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding.mockRejectedValue(new Error('boom'));
    renderPage();

    await user.click(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Enable' }));

    expect(await screen.findByText('We couldn’t save your funding settings. Please try again.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('explains why an ineligible plan cannot join the pool', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({ policy_type: 'AssignedLearnerCreditAccessPolicy' }),
    });
    renderPage();

    expect(await screen.findByText(/This plan can’t join the shared pool/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Changes' })).not.toBeInTheDocument();
  });

  it('has no accessibility violations with the funding switch shown', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    const { container } = renderPage();
    await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });

  it('has no accessibility violations for an ineligible plan', async () => {
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
      data: makePolicy({ policy_type: 'AssignedLearnerCreditAccessPolicy' }),
    });
    const { container } = renderPage();
    await screen.findByText(/This plan can’t join the shared pool/);

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });

  it('has no accessibility violations while the confirmation dialog is open', async () => {
    const user = userEvent.setup();
    EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    const { container } = renderPage();

    await user.click(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await screen.findByRole('dialog', { name: 'Add this plan to the multi-plan pool?' });

    expect(await axe(container, accessibilitySettings)).toHaveNoViolations();
  });

  describe('admin tour preview', () => {
    const preview = (step, previewPlanId = planId) => ({ tourPreview: { planId: previewPlanId, step } });

    beforeEach(() => {
      EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({ data: makePolicy() });
    });

    it('wraps the funding settings switch in the tour target, with no preview by default', async () => {
      renderPage();

      const switchControl = await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
      expect(document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.FUNDING_SWITCH))
        .toContainElement(switchControl);
      // Only the tour disables it; off-tour the page is fully usable.
      expect(switchControl).toBeEnabled();
      expect(screen.queryByTestId('multi-plan-funding-confirm-preview')).not.toBeInTheDocument();
      expect(document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS)).toBeNull();
    });

    it('shows a non-interactive copy of the confirmation, with the switch still off', async () => {
      renderPage(preview(MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM));

      const confirmPreview = await screen.findByTestId('multi-plan-funding-confirm-preview');
      expect(confirmPreview).toHaveAttribute('aria-hidden', 'true');
      expect(confirmPreview).toHaveTextContent('Add this plan to the multi-plan pool?');
      expect(confirmPreview).toHaveTextContent(/If your Lakshy Team BNR balance/);
      const enable = document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.CONFIRM_ENABLE);
      expect(confirmPreview).toContainElement(enable);
      expect(enable).toHaveAttribute('tabindex', '-1');
      // Not the real modal, so it can't trap focus away from the tour or save the plan.
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('switch', { name: /Add this plan to the shared pool/ })).not.toBeChecked();
    });

    // Paragon's Checkpoint looks up the previous step's target one render after the step changes, with no null
    // guard, so a target that unmounts as the tour steps off it throws on getBoundingClientRect. Every
    // plan-page step must therefore keep all three plan-page targets in the DOM.
    it.each([
      [MULTI_PLAN_FUNDING_TOUR_PREVIEW.SWITCH],
      [MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM],
      [MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED],
    ])('keeps every plan-page tour target mounted during the %s step', async (step) => {
      renderPage(preview(step));

      await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
      [
        MULTI_PLAN_FUNDING_TOUR_TARGETS.FUNDING_SWITCH,
        MULTI_PLAN_FUNDING_TOUR_TARGETS.CONFIRM_ENABLE,
        MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS,
      ].forEach(target => expect(document.getElementById(target)).toBeInTheDocument());
    });

    it('shows the plan as in the pool, with "How it works", without saving', async () => {
      renderPage(preview(MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED));

      expect(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ })).toBeChecked();
      const howItWorks = document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS);
      expect(howItWorks).toHaveTextContent('How it works');
      expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
      // Mounted but hidden: Paragon looks up the previous step's target one render after the step changes.
      expect(screen.getByTestId('multi-plan-funding-confirm-preview')).toHaveClass('d-none');
      expect(EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding).not.toHaveBeenCalled();
    });

    // On the last step `checked` is forced on, so a live switch would be a control that cannot answer.
    it('disables the switch on the last step, where the tour forces it on', async () => {
      renderPage(preview(MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED));

      expect(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ })).toBeDisabled();
    });

    // Step 2 says "Flip this on", so the switch stays usable, but Save would open the real confirmation modal
    // and could change the plan, so it stays off for the whole tour. Ending the tour undoes the flip.
    it.each([
      [MULTI_PLAN_FUNDING_TOUR_PREVIEW.SWITCH],
      [MULTI_PLAN_FUNDING_TOUR_PREVIEW.CONFIRM],
    ])('lets the admin flip the switch during the %s step without being able to save', async (step) => {
      const user = userEvent.setup();
      renderPage(preview(step));

      const switchControl = await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
      expect(switchControl).toBeEnabled();
      await user.click(switchControl);
      expect(switchControl).toBeChecked();
      expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();

      act(() => tourPreviewControls.setPreview(null));

      expect(switchControl).not.toBeChecked();
      expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
      expect(EnterpriseAccessApiService.updateSubsidyAccessPolicyMultiPlanFunding).not.toHaveBeenCalled();
    });

    it('ignores a preview meant for another plan', async () => {
      renderPage(preview(MULTI_PLAN_FUNDING_TOUR_PREVIEW.ENABLED, 'another-plan-uuid'));

      expect(await screen.findByRole('switch', { name: /Add this plan to the shared pool/ })).not.toBeChecked();
      expect(document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS)).toBeNull();
    });

    it('marks the "How it works" alert as the tour target for a plan already in the pool', async () => {
      EnterpriseAccessApiService.retrieveSubsidyAccessPolicy.mockResolvedValue({
        data: makePolicy({ is_multi_plan_eligible: true }),
      });
      renderPage();

      await screen.findByRole('switch', { name: /Add this plan to the shared pool/ });
      expect(document.getElementById(MULTI_PLAN_FUNDING_TOUR_TARGETS.HOW_IT_WORKS))
        .toHaveTextContent('How it works');
    });
  });
});
