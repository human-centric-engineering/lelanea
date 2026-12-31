/**
 * The readers registry stays honest (f-content-seeds t-91).
 *
 * `DOCUMENT_READERS` and `SECTION_READERS` are what stop the admin deleting a
 * document, or dropping a section key, that a surface selects by name. A
 * surface added in code without a line there would lose that guard silently,
 * so this scans the code for what it selects and fails on anything unlisted.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  brokenSections,
  DOCUMENT_READERS,
  documentPlaces,
  PLACES_BY_FILE,
  SECTION_READERS,
} from '@/lib/app/content/admin/readers';
import { PAGE_DEFINITIONS, type PageDefinition } from '@/lib/app/content/page-definitions';
import {
  SECTION_KEYS,
  buildFoundationalSeed,
} from '@/lib/app/content/seed-input/foundational-seed';
import { DOCUMENT_FOR_KIND } from '@/lib/app/gateway/acknowledgements';
import { ONBOARDING_READS } from '@/lib/app/onboarding/first-run';

const ROOT = process.cwd();

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const relative = path.join(dir, name);
    if (statSync(path.join(ROOT, relative)).isDirectory()) return sources(relative);
    return /\.(ts|tsx)$/.test(name) ? [relative] : [];
  });
}

const FILES = new Map(
  [...sources('app'), ...sources('components'), ...sources('emails')].map((file) => [
    file,
    readFileSync(path.join(ROOT, file), 'utf8'),
  ])
);
const CODE = [...FILES.values()];

/** The API serves any document to any client; what is asked about here is what shows one. */
const SHOWING = [...FILES].filter(([file]) => !file.startsWith('app/api/'));
const LOADERS = /\b(?:requireDocument|getFoundationalDocument)\(([^)]+)\)/g;

/**
 * The documents one call can load, from how its argument is written. A form this
 * does not know throws, so a new way of showing one is looked at, never missed.
 */
function documentsLoaded(file: string, text: string, argument: string): readonly string[] {
  const literal = /^'([a-z_]+)'$/.exec(argument);
  if (literal) return [literal[1]];
  const kind = /^DOCUMENT_FOR_KIND\.(disclaimer|terms)$/.exec(argument);
  if (kind) return [DOCUMENT_FOR_KIND[kind[1] as 'disclaimer' | 'terms']];
  const constant = new RegExp(`const ${argument} = '([a-z_]+)'`).exec(text);
  if (constant) return [constant[1]];
  // An id from the address, which the file checks is one of the reads.
  if (argument === 'id' && text.includes('isOnboardingRead(id)')) {
    return ONBOARDING_READS;
  }
  throw new Error(`${file} loads a document by "${argument}": teach this test what that can be.`);
}

/** What each file shows, worked out from its calls. */
const SHOWN = new Map(
  SHOWING.flatMap(([file, text]) => {
    const loaded = [...text.matchAll(LOADERS)].flatMap((call) =>
      documentsLoaded(file, text, call[1].trim())
    );
    return loaded.length === 0 ? [] : [[file, [...new Set(loaded)].sort()] as const];
  })
);

/** The address a page file answers: `app/(public)/terms/page.tsx` is `/terms`. */
const addressOf = (file: string) =>
  `/${file
    .replace(/^app\//, '')
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter((part) => !part.startsWith('('))
    .join('/')}`;

const definitions: readonly PageDefinition[] = PAGE_DEFINITIONS;
/** Files whose page says what it borrows, rather than being listed. */
const borrowing = new Map(
  definitions.flatMap((page) => {
    const documents = page.borrows.flatMap(({ document, whole }) =>
      document && !whole ? [document] : []
    );
    return page.path && documents.length > 0 ? [[page.path, documents.sort()] as const] : [];
  })
);

