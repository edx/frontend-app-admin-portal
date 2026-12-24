import { renderHook } from '@testing-library/react';

import { SubsidyRequestsContext } from '../../../../subsidy-requests';
import useIsMultiPlanFundingEnabled from '../useIsMultiPlanFundingEnabled';

const buildWrapper = (subsidyRequestConfiguration) => {
  const Wrapper = ({ children }) => (
    <SubsidyRequestsContext.Provider value={{ subsidyRequestConfiguration }}>
      {children}
    </SubsidyRequestsContext.Provider>
  );
  return Wrapper;
};

describe('useIsMultiPlanFundingEnabled', () => {
  it('is enabled when enterprise-access returns enableMultiPlanFunding: true', () => {
    const wrapper = buildWrapper({ enableMultiPlanFunding: true });
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled(), { wrapper });
    expect(result.current).toBe(true);
  });

  it.each([
    ['the switch or customer setting is off', { enableMultiPlanFunding: false }],
    ['the field is missing', {}],
    ['subsidyRequestConfiguration is undefined', undefined],
  ])('is disabled when %s', (_, subsidyRequestConfiguration) => {
    const wrapper = buildWrapper(subsidyRequestConfiguration);
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled(), { wrapper });
    expect(result.current).toBe(false);
  });

  // `SubsidyRequestsContext` is created without a default value, so a consumer rendered outside the provider
  // reads `undefined`. The hook must fall back to disabled rather than throw.
  it('is disabled, and does not throw, with no SubsidyRequestsContext provider mounted', () => {
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled());
    expect(result.current).toBe(false);
  });
});
