/**
 * The Four Pieces, by Their Names Inside the App
 *
 * GET /api/v1/app/onboarding/reads — the pieces the introduction's Heart page
 * opens, in its order, each with the title and line of its card (t-206).
 *
 * The resources drawer lists them from here rather than from the public
 * document index, which carries each document's own title. The names are the
 * Heart page's published words (`lib/app/onboarding/heart.ts`). The text itself
 * is `GET /api/v1/app/content/documents/:id`.
 *
 * Authentication: `withGatedAuth`, as the drawer's other request is.
 * Rate limiting: inherited from the `/api/v1/**` section cap. Caching: an ETag
 * and the platform default, as the documents index does and for its reasons.
 */

import type { NextRequest } from 'next/server';

import { getRouteLogger } from '@/lib/api/context';
import { handleAPIError } from '@/lib/api/errors';
import { checkConditional, computeETag } from '@/lib/api/etag';
import { successResponse } from '@/lib/api/responses';
import { getPageWords } from '@/lib/app/content/page-store';
import { withGatedAuth } from '@/lib/app/gateway/guard';
import { readCards } from '@/lib/app/onboarding/heart';

export const GET = withGatedAuth(
  async (request: NextRequest) => {
    const log = await getRouteLogger(request);
    try {
      const payload = { reads: readCards(await getPageWords('heart')) };

      const etag = computeETag(payload);
      const notModified = checkConditional(request, etag);
      if (notModified) return notModified;

      log.info('Onboarding reads served', { count: payload.reads.length });
      return successResponse(payload, undefined, { headers: { ETag: etag } });
    } catch (error) {
      return handleAPIError(error);
    }
  },
  {
    ownership: {
      decidedBy: 'nothing',
      because: 'The same published words for every member. Nothing here is about a person.',
    },
  }
);
