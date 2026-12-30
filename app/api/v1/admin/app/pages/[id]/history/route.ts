/**
 * Every published version of a page, newest first, each whole, with who
 * published it, when, and their note (f-page-editor t-200).
 *
 * `GET /api/v1/admin/app/pages/:id/history`. Rate limiting: the `admin` section
 * tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { listPageHistory } from '@/lib/app/content/admin/page-editor';

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const versions = await listPageHistory(id);
  log.info('Page history fetched', { id, versions: versions.length });
  return successResponse({ versions });
});
