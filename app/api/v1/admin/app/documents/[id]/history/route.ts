/**
 * Every published version of a document, newest first, each whole, with who
 * published it and when (f-page-editor t-201).
 *
 * `GET /api/v1/admin/app/documents/:id/history`. Rate limiting: the `admin` section
 * tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { listDocumentVersions } from '@/lib/app/content/admin/document-editor';

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const versions = await listDocumentVersions(id);
  log.info('Document history fetched', { id, versions: versions.length });
  return successResponse({ versions });
});
