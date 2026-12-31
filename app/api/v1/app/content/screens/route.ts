/**
 * Authored Content — The App's Screens
 *
 * GET /api/v1/app/content/screens — the words each screen of the iPhone and
 * Android App owns, by screen id and field key (f-page-editor t-202). How the
 * App should use them is in `.context/app/content.md`, "The App's own words".
 *
 * Authentication: none. Welcome and Sign in are shown before anyone has an
 * account, and one request brings every screen.
 *
 * **Published words only.** A draft lives in another table (`app_content_draft`)
 * which this never reads, and there is no flag that asks for one: an admin gets
 * what everyone gets. Who edited a screen is on its revisions, not on the row
 * read here. Only `surface: 'app'` pages are served; the website's pages and the
 * emails are not.
 *
 * Rate limiting: inherited from the `/api/v1/**` section cap in
 * `lib/security/rate-limit-policy.ts`. Caching: an ETag over the whole payload
 * and the platform default, not a `public` directive — see the documents index
 * route. Publishing a screen moves its `revision`, so it always changes the ETag.
 */

import type { NextRequest } from 'next/server';
import { successResponse } from '@/lib/api/responses';
import { computeETag, checkConditional } from '@/lib/api/etag';
import { getRouteLogger } from '@/lib/api/context';
import { handleAPIError } from '@/lib/api/errors';
import { listAppScreens } from '@/lib/app/content/page-store';

export async function GET(request: NextRequest): Promise<Response> {
  const log = await getRouteLogger(request);
  try {
    const payload = { screens: await listAppScreens() };

    const etag = computeETag(payload);
    const notModified = checkConditional(request, etag);
    if (notModified) return notModified;

    log.info('App screen words served', { screenCount: payload.screens.length });

    return successResponse(payload, undefined, {
      headers: { ETag: etag },
    });
  } catch (error) {
    // An unseeded database or a row that fails validation. Both are ours, not
    // the caller's, so the envelope says 500 without the detail.
    return handleAPIError(error);
  }
}
