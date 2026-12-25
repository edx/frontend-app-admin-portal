import type { AxiosResponse } from 'axios';
import { getAuthenticatedHttpClient } from '@edx/frontend-platform/auth';
import { camelCaseObject, snakeCaseObject } from '@edx/frontend-platform/utils';

import { configuration } from '../../config';

export type LearnerProfileResponse = Promise<AxiosResponse<LearnerProfileType>>;

type LearnerCreditPlansArgs = {
  enterpriseId: string;
  lmsUserId: string;
};

export type LearnerCreditPlansResponse = {
  data: LearnerCreditPlan[];
};

type SubPlanStripeEvent = {
  upcoming_invoice_amount_due: number | null;
  currency: string | null;
  canceled_date: string | null;
  is_canceled: boolean;
  renewed_subscription_plan_uuid: string | null;
};

export type SubPlanStripeEventResponse = {
  data: SubPlanStripeEvent[];
};

export interface RemindAllApprovedRequestsOptions {
  learnerRequestState?: string;
}

export interface RemindAllApprovedBnrSubsidyRequestsParams {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
  options?: RemindAllApprovedRequestsOptions;
}

export interface CancelAllApprovedBnrSubsidyRequestsOptions {
  learnerRequestState?: string;
}

export interface CancelAllApprovedBnrSubsidyRequestsParams {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
  options?: CancelAllApprovedBnrSubsidyRequestsOptions;
}

type ApproveBnrSubsidyRequestParams = {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
  subsidyRequestUUIDs: string[];
};

type DeclineBnrSubsidyRequestsParams = {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
  subsidyRequestUUIDs: string[];
  declineReason?: string;
};

type ApproveAllBnrSubsidyRequestsParams = {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
};

type ApproveAllBnrSubsidyRequestsResponseData = {
  approved?: string[];
  failed?: string[];
  error_message?: string;
};

export type ApproveAllBnrSubsidyRequestsResponse = AxiosResponse<ApproveAllBnrSubsidyRequestsResponseData>;

type DeclineAllBnrSubsidyRequestsParams = {
  enterpriseId: string;
  subsidyAccessPolicyId: string;
  declineReason?: string;
  options?: Record<string, unknown>;
};

type DeclineAllBnrSubsidyRequestsResponseData = {
  declined?: string[];
  non_declinable?: string[];
};

export type DeclineAllBnrSubsidyRequestsResponse = AxiosResponse<DeclineAllBnrSubsidyRequestsResponseData>;

type DeclineBnrSubsidyRequestResponseData = {
  declined?: string[];
  non_declinable?: string[];
};

export type DeclineBnrSubsidyRequestResponse = AxiosResponse<DeclineBnrSubsidyRequestResponseData>;

type TopUpEligibilityArgs = {
  enterpriseCustomerUuid: string;
};

type TopUpEligibilityResponseData = {
  results: {
    policy_uuid: string;
    is_eligible: boolean;
    reasons: { error_code: string; message: string }[];
    subsidy_expiration_datetime: string | null;
  }[];
};

class EnterpriseAccessApiService {
  static baseUrl = `${configuration.ENTERPRISE_ACCESS_BASE_URL}/api/v1`;

  static billingBaseUrl = `${configuration.ENTERPRISE_ACCESS_BASE_URL}/api/v1/billing-management`;

  static apiClient = getAuthenticatedHttpClient;

