/**
 * The words inside a document's blocks (f-page-editor t-201), against the text
 * that went wrong in December 2026: a date split at its comma, `[First Name]`
 * reaching the reader as typed, and blank lines vanishing.
 */

import { describe, expect, it } from 'vitest';

import { foundationalSeedFromFile } from '@/lib/app/content/content-files';
import { toDocumentDetail, toStoredDocument } from '@/lib/app/content/document-view';
import {
  blockTexts,
  documentPlaceholders,
  tidyBlocks,
  typedBlocks,
  withParagraphs,
} from '@/lib/app/content/document-words';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';
import {
  buildFoundationalSeed,
  readFoundationalDocumentsFile,
} from '@/lib/app/content/seed-input/foundational-seed';

type Block = StoredDocumentBlock;
const paragraph = (text: string, section: string | null = null): Block => ({
  type: 'paragraph',
  text,
  section,
});

describe('documentPlaceholders', () => {
  it('finds a value with a comma in it whole', () => {
    const blocks = [
      paragraph('**Last updated:** [Month Day, Year]'),
      { type: 'list', style: 'unordered', items: ['Write to [Support Email].'], section: null },
      paragraph('{{first_name}}, write to [Support Email].'),
    ] satisfies Block[];
    expect(documentPlaceholders(blocks)).toEqual([
      '[Month Day, Year]',
      '[Support Email]',
      '{{first_name}}',
    ]);
  });

  it('matches what the authored file says of itself', () => {
    const file = readFoundationalDocumentsFile();
    for (const document of buildFoundationalSeed().documents) {
      const declared = file.documents.find(({ id }) => id === document.id)?.placeholders ?? [];
      expect([...document.placeholders].sort(), document.id).toEqual([...declared].sort());
    }
  });
});

describe('a file that carries the old faults', () => {
  it('comes in with its list worked out and the name filled in', () => {
    const file = readFoundationalDocumentsFile();
    const terms = file.documents.find(({ id }) => id === 'terms_of_use')!;
    terms.placeholders = ['[Month Day', 'Year]', '[Support Email]'];
    const welcome = file.documents.find(({ id }) => id === 'the_initiation')!;
    welcome.blocks.push({ type: 'paragraph', text: 'Welcome, [First Name].' });

    const { documents } = foundationalSeedFromFile(file);

    expect(documents.find(({ id }) => id === 'terms_of_use')?.placeholders).toContain(
      '[Month Day, Year]'
    );
    const { blocks, placeholders } = documents.find(({ id }) => id === 'the_initiation')!;
    expect(blockTexts(blocks).at(-1)).toBe('Welcome, {{first_name}}.');
    expect(placeholders).toEqual(['{{first_name}}']);
  });
});

describe('withParagraphs', () => {
  it('starts a new block at each blank line, in the same section', () => {
    expect(withParagraphs([paragraph('One.\n\nTwo.\n \n\nThree.', 'welcome')])).toEqual([
      paragraph('One.', 'welcome'),
      paragraph('Two.', 'welcome'),
      paragraph('Three.', 'welcome'),
    ]);
  });

  it('leaves a single line break, and text with no blank line, exactly as they are', () => {
    const blocks = [paragraph(' One.\nStill one. '), paragraph('')];
    expect(withParagraphs(blocks)).toEqual(blocks);
  });

  it('keeps a heading a heading and puts the rest under it', () => {
    expect(
      withParagraphs([{ type: 'heading', level: 2, number: 3, text: 'A\n\nB', section: 's' }])
    ).toEqual([
      { type: 'heading', level: 2, number: 3, text: 'A', section: 's' },
      paragraph('B', 's'),
    ]);
  });

  it('makes a list item several items, and survives one that is only blank lines', () => {
    const list = (items: string[]): Block => ({
      type: 'list',
      style: 'unordered',
      items,
      section: null,
    });
    expect(withParagraphs([list(['A\n\nB', 'C'])])).toEqual([list(['A', 'B', 'C'])]);
    expect(withParagraphs([paragraph('\n\n')])).toEqual([paragraph('')]);
  });
});

