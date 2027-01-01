import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AuthoredBlocks, CATEGORY_LABEL } from '@/components/app/content/authored-document';
import { View } from '@/components/app/views/view';
import { requireDocument } from '@/lib/app/content/sections';
import { getPageWords } from '@/lib/app/content/page-store';
import { isOnboardingRead } from '@/lib/app/onboarding/first-run';
import { readTitle } from '@/lib/app/onboarding/heart';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  if (!isOnboardingRead(id)) return {};
  return { title: readTitle(id, await getPageWords('heart')) };
}

/**
 * One of the reads — the heart behind Lelanea, the mission, the creator, the
 * lineage — in the workspace, beside the conversation (t-103).
 *
 * The introduction's Heart page opens each; this is where they stay. The
 * resources drawer links here rather than out to the public pages, so reading
 * one never leaves the shell. The public pages still exist, for visitors, and
 * render the same rows.
 *
 * The title is the piece's card on the Heart page, so it has one name inside
 * the app (t-206). The public pages keep the document's own.
 *
 * Only the reads: any other id is the shell's 404. The legal documents have
 * their own pages and their own acknowledgement flow, and the Initiation is
 * the first run's alone.
 */
export default async function ReadPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!isOnboardingRead(id)) notFound();

  const [doc, words] = await Promise.all([requireDocument(id), getPageWords('heart')]);

  return (
    <View
      eyebrow={CATEGORY_LABEL[doc.category]}
      title={readTitle(id, words)}
      lede={doc.subtitle}
      column
    >
      <AuthoredBlocks
        blocks={doc.blocks}
        renderStyle={doc.renderStyle}
        baseLevel={2}
        className="text-foreground max-w-[42rem] text-[15.5px] leading-[1.75]"
      />
    </View>
  );
}
