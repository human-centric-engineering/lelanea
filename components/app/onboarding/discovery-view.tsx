import type * as React from 'react';

import { Discovery } from '@/components/app/onboarding/discovery';
import type {
  DiscoveryQuestionProps,
  SelfInquiryContent,
} from '@/components/app/onboarding/self-inquiry';
import { SelfInquiryPreview } from '@/components/app/onboarding/self-inquiry-preview';
import {
  getShownWords,
  type PageSearchParams,
  type ShownWords,
} from '@/lib/app/content/page-preview';
import { modulePath } from '@/lib/app/journey/paths';
import { moduleNameFor } from '@/lib/app/modules/name';
import { getDiscoverySet, type DiscoveryQuestionToAsk } from '@/lib/app/onboarding/discovery-slots';
import type { ReflectionDraft } from '@/lib/app/onboarding/discovery';
import type { DiscoveryState } from '@/lib/app/onboarding/discovery-store';
import { getReflectionDrafts } from '@/lib/app/onboarding/reflection-draft-store';
import { errorName } from '@/lib/app/onboarding/words-free-error';
import { logger } from '@/lib/logging';

/** Said in the module's own area, which would otherwise be blank. */
const UNREADABLE = 'The questions could not be shown just now. Try again in a moment.';

/** A question as the client surface takes it: only what it shows. */
function asProps(q: DiscoveryQuestionToAsk): DiscoveryQuestionProps {
  return {
    id: q.id,
    number: q.number,
    text: q.text,
    ...(q.hint !== undefined && { hint: q.hint }),
    ...(q.conditionalFollowUp !== undefined && { followUp: q.conditionalFollowUp }),
    core: q.core,
  };
}

/** The screen's words and marks as plain objects, which a client component can take. */
function selfInquiryContent({ words, marks }: ShownWords<'self_inquiry'>): SelfInquiryContent {
  return {
    words,
    marks: Object.fromEntries(Object.keys(words).map((key) => [key, marks.field(key)])),
    privacy: marks.paragraphs(words.privacy),
  };
}

/**
 * The discovery questions' server half: the person's state, read on the
 * server, handed to the client surface as plain props (f-onboarding t-104).
 *
 * - `app`: on `/app`, after the reads. The first sitting asks; once the
 *   person has answered, skipped or left, a return offers the next question
 *   instead. Once every question is answered or skipped, the step into the
 *   journey (t-106), and nothing once that is taken. When the
 *   set does not allow partial completion, a return asks again rather than
 *   offering, and there is no way past a question but an answer.
 * - `module`: the area of the module the set names, always, with every
 *   question, and the step into the journey until it is taken. Its path and
 *   name come from the set, not from here.
 *
 * The state comes in already read (`getDiscoveryState`), because both callers
 * need it for something else first: `/app` to know whether anything is left,
 * the module page to know whether this module is the one that asks them.
 *
 * If the screen's words cannot be read, this logs it. On `/app` it then renders
 * nothing, as `FirstRunView` does, which leaves the conversation; the module's
 * area says so.
 */
export async function DiscoveryView({
  userId,
  state,
  where,
}: {
  userId: string;
  state: DiscoveryState;
  where: 'app' | 'module';
}): Promise<React.ReactNode> {
  if (state.set.questions.length === 0) return null;
  if (where === 'app' && state.position.finished && state.handedOff) return null;

  let content: SelfInquiryContent;
  try {
    content = selfInquiryContent(await getShownWords('self_inquiry'));
  } catch (error) {
    logger.error('Self-Inquiry could not be shown', error, { userId });
    return where === 'app' ? null : <p className="text-muted-foreground">{UNREADABLE}</p>;
  }

  // What they have not finished is read here and nowhere the AI's half of this
  // module reads from. Without it the questions still work: a save over words
  // that could not be read is refused, and both are shown.
  let drafts: Record<string, ReflectionDraft> = {};
  try {
    drafts = await getReflectionDrafts(userId, state);
  } catch (error) {
    logger.error('Unfinished reflections could not be read', undefined, {
      userId,
      error: errorName(error),
    });
  }

  const partial = state.set.pacing.allowPartialCompletion;

  return (
    <Discovery
      userId={userId}
      variant={where === 'module' ? 'module' : state.started && partial ? 'offer' : 'first'}
      content={content}
      preamble={state.started ? null : state.set.preamble.text}
      questions={state.set.questions.map(asProps)}
      answers={state.answers}
      versions={state.versions}
      drafts={drafts}
      skipped={state.position.skipped}
      partial={partial}
      moduleHref={modulePath(state.set.moduleSlug)}
      moduleName={moduleNameFor(state.set.moduleSlug)}
      handedOff={state.handedOff}
    />
  );
}

/**
 * The screen for the page editor (t-207): the headings, the preamble and the
 * first question that opens straight to a reflection, all as they are stored.
 */
export async function SelfInquiryStagePreview({ search }: { search: PageSearchParams }) {
  const shown = await getShownWords('self_inquiry', search);
  const { questions, preamble, moduleSlug } = await getDiscoverySet();
  const question = questions.find((q) => !q.conditionalFollowUp) ?? questions[0];
  return (
    <SelfInquiryPreview
      content={selfInquiryContent(shown)}
      preamble={preamble.text}
      question={question ? asProps(question) : null}
      of={questions.length}
      moduleName={moduleNameFor(moduleSlug)}
      borrowed={shown.marks.borrowed('questions')}
    />
  );
}
