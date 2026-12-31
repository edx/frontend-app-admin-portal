import { useIntl } from '@edx/frontend-platform/i18n';
import messages from '../messages';
import { TourStep } from '../../types';
import { TOUR_TARGETS } from '../../constants';
import { ADMIN_TOUR_EVENT_NAMES } from '../constants';
import { configuration } from '../../../../config';
import { useIsMultiPlanFundingEnabled } from '../../../learner-credit-management/data';

interface CreateTourFlowsProps {
  handleEndTour: (endEventName: string, flowUuid?: string) => void;
}

const SetUpPreferencesFlow = ({
  handleEndTour,
}: CreateTourFlowsProps): Array<TourStep> => {
  const intl = useIntl();
  // Multi-plan learner credit (ENT-12446): the existing step also mentions the "Multi-plan funding" settings tab.
  // This step points at the Settings sidebar link, so it usually renders from another page, before the tab is in
  // the DOM. `useIsMultiPlanFundingEnabled` is the same condition `SettingsTabs` renders the tab on.
  const showMultiPlanFundingCopy = useIsMultiPlanFundingEnabled();

  return [
    {
      title: intl.formatMessage(messages.viewSetUpPreferencesTitle),
      target: `#${TOUR_TARGETS.SETTINGS_SIDEBAR}`,
      placement: 'right',
      body: intl.formatMessage(
        showMultiPlanFundingCopy ? messages.viewSetUpPreferencesWithMultiPlanFunding : messages.viewSetUpPreferences,
      ),
      onEnd: () => handleEndTour(
        ADMIN_TOUR_EVENT_NAMES.SET_UP_PREFERENCES_COMPLETED_EVENT_NAME,
        configuration.ADMIN_ONBOARDING_UUIDS.FLOW_PREFERENCES_UUID,
      ),
    },
  ];
};

export default SetUpPreferencesFlow;
