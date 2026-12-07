export type TopUpIneligibilityReason = {
  errorCode: string;
  message: string;
};

export type TopUpEligibility = {
  policyUuid: string;
  isEligible: boolean;
  reasons: TopUpIneligibilityReason[];
  subsidyExpirationDatetime: string | null;
};

export type SubsidyAccessPolicy = {
  uuid: string;
  enterpriseCustomerUuid?: string;
  displayName: string;
  isAssignable: boolean;
  policyType: string;
  assignmentConfiguration: Record<string, string>;
  catalogUuid: string;
  groupAssociations: string[];
  subsidyActiveDatetime: string;
  subsidyExpirationDatetime: string;
  subsidyUuid: string;
  retired: boolean;
  isRetiredOrExpired?: boolean;
  aggregates?: {
    spendAvailableUsd: number;
    amountRedeemedUsd: number;
    amountAllocatedUsd: number;
  };
  bnrEnabled?: boolean;
  // Multi-plan learner credit (ENT-12446): whether the budget is opted in to the multi-plan pool.
  isMultiPlanEligible?: boolean;
  active?: boolean;
  // Budget total in USD cents.
  spendLimit?: number;
};
