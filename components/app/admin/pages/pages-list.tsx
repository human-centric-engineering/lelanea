'use client';

/** Every page that owns words, by where people meet it (f-page-editor t-200). */

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { send } from '@/components/app/admin/content/client';
import { PageFrame } from '@/components/app/admin/pages/page-frame';
import { draftsKept } from '@/components/app/admin/drafts/use-draft';
import { Badge } from '@/components/ui/badge';
import { ClientDate } from '@/components/ui/client-date';
import type { PageSummary } from '@/lib/app/content/admin/page-editor';
import { pageEditorPage, PAGES_ENDPOINT } from '@/lib/app/content/admin/pages-endpoint';
import {
  PAGE_DEFINITIONS,
  PAGE_SURFACES,
  type PageDefinition,
  type PageSurface,
} from '@/lib/app/content/page-definitions';

const SURFACES: Record<PageSurface, { title: string; what: string; none: string }> = {
  desktop: {
    title: 'Desktop (web)',
    what: 'Pages of the website, on a computer or in a phone’s browser.',
    none: 'No website pages yet.',
  },
  app: {
    title: 'App',
    what: 'Screens of the iPhone and Android App. They have their own words.',
    none: 'No App screens yet. They appear here once the App has words of its own.',
  },
  email: { title: 'Emails', what: 'Messages sent to people.', none: 'No emails yet.' },
};

export function PagesList({ pages: initial }: { pages: readonly PageSummary[] }) {
  const [pages, setPages] = useState(initial);

  // Coming here from an editor, by a link or by Back, shows the list from
  // before the last words were kept. Read it once more. A failed read leaves it.
  useEffect(() => {
    let gone = false;
    void draftsKept()
      .then(() => send<{ pages: PageSummary[] }>('GET', PAGES_ENDPOINT))
      .then((result) => {
        if (!gone && result.ok) setPages(result.data.pages);
      });
    return () => {
      gone = true;
    };
  }, []);

  const definitions: readonly PageDefinition[] = PAGE_DEFINITIONS;
  return (
    <div className="space-y-8">
      {PAGE_SURFACES.map((surface) => {
        const entries = definitions.flatMap((page) => {
          const summary = pages.find((candidate) => candidate.id === page.id);
          return page.surface === surface && summary ? [{ page, summary }] : [];
        });
        return (
          <section key={surface} aria-labelledby={`pages-${surface}`}>
            <h3 id={`pages-${surface}`} className="font-semibold">
              {SURFACES[surface].title}
            </h3>
            <p className="text-muted-foreground text-sm">{SURFACES[surface].what}</p>
            {entries.length === 0 ? (
              <p className="text-muted-foreground mt-3 rounded-md border border-dashed p-4 text-sm">
                {SURFACES[surface].none}
              </p>
            ) : (
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {entries.map(({ page, summary }) => (
                  <li
                    key={page.id}
                    className="focus-within:ring-ring hover:border-foreground/40 relative overflow-hidden rounded-lg border focus-within:ring-2"
                  >
                    {/* No picture of an App screen: it would only be the editor's
                        sketch, and each is a request against the admin API's
                        limit, which a few visits to this list would use up. */}
                    {surface !== 'app' && (
                      <PageFrame
                        page={page}
                        screen="computer"
                        title={`A picture of ${page.name}`}
                        thumbnail
                        className="h-52 border-b"
                      />
                    )}
                    <div className="space-y-1 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={pageEditorPage(page.id)}
                          className="font-medium outline-none after:absolute after:inset-0"
                        >
                          {page.name}
                        </Link>
                        {summary.draft && <Badge>Draft</Badge>}
                      </div>
                      <p className="text-muted-foreground text-sm">{page.when}</p>
                      <p className="text-muted-foreground text-xs">
                        {summary.draft ? (
                          <>
                            Draft last changed <ClientDate date={summary.draft.updatedAt} />
                            {summary.draft.editorEmail ? ` by ${summary.draft.editorEmail}` : ''}
                          </>
                        ) : (
                          <>
                            Published <ClientDate date={summary.publishedAt} />
                          </>
                        )}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
