/**
 * Every page, and whether it has a draft (f-page-editor t-200).
 *
 * `GET /api/v1/admin/app/pages`. Which pages exist and what each is called is
 * code (`lib/app/content/page-definitions.ts`); this says when each was last
 * published and who is part way through changing it.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { listPages } from '@/lib/app/content/admin/page-editor';

export const GET = withAdminAuth(async (request) => {
  const log = await getRouteLogger(request);
  const pages = await listPages();
  log.info('Pages listed for editing', { pages: pages.length });
  return successResponse({ pages });
});
