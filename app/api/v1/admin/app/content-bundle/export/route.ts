/**
 * Every chosen content section as one bundle (f-content-seeds t-197).
 *
 * `GET ?sections=documents,journey&history=true` → a JSON attachment. With no
 * `sections`, all eight; `history` defaults to false. Each section is what its
 * own export writes. History, when asked for, is an archive that never carries
 * a user id (`lib/app/content/bundle/history.ts`).
 *
 * Audited, unlike a single-section export: a bundle is how content leaves this
 * environment for another, so who took one, and of what, is on record. Rate
 * limiting: the `admin` section tier from `proxy.ts`.
 *
 * @see lib/app/content/bundle/service.ts
 */

import type { NextRequest } from 'next/server';

import { getRouteLogger } from '@/lib/api/context';
import { ValidationError } from '@/lib/api/errors';
import { withAdminAuth } from '@/lib/auth/guards';
import { bundleExportQuerySchema } from '@/lib/app/content/bundle/format';
import { contentBundleFilename, exportContentBundle } from '@/lib/app/content/bundle/service';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const GET = withAdminAuth(async (request: NextRequest, session) => {
  const log = await getRouteLogger(request);
  const query = bundleExportQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!query.success) {
    throw new ValidationError('Invalid export request', {
      errors: query.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  const now = new Date();
  const bundle = await exportContentBundle({
    sections: query.data.sections,
    includeHistory: query.data.history,
    now,
  });
  const filename = contentBundleFilename(now);

  log.info('Content bundle exported', {
    sections: Object.keys(bundle.sections),
    skipped: bundle.skipped.map((entry) => entry.section),
    includesHistory: bundle.includesHistory,
  });
  logAdminAction({
    userId: session.user.id,
    action: 'app_content.bundle.export',
    entityType: 'settings',
    entityId: 'app_content:bundle',
    entityName: 'Content bundle',
    metadata: {
      sections: Object.keys(bundle.sections),
      skipped: bundle.skipped.map((entry) => entry.section),
      includesHistory: bundle.includesHistory,
    },
    clientIp: getClientIP(request),
  });

  return new Response(JSON.stringify(bundle, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
});
