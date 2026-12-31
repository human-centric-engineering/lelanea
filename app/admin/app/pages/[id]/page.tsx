import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageEditor } from '@/components/app/admin/pages/page-editor';
import { parseApiResponse, serverFetch } from '@/lib/api/server-fetch';
import type { PageEditorView } from '@/lib/app/content/admin/page-editor';
import { pageEndpoint } from '@/lib/app/content/admin/pages-endpoint';
import { pageDefinition } from '@/lib/app/content/page-definitions';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Edit ${pageDefinition((await params).id)?.name ?? 'page'}` };
}

async function getView(id: string): Promise<PageEditorView | null> {
  try {
    const response = await serverFetch(pageEndpoint(id));
    if (!response.ok) return null;
    const parsed = await parseApiResponse<{ page: PageEditorView }>(response);
    return parsed.success ? parsed.data.page : null;
  } catch {
    return null;
  }
}

/** One page's editor (f-page-editor t-200). */
export default async function PageEditorPage({ params }: Props) {
  const { id } = await params;
  const page = pageDefinition(id);
  if (!page) notFound();

  const view = await getView(id);
  if (view === null) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {page.name} did not load. Reload to try again. If it keeps failing, check{' '}
        <code>{pageEndpoint(id)}</code>.
      </p>
    );
  }
  return <PageEditor key={id} page={page} initialView={view} />;
}
