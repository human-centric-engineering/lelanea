/**
 * A page's draft (f-page-editor t-200).
 *
 * `PUT { words, draftVersion }` keeps the words; `draftVersion` is the one the
 * editor read, or null when there was no draft. Refused 409 `draft_moved` when
 * someone else has saved since. Words that match what is published delete the
 * draft. Not audited: nothing anyone sees has changed.
 *
 * `DELETE ?draftVersion=N` throws the draft away, and is audited.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`. The editor waits for
 * a pause in typing before it saves.
 */

import { ValidationError } from '@/lib/api/errors';
import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { validateRequestBody } from '@/lib/api/validation';
import { withAdminAuth } from '@/lib/auth/guards';
import { discardPageDraft, savePageDraft } from '@/lib/app/content/admin/page-editor';
import { pageDraftSaveSchema } from '@/lib/app/content/admin/pages-validation';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const PUT = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const { words, draftVersion } = await validateRequestBody(request, pageDraftSaveSchema);
  const page = await savePageDraft(id, words, draftVersion, session.user.id);
  log.info('Page draft saved', { id, version: page.draft?.version ?? null });
  return successResponse({ page });
});

export const DELETE = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const draftVersion = Number(request.nextUrl.searchParams.get('draftVersion'));
  if (!Number.isInteger(draftVersion) || draftVersion < 1) {
    throw new ValidationError(
      'Say which draft you are discarding: ?draftVersion=<the one you read>.'
    );
  }
  const { view, changed } = await discardPageDraft(id, draftVersion);
  log.info('Page draft discarded', { id, changed });
  logAdminAction({
    userId: session.user.id,
    action: 'app_page.draft.discard',
    entityType: 'settings',
    entityId: `app_page:${id}`,
    entityName: id,
    metadata: { draftVersion, changedFields: changed },
    clientIp: getClientIP(request),
  });
  return successResponse({ page: view });
});
