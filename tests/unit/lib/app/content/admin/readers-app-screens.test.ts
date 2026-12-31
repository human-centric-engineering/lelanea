/**
 * "Shown in" covers the App (f-page-editor t-202). No App screen shows a long
 * piece yet, so this gives one a document to borrow and asks where it is shown.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/app/content/page-definitions', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/app/content/page-definitions')>();
  return {
    ...real,
    PAGE_DEFINITIONS: real.PAGE_DEFINITIONS.map((page) =>
      page.id === 'app_welcome'
        ? {
            ...page,
            borrows: [{ what: 'The mission', collection: 'documents', document: 'the_mission' }],
          }
        : page
    ),
  };
});

import { DOCUMENT_READERS, documentPlaces } from '@/lib/app/content/admin/readers';

describe('a document an App screen shows', () => {
  it('lists the screen, with nowhere to open it, and guards the document', () => {
    expect(documentPlaces('the_mission').filter((place) => place.surface === 'app')).toEqual([
      expect.objectContaining({ name: 'Welcome', href: null }),
    ]);
    expect(DOCUMENT_READERS.the_mission).toContain('Welcome');
  });
});
