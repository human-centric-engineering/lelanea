import type { Metadata } from 'next';

import { PagesList } from '@/components/app/admin/pages/pages-list';
import { parseApiResponse, serverFetch } from '@/lib/api/server-fetch';
import type { PageSummary } from '@/lib/app/content/admin/page-editor';
import { PAGES_ENDPOINT } from '@/lib/app/content/admin/pages-endpoint';

export const metadata: Metadata = {
  title: 'Pages',
  description: 'The words on each page, App screen and email, edited where they appear',
};

async function getPages(): Promise<PageSummary[] | null> {
  try {
    const response = await serverFetch(PAGES_ENDPOINT);
    if (!response.ok) return null;
    const parsed = await parseApiResponse<{ pages: PageSummary[] }>(response);
    return parsed.success ? parsed.data.pages : null;
  } catch {
    return null;
  }
}

/** Every page that owns words (f-page-editor t-200). */
export default async function PagesAdminPage() {
  const pages = await getPages();
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Pages</h2>
        <p className="text-muted-foreground max-w-3xl text-sm">
          Open a page and type on it. Changes are kept as a draft until you publish them, and each
          page’s words appear nowhere else.
        </p>
      </div>
      {pages === null ? (
        <p role="alert" className="text-destructive text-sm">
          The pages did not load. Reload to try again. If it keeps failing, check{' '}
          <code>{PAGES_ENDPOINT}</code>.
        </p>
      ) : (
        <PagesList pages={pages} />
      )}
    </div>
  );
}
