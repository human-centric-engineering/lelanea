/**
 * A document's draft (f-page-editor t-201).
 *
 * `PUT { words, draft, revisionRead }` keeps the words. `draft` is the
 * `{ id, version }` the editor read, or null when there was none. Refused 409
 * `draft_moved` when someone else has saved since, and `revision_moved` when it
 * would start a draft from words published before the current ones. Words that
 * match what is published delete the draft. Not audited: nothing anyone sees
 * has changed.
 *
 * `DELETE ?draftId=…&draftVersion=N` throws the draft away, and is audited.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`. The editor waits for
 * a pause in typing before it saves.
 */

import { ValidationError } from '@/lib/api/errors';
import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { validateRequestBody } from '@/lib/api/validation';
import { withAdminAuth } from '@/lib/auth/guards';
import { discardDocumentDraft, saveDocumentDraft } from '@/lib/app/content/admin/document-editor';
import { documentDraftSaveSchema } from '@/lib/app/content/admin/documents-validation';
import { draftRefSchema } from '@/lib/app/content/admin/pages-validation';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const PUT = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const { words, draft, revisionRead } = await validateRequestBody(
    request,
    documentDraftSaveSchema
  );
  const document = await saveDocumentDraft(id, words, { draft, revisionRead }, session.user.id);
  log.info('Document draft saved', { id, version: document.draft?.version ?? null });
  return successResponse({ document });
});

export const DELETE = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const query = request.nextUrl.searchParams;
  const read = draftRefSchema.safeParse({
    id: query.get('draftId'),
    version: Number(query.get('draftVersion')),
  });
  if (!read.success) {
    throw new ValidationError(
      'Say which draft you are discarding: ?draftId=<its id>&draftVersion=<the version you read>.'
    );
  }
  const { view, changed } = await discardDocumentDraft(id, read.data);
  log.info('Document draft discarded', { id, changed });
  logAdminAction({
    userId: session.user.id,
    action: 'app_document.draft.discard',
    entityType: 'settings',
    entityId: `app_document:${id}`,
    entityName: id,
    metadata: { draftVersion: read.data.version, changedFields: changed },
    clientIp: getClientIP(request),
  });
  return successResponse({ document: view });
});
