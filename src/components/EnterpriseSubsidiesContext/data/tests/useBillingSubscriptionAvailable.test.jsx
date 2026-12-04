import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useBillingSubscriptionAvailable } from '../hooks';
import { useSubscription } from '../../../billing/data/hooks';
import EnterpriseAccessApiService from '../../../../data/services/EnterpriseAccessApiService';

jest.mock('../../../../data/services/EnterpriseAccessApiService');
jest.mock('@edx/frontend-platform/logging', () => ({
  logError: jest.fn(),
}));

const TEST_ENTERPRISE_UUID = 'test-enterprise-uuid';

let queryClient;
// eslint-disable-next-line react/prop-types
const wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

describe('useBillingSubscriptionAvailable', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({ logger: { log: () => {}, warn: () => {}, error: () => {} } });
  });

  it('returns hasBillingSubscription=true when API returns subscription data', async () => {
    const mockSubscriptionData = {
      planType: 'Teams',
      status: 'active',
      currentPeriodEnd: 1735689600,
    };

    EnterpriseAccessApiService.getSubscription.mockResolvedValue({
      data: mockSubscriptionData,
    });

    const { result } = renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: TEST_ENTERPRISE_UUID,
      }),
      { wrapper },
    );

    // Initially loading
    expect(result.current.isLoading).toBe(true);
    expect(result.current.hasBillingSubscription).toBe(false);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.hasBillingSubscription).toBe(true);
    expect(EnterpriseAccessApiService.getSubscription).toHaveBeenCalledWith(TEST_ENTERPRISE_UUID);
  });

  it('returns hasBillingSubscription=false when API returns null/empty data', async () => {
    EnterpriseAccessApiService.getSubscription.mockResolvedValue({
      data: null,
    });

    const { result } = renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: TEST_ENTERPRISE_UUID,
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.hasBillingSubscription).toBe(false);
  });

  it('returns hasBillingSubscription=false when API returns 404 error', async () => {
    const error404 = new Error('Not Found');
    error404.response = { status: 404 };

    EnterpriseAccessApiService.getSubscription.mockRejectedValue(error404);

    const { result } = renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: TEST_ENTERPRISE_UUID,
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.hasBillingSubscription).toBe(false);
  });

  it('returns hasBillingSubscription=false when API returns server error', async () => {
    const error500 = new Error('Internal Server Error');
    error500.response = { status: 500 };

    EnterpriseAccessApiService.getSubscription.mockRejectedValue(error500);

    const { result } = renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: TEST_ENTERPRISE_UUID,
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.hasBillingSubscription).toBe(false);
  });

  it('manages loading state correctly', async () => {
    EnterpriseAccessApiService.getSubscription.mockImplementation(
      () => new Promise(resolve => {
        setTimeout(() => resolve({ data: { planType: 'Teams' } }), 10);
      }),
    );

    const { result } = renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: TEST_ENTERPRISE_UUID,
      }),
      { wrapper },
    );

    // Should start with isLoading=true
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // After loading completes, should have data
    expect(result.current.hasBillingSubscription).toBe(true);
  });

  it('calls getSubscription with the correct enterpriseId', async () => {
    const customEnterpriseId = 'custom-enterprise-id-456';

    EnterpriseAccessApiService.getSubscription.mockResolvedValue({
      data: { planType: 'Essentials' },
    });

    renderHook(
      () => useBillingSubscriptionAvailable({
        enterpriseId: customEnterpriseId,
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(EnterpriseAccessApiService.getSubscription).toHaveBeenCalledWith(customEnterpriseId);
    });
  });

  it('shares one request with the billing useSubscription hook', async () => {
    EnterpriseAccessApiService.getSubscription.mockResolvedValue({
      data: { productType: 'essentials', renewalPayment: null },
    });

    const { result } = renderHook(
      () => ({
        available: useBillingSubscriptionAvailable({ enterpriseId: TEST_ENTERPRISE_UUID }),
        subscription: useSubscription(TEST_ENTERPRISE_UUID),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.available.isLoading).toBe(false);
    });

    expect(result.current.available).toEqual(expect.objectContaining({
      hasBillingSubscription: true,
      productType: 'essentials',
    }));
    expect(result.current.subscription.data.productType).toBe('essentials');
    expect(EnterpriseAccessApiService.getSubscription).toHaveBeenCalledTimes(1);
  });

  it('caches a 404 as "no subscription" rather than an error', async () => {
    const error404 = new Error('Not Found');
    error404.customAttributes = { httpErrorStatus: 404 };
    EnterpriseAccessApiService.getSubscription.mockRejectedValue(error404);

    const { result } = renderHook(() => useSubscription(TEST_ENTERPRISE_UUID, { retry: false }), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it('sets an error message so failed requests are logged', async () => {
    const error500 = new Error('Internal Server Error');
    error500.customAttributes = { httpErrorStatus: 500 };
    EnterpriseAccessApiService.getSubscription.mockRejectedValue(error500);

    renderHook(() => useBillingSubscriptionAvailable({ enterpriseId: TEST_ENTERPRISE_UUID }), { wrapper });

    await waitFor(() => {
      const query = queryClient.getQueryCache().getAll()[0];
      expect(query.state.status).toBe('error');
      expect(query.meta.errorMessage).toEqual(expect.stringContaining(TEST_ENTERPRISE_UUID));
    });
  });

  it.each([
    ['404', 404],
    ['500', 500],
  ])('keeps isLoading false when the window regains focus after a %s', async (_, status) => {
    const error = new Error('Request failed');
    error.customAttributes = { httpErrorStatus: status };
    EnterpriseAccessApiService.getSubscription.mockRejectedValue(error);

    const isLoadingByRender = [];
    const { result } = renderHook(
      () => {
        const available = useBillingSubscriptionAvailable({ enterpriseId: TEST_ENTERPRISE_UUID });
        // The Billing page or banner may observe the same query and refetch on focus.
        const subscription = useSubscription(TEST_ENTERPRISE_UUID, { retry: false });
        isLoadingByRender.push(available.isLoading);
        return { available, subscription };
      },
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.subscription.isFetched).toBe(true);
    });
    expect(result.current.available.isLoading).toBe(false);
    const settledRenderCount = isLoadingByRender.length;
    // A slow refetch, so a render can see its in-flight state (a mock that rejects at once is settled before
    // React Query notifies observers).
    EnterpriseAccessApiService.getSubscription.mockImplementation(
      () => new Promise((resolve, reject) => { setTimeout(() => reject(error), 50); }),
    );

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => {
      expect(EnterpriseAccessApiService.getSubscription).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(result.current.subscription.isFetching).toBe(false);
    });

    expect(isLoadingByRender.slice(settledRenderCount)).not.toContain(true);
    expect(result.current.available.hasBillingSubscription).toBe(false);
  });
});
