import React, {
  createContext, ReactNode, useContext, useMemo, useState,
} from 'react';

/**
 * Lets the multi-plan funding admin tour show what a plan page looks like while a plan is being added to the pool,
 * without saving anything. The tour sets the preview; the plan page renders it; closing the tour clears it.
 */
export const MULTI_PLAN_FUNDING_TOUR_PREVIEW = {
  // Shows nothing extra, but marks the tour as being on the plan page so both previews stay mounted for every
  // plan-page step. Paragon reads the previous checkpoint's target one render after the step changes, so
  // unmounting a step's target as the tour leaves it makes `Checkpoint` dereference null.
  SWITCH: 'switch',
  // The confirmation dialog that appears before a plan joins the pool.
  CONFIRM: 'confirm',
  // The plan as it looks once it is in the pool: switch on, "How it works" shown.
  ENABLED: 'enabled',
} as const;

export type MultiPlanFundingTourPreviewStep = typeof MULTI_PLAN_FUNDING_TOUR_PREVIEW[
  keyof typeof MULTI_PLAN_FUNDING_TOUR_PREVIEW
];

export type MultiPlanFundingTourPreview = {
  planId: string;
  step: MultiPlanFundingTourPreviewStep;
} | null;

type MultiPlanFundingTourPreviewContextValue = {
  preview: MultiPlanFundingTourPreview;
  setPreview: (preview: MultiPlanFundingTourPreview) => void;
};

export const MultiPlanFundingTourPreviewContext = createContext<MultiPlanFundingTourPreviewContextValue>({
  preview: null,
  setPreview: () => {},
});

export const MultiPlanFundingTourPreviewProvider = ({ children }: { children: ReactNode }) => {
  const [preview, setPreview] = useState<MultiPlanFundingTourPreview>(null);
  const value = useMemo(() => ({ preview, setPreview }), [preview]);
  return (
    <MultiPlanFundingTourPreviewContext.Provider value={value}>
      {children}
    </MultiPlanFundingTourPreviewContext.Provider>
  );
};

export const useMultiPlanFundingTourPreview = () => useContext(MultiPlanFundingTourPreviewContext);
