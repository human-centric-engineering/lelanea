/**
 * One foundational document as its editor reads it (f-page-editor t-201): the
 * published words and revision, the draft with its version or null, and
 * everywhere it is shown.
 *
 * `GET /api/v1/admin/app/documents/:id`. Rate limiting: the `admin` section tier.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { getDocumentForEditing } from '@/lib/app/content/admin/document-editor';

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const document = await getDocumentForEditing(id);
  log.info('Document fetched for editing', { id, draft: document.draft !== null });
  return successResponse({ document });
});
