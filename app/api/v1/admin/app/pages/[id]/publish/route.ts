/**
 * Publish a page's draft (f-page-editor t-200).
 *
 * `POST { draftVersion, revisionRead, note? }`: the draft that was reviewed, the
 * published revision it was compared with, and what the admin says about it.
 * Refused 409 when either has moved, or when words do not fit their place, with
 * a sentence naming each field. The next visitor sees the words.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { validateRequestBody } from '@/lib/api/validation';
import { withAdminAuth } from '@/lib/auth/guards';
import { publishPageDraft } from '@/lib/app/content/admin/page-editor';
import { pagePublishSchema } from '@/lib/app/content/admin/pages-validation';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const POST = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const { draftVersion, revisionRead, note } = await validateRequestBody(
    request,
    pagePublishSchema
  );
  const { view, changed, changes } = await publishPageDraft(
    id,
    { draftVersion, revisionRead, note: note === '' ? null : note },
    session.user.id
  );
  log.info('Page published', { id, revision: view.revision, changed });
  logAdminAction({
    userId: session.user.id,
    action: 'app_page.publish',
    entityType: 'settings',
    entityId: `app_page:${id}`,
    entityName: id,
    changes,
    metadata: { revision: view.revision, note },
    clientIp: getClientIP(request),
  });
  return successResponse({ page: view, changed });
});
