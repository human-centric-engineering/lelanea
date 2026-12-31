/** What a document's draft keeps, and why one cannot be published (f-page-editor t-201). */

import { describe, expect, it } from 'vitest';

import {
  asksAgain,
  changedDocumentParts,
  documentProblems,
  publishedDocumentWords,
  tidyDocumentWords,
  type DocumentWords,
} from '@/lib/app/content/admin/document-draft';
import { buildFoundationalSeed } from '@/lib/app/content/seed-input/foundational-seed';

const seedOf = (id: string) =>
  buildFoundationalSeed().documents.find((document) => document.id === id)!;
const wordsOf = (id: string) => publishedDocumentWords(seedOf(id));
const mission = wordsOf('the_mission');
const current = { published: mission, version: '1.1' };
const paragraph = (text: string) => ({ type: 'paragraph' as const, text, section: null });

describe('tidyDocumentWords', () => {
  it('leaves an untouched document exactly as published, oddities included', () => {
    const published: DocumentWords = {
      ...mission,
      title: ' The  Mission',
      blocks: [paragraph('One.\n\nTwo.')],
    };
    const opened = { ...published, blocks: [paragraph('One.\n\nTwo.')], surface: 'elsewhere' };
    const tidied = tidyDocumentWords(opened, { published, version: '1.1' });
    expect(changedDocumentParts(published, tidied)).toEqual(['surface']);
    expect(tidied.blocks).toBe(published.blocks);
  });

  it('corrects the reader’s name stored as text, however it was written', () => {
    for (const token of ['[first name]', '[FIRST_NAME]', '[ First  Name ]']) {
      const published = { ...mission, blocks: [paragraph(`Dear ${token}.`)] };
      expect(tidyDocumentWords(published, { published, version: '1.1' }).blocks).toEqual([
        paragraph('Dear {{first_name}}.'),
      ]);
    }
  });

  it('splits blank lines and trims lines once something is changed', () => {
    const tidied = tidyDocumentWords(
      { ...mission, title: ' Ours ', blocks: [paragraph('Three.\n\nFour.')] },
      current
    );
    expect(tidied).toMatchObject({
      title: 'Ours',
      blocks: [paragraph('Three.'), paragraph('Four.')],
    });
    expect(tidyDocumentWords(tidied, current)).toEqual(tidied);
  });

  it('takes the version there is now as asking for no change', () => {
    expect(tidyDocumentWords({ ...mission, version: ' 1.1 ' }, current).version).toBe('');
    expect(tidyDocumentWords({ ...mission, version: '2' }, current).version).toBe('2');
  });
});

describe('asksAgain', () => {
  const agreed = { requiresAcknowledgement: true, published: mission };
  it.each([
    ['the title', { title: 'New' }, true],
    ['the words', { blocks: [paragraph('New')] }, true],
    ['the version', { version: '2' }, true],
    ['a setting', { surface: 'elsewhere' }, false],
    ['nothing', {}, false],
  ])('for %s', (_what, change, expected) => {
    expect(asksAgain(agreed, { ...mission, ...change })).toBe(expected);
    expect(
      asksAgain({ ...agreed, requiresAcknowledgement: false }, { ...mission, ...change })
    ).toBe(false);
  });
});

describe('documentProblems', () => {
  it('has none for any document as it was first written', () => {
    for (const { id } of buildFoundationalSeed().documents) {
      expect(documentProblems(id, wordsOf(id)), id).toEqual([]);
    }
  });

  it.each<[string, Partial<DocumentWords>, RegExp]>([
    ['no title', { title: '' }, /title cannot be empty/],
    ['a version with a space', { version: 'two one' }, /version has no spaces/],
    ['no words', { blocks: [paragraph('')] }, /has no words/],
    [
      'an empty heading',
      { blocks: [paragraph('x'), { type: 'heading', level: 2, text: ' ', section: null }] },
      /heading has no words/,
    ],
    ['a name in the title', { title: 'For {{first_name}}' }, /title and subtitle cannot/],
    ['bold in the subtitle', { subtitle: 'A **bold** one' }, /cannot have bold/],
    ['a value nothing fills in', { blocks: [paragraph('{{firstName}}')] }, /nothing fills in/],
    [
      'a section in two places',
      {
        blocks: ['a', 'b', 'a'].map((section) => ({ ...paragraph('x'), section })),
      },
      /contiguous/,
    ],
  ])('says so for %s, once', (_what, change, said) => {
    const problems = documentProblems('the_mission', { ...mission, ...change });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(said);
  });

  it('names a section a page needs that has gone', () => {
    const words = wordsOf('disclaimer');
    const blocks = words.blocks.filter((block) => block.section !== 'crisis');
    expect(documentProblems('disclaimer', { ...words, blocks }).join()).toMatch(
      /section "crisis" is gone/
    );
  });
});
