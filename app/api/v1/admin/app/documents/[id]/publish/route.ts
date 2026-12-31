/**
 * Publish a document's draft (f-page-editor t-201).
 *
 * `POST { draft: { id, version }, revisionRead, askAgain? }`: the draft that was
 * reviewed and the published revision it was compared with. Refused 409 when
 * either has moved, and when the words cannot be shown, saying why. For a
 * document people agree to, changed words are refused (`agreement_not_confirmed`)
 * unless `askAgain` is true, and get a new version when it is. The next reader
 * sees the words.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { validateRequestBody } from '@/lib/api/validation';
import { withAdminAuth } from '@/lib/auth/guards';
import { publishDocumentDraft } from '@/lib/app/content/admin/document-editor';
import { documentPublishSchema } from '@/lib/app/content/admin/documents-validation';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const POST = withAdminAuth<{ id: string }>(async (request, session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const read = await validateRequestBody(request, documentPublishSchema);
  const { view, changed, changes, mintedVersion } = await publishDocumentDraft(
    id,
    read,
    session.user.id
  );
  log.info('Document published', { id, revision: view.revision, changed, mintedVersion });
  logAdminAction({
    userId: session.user.id,
    action: 'app_document.publish',
    entityType: 'settings',
    entityId: `app_document:${id}`,
    entityName: id,
    changes,
    metadata: { revision: view.revision, mintedVersion, askAgain: read.askAgain },
    clientIp: getClientIP(request),
  });
  return successResponse({ document: view, changed, mintedVersion });
});
