/**
 * What a content bundle would do, without doing it (f-content-seeds t-197).
 *
 * `POST { bundle, sections, removeAbsent? }` → the plan: each chosen section's
 * own import plan, every refusal led by its section's name, and the notices an
 * admin needs first (a Terms or Disclaimer re-agreement, a return to draft).
 *
 * Runs the apply's writes in one transaction and rolls it back, so a section
 * that depends on another in the same bundle previews as it will apply.
 * Commits nothing, and runs none of the after-commit work.
 *
 * The body is capped at `MAX_BUNDLE_BYTES` (10 MB) before it is parsed and
 * refused with `413 FILE_TOO_LARGE`. Rate limiting: the `admin` section tier
 * from `proxy.ts`.
 *
 * @see lib/app/content/bundle/service.ts
 */

import type { NextRequest } from 'next/server';

import { getRouteLogger } from '@/lib/api/context';
import { successResponse } from '@/lib/api/responses';
import { withAdminAuth } from '@/lib/auth/guards';
import { readCappedJson } from '@/lib/app/content/admin/shared';
import { bundleImportRequestSchema, MAX_BUNDLE_BYTES } from '@/lib/app/content/bundle/format';
import { previewContentBundle } from '@/lib/app/content/bundle/service';

export const POST = withAdminAuth(async (request: NextRequest, session) => {
  const log = await getRouteLogger(request);
  const { bundle, sections, removeAbsent } = await readCappedJson(
    request,
    bundleImportRequestSchema,
    MAX_BUNDLE_BYTES
  );
  const plan = await previewContentBundle(bundle, sections, removeAbsent, session.user.id);

  log.info('Content bundle import previewed', {
    sections,
    removeAbsent,
    refused: plan.refusals.length > 0,
    writesNothing: plan.writesNothing,
  });
  return successResponse({ plan });
});
