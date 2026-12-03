import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@edx/frontend-platform/i18n';
import EnterpriseAccessApiService from '../../../data/services/EnterpriseAccessApiService';
import { billingQueryKeys } from './constants';
import { Country, getSupportedCountryCodes } from '../constants';

/**
 * Transform billing address API response from snake_case to camelCase
 */
const transformBillingAddress = (apiResponse: any) => {
  if (!apiResponse) {
    return null;
  }
  return {
    organizationName: apiResponse.name,
    email: apiResponse.email,
    line1: apiResponse.addressLine1,
    line2: apiResponse.addressLine2,
    city: apiResponse.city,
    state: apiResponse.state,
    postalCode: apiResponse.postalCode,
    country: apiResponse.country,
    phone: apiResponse.phone,
  };
};

/**
 * Query hook to fetch billing address for an enterprise customer.
 *
 * @param {string} enterpriseUuid - The enterprise customer UUID
 * @returns {UseQueryResult} Query result with billing address data
 */
export const useBillingAddress = (enterpriseUuid: string) => useQuery({
  queryKey: billingQueryKeys.address(enterpriseUuid),
  queryFn: async () => {
    const response = await EnterpriseAccessApiService.getBillingAddress(enterpriseUuid);
    return transformBillingAddress(response.data);
  },
});

/**
 * Query hook to fetch all payment methods for an enterprise customer.
 *
 * @param {string} enterpriseUuid - The enterprise customer UUID
 * @param {object} [options]
 * @param {boolean} [options.enabled=true] - Set false to skip fetching
 * @returns {UseQueryResult} Query result with payment methods array
 */
export const usePaymentMethods = (enterpriseUuid: string, { enabled = true }: { enabled?: boolean } = {}) => useQuery({
  queryKey: billingQueryKeys.paymentMethods(enterpriseUuid),
  enabled,
  queryFn: async () => {
    const response = await EnterpriseAccessApiService.getPaymentMethods(enterpriseUuid);
    return response.data.paymentMethods || [];
  },
});

/**
 * Transform transaction API response from snake_case to camelCase
 */
const transformTransaction = (apiTransaction: any) => ({
  id: apiTransaction.id,
  created: apiTransaction.created,
  description: apiTransaction.description,
  amount: apiTransaction.amount,
  currency: apiTransaction.currency,
  status: apiTransaction.status,
  invoicePdf: apiTransaction.invoicePdfUrl,
  receiptUrl: apiTransaction.receiptUrl,
});

/**
 * Transform transactions API response structure
 */
const transformTransactionsResponse = (apiResponse: any) => {
  if (!apiResponse) {
    return { results: [], hasMore: false, nextPageToken: null };
  }
  return {
    results: (apiResponse.transactions || []).map(transformTransaction),
    hasMore: Boolean(apiResponse.nextPageToken),
    nextPageToken: apiResponse.nextPageToken ?? null,
  };
};

/**
 * Query hook to fetch paginated transaction history for an enterprise customer.
 *
 * @param {string} enterpriseUuid - The enterprise customer UUID
 * @param {number} limit - Number of transactions to fetch per page
 * @param {string} [pageToken] - Optional cursor token for pagination
 * @returns {UseQueryResult} Query result with transactions array and pagination info
 */
export const useTransactions = (
  enterpriseUuid: string,
  limit: number,
  pageToken?: string,
) => useQuery({
  queryKey: billingQueryKeys.transactions(enterpriseUuid, limit, pageToken),
  queryFn: async () => {
    const response = await EnterpriseAccessApiService.getTransactions(
      enterpriseUuid,
      limit,
      pageToken,
    );
    // Transform API response to match component expectations
    return transformTransactionsResponse(response.data);
  },
});