describe('where a document is shown', () => {
  it('is listed for every file that shows one, and for nothing that does not', () => {
    expect(SHOWN.size).toBeGreaterThan(5);
    const listed = new Map(
      Object.entries(PLACES_BY_FILE).map(([file, { documents }]) => [file, [...documents].sort()])
    );
    for (const [file, documents] of SHOWN) {
      expect(listed.get(file) ?? borrowing.get(addressOf(file)), file).toEqual(documents);
    }
    for (const file of listed.keys()) expect(SHOWN.has(file), file).toBe(true);
    for (const address of borrowing.keys()) {
      expect([...SHOWN.keys()].map(addressOf), address).toContain(address);
    }
  });

  it('gives each page the address its file answers', () => {
    for (const [file, { href }] of Object.entries(PLACES_BY_FILE)) {
      expect(href, file).toBe(file.startsWith('app/') ? addressOf(file) : null);
    }
  });

  it('is passed on by every loader call, whatever it is named on import', () => {
    for (const [file, text] of SHOWING) {
      expect(/\b(requireDocument|getFoundationalDocument) as\b/.test(text), file).toBe(false);
      if (/import \{[^}]*\b(requireDocument|getFoundationalDocument)\b/.test(text)) {
        expect(SHOWN.has(file), file).toBe(true);
      }
    }
  });

  it('opens a member’s own page at that document, and names a page that shows a part', () => {
    expect(documentPlaces('the_mission').map(({ name, href }) => [name, href])).toEqual([
      ['The Heart Behind Lelanea, the second screen after joining', null],
      ['The mission page', '/mission'],
      ['Its own page for members, opened from the resources drawer', '/app/read/the_mission'],
    ]);
    expect(documentPlaces('disclaimer')).toContainEqual(
      expect.objectContaining({ href: '/data', note: expect.stringContaining('some of its') })
    );
    // Named by the page that owns the screen's words too, and still listed once.
    expect(documentPlaces('the_initiation').map(({ name }) => name)).toEqual([
      'The Invitation, the first screen after joining',
    ]);
    expect(documentPlaces('not_a_document')).toEqual([]);
  });
});

describe('DOCUMENT_READERS', () => {
  it('covers all seven seeded documents, so none of them can be deleted', () => {
    const seeded = buildFoundationalSeed().documents.map((document) => document.id);
    expect(seeded).toHaveLength(7);
    for (const id of seeded) expect(DOCUMENT_READERS[id]?.length, id).toBeGreaterThan(0);
  });
});

describe('SECTION_READERS', () => {
  it('guards only keys the seed writes, and leaves free only the ones nothing reads', () => {
    const seeded = Object.entries(SECTION_KEYS).flatMap(([document, ranges]) =>
      ranges.map((range) => `${document}:${range.key}`)
    );
    const guarded = new Set(SECTION_READERS.map((entry) => `${entry.document}:${entry.section}`));
    for (const key of guarded) expect(seeded).toContain(key);
    // The passages the home page and the emails were cut from until t-199. They
    // own their words now. A key the seed gains that no surface reads belongs
    // here, by name; one a surface does read belongs in SECTION_READERS.
    expect(seeded.filter((key) => !guarded.has(key)).sort()).toEqual([
      'disclaimer:commitment',
      'the_heart_behind_lelanea:invitation',
      'the_heart_behind_lelanea:purpose',
      'the_heart_behind_lelanea:remembrance',
      'the_initiation:guide',
      'the_initiation:invitation',
      'the_initiation:welcome',
    ]);
  });

  it('every key a surface passes to a section selector is guarded', () => {
    // A literal in the call, or an entry of the page's own `SECTION` table.
    const literal = CODE.flatMap((text) => [
      ...[...text.matchAll(/selectSection(?:Text|Heading)?\([^,]+,\s*'([a-z_]+)'/g)].map(
        (match) => match[1]
      ),
      ...[...text.matchAll(/const SECTION = \{([^}]*)\}/g)].flatMap((table) =>
        [...table[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1])
      ),
    ]);
    expect(literal.length).toBeGreaterThan(0);
    const guarded = new Set(SECTION_READERS.map((entry) => entry.section));
    for (const key of literal) expect(guarded.has(key), key).toBe(true);
  });

  it('says which section is gone, and which lost the heading its reader shows', () => {
    const { blocks } = buildFoundationalSeed().documents.find(({ id }) => id === 'disclaimer')!;
    expect(brokenSections('disclaimer', blocks)).toBeNull();
    expect(
      brokenSections(
        'disclaimer',
        blocks.filter((block) => block.section !== 'purpose')
      )
    ).toMatch(/section "purpose" is gone, and the data page/);
    expect(
      brokenSections(
        'disclaimer',
        blocks.filter((block) => !(block.section === 'crisis' && block.type === 'heading'))
      )
    ).toMatch(/section "crisis" lost its heading/);
  });

  it('counts the words after a blank line in a heading, as the page shows them', () => {
    const { blocks } = buildFoundationalSeed().documents.find(({ id }) => id === 'disclaimer')!;
    const others = blocks.filter((block) => block.section !== 'is_not');
    const heading = (text: string) =>
      ({ type: 'heading', level: 2, text, section: 'is_not' }) as const;
    expect(brokenSections('disclaimer', [...others, heading('Not\n\nTherapy.')])).toBeNull();
    expect(brokenSections('disclaimer', [...others, heading('Not')])).toMatch(/no words under/);
  });
});
