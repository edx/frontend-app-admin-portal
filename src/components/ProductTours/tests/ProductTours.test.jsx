/* eslint-disable react/prop-types */
import React from 'react';
import { Provider } from 'react-redux';
import configureMockStore from 'redux-mock-store';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter as Router, Routes, Route } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import thunk from 'redux-thunk';
import {
  cleanup, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { mergeConfig } from '@edx/frontend-platform';
import { IntlProvider } from '@edx/frontend-platform/i18n';
import { sendEnterpriseTrackEvent } from '@2uinc/frontend-enterprise-utils';
import { axe } from 'jest-axe';
import { features } from '../../../config';
import ProductTours from '../ProductTours';
import {
  BROWSE_AND_REQUEST_TOUR_COOKIE_NAME,
  LEARNER_CREDIT_COOKIE_NAME,
  LEARNER_DETAIL_PAGE_COOKIE_NAME,
  PORTAL_APPEARANCE_TOUR_COOKIE_NAME,
  TOUR_TARGETS,
} from '../constants';
import adminsTabNewFeatureTour, { generateAdminsTabAlertCookieName } from '../adminsTabNewFeatureTour';
import browseAndRequestTour from '../browseAndRequestTour';
import learnerCreditTour from '../learnerCreditTour';
import learnerDetailPageTour from '../learnerDetailPageTour';
import portalAppearanceTour from '../portalAppearanceTour';
import highlightsTour from '../highlightsTour';
import {
  ADMIN_TOUR_EVENT_NAMES,
  ONBOARDING_WELCOME_MODAL_COOKIE_NAME,
} from '../AdminOnboardingTours/constants';
import { MULTI_PLAN_FUNDING_TAB } from '../../settings/SettingsMultiPlanFundingTab/constants';
import { EnterpriseAppContext } from '../../EnterpriseApp/EnterpriseAppContextProvider';
import { ROUTE_NAMES } from '../../EnterpriseApp/data/constants';
import { ACCESS_TAB } from '../../settings/data/constants';
import { SubsidyRequestsContext } from '../../subsidy-requests';
import { EnterpriseSubsidiesContext } from '../../EnterpriseSubsidiesContext';
import { SUPPORTED_SUBSIDY_TYPES } from '../../../data/constants/subsidyRequests';
import { SUBSIDY_TYPES } from '../../../data/constants/subsidyTypes';
import useHydrateAdminOnboardingData from '../AdminOnboardingTours/data/useHydrateAdminOnboardingData';
import { disableAll } from '../data/utils';
import { queryClient } from '../../test/testUtils';
import { accessibilitySettings } from '../../../../tests/accessibility-settings';

const mockStore = configureMockStore([thunk]);

jest.mock('@2uinc/frontend-enterprise-utils', () => {
  const actualModule = jest.requireActual('@2uinc/frontend-enterprise-utils');
  return {
    ...actualModule,
    sendEnterpriseTrackEvent: jest.fn(),
  };
});

jest.mock('../data/utils', () => ({
  ...jest.requireActual('../data/utils'),
  disableAll: jest.fn(),
}));

jest.mock('@openedx/paragon', () => {
  const actual = jest.requireActual('@openedx/paragon');
  return {
    ...actual,
    ProductTour: ({ tours, ...props }) => {
      const TourComponent = actual.ProductTour;
      return (
        <>
          <TourComponent tours={tours} {...props} />
          {tours?.[0]?.onEnd && (
            <button
              type="button"
              data-testid="mock-end-tour-btn"
              onClick={tours[0].onEnd}
            >
              End Tour Callback
            </button>
          )}
        </>
      );
    },
  };
});

jest.mock('../AdminOnboardingTours/AdminOnboardingTours', () => function MockAdminOnboardingTours({ onClose }) {
  return (
    <div data-testid="mock-admin-onboarding-tours">
      <button type="button" onClick={onClose} data-testid="close-admin-tour">Close Admin Tour</button>
    </div>
  );
});

const ENTERPRISE_SLUG = 'sluggy';
const ENTERPRISE_UUID = 'test-enterprise-uuid';
const mockIntl = { formatMessage: ({ defaultMessage }) => defaultMessage };

const SUBSCRIPTION_PAGE_LOCATION = `/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.subscriptionManagement}`;
const SETTINGS_PAGE_LOCATION = `/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.settings}/${ACCESS_TAB}`;
const LEARNER_CREDIT_PAGE_LOCATION = `/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.learnerCredit}`;

let onboardingEnabled = true;
let lastLogin = null;

const mockNavigate = jest.fn();
jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useNavigate: () => mockNavigate,
}));

