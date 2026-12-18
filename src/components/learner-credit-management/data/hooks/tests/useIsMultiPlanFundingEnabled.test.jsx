import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureMockStore from 'redux-mock-store';

import { features } from '../../../../../config';
import useIsMultiPlanFundingEnabled, { selectIsMultiPlanFundingEnabled } from '../useIsMultiPlanFundingEnabled';

const mockStore = configureMockStore();

const buildWrapper = (enterpriseFeatures) => {
  const store = mockStore({ portalConfiguration: { enterpriseFeatures } });
  const Wrapper = ({ children }) => <Provider store={store}>{children}</Provider>;
  return Wrapper;
};

describe('useIsMultiPlanFundingEnabled', () => {
  afterEach(() => {
    features.MULTI_PLAN_FUNDING = false;
  });

  it('is enabled when the enterprise customer flag is on', () => {
    const wrapper = buildWrapper({ enterpriseMultiPlanFundingEnabled: true });
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled(), { wrapper });
    expect(result.current).toBe(true);
  });

  it.each([
    ['the flag is off', { enterpriseMultiPlanFundingEnabled: false }],
    ['the flag is missing', {}],
    ['enterpriseFeatures is undefined', undefined],
  ])('is disabled when %s', (_, enterpriseFeatures) => {
    const wrapper = buildWrapper(enterpriseFeatures);
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled(), { wrapper });
    expect(result.current).toBe(false);
  });

  // TEMPORARY (ENT-12457): remove alongside the override once openedx/edx-enterprise#2771 ships.
  it('is enabled by the frontend override while the customer flag is still off', () => {
    features.MULTI_PLAN_FUNDING = true;
    const wrapper = buildWrapper({ enterpriseMultiPlanFundingEnabled: false });
    const { result } = renderHook(() => useIsMultiPlanFundingEnabled(), { wrapper });
    expect(result.current).toBe(true);
  });

  it('leaves the customer selector untouched by the frontend override', () => {
    features.MULTI_PLAN_FUNDING = true;
    const state = { portalConfiguration: { enterpriseFeatures: {} } };
    expect(selectIsMultiPlanFundingEnabled(state)).toBe(false);
  });
});