/**
 * Query hook to fetch subscription details for an enterprise customer.
 * Shared by EnterpriseSubsidiesContext (to set `hasBillingSubscription`), the Billing page and
 * RenewalPaymentBanner, so they all read one cached request.
 *
 * @param {string} enterpriseUuid - The enterprise customer UUID
 * @param {object} [options]
 * @param {boolean} [options.retry] - Overrides the app's default retry behavior
 * @param {boolean} [options.refetchOnWindowFocus] - Overrides the app's default refetch-on-focus behavior
 * @returns {UseQueryResult} Query result with subscription data, or null when there is none
 */
export const useSubscription = (
  enterpriseUuid: string,
  { retry, refetchOnWindowFocus }: { retry?: boolean, refetchOnWindowFocus?: boolean } = {},
) => useQuery({
  queryKey: billingQueryKeys.subscription(enterpriseUuid),
  // Only when given: an explicit `undefined` would replace the app's defaults.
  ...(retry === undefined ? {} : { retry }),
  ...(refetchOnWindowFocus === undefined ? {} : { refetchOnWindowFocus }),
  meta: {
    errorMessage: `Failed to fetch billing subscription for enterprise ${enterpriseUuid}`,
  },
  queryFn: async () => {
    let response;
    try {
      response = await EnterpriseAccessApiService.getSubscription(enterpriseUuid);
    } catch (error: any) {
      // Sales-provisioned enterprises have no self-service subscription, so the API returns 404. Cache that as
      // "no subscription" (data) rather than an error: a query with no data refetches on every window focus and
      // flips back to `isLoading`, and it would be logged as a failure.
      if (error?.customAttributes?.httpErrorStatus === 404 || error?.response?.status === 404) {
        return null;
      }
      throw error;
    }
    // API returns subscription data at top level (not nested under 'subscription' key)
    const { data } = response;
    if (!data) {
      return null;
    }
    return {
      ...data,
      productType: data.product_type ?? data.productType ?? 'teams',
    };
  },
});

/**
 * Mutation hook to update billing address.
 * Invalidates the address query on success.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useUpdateBillingAddress = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enterpriseUuid,
      addressData,
    }: {
      enterpriseUuid: string;
      addressData: any;
    }) => {
      const response = await EnterpriseAccessApiService.updateBillingAddress(
        enterpriseUuid,
        addressData,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: billingQueryKeys.address(variables.enterpriseUuid),
      });
    },
  });
};

/**
 * Mutation hook to add a payment method.
 * Invalidates the payment methods query on success.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useAddPaymentMethod = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enterpriseUuid,
      paymentMethodId,
      setAsDefault,
    }: {
      enterpriseUuid: string;
      paymentMethodId: string;
      setAsDefault?: boolean;
    }) => {
      const response = await EnterpriseAccessApiService.addPaymentMethod(
        enterpriseUuid,
        paymentMethodId,
        setAsDefault,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: billingQueryKeys.paymentMethods(variables.enterpriseUuid),
      });
    },
  });
};

/**
 * Mutation hook to set default payment method.
 * Invalidates the payment methods query on success.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useSetDefaultPaymentMethod = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enterpriseUuid,
      paymentMethodId,
    }: {
      enterpriseUuid: string;
      paymentMethodId: string;
    }) => {
      const response = await EnterpriseAccessApiService.setDefaultPaymentMethod(
        enterpriseUuid,
        paymentMethodId,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: billingQueryKeys.paymentMethods(variables.enterpriseUuid),
      });
    },
  });
};

/**
 * Mutation hook to delete a payment method.
 * Invalidates the payment methods query on success.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useDeletePaymentMethod = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enterpriseUuid,
      paymentMethodId,
    }: {
      enterpriseUuid: string;
      paymentMethodId: string;
    }) => {
      const response = await EnterpriseAccessApiService.deletePaymentMethod(
        enterpriseUuid,
        paymentMethodId,
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: billingQueryKeys.paymentMethods(variables.enterpriseUuid),
      });
    },
  });
};

/**
 * Mutation hook to cancel subscription.
 * Uses optimistic updates to immediately reflect the cancelled state in the UI.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useCancelSubscription = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ enterpriseUuid }: { enterpriseUuid: string }) => {
      const response = await EnterpriseAccessApiService.cancelSubscription(enterpriseUuid);
      return response.data;
    },
    onMutate: async ({ enterpriseUuid }) => {
      // Cancel any outgoing refetches to prevent overwriting optimistic update
      await queryClient.cancelQueries({
        queryKey: billingQueryKeys.subscription(enterpriseUuid),
      });

      // Snapshot the previous value
      const previousSubscription = queryClient.getQueryData(
        billingQueryKeys.subscription(enterpriseUuid),
      );

      // Optimistically update to the new value
      queryClient.setQueryData(
        billingQueryKeys.subscription(enterpriseUuid),
        (old: any) => (old ? { ...old, cancelAtPeriodEnd: true } : old),
      );

      // Return context with the snapshot for rollback
      return { previousSubscription };
    },
    onSuccess: (_, variables) => {
      // Ensure the cache reflects the cancelled state after successful mutation
      queryClient.setQueryData(
        billingQueryKeys.subscription(variables.enterpriseUuid),
        (old: any) => (old ? { ...old, cancelAtPeriodEnd: true } : old),
      );
    },
    onError: (_, variables, context) => {
      // Rollback to previous value on error
      if (context?.previousSubscription) {
        queryClient.setQueryData(
          billingQueryKeys.subscription(variables.enterpriseUuid),
          context.previousSubscription,
        );
      }
    },
  });
};

/**
 * Mutation hook to reinstate subscription.
 * Uses optimistic updates to immediately reflect the reinstated state in the UI.
 *
 * @returns {UseMutationResult} Mutation result
 */
