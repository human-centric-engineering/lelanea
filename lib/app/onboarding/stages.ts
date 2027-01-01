/**
 * The introduction's three stages, in the order a new member meets them
 * (f-introduction). The stage marker is worked out from this list, so its
 * bars and its words cannot disagree about how many there are.
 */
export const INTRODUCTION_STAGES = ['invitation', 'heart', 'self_inquiry'] as const;
export type IntroductionStage = (typeof INTRODUCTION_STAGES)[number];

/** Where someone is, in words: what a screen reader hears for the marker. */
export function stageLabel(stage: IntroductionStage): string {
  return `Stage ${INTRODUCTION_STAGES.indexOf(stage) + 1} of ${INTRODUCTION_STAGES.length}`;
}
