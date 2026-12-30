/**
 * One page as its editor reads it (f-page-editor t-200): the published words
 * and revision, and the draft with its version, or null.
 *
 * `GET /api/v1/admin/app/pages/:id`. Rate limiting: the `admin` section tier.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { getPageForEditing } from '@/lib/app/content/admin/page-editor';

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const page = await getPageForEditing(id);
  log.info('Page fetched for editing', { id, draft: page.draft !== null });
  return successResponse({ page });
});
