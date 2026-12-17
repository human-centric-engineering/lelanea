/**
 * Apply a content bundle (f-content-seeds t-197).
 *
 * `POST { bundle, sections, removeAbsent? }` → the plan that ran. Every chosen
 * section is written in one transaction, re-planned against the rows as they
 * stand; if any section refuses, nothing is written (409 `import_refused`,
 * naming every refusal). Imported rows are `origin: admin` revisions by this
 * admin. The bundle's history is never replayed (owner ruling, 17 Dec 2026).
 *
 * After the commit, each section's own follow-on work runs (knowledge mirror,
 * module definitions, data-slot re-syncs, crisis cache); a failure there is
 * reported in `afterFailures`, since the content has already committed.
 *
 * Capped at `MAX_BUNDLE_BYTES` (10 MB) before parsing. Audited when it wrote,
 * with what each section's own route audits too (the removed crisis regions'
 * words).
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 *
 * @see lib/app/content/bundle/service.ts
 */

import type { NextRequest } from 'next/server';

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { readCappedJson } from '@/lib/app/content/admin/shared';
import { bundleImportRequestSchema, MAX_BUNDLE_BYTES } from '@/lib/app/content/bundle/format';
import { applyContentBundle } from '@/lib/app/content/bundle/service';
import { logAdminAction } from '@/lib/orchestration/audit/admin-audit-logger';
import { getClientIP } from '@/lib/security/ip';

export const POST = withAdminAuth(async (request: NextRequest, session) => {
  const log = await getRouteLogger(request);
  const { bundle, sections, removeAbsent } = await readCappedJson(
    request,
    bundleImportRequestSchema,
    MAX_BUNDLE_BYTES
  );
  const { audit, ...plan } = await applyContentBundle(
    bundle,
    sections,
    removeAbsent,
    session.user.id
  );

  log.info('Content bundle import applied', {
    sections,
    removeAbsent,
    writesNothing: plan.writesNothing,
    afterFailures: plan.afterFailures.length,
  });

  if (!plan.writesNothing) {
    logAdminAction({
      userId: session.user.id,
      action: 'app_content.bundle.import',
      entityType: 'settings',
      entityId: 'app_content:bundle',
      entityName: 'Content bundle',
      metadata: {
        removeAbsent,
        exportedAt: plan.source.exportedAt,
        versions: plan.source.versions,
        sections: plan.sections.map(({ section, plan: sectionPlan }) => ({
          section,
          entities: sectionPlan.sections.map((entity) => ({
            entity: entity.entity,
            created: entity.creates.map((item) => item.key),
            updated: entity.updates.map((item) => ({
              key: item.key,
              changedFields: item.changedFields,
            })),
            removed: entity.removals.map((item) => item.key),
            removalKind: entity.removalKind,
            ...(entity.kept ? { kept: entity.kept } : {}),
          })),
          ...audit[section],
        })),
        afterFailures: plan.afterFailures,
      },
      clientIp: getClientIP(request),
    });
  }

  return successResponse({ plan });
});