export const useReinstateSubscription = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ enterpriseUuid }: { enterpriseUuid: string }) => {
      const response = await EnterpriseAccessApiService.reinstateSubscription(enterpriseUuid);
      return response.data;
    },
    onMutate: async ({ enterpriseUuid }) => {
      // Cancel any outgoing refetches to prevent overwriting optimistic update
      await queryClient.cancelQueries({
        queryKey: billingQueryKeys.subscription(enterpriseUuid),
      });

      // Snapshot the previous value
      const previousSubscription = queryClient.getQueryData(
        billingQueryKeys.subscription(enterpriseUuid),
      );

      // Optimistically update to the new value
      queryClient.setQueryData(
        billingQueryKeys.subscription(enterpriseUuid),
        (old: any) => (old ? { ...old, cancelAtPeriodEnd: false } : old),
      );

      // Return context with the snapshot for rollback
      return { previousSubscription };
    },
    onSuccess: (_, variables) => {
      // Ensure the cache reflects the reinstated state after successful mutation
      queryClient.setQueryData(
        billingQueryKeys.subscription(variables.enterpriseUuid),
        (old: any) => (old ? { ...old, cancelAtPeriodEnd: false } : old),
      );
    },
    onError: (_, variables, context) => {
      // Rollback to previous value on error
      if (context?.previousSubscription) {
        queryClient.setQueryData(
          billingQueryKeys.subscription(variables.enterpriseUuid),
          context.previousSubscription,
        );
      }
    },
  });
};

/**
 * Hook to get localized country options for billing forms.
 *
 * Uses the Intl.DisplayNames API to provide country names in the user's locale.
 * Countries are sorted alphabetically by their localized name.
 *
 * Country codes are sourced from the i18n-iso-countries package (via @edx/frontend-platform),
 * excluding embargoed countries.
 *
 * @returns {Country[]} Array of country options with value (ISO code) and label (localized name)
 *
 * @example
 * const countryOptions = useCountryOptions();
 * // In en-US: [{ value: 'AU', label: 'Australia' }, ...]
 * // In es-ES: [{ value: 'AU', label: 'Australia' }, ...]
 */
export const useCountryOptions = (): Country[] => {
  const intl = useIntl();

  return useMemo(() => {
    const displayNames = new Intl.DisplayNames([intl.locale], {
      type: 'region',
    });

    return getSupportedCountryCodes()
      .map((code) => ({
        value: code,
        label: displayNames.of(code) || code,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, intl.locale));
  }, [intl.locale]);
};