  /**
   * Retrieves available learner credit plans for a specific learner in an enterprise.
   * @param {Object} args - The arguments object
   * @param {string} args.enterpriseId - The UUID of the enterprise customer
   * @param {string} args.lmsUserId - The unique ID of the LMS user
   * @returns {Promise<LearnerCreditPlansResponse>}
   * A promise that resolves to an object containing an array of learner credit plans
   */
  static getLearnerCreditPlans({
    enterpriseId,
    lmsUserId,
  }: LearnerCreditPlansArgs): Promise<LearnerCreditPlansResponse> {
    const url = `${EnterpriseAccessApiService.baseUrl}/policy-redemption/credits_available/?enterprise_customer_uuid=${enterpriseId}&lms_user_id=${lmsUserId}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  static getSubsidyRequestConfiguration({ enterpriseId }) {
    const url = `${EnterpriseAccessApiService.baseUrl}/customer-configurations/${enterpriseId}/`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  static createSubsidyRequestConfiguration({
    enterpriseId,
    subsidyType,
  }) {
    const url = `${EnterpriseAccessApiService.baseUrl}/customer-configurations/`;
    const options = {
      enterprise_customer_uuid: enterpriseId,
      subsidy_requests_enabled: false,
      subsidy_type: subsidyType,
    };

    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  static updateSubsidyRequestConfiguration(
    enterpriseId,
    options,
  ) {
    const url = `${EnterpriseAccessApiService.baseUrl}/customer-configurations/${enterpriseId}/`;
    return EnterpriseAccessApiService.apiClient().patch(url, options);
  }

  static approveLicenseRequests({
    enterpriseId,
    licenseRequestUUIDs,
    subscriptionPlanUUID,
  }) {
    const options = {
      subsidy_request_uuids: licenseRequestUUIDs,
      subscription_plan_uuid: subscriptionPlanUUID,
      enterprise_customer_uuid: enterpriseId,
      send_notification: true,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/license-requests/approve/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  static declineLicenseRequests({
    enterpriseId,
    subsidyRequestUUIDS,
    sendNotification,
    unlinkUsersFromEnterprise,
  }) {
    const options = {
      subsidy_request_uuids: subsidyRequestUUIDS,
      enterprise_customer_uuid: enterpriseId,
      send_notification: sendNotification,
      unlink_users_from_enterprise: unlinkUsersFromEnterprise,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/license-requests/decline/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  static approveCouponCodeRequests({
    enterpriseId,
    couponCodeRequestUUIDs,
    couponId,
  }) {
    const options = {
      subsidy_request_uuids: couponCodeRequestUUIDs,
      coupon_id: couponId,
      enterprise_customer_uuid: enterpriseId,
      send_notification: true,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/coupon-code-requests/approve/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  static declineCouponCodeRequests({
    enterpriseId,
    subsidyRequestUUIDS,
    sendNotification,
    unlinkUsersFromEnterprise,
  }) {
    const options = {
      subsidy_request_uuids: subsidyRequestUUIDS,
      enterprise_customer_uuid: enterpriseId,
      send_notification: sendNotification,
      unlink_users_from_enterprise: unlinkUsersFromEnterprise,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/coupon-code-requests/decline/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  static getLicenseRequests(enterpriseId, requestStatusFilters, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseId,
      ...options,
    });
    if (requestStatusFilters?.length > 0) {
      params.set('state', requestStatusFilters.join(','));
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/license-requests/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  static getLicenseRequestOverview(enterpriseId, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseId,
      ...options,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/license-requests/overview/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  static getCouponCodeRequests(enterpriseId, requestStatusFilters, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseId,
      ...options,
    });
    if (requestStatusFilters?.length > 0) {
      params.set('state', requestStatusFilters.join(','));
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/coupon-code-requests/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  static getCouponCodeRequestOverview(enterpriseId, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseId,
      ...options,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/coupon-code-requests/overview/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * List content assignments for a specific AssignmentConfiguration.
   */
  static listContentAssignments(assignmentConfigurationUUID, options: any = {}) {
    const { learnerState, includeExpired = false, ...optionsRest } = options;
    const params = {
      page: 1,
      page_size: 25,
      // Include allocated and errored assignments by default; include expired only when
      // explicitly requested via `includeExpired`. Never include canceled or accepted.
      state__in: includeExpired ? 'allocated,errored,expired' : 'allocated,errored',
      ...snakeCaseObject(optionsRest),
    };
    if (learnerState) {
      params.learner_state__in = learnerState;
    }
    const url = EnterpriseAccessApiService.getAdminAssignmentsUrl(assignmentConfigurationUUID, params);
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Returns the URL of the admin content assignments API of an AssignmentConfiguration, with the given query params.
   */
  static getAdminAssignmentsUrl(
    assignmentConfigurationUUID: string,
    params: ConstructorParameters<typeof URLSearchParams>[0],
  ) {
    const urlParams = new URLSearchParams(params);
    return `${EnterpriseAccessApiService.baseUrl}/assignment-configurations/${assignmentConfigurationUUID}/admin/assignments/?${urlParams.toString()}`;
  }

  /**
   * List content assignments for a specific AssignmentConfiguration, most recently active first (by allocation
   * or reminder time). No state filter is applied, so assignments in every state (including any added later) are
   * returned. Each assignment includes its actions with the audit trail fields (actor, source, affected learner),
   * which are used to build the learner credit audit trail. `signal` cancels the request (e.g. when the audit trail
   * query is cancelled).
   */
  static listContentAssignmentsWithAuditTrail(
    assignmentConfigurationUUID: string,
    { signal, ...options }: { page?: number, pageSize?: number, signal?: AbortSignal } = {},
  ) {
    const params = {
      page: 1,
      page_size: 100,
      ordering: '-recent_action_time',
      ...snakeCaseObject(options),
    };
    const url = EnterpriseAccessApiService.getAdminAssignmentsUrl(assignmentConfigurationUUID, params);
    return EnterpriseAccessApiService.apiClient().get(url, { signal });
  }

  /**
   * List the subsidy access policies (budgets) of an enterprise customer. Only active policies are listed,
   * unless `includeInactive` is true. Results are paginated; `page` selects the page to fetch. `signal`, when
   * given, cancels the request.
   */
  static listSubsidyAccessPolicies(
    enterpriseCustomerId,
    {
      includeInactive = false,
      page,
      signal,
    }: { includeInactive?: boolean, page?: number, signal?: AbortSignal } = {},
  ) {
    const queryParams = new URLSearchParams({
      enterprise_customer_uuid: enterpriseCustomerId,
    });
    if (!includeInactive) {
      queryParams.append('active', 'true');
    }
    if (page) {
      queryParams.append('page', page.toString());
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/subsidy-access-policies/?${queryParams.toString()}`;
    // Existing callers don't pass a `signal`, so the request is unchanged for them.
    return signal
      ? EnterpriseAccessApiService.apiClient().get(url, { signal })
      : EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Export a subsidy's Learner Credit spent transactions as a CSV file.
   * @param {Object} args
   * @param {String} args.enterpriseCustomerUuid The enterprise customer that owns the subsidy.
   * @param {String} args.subsidyUuid The subsidy whose spent transactions should be exported.
   * @param {String} [args.subsidyAccessPolicyUuid] Only export spend from this policy (budget).
   * @param {String} [args.search] Free-text search filter (e.g., learner email or course title).
   * @returns {Promise<AxiosResponse<Blob>>} The CSV report as a Blob.
   */
  static exportSubsidyTransactions({
    enterpriseCustomerUuid,
    subsidyUuid,
    subsidyAccessPolicyUuid,
    search,
  }: {
    enterpriseCustomerUuid: string;
    subsidyUuid: string;
    subsidyAccessPolicyUuid?: string;
    search?: string;
  }): Promise<AxiosResponse<Blob>> {
    const queryParams = new URLSearchParams({
      enterprise_customer_uuid: enterpriseCustomerUuid,
      subsidy_uuid: subsidyUuid,
    });
    if (subsidyAccessPolicyUuid) {
      queryParams.append('subsidy_access_policy_uuid', subsidyAccessPolicyUuid);
    }
    if (search) {
      queryParams.append('search', search);
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/subsidy-access-policies/transactions/export/?${queryParams.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url, { responseType: 'blob' });
  }

  /**
   * Cancel content assignments for a specific AssignmentConfiguration.
   */
  static cancelContentAssignments(assignmentConfigurationUUID, assignmentUuids) {
    const options = {
      assignment_uuids: assignmentUuids,
    };
    const url = `${EnterpriseAccessApiService.baseUrl}/assignment-configurations/${assignmentConfigurationUUID}/admin/assignments/cancel/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Cancel ALL content assignments for a specific AssignmentConfiguration.
   */
  static cancelAllContentAssignments(assignmentConfigurationUUID, options: any = {}) {
    const { learnerState, ...optionsRest } = options;
    const params = {
      ...snakeCaseObject(optionsRest),
    };
    if (learnerState) {
      params.learner_state__in = learnerState;
    }
    const urlParams = new URLSearchParams(params);
    let url = `${EnterpriseAccessApiService.baseUrl}/assignment-configurations/${assignmentConfigurationUUID}/admin/assignments/cancel-all/`;
    if (Object.keys(params).length > 0) {
      url += `?${urlParams.toString()}`;
    }
    return EnterpriseAccessApiService.apiClient().post(url);
  }

  /**
   * Remind content assignments for a specific AssignmentConfiguration.
   */
  static remindContentAssignments(assignmentConfigurationUUID, assignmentUuids) {
    const options = {
      assignment_uuids: assignmentUuids,
    };
    const url = `${EnterpriseAccessApiService.baseUrl}/assignment-configurations/${assignmentConfigurationUUID}/admin/assignments/remind/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Remind ALL content assignments for a specific AssignmentConfiguration.
   */
  static remindAllContentAssignments(assignmentConfigurationUUID, options: any = {}) {
    const { learnerState, ...optionsRest } = options;
    const params = {
      ...snakeCaseObject(optionsRest),
    };
    if (learnerState) {
      params.learner_state__in = learnerState;
    }
    const urlParams = new URLSearchParams(params);
    let url = `${EnterpriseAccessApiService.baseUrl}/assignment-configurations/${assignmentConfigurationUUID}/admin/assignments/remind-all/`;
    if (Object.keys(params).length > 0) {
      url += `?${urlParams.toString()}`;
    }
    return EnterpriseAccessApiService.apiClient().post(url);
  }

  /**
   * Retrieve a specific subsidy access policy.
   * @param {string} subsidyAccessPolicyUUID The UUID of the subsidy access policy to retrieve.
   * @returns {Promise} - A promise that resolves to the response from the API.
   */
  static retrieveSubsidyAccessPolicy(subsidyAccessPolicyUUID) {
    const url = `${EnterpriseAccessApiService.baseUrl}/subsidy-access-policies/${subsidyAccessPolicyUUID}/`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Opt a budget in to (or out of) the multi-plan learner credit pool (ENT-12446).
   * Responds 200 with the updated policy, or 422 when multi-plan funding is turned off for the customer.
   * @param {string} subsidyAccessPolicyUUID The UUID of the subsidy access policy (budget).
   * @param {boolean} isMultiPlanEligible Whether the budget should be part of the multi-plan pool.
   */
  static updateSubsidyAccessPolicyMultiPlanFunding(subsidyAccessPolicyUUID: string, isMultiPlanEligible: boolean) {
    const url = `${EnterpriseAccessApiService.baseUrl}/subsidy-access-policies/${subsidyAccessPolicyUUID}/multi-plan-funding/`;
    return EnterpriseAccessApiService.apiClient().patch(url, { is_multi_plan_eligible: isMultiPlanEligible });
  }

  /**
   * Allocates assignments for a specific subsidy access policy.
   * @param {String} subsidyAccessPolicyUUID The UUID of the subsidy access policy to allocate content assignments for.
   * @param {Object} payload The metadata to send to the API, including learner emails and the content key.
   * @returns {Promise} - A promise that resolves to the response from the API.
   */
  static allocateContentAssignments(subsidyAccessPolicyUUID, payload) {
    const url = `${EnterpriseAccessApiService.baseUrl}/policy-allocation/${subsidyAccessPolicyUUID}/allocate/`;
    return EnterpriseAccessApiService.apiClient().post(url, payload);
  }

  static fetchSubsidyHydratedGroupMembersData(subsidyAccessPolicyUUID, options, selectedEmails) {
    const queryParams = new URLSearchParams(options);
    if (selectedEmails) {
      selectedEmails.forEach((email) => queryParams.append('learners', email));
    }
    const subsidyHydratedGroupLearnersEndpoint = `${EnterpriseAccessApiService.baseUrl}/subsidy-access-policies/${subsidyAccessPolicyUUID}/group-members?${queryParams.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(subsidyHydratedGroupLearnersEndpoint);
  }

  /**
   * Aggregates subscriptions, course enrollments, and flex group memberships to support the learner profile view
   * @param {String} userEmail The email address for a learner within an enterprise
   * @param {String} lmsUserId The unique ID of an LMS user
   * @param {String} enterpriseUuid The UUID of an enterprise customer
   * @returns {LearnerProfileResponse} - The API response of the aggregate endpoint
   */
  static async fetchAdminLearnerProfileData(
    userEmail: string,
    lmsUserId: string,
    enterpriseUuid: string,
  ): LearnerProfileResponse {
    const queryParams = new URLSearchParams({
      user_email: userEmail,
      lms_user_id: lmsUserId,
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/admin-view/learner_profile/?${queryParams.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().get(url);
    return camelCaseObject(response);
  }

  /**
   * Fetches BNR subsidy requests for a specific enterprise.
   * @param {string} enterpriseUUID - The UUID of the enterprise customer.
   * @param {Object} options - Additional query parameters to filter the requests.
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the API response.
   */
  static fetchBnrSubsidyRequests(enterpriseUUID, policyUuid, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUUID,
      policy_uuid: policyUuid,
      ...options,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Declines a BNR (Browse and Request) subsidy request for an enterprise.
   *
   * @param params - The parameters for declining the subsidy request
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyRequestUUID - The UUID of the subsidy request to decline
   * @param params.sendNotification - Whether to send a notification about the decline
   * @param params.declineReason - The reason for declining
   * @returns A promise that resolves to the API response for the decline operation
   */
  static declineBnrSubsidyRequest({
    enterpriseId,
    subsidyRequestUUID,
    sendNotification,
    declineReason,
  }): Promise<DeclineBnrSubsidyRequestResponse> {
    const options = {
      subsidy_request_uuid: subsidyRequestUUID,
      enterprise_customer_uuid: enterpriseId,
      send_notification: sendNotification,
      decline_reason: declineReason,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/decline/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Approves BNR (Browse and Request) subsidy requests for an enterprise.
   *
   * @param params - The parameters for approving the subsidy requests
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy policy
   * @param params.subsidyRequestUUIDs - The UUIDs of the subsidy requests to approve
   * @returns A promise that resolves to the API response for the approve operation
   */
  static approveBnrSubsidyRequest({
    enterpriseId,
    subsidyAccessPolicyId,
    subsidyRequestUUIDs,
  }: ApproveBnrSubsidyRequestParams) {
    const options = {
      learner_credit_request_uuids: subsidyRequestUUIDs,
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/approve/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Declines a list of BNR (Browse and Request) subsidy requests for an enterprise.
   *
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy policy
   * @param params.subsidyRequestUUIDs - The UUIDs of the subsidy requests to decline
   * @param params.declineReason - Optional reason for declining the requests
   * @returns A promise that resolves to the API response for the decline operation
   */
  static bulkDeclineBnrSubsidyRequests({
    enterpriseId,
    subsidyAccessPolicyId,
    subsidyRequestUUIDs,
    declineReason,
  }: DeclineBnrSubsidyRequestsParams): Promise<DeclineBnrSubsidyRequestResponse> {
    const options: Record<string, unknown> = {
      subsidy_request_uuids: subsidyRequestUUIDs,
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
    };
    if (declineReason) {
      options.decline_reason = declineReason;
    }

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/decline/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Approves all approvable BNR subsidy requests for an enterprise policy.
   *
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy policy
   * @returns A promise that resolves with {approved, failed, error_message}
   */
  static approveAllBnrSubsidyRequests({
    enterpriseId,
    subsidyAccessPolicyId,
  }: ApproveAllBnrSubsidyRequestsParams): Promise<ApproveAllBnrSubsidyRequestsResponse> {
    const options = {
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/approve-all/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Declines all declinable BNR subsidy requests for an enterprise policy.
   *
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy policy
   * @param params.declineReason - Optional reason applied to every declined request
   * @param params.options - Additional options for filtering matching requests
   * @returns A promise that resolves with {declined, non_declinable}
   */
  static declineAllBnrSubsidyRequests({
    enterpriseId,
    subsidyAccessPolicyId,
    declineReason,
    options: filterOptions = {},
  }: DeclineAllBnrSubsidyRequestsParams): Promise<DeclineAllBnrSubsidyRequestsResponse> {
    const options: Record<string, unknown> = {
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
      ...filterOptions,
    };
    if (declineReason) {
      options.decline_reason = declineReason;
    }

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/decline-all/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Cancels an approved BNR (Browse and Request) subsidy request for an enterprise.
   *
   * @param params - The parameters for canceling the approved subsidy request
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyRequestUUID - The UUID of the approved subsidy request to cancel
   * @returns A promise that resolves to the API response for the cancel operation
   */
  static cancelApprovedBnrSubsidyRequest({
    enterpriseId,
    subsidyRequestUUID,
  }) {
    const options = {
      request_uuid: subsidyRequestUUID,
      enterprise_customer_uuid: enterpriseId,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/cancel/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Cancels multiple approved BNR (Browse and Request) subsidy requests for an enterprise.
   *
   * @param params - The parameters for canceling approved subsidy requests in bulk
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyRequestUUIDs - The UUIDs of approved subsidy requests to cancel
   * @returns A promise that resolves to the API response for the cancel operation
   */
  static cancelApprovedBnrSubsidyRequests({
    enterpriseId,
    subsidyRequestUUIDs,
  }) {
    const options = {
      learner_credit_request_uuids: subsidyRequestUUIDs,
      enterprise_customer_uuid: enterpriseId,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/bulk-cancel/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Cancels ALL approved BNR (Browse and Request) subsidy requests for an enterprise policy.
   *
   * @param params - The parameters for canceling all approved subsidy requests
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy access policy
   * @param params.options - Additional options for filtering (e.g., learnerRequestState)
   * @returns A promise that resolves to the API response for the cancel-all operation
   */
  static cancelAllApprovedBnrSubsidyRequests({
    enterpriseId,
    subsidyAccessPolicyId,
    options = {},
  }: CancelAllApprovedBnrSubsidyRequestsParams): Promise<AxiosResponse> {
    const { learnerRequestState } = options;
    const body: Record<string, string> = {
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
    };
    if (learnerRequestState) {
      body.learner_request_state = learnerRequestState;
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/cancel-all/`;
    return EnterpriseAccessApiService.apiClient().post(url, body);
  }

  /**
   * Send reminder for approved BNR (Browse and Request) subsidy requests for an enterprise.
   *
   * @param params - The parameters for reminding the approved subsidy requests
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyRequestUuids - Array of UUIDs of the approved bnr requests for reminder
   * @returns A promise that resolves to the API response for the remind operation
   */
  static remindApprovedBnrSubsidyRequests({
    enterpriseId,
    subsidyRequestUuids,
  }) {
    const options = {
      learner_credit_request_uuids: subsidyRequestUuids,
      enterprise_customer_uuid: enterpriseId,
    };

    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/remind/`;
    return EnterpriseAccessApiService.apiClient().post(url, options);
  }

  /**
   * Send reminder for ALL approved BNR (Browse and Request) subsidy requests for an enterprise.
   *
   * @param params - The parameters for reminding all approved subsidy requests
   * @param params.enterpriseId - The UUID of the enterprise customer
   * @param params.subsidyAccessPolicyId - The UUID of the subsidy access policy
   * @param params.options - Additional options for filtering (e.g., learnerRequestState)
   * @returns A promise that resolves to the API response for the remind-all operation
   */
  static remindAllApprovedBnrSubsidyRequests({
    enterpriseId,
    subsidyAccessPolicyId,
    options = {},
  }: RemindAllApprovedBnrSubsidyRequestsParams): Promise<AxiosResponse> {
    const { learnerRequestState } = options;
    const body: Record<string, string> = {
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: subsidyAccessPolicyId,
    };
    if (learnerRequestState) {
      body.learner_request_state = learnerRequestState;
    }
    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/remind-all/`;
    return EnterpriseAccessApiService.apiClient().post(url, body);
  }

  /**
   * Fetches an overview of BNR subsidy requests for a specific enterprise. This includes count of requests by status.
   * @param {string} enterpriseUUID - The UUID of the enterprise customer.
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the API response.
   */
  static fetchBnrSubsidyRequestsOverview(enterpriseId, policyId, options = {}) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseId,
      policy_uuid: policyId,
      ...options,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-requests/overview/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Fetches information regarding a trial SubscriptionPlan from Stripe
   * @param {string} subPlanUuid - The UUID of the subscription plan.
   *
   * @returns {Promise<SubPlanStripeEventResponse>}
   * A promise that resolves to an AxiosResponse with upcoming_invoice_amount_due, currency, and canceled_date
   */
  static fetchStripeEvent(subPlanUuid: string): Promise<SubPlanStripeEventResponse> {
    const params = new URLSearchParams({
      subscription_plan_uuid: subPlanUuid,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/stripe-event-summary/get-stripe-subscription-plan-info/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Creates a stripe billing portal session in order to fetch the URL to the Stripe portal
   * @param {string} enterpriseUuid - The UUID of the enterprise customer.
   *
   * @returns A promise that resolves to an AxiosResponse with Stripe billing portal session
   */
  static fetchStripeBillingPortalSession(enterpriseUuid: string) {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });

    const url = `${EnterpriseAccessApiService.baseUrl}/customer-billing/create-enterprise-admin-portal-session/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  /**
   * Retrieves Learner Credit top-up ("Add funds") eligibility for an enterprise's budgets.
   * @param {Object} args - The arguments object
   * @param {string} args.enterpriseCustomerUuid - The UUID of the enterprise customer
   *
   * @returns A promise that resolves to an AxiosResponse with a `results` array, one row per budget
   */
  static getTopUpEligibility({
    enterpriseCustomerUuid,
  }: TopUpEligibilityArgs): Promise<AxiosResponse<TopUpEligibilityResponseData>> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseCustomerUuid,
    });
    const url = `${EnterpriseAccessApiService.baseUrl}/learner-credit-top-ups/eligibility/?${params.toString()}`;
    return EnterpriseAccessApiService.apiClient().get(url);
  }

  // ========== Billing Management Methods ==========

  /**
   * Retrieves the billing address for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the billing address data
   */
  static async getBillingAddress(enterpriseUuid: string): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/address/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().get(url);
    return camelCaseObject(response);
  }

  /**
   * Updates the billing address for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @param {Object} addressData - The billing address data to update
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the updated billing address data
   */
  static async updateBillingAddress(
    enterpriseUuid: string,
    addressData: Record<string, any>,
  ): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/address/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().post(
      url,
      snakeCaseObject(addressData),
    );
    return camelCaseObject(response);
  }

  /**
   * Retrieves all payment methods for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the payment methods data
   */
  static async getPaymentMethods(enterpriseUuid: string): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/payment-methods/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().get(url);
    return camelCaseObject(response);
  }

  /**
   * Attaches a Stripe payment method to an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @param {string} paymentMethodId - The Stripe payment method ID to attach
   * @param {boolean} setAsDefault - Whether to set this payment method as default (optional)
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the attached payment method data
   */
  static async addPaymentMethod(
    enterpriseUuid: string,
    paymentMethodId: string,
    setAsDefault?: boolean,
  ): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/payment-methods/?${params.toString()}`;
    const body = {
      payment_method_id: paymentMethodId,
      ...(setAsDefault !== undefined && { set_as_default: setAsDefault }),
    };
    const response = await EnterpriseAccessApiService.apiClient().post(url, body);
    return camelCaseObject(response);
  }

  /**
   * Sets a payment method as the default for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @param {string} paymentMethodId - The ID of the payment method to set as default
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the updated payment method data
   */
  static async setDefaultPaymentMethod(
    enterpriseUuid: string,
    paymentMethodId: string,
  ): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/payment-methods/${paymentMethodId}/set-default/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().post(url, {});
    return camelCaseObject(response);
  }

  /**
   * Deletes a payment method for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @param {string} paymentMethodId - The ID of the payment method to delete
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the deletion confirmation
   */
  static async deletePaymentMethod(
    enterpriseUuid: string,
    paymentMethodId: string,
  ): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/payment-methods/${paymentMethodId}/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().delete(url);
    return camelCaseObject(response);
  }

  /**
   * Retrieves paginated transaction history for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @param {number} limit - The maximum number of transactions to return
   * @param {string} pageToken - The pagination token for fetching the next page (optional)
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the transactions data
   */
  static async getTransactions(
    enterpriseUuid: string,
    limit: number,
    pageToken?: string,
  ): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
      limit: limit.toString(),
    });
    if (pageToken) {
      params.set('page_token', pageToken);
    }
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/transactions/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().get(url);
    return camelCaseObject(response);
  }

  /**
   * Retrieves subscription details for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the subscription data
   */
  static async getSubscription(enterpriseUuid: string): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/subscription/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().get(url);
    return camelCaseObject(response);
  }

  /**
   * Cancels a subscription for an enterprise customer at the end of the current period.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the cancellation confirmation
   */
  static async cancelSubscription(enterpriseUuid: string): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/subscription/cancel/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().post(url, {});
    return camelCaseObject(response);
  }

  /**
   * Reinstates a canceled subscription for an enterprise customer.
   * @param {string} enterpriseUuid - The UUID of the enterprise customer
   * @returns {Promise<AxiosResponse>} - A promise that resolves to the reinstatement confirmation
   */
  static async reinstateSubscription(enterpriseUuid: string): Promise<AxiosResponse> {
    const params = new URLSearchParams({
      enterprise_customer_uuid: enterpriseUuid,
    });
    const url = `${EnterpriseAccessApiService.billingBaseUrl}/subscription/reinstate/?${params.toString()}`;
    const response = await EnterpriseAccessApiService.apiClient().post(url, {});
    return camelCaseObject(response);
  }
}

export default EnterpriseAccessApiService;
