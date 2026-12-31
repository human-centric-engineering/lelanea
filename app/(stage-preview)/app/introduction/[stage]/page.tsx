import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Heart } from '@/components/app/onboarding/heart';
import { loadHeart } from '@/components/app/onboarding/heart-view';
import { SelfInquiryStagePreview } from '@/components/app/onboarding/discovery-view';
import { Invitation } from '@/components/app/onboarding/invitation';
import { loadInvitation } from '@/components/app/onboarding/invitation-view';
import { StageScreen } from '@/components/app/onboarding/stage';
import { getShownWords, type PageSearchParams } from '@/lib/app/content/page-preview';
import { PLATFORM_ADMIN_ROLE } from '@/lib/auth/roles';
import { hasRole } from '@/lib/auth/utils';

export const metadata: Metadata = {
  title: 'The introduction',
  robots: { index: false },
};

/** Each stage the page editor can show, by the last part of its `previewPath`. */
const STAGES: Readonly<Record<string, (search: PageSearchParams) => Promise<React.ReactNode>>> = {
  // No name: the draft's greeting shows where one goes.
  invitation: async (search) => (
    <Invitation content={await loadInvitation(await getShownWords('invitation', search), null)} />
  ),
  heart: async (search) => (
    <Heart content={await loadHeart(await getShownWords('heart', search), null)} />
  ),
  self_inquiry: (search) => SelfInquiryStagePreview({ search }),
};

/**
 * A stage of the introduction, drawn for the page editor (f-introduction t-205).
 *
 * Members meet each stage once, at `/app`, on the way into the shell, so there
 * is no address the editor could show it at. This is that address, and it is
 * for admins: anyone else gets a 404. It draws the stage's real components with
 * the site's own styles, which a rendered email or sketch does not have.
 *
 * It is outside the shell because the shell would draw a conversation around
 * it, and it records nothing: the stage is given nothing to call.
 */
export default async function StagePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ stage: string }>;
  searchParams: PageSearchParams;
}) {
  const { stage } = await params;
  const draw = Object.hasOwn(STAGES, stage) ? STAGES[stage] : undefined;
  if (!draw || !(await hasRole(PLATFORM_ADMIN_ROLE))) notFound();
  return (
    <main>
      <StageScreen className="min-h-dvh">{await draw(searchParams)}</StageScreen>
    </main>
  );
}
