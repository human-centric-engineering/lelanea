/**
 * Put an old version's words into a page's draft (f-page-editor t-200).
 *
 * `POST { revision, draft }`, `draft` being the `{ id, version }` read, or null. Nothing goes live: the draft is reviewed
 * and published like any other, so the history only ever grows. It replaces the
 * draft that was read, and is refused if that draft has moved.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { validateRequestBody } from '@/lib/api/validation';
import { withAdminAuth } from '@/lib/auth/guards';
import { restorePageVersion } from '@/lib/app/content/admin/page-editor';
import { draftRestoreSchema } from '@/lib/app/content/admin/pages-validation';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const POST = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const { revision, draft } = await validateRequestBody(request, draftRestoreSchema);
  const { view, changed } = await restorePageVersion(id, revision, draft, session.user.id);
  log.info('Page version restored to the draft', { id, revision, changed });
  logAdminAction({
    userId: session.user.id,
    action: 'app_page.restore',
    entityType: 'settings',
    entityId: `app_page:${id}`,
    entityName: id,
    metadata: { revision, changedFields: changed },
    clientIp: getClientIP(request),
  });
  return successResponse({ page: view, changed });
});
