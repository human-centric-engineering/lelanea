/**
 * The Discovery Questions — the Caller's Unfinished Reflections
 *
 * GET /api/v1/app/onboarding/discovery/draft — what the caller has written and
 *     not finished, by question id.
 * PUT /api/v1/app/onboarding/discovery/draft — keep what is in one question's
 *     box: `{ "userId", "questionId", "words", "branch"?, "savedAs", "read" }`.
 *     No words removes what was kept.
 *
 * A draft is not an answer: it moves nothing on, and the AI never reads it. The
 * rules are in `lib/app/onboarding/reflection-draft-store.ts`.
 *
 * - **`409`** when another device has saved since: nothing is written, and
 *   `details.current` is what is kept there now, the caller's own words, so they
 *   can choose. `null` when it is gone.
 * - **`403`** when `userId`, whose page sent this, is not who is signed in: the
 *   words on a page left open belong to the person who wrote them.
 * - **`400`** for a question outside the caller's current set, or words over the
 *   answer's limit. A choice on a question that no longer asks one is dropped
 *   rather than refused, so its words are still kept.
 *
 * Authentication: `withGatedAuth`, and both methods refuse an API key. These are
 * unfinished private words: no key reads or writes them.
 *
 * Rate limiting: inherited from the `/api/v1/**` section cap (100 a minute). The
 * page spaces its saves well inside it.
 */

import type { NextRequest } from 'next/server';
import { type AuthSession, type WithAuthOptions } from '@/lib/auth/guards';
import { withGatedAuth } from '@/lib/app/gateway/guard';
import { isApiKeySession } from '@/lib/auth/api-keys';
import { errorResponse, successResponse } from '@/lib/api/responses';
import {
  APIError,
  ErrorCodes,
  ForbiddenError,
  ValidationError,
  handleAPIError,
} from '@/lib/api/errors';
import { validateRequestBody } from '@/lib/api/validation';
import { getRouteLogger } from '@/lib/api/context';
import { saveReflectionDraftSchema } from '@/lib/app/onboarding/discovery';
import { getDiscoverySet } from '@/lib/app/onboarding/discovery-slots';
import { getDiscoveryState } from '@/lib/app/onboarding/discovery-store';
import {
  errorName,
  getReflectionDrafts,
  saveReflectionDraft,
} from '@/lib/app/onboarding/reflection-draft-store';

const OWNERSHIP: WithAuthOptions = {
  ownership: {
    decidedBy: 'self',
    because:
      "Every read and write is keyed on the caller's own id. The body's userId is only compared with it, and refused when it differs.",
  },
};

function refuseKeys(session: AuthSession): void {
  if (isApiKeySession(session)) {
    throw new ForbiddenError('Only a signed-in person can read or write their own reflections.');
  }
}

/** `handleAPIError` logs what it is given, and a database error can quote the words. */
function failed(error: unknown): Response {
  return handleAPIError(
    error instanceof APIError
      ? error
      : new APIError(
          `An unfinished reflection could not be read or kept (${errorName(error)})`,
          ErrorCodes.INTERNAL_ERROR
        )
  );
}

export const GET = withGatedAuth(async (_request: NextRequest, session: AuthSession) => {
  try {
    refuseKeys(session);
    const state = await getDiscoveryState(session.user.id);
    if (state === null) throw new Error('Discovery state could not be read');
    return successResponse({ drafts: await getReflectionDrafts(session.user.id, state) });
  } catch (error) {
    return failed(error);
  }
}, OWNERSHIP);

export const PUT = withGatedAuth(async (request: NextRequest, session: AuthSession) => {
  const log = await getRouteLogger(request);
  const userId = session.user.id;
  try {
    refuseKeys(session);
    const body = await validateRequestBody(request, saveReflectionDraftSchema);
    if (body.userId !== userId) {
      throw new ForbiddenError('Someone else is signed in now, so nothing was saved.');
    }
    const set = await getDiscoverySet();
    const question = set.questions.find((q) => q.id === body.questionId);
    if (!question) {
      throw new ValidationError('That question is not in your current set.', {
        questionId: ['Not a question in your current set'],
      });
    }

    const result = await saveReflectionDraft(userId, question, body);
    // Never the words.
    log.debug('Unfinished reflection', {
      userId,
      questionId: question.id,
      outcome: result.outcome,
    });
    if (result.outcome === 'moved') {
      // Answered here rather than thrown, which would hand the words to a log.
      return errorResponse('This was changed on another device since.', {
        code: ErrorCodes.CONFLICT,
        status: 409,
        details: { current: result.current },
      });
    }
    return successResponse(result);
  } catch (error) {
    return failed(error);
  }
}, OWNERSHIP);
