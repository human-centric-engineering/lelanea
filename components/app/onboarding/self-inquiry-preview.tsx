'use client';

import * as React from 'react';

import {
  AnswersPrivacy,
  Reflection,
  SelfInquiryIntro,
  type DiscoveryQuestionProps,
  type SelfInquiryContent,
} from '@/components/app/onboarding/self-inquiry';
import { StagePanel } from '@/components/app/onboarding/stage';

const nothing = (): void => undefined;

/**
 * Stage 3 as the page editor shows it (f-introduction t-207): every part at
 * once, Back and Skip included, so each has somewhere to be edited. Nothing it
 * holds saves or goes anywhere.
 */
export function SelfInquiryPreview({
  content,
  preamble,
  question,
  of,
  moduleName,
  borrowed,
}: {
  content: SelfInquiryContent;
  preamble: string;
  question: DiscoveryQuestionProps | null;
  of: number;
  moduleName: string;
  /** Marks Lelañea's words, which are edited with the questions. */
  borrowed: React.HTMLAttributes<HTMLElement>;
}) {
  return (
    <StagePanel stage="self_inquiry" wordmark="start">
      <SelfInquiryIntro content={content} preamble={preamble} preambleProps={borrowed} />
      <AnswersPrivacy content={content} className="mt-6" />
      <hr className="my-8 border-0 border-t border-[var(--color-divider)]" />
      {question ? (
        <Reflection
          userId="preview"
          question={question}
          questionProps={borrowed}
          saved={undefined}
          keeps={false}
          place={{ place: 1, of }}
          content={content}
          moduleName={moduleName}
          onSave={() => Promise.resolve()}
          onBack={nothing}
          onSkip={nothing}
          onLeave={nothing}
        />
      ) : null}
    </StagePanel>
  );
}