describe('bold that runs across a blank line', () => {
  const p = (text: string): StoredDocumentBlock => ({ type: 'paragraph', text, section: null });
  const split = (text: string) =>
    withParagraphs([p(text)]).map((block) => (block.type === 'list' ? block.items : block.text));

  it.each([
    ['two paragraphs', 'It **is\n\nnot** so.', ['It **is**', '**not** so.']],
    ['three', '**One\n\ntwo\n\nthree** four', ['**One**', '**two**', '**three** four']],
    ['bold before and after', '**a** b **c\n\nd** e **f**', ['**a** b **c**', '**d** e **f**']],
    [
      'one run ending and another starting',
      '**One\n\ntwo** and **three\n\nfour** end',
      ['**One**', '**two** and **three**', '**four** end'],
    ],
    [
      'the marks of a footnote',
      'Free for a month**\n\nCancel any time.\n\n** Then a fee.',
      ['Free for a month**', 'Cancel any time.', '** Then a fee.'],
    ],
    ['a marker nothing closes', '5** rated\n\n**Really** good', ['5** rated', '**Really** good']],
    ['one stray marker', 'One ** two\n\nthree', ['One ** two', 'three']],
  ])('is bold in each: %s', (_what, text, pieces) => {
    expect(split(text)).toEqual(pieces);
    expect(blockTexts(tidyBlocks([p(text)]))).toEqual(pieces);
  });

  it('is bold in each part of a heading and of a list item', () => {
    expect(
      blockTexts(
        withParagraphs([
          { type: 'heading', level: 2, text: '**Care\n\nfirst** always', section: null },
          { type: 'list', style: 'unordered', items: ['**One\n\ntwo**', 'x'], section: null },
        ])
      )
    ).toEqual(['**Care**', '**first** always', '**One**', '**two**', 'x']);
  });
});

describe('tidyBlocks', () => {
  it('stores [First Name] as the field that is filled in, in any block', () => {
    expect(
      tidyBlocks([
        paragraph('Welcome, [First Name].'),
        { type: 'list', style: 'unordered', items: ['[first name]'], section: null },
      ])
    ).toEqual([
      paragraph('Welcome, {{first_name}}.'),
      { type: 'list', style: 'unordered', items: ['{{first_name}}'], section: null },
    ]);
  });

  it('splits a pasted passage and drops what has nothing in it, but not an empty heading', () => {
    expect(
      tidyBlocks([
        paragraph('One.\r\n\r\nTwo.', 'a'),
        paragraph('  '),
        { type: 'list', style: 'unordered', items: ['', 'Kept', ' '], section: null },
        { type: 'list', style: 'unordered', items: [''], section: null },
        { type: 'heading', level: 2, text: '', section: null },
      ])
    ).toEqual([
      paragraph('One.', 'a'),
      paragraph('Two.', 'a'),
      { type: 'list', style: 'unordered', items: ['Kept'], section: null },
      { type: 'heading', level: 2, text: '', section: null },
    ]);
  });

  it('always leaves a block, in the section there was', () => {
    expect(tidyBlocks([paragraph('', 'welcome')])).toEqual([paragraph('', 'welcome')]);
  });

  it('is undone for typing, and settles in one go', () => {
    const tidied = tidyBlocks([paragraph('Welcome, [First Name].\n\nCome in.')]);
    expect(typedBlocks(tidied)[0]).toEqual(paragraph('Welcome, [First Name].'));
    expect(tidyBlocks(typedBlocks(tidied))).toEqual(tidied);
  });
});

describe('a stored document with a blank line inside a block', () => {
  const seed = buildFoundationalSeed().documents.find(({ id }) => id === 'the_mission')!;
  const row = {
    ...seed,
    slug: seed.id,
    revision: 1,
    updatedAt: new Date(),
    blocks: [paragraph('One.\n\nTwo.')],
  };

  it('is served as two paragraphs, and shown to the admin as stored', () => {
    const served = toDocumentDetail(row);
    expect(served.blocks).toEqual([paragraph('One.'), paragraph('Two.')]);
    expect(served.blockCount).toBe(2);
    expect(toStoredDocument(row)).toMatchObject({ blocks: row.blocks, blockCount: 1 });
  });
});