jest.mock('../AdminOnboardingTours/data/useHydrateAdminOnboardingData');

const ToursWithContext = ({
  subsidyType = SUPPORTED_SUBSIDY_TYPES.license,
  subsidyRequestsEnabled = false,
  canManageLearnerCredit = false,
  enableLearnerPortal = false,
  EnterpriseSubsidiesContextValue = {
    canManageLearnerCredit,
    enterpriseSubsidyTypes: [SUBSIDY_TYPES.coupon],
  },
  subsidyRequestContextValue = {
    subsidyRequestConfiguration: {
      subsidyType,
      subsidyRequestsEnabled,
    },
    enterpriseSubsidyTypesForRequests: [SUBSIDY_TYPES.coupon],
  },
  enterpriseAppContextValue = {
    enterpriseCuration: {
      enterpriseCuration: { highlightSets: [], isHighlightFeatureActive: false },
      isLoading: false,
      fetchError: null,
    },
  },
  store = mockStore({
    portalConfiguration: {
      enterpriseSlug: ENTERPRISE_SLUG,
      enterpriseId: ENTERPRISE_UUID,
      enableLearnerPortal,
      enablePeopleManagementScreen: true,
      enterpriseFeatures: {
        enterpriseAdminOnboardingEnabled: onboardingEnabled,
      },
    },
    enterpriseCustomerAdmin: {
      lastLogin,
      onboardingTourCompleted: false,
      onboardingTourDismissed: false,
    },
  }),
}) => (
  <QueryClientProvider client={queryClient()}>
    <Provider store={store}>
      <IntlProvider locale="en">
        <Router initialEntries={[`${SUBSCRIPTION_PAGE_LOCATION}`]}>
          <Routes>
            <Route
              path={`/${ENTERPRISE_SLUG}/admin/:enterpriseAppPage`}
              element={(
                <EnterpriseAppContext.Provider value={enterpriseAppContextValue}>
                  <EnterpriseSubsidiesContext.Provider value={EnterpriseSubsidiesContextValue}>
                    <SubsidyRequestsContext.Provider value={subsidyRequestContextValue}>
                      <>
                        <ProductTours />
                        <p id={TOUR_TARGETS.PEOPLE_MANAGEMENT}>People Management</p>
                        <p id={TOUR_TARGETS.LEARNER_CREDIT}>Learner Credit Management</p>
                        <p id={TOUR_TARGETS.SETTINGS_SIDEBAR}>Settings</p>
                      </>
                    </SubsidyRequestsContext.Provider>
                  </EnterpriseSubsidiesContext.Provider>
                </EnterpriseAppContext.Provider>
              )}
            />
          </Routes>
        </Router>
      </IntlProvider>
    </Provider>
  </QueryClientProvider>
);

describe('<ProductTours/>', () => {
  beforeEach(() => {
    mergeConfig({ FEATURE_CONTENT_HIGHLIGHTS: false });
    mergeConfig({ FEATURE_LEARNER_CREDIT_MANAGEMENT: false });
    useHydrateAdminOnboardingData.mockReturnValue({ data: { hasEnterpriseMembers: true, hasEnterpriseGroups: true } });
    global.localStorage.clear();
    jest.clearAllMocks();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<ToursWithContext />);
    const results = await axe(container, accessibilitySettings);
    expect(results).toHaveNoViolations();
  });

  afterEach(() => cleanup());

  describe('portal appearance tour', () => {
    let appearanceFeatureFlagValue;
    beforeEach(() => {
      appearanceFeatureFlagValue = features.SETTINGS_PAGE_APPEARANCE_TAB;
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, true);
    });
    afterAll(() => {
      features.SETTINGS_PAGE_APPEARANCE_TAB = appearanceFeatureFlagValue;
    });

    it('returns correct tour config with i18n strings', () => {
      const tourConfig = portalAppearanceTour({ enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('Portal Appearance feature'),
        advanceButtonText: 'Next',
        endButtonText: 'End',
        target: `#${TOUR_TARGETS.SETTINGS_SIDEBAR}`,
      }));
      expect(tourConfig).toHaveProperty('onAdvance');
      expect(tourConfig).toHaveProperty('onDismiss');
      expect(tourConfig).toHaveProperty('onEnd');
    });

    it('is shown when feature is enabled, and no cookie found', () => {
      features.SETTINGS_PAGE_APPEARANCE_TAB = true;
      render(<ToursWithContext />);
      expect(screen.queryByText('New Feature')).toBeTruthy();
      expect(screen.queryByText('Portal Appearance feature', { exact: false })).toBeTruthy();
    });
    it('is not shown when feature is turned off', () => {
      features.SETTINGS_PAGE_APPEARANCE_TAB = false;
      render(<ToursWithContext />);
      expect(screen.queryByText('Portal Appearance', { exact: false })).toBeFalsy();
    });
  });

  describe('browse and request tour', () => {
    beforeEach(() => {
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, true);
      global.localStorage.setItem(PORTAL_APPEARANCE_TOUR_COOKIE_NAME, true);
    });

    it('returns correct tour config with i18n strings', () => {
      const tourConfig = browseAndRequestTour({ enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('browse for courses'),
        advanceButtonText: 'Next',
        endButtonText: 'End',
        target: `#${TOUR_TARGETS.SETTINGS_SIDEBAR}`,
      }));
      expect(tourConfig).toHaveProperty('onAdvance');
      expect(tourConfig).toHaveProperty('onDismiss');
      expect(tourConfig).toHaveProperty('onEnd');
    });

    it('is shown when feature is enabled, enterprise is eligible for browse and request, and no cookie found', () => {
      render(<ToursWithContext enableLearnerPortal />);
      expect(screen.queryByText('browse for courses', { exact: false })).toBeTruthy();
    });

    it('is not shown if enterprise already has subsidy requests turned on', () => {
      render(<ToursWithContext enableLearnerPortal subsidyRequestsEnabled />);
      expect(screen.queryByText('browse for courses', { exact: false })).toBeFalsy();
    });

    it('is not shown when feature is enabled and localStorage record found ', () => {
      global.localStorage.setItem(BROWSE_AND_REQUEST_TOUR_COOKIE_NAME, true);
      render(<ToursWithContext enableLearnerPortal />);
      expect(screen.queryByText('browse for courses', { exact: false })).toBeFalsy();
    });

    it('it is shown in settings page', () => {
      render(<ToursWithContext enableLearnerPortal pathname={SETTINGS_PAGE_LOCATION} />);
      expect(screen.queryByText('New Feature')).toBeTruthy();
    });

    it('is not shown if enterprise does not have subsidies that can be used for browse and request', () => {
      render(
        <ToursWithContext
          enableLearnerPortal
          subsidyRequestContextValue={{
            subsidyRequestConfiguration: {
              subsidyType: null,
              subsidyRequestsEnabled: false,
            },
            enterpriseSubsidyTypesForRequests: [],
          }}
        />,
      );
      expect(screen.queryByText('browse for courses', { exact: false })).toBeFalsy();
    });
  });

  describe('admins tab new feature tour', () => {
    beforeEach(() => {
      global.localStorage.setItem(BROWSE_AND_REQUEST_TOUR_COOKIE_NAME, true);
      global.localStorage.setItem(LEARNER_CREDIT_COOKIE_NAME, true);
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, true);
      global.localStorage.setItem(PORTAL_APPEARANCE_TOUR_COOKIE_NAME, true);
    });

    it('returns correct tour config with i18n strings', () => {
      const tourConfig = adminsTabNewFeatureTour({
        enterpriseSlug: ENTERPRISE_SLUG, enterpriseId: ENTERPRISE_UUID, intl: mockIntl,
      });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('invite and manage your admins'),
        advanceButtonText: 'Next',
        endButtonText: 'Dismiss',
        target: `#${TOUR_TARGETS.PEOPLE_MANAGEMENT}`,
      }));
      expect(tourConfig).toHaveProperty('onAdvance');
      expect(tourConfig).toHaveProperty('onDismiss');
      expect(tourConfig).toHaveProperty('onEnd');
    });

    it('is shown when invite admins alert cookie is not set', () => {
      render(<ToursWithContext />);
      expect(screen.queryByText("We've recently added the ability for you to invite and manage your admins.", { exact: false })).toBeTruthy();
    });

    it('is not shown when invite admins alert cookie is set for the user', () => {
      const alertCookie = generateAdminsTabAlertCookieName();
      global.localStorage.setItem(alertCookie, true);
      render(<ToursWithContext />);
      expect(screen.queryByText("We've recently added the ability for you to invite and manage your admins.", { exact: false })).toBeFalsy();
    });

    it('sets invite admins alert cookie when closed via X button', () => {
      const alertCookie = generateAdminsTabAlertCookieName();
      const tour = adminsTabNewFeatureTour({
        enterpriseId: ENTERPRISE_UUID, enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl,
      });
      tour.onDismiss();
      expect(global.localStorage.getItem(alertCookie)).toBe('true');
    });

    it('sets invite admins alert cookie when dismissed via Dismiss button', () => {
      const alertCookie = generateAdminsTabAlertCookieName();
      const tour = adminsTabNewFeatureTour({
        enterpriseId: ENTERPRISE_UUID, enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl,
      });
      tour.onEnd();
      expect(global.localStorage.getItem(alertCookie)).toBe('true');
    });
  });

  describe('learner credit management tour', () => {
    beforeEach(() => {
      mergeConfig({ FEATURE_LEARNER_CREDIT_MANAGEMENT: true });
      global.localStorage.setItem(BROWSE_AND_REQUEST_TOUR_COOKIE_NAME, true);
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, true);
      global.localStorage.setItem(PORTAL_APPEARANCE_TOUR_COOKIE_NAME, true);
    });

    it('returns correct tour config with i18n strings', () => {
      const tourConfig = learnerCreditTour({ enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('Learner Credit feature'),
        advanceButtonText: 'Next',
        endButtonText: 'End',
        target: `#${TOUR_TARGETS.LEARNER_CREDIT}`,
      }));
      expect(tourConfig).toHaveProperty('onAdvance');
      expect(tourConfig).toHaveProperty('onDismiss');
      expect(tourConfig).toHaveProperty('onEnd');
    });

    it('is shown if Learner Credit Management feature is on, enterprise has subsidy', () => {
      render(<ToursWithContext canManageLearnerCredit />);
      expect(screen.queryByText('New Feature')).toBeTruthy();
      expect(screen.queryByText('Learner Credit feature', { exact: false })).toBeTruthy();
    });

    it('is not shown if localStorage record is present', () => {
      global.localStorage.setItem(LEARNER_CREDIT_COOKIE_NAME, true);
      render(<ToursWithContext canManageLearnerCredit />);
      expect(screen.queryByText('Learner Credit feature', { exact: false })).toBeFalsy();
    });

    it('is shown if in Learner Credit page', () => {
      render(<ToursWithContext pathname={LEARNER_CREDIT_PAGE_LOCATION} canManageLearnerCredit />);
      expect(screen.queryByText('New Feature')).toBeTruthy();
    });
  });

  describe('ProductTour onEnd callback', () => {
    it('calls disableAll when tour ends', () => {
      render(<ToursWithContext />);
      const endBtn = screen.getByTestId('mock-end-tour-btn');
      fireEvent.click(endBtn);
      expect(disableAll).toHaveBeenCalled();
    });
  });

  describe('TourCollapsible', () => {
    it('renders the collapsible title', () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(<ToursWithContext />);
      const title = screen.getByText('Quick Start Guide');
      expect(title).toBeTruthy();
      expect(title.tagName).not.toBe('STRONG');
    });

    it('renders the welcome modal and opens the quick start guide', async () => {
      render(<ToursWithContext />);
      expect(screen.queryByText('Welcome!')).toBeTruthy();
      const modalBold = within(screen.getByRole('dialog')).getByText('Quick Start Guide');
      expect(modalBold.tagName).toBe('STRONG');
      expect(modalBold.closest('p')).not.toBeNull();
      userEvent.click(screen.getByText('Get started'));
      await waitFor(() => {
        expect(screen.queryByText(
          'Select any item in the guide to learn more about your administrative portal.',
        )).toBeTruthy();
      });
    });

    it('dismissed the modal with an existing user', async () => {
      lastLogin = '2023-09-15T15:30:00Z';
      render(<ToursWithContext />);
      expect(screen.queryByText('Hello!')).toBeTruthy();
      const modalBold = within(screen.getByRole('dialog')).getByText('Quick Start Guide');
      expect(modalBold.tagName).toBe('STRONG');
      expect(modalBold.closest('p')).not.toBeNull();
      userEvent.click(screen.getByTestId('welcome-modal-dismiss'));
      await waitFor(() => {
        expect(screen.queryByText('Hello.')).not.toBeTruthy();
      });
    });

    it('hides the the welcome modal after user has seen it', () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, true);
      render(<ToursWithContext />);
      expect(screen.queryByText('Welcome!')).not.toBeTruthy();
    });

    it('renders quick start guide step titles when expanded', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, true);
      render(<ToursWithContext />);
      await waitFor(() => {
        expect(screen.queryByText('Track learner progress')).toBeTruthy();
        expect(screen.queryByText('Organize members')).toBeTruthy();
        expect(screen.queryByText('Set up preferences')).toBeTruthy();
      });
    });

    it('navigates to learners page when "Track learner progress" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(<ToursWithContext />);
      const step = await screen.findByText('Track learner progress');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.learners}/`);
      });
    });

    it('navigates to people management page when "Organize members" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(<ToursWithContext />);
      const step = await screen.findByText('Organize members');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.peopleManagement}/`);
      });
    });

    it('navigates to the settings page when the "Set up preferences" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(<ToursWithContext />);
      const step = await screen.findByText('Set up preferences');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.settings}/`);
      });
    });

    it('navigates to subscription management when "Administer subscriptions" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      const storeWithSubscriptions = mockStore({
        portalConfiguration: {
          enterpriseSlug: ENTERPRISE_SLUG,
          enterpriseId: ENTERPRISE_UUID,
          enableLearnerPortal: false,
          enablePeopleManagementScreen: true,
          enableSubscriptionManagementScreen: true,
          enterpriseFeatures: {
            enterpriseAdminOnboardingEnabled: true,
          },
        },
        enterpriseCustomerAdmin: {
          lastLogin,
          onboardingTourCompleted: false,
          onboardingTourDismissed: false,
        },
      });

      render(
        <ToursWithContext
          store={storeWithSubscriptions}
          EnterpriseSubsidiesContextValue={{
            canManageLearnerCredit: false,
            enterpriseSubsidyTypes: [SUBSIDY_TYPES.subscription],
            isLoadingCustomerAgreement: false,
            customerAgreement: {
              subscriptions: [{ id: 'test-sub' }],
            },
          }}
        />,
      );
      const step = await screen.findByText('Administer subscriptions');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.subscriptionManagement}/`);
      });
    });

    it('navigates to learner credit when "Allocate learning budget" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(
        <ToursWithContext
          canManageLearnerCredit
          EnterpriseSubsidiesContextValue={{
            canManageLearnerCredit: true,
            enterpriseSubsidyTypes: [SUBSIDY_TYPES.credit],
          }}
        />,
      );
      const step = await screen.findByText('Allocate learning budget');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.learnerCredit}/`);
      });
    });

    it('navigates to analytics page when "View enrollment insights" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      const originalAnalytics = features.ANALYTICS;
      features.ANALYTICS = true;

      const storeWithAnalytics = mockStore({
        portalConfiguration: {
          enterpriseSlug: ENTERPRISE_SLUG,
          enterpriseId: ENTERPRISE_UUID,
          enableLearnerPortal: true,
          enablePeopleManagementScreen: true,
          enableAnalyticsScreen: true,
          enterpriseFeatures: {
            enterpriseAdminOnboardingEnabled: true,
            enterpriseAnalyticsV2Enabled: true,
          },
        },
        enterpriseCustomerAdmin: {
          lastLogin,
          onboardingTourCompleted: false,
          onboardingTourDismissed: false,
        },
      });

      render(<ToursWithContext store={storeWithAnalytics} enableLearnerPortal />);

      // Matches "View enrollment insights" or fallback "enrollment insights" / "dashboards"
      const step = await screen.findByText(/enrollment insights|View and create dashboards/i);
      userEvent.click(step);

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.analytics}/`);
      });

      features.ANALYTICS = originalAnalytics;
    });

    it('navigates to reporting page when "Customize reports" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      const storeWithReporting = mockStore({
        portalConfiguration: {
          enterpriseSlug: ENTERPRISE_SLUG,
          enterpriseId: ENTERPRISE_UUID,
          enableLearnerPortal: false,
          enablePeopleManagementScreen: true,
          enableReportingConfigScreen: true,
          enterpriseFeatures: {
            enterpriseAdminOnboardingEnabled: true,
          },
        },
        enterpriseCustomerAdmin: {
          lastLogin,
          onboardingTourCompleted: false,
          onboardingTourDismissed: false,
        },
      });

      render(<ToursWithContext store={storeWithReporting} />);
      const step = await screen.findByText('Customize reports');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(`/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.reporting}/`);
      });
    });

    it('navigates to the multi-plan funding settings tab when the "Fund enrollments across plans" step is selected', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      const storeWithMultiPlan = mockStore({
        portalConfiguration: {
          enterpriseSlug: ENTERPRISE_SLUG,
          enterpriseId: ENTERPRISE_UUID,
          enableLearnerPortal: false,
          enablePeopleManagementScreen: true,
          enterpriseFeatures: {
            enterpriseAdminOnboardingEnabled: true,
            enterpriseMultiPlanFundingEnabled: true,
          },
        },
        enterpriseCustomerAdmin: {
          lastLogin,
          onboardingTourCompleted: false,
          onboardingTourDismissed: false,
        },
      });

      render(
        <ToursWithContext
          store={storeWithMultiPlan}
          subsidyRequestContextValue={{
            subsidyRequestConfiguration: {
              enableMultiPlanFunding: true,
              subsidyType: SUPPORTED_SUBSIDY_TYPES.license,
              subsidyRequestsEnabled: false,
            },
            enterpriseSubsidyTypesForRequests: [SUBSIDY_TYPES.coupon],
          }}
        />,
      );

      const step = await screen.findByText('Fund enrollments across plans');
      userEvent.click(step);
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith(
          `/${ENTERPRISE_SLUG}/admin/${ROUTE_NAMES.settings}/${MULTI_PLAN_FUNDING_TAB}`,
        );
      });
    });

    it('closes AdminOnboardingTours and re-opens collapsible when onClose is triggered', async () => {
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, 'true');
      render(<ToursWithContext />);

      const step = await screen.findByText('Track learner progress');
      userEvent.click(step);

      const closeBtn = await screen.findByTestId('close-admin-tour');
      expect(closeBtn).toBeTruthy();

      userEvent.click(closeBtn);

      await waitFor(() => {
        expect(screen.queryByTestId('mock-admin-onboarding-tours')).toBeNull();
        expect(screen.getByText('Quick Start Guide')).toBeTruthy();
      });
    });

    describe('with onboarding disabled', () => {
      beforeEach(() => {
        onboardingEnabled = false;
      });
      it('does not render the collapsible title', () => {
        render(<ToursWithContext />);
        expect(screen.queryByText('Quick Start Guide')).toBeFalsy();
      });
    });
  });

  describe('highlights tour', () => {
    it('returns correct tour config with i18n strings', () => {
      const tourConfig = highlightsTour({ enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('Highlights feature'),
        advanceButtonText: 'Next',
        endButtonText: 'End',
        target: `#${TOUR_TARGETS.CONTENT_HIGHLIGHTS}`,
      }));
      expect(tourConfig).toHaveProperty('onAdvance');
      expect(tourConfig).toHaveProperty('onDismiss');
      expect(tourConfig).toHaveProperty('onEnd');
    });
  });

  describe('edit highlights onboarding tour', () => {
    beforeEach(() => {
      mergeConfig({ FEATURE_CONTENT_HIGHLIGHTS: true });
      global.localStorage.setItem(ONBOARDING_WELCOME_MODAL_COOKIE_NAME, true);
    });

    const withHighlightsAvailable = {
      enterpriseCuration: {
        enterpriseCuration: { highlightSets: [], isHighlightFeatureActive: true },
        isLoading: false,
        fetchError: null,
      },
    };

    const storeWithEditHighlights = mockStore({
      portalConfiguration: {
        enterpriseSlug: ENTERPRISE_SLUG,
        enterpriseId: ENTERPRISE_UUID,
        enableLearnerPortal: false,
        enterpriseFeatures: {
          enterpriseAdminOnboardingEnabled: true,
          enterpriseEditHighlightsEnabled: true,
        },
      },
      enterpriseCustomerAdmin: {
        lastLogin: null,
        onboardingTourCompleted: false,
        onboardingTourDismissed: false,
      },
    });

    it('fires the viewed tracking event when the Showcase courses step is selected', async () => {
      render(<ToursWithContext store={storeWithEditHighlights} enterpriseAppContextValue={withHighlightsAvailable} />);
      const step = await screen.findByText('Showcase courses');
      userEvent.click(step);
      await waitFor(() => {
        expect(sendEnterpriseTrackEvent).toHaveBeenCalledWith(
          ENTERPRISE_SLUG,
          ADMIN_TOUR_EVENT_NAMES.EDIT_HIGHLIGHTS_VIEWED_EVENT_NAME,
        );
      });
    });
  });

  describe('learner detail page tour', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      global.localStorage.setItem(BROWSE_AND_REQUEST_TOUR_COOKIE_NAME, true);
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, true);
      global.localStorage.setItem(PORTAL_APPEARANCE_TOUR_COOKIE_NAME, true);
    });

    it('returns correct tour config with i18n strings', () => {
      const tourConfig = learnerDetailPageTour({ enterpriseSlug: ENTERPRISE_SLUG, intl: mockIntl });
      expect(tourConfig).toEqual(expect.objectContaining({
        title: 'New Feature',
        body: expect.stringContaining('learner profile feature'),
        advanceButtonText: 'Next',
        endButtonText: 'Dismiss',
        target: `#${TOUR_TARGETS.PEOPLE_MANAGEMENT}`,
      }));
      expect(tourConfig).toHaveProperty('onDismiss');
    });

    it('is shown when no cookie found', () => {
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, undefined);
      render(<ToursWithContext />);
      expect(screen.queryByText('learner profile feature', { exact: false })).toBeTruthy();
    });

    it('dismiss learner profile product tour', async () => {
      global.localStorage.setItem(LEARNER_DETAIL_PAGE_COOKIE_NAME, undefined);
      render(<ToursWithContext />);
      expect(screen.queryByText('learner profile feature', { exact: false })).toBeTruthy();
      const closeButton = screen.getByRole('button', { name: 'Close tour' });
      userEvent.click(closeButton);
      await waitFor(() => {
        expect(screen.queryByText('learner profile feature', { exact: false })).not.toBeTruthy();
      });
    });
  });
});
