// @vitest-environment happy-dom

/** What changed in a document, as the review and the versions show it (f-page-editor t-201). */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DocumentChanges } from '@/components/app/admin/documents/document-changes';
import { diffBlocks, linesOf } from '@/components/app/admin/documents/document-diff';
import { diffWords } from '@/components/app/admin/drafts/word-diff';
import type { DocumentWords } from '@/lib/app/content/admin/document-draft';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';

const paragraph = (text: string, section: string | null = null): StoredDocumentBlock => ({
  type: 'paragraph',
  text,
  section,
});
const paragraphs = (...texts: string[]) => texts.map((text) => paragraph(text));

describe('diffBlocks', () => {
  it('shows a change with its neighbours, and leaves the rest out', () => {
    expect(
      diffBlocks(
        paragraphs('a', 'b', 'c', 'old', 'd', 'e', 'f', 'g'),
        paragraphs('a', 'b', 'c', 'new', 'd', 'e', 'f', 'g', 'h')
      )
    ).toEqual([
      { kind: 'gap' },
      { kind: 'same', text: 'c' },
      { kind: 'changed', before: 'old', after: 'new' },
      { kind: 'same', text: 'd' },
      { kind: 'gap' },
      { kind: 'same', text: 'g' },
      { kind: 'changed', before: '', after: 'h' },
    ]);
  });

  it('shows a paragraph made two as the same words with a break in them', () => {
    const [part] = diffBlocks(paragraphs('One. Two.'), paragraphs('One.', 'Two.'));
    expect(part).toEqual({ kind: 'changed', before: 'One. Two.', after: 'One.\n\nTwo.' });
  });

  it('matches paragraphs that stay between two changes', () => {
    expect(diffBlocks(paragraphs('x', 'keep', 'y'), paragraphs('1', 'keep', '2'))).toEqual([
      { kind: 'changed', before: 'x', after: '1' },
      { kind: 'same', text: 'keep' },
      { kind: 'changed', before: 'y', after: '2' },
    ]);
  });

  it('says what each line is, with the name as it is typed', () => {
    expect(
      linesOf([
        { type: 'heading', level: 2, number: 4, text: 'Care', section: null },
        { type: 'list', style: 'unordered', items: ['One'], section: null },
        paragraph('Welcome, {{first_name}}.'),
      ])
    ).toEqual(['Heading level 2 (number 4): Care', '• One', 'Welcome, [First Name].']);
  });
});

describe('diffWords, on long texts', () => {
  it('gives up word by word where two long texts share nothing', () => {
    const long = (word: string) => Array.from({ length: 1500 }, (_, i) => `${word}${i}`).join(' ');
    const parts = diffWords(`Start ${long('a')} end`, `Start ${long('b')} end`);
    expect(parts.map((part) => part.kind)).toEqual(['same', 'removed', 'added', 'same']);
    expect(parts[0].text + parts[1].text + parts[3].text).toBe(`Start ${long('a')} end`);
  });
});

describe('DocumentChanges', () => {
  const words: DocumentWords = {
    title: 'The Mission',
    subtitle: '',
    category: 'about',
    surface: 'mission',
    renderStyle: '',
    renderNote: '',
    version: '',
    blocks: [paragraph('One.', 'a'), paragraph('Two.')],
  };
  const show = (after: Partial<DocumentWords>) =>
    render(<DocumentChanges before={words} after={{ ...words, ...after }} versionNow="1.1" />);
  const terms = () => screen.getAllByRole('term').map((term) => term.textContent);

  it('names each part that changed, and reads an empty version as the one there is', () => {
    const { container } = show({
      title: 'Our Mission',
      version: '2',
      blocks: [paragraph('One.', 'a'), paragraph('Three.')],
    });
    expect(terms()).toEqual(['Title', 'Version label', 'Words']);
    expect([...container.querySelectorAll('del')].map((del) => del.textContent)).toEqual([
      'The',
      '1.1',
      'Two.',
    ]);
  });

  it('says when the only change is that the name is now filled in', () => {
    render(
      <DocumentChanges
        before={{ ...words, blocks: [paragraph('Dear [first name].')] }}
        after={{ ...words, blocks: [paragraph('Dear {{first_name}}.')] }}
        versionNow="1.1"
      />
    );
    expect(terms()).toContain('The reader’s name');
    expect(terms()).not.toContain('Sections');
  });

  it('shows sections renamed, or moved, when the words are the same', () => {
    const { unmount } = show({ blocks: [paragraph('One.', 'b'), paragraph('Two.')] });
    expect(terms()).toEqual(['Sections, in order']);
    unmount();
    render(
      <DocumentChanges
        before={{
          ...words,
          blocks: [paragraph('1', 'a'), paragraph('2', 'a'), paragraph('3', 'b')],
        }}
        after={{
          ...words,
          blocks: [paragraph('1', 'a'), paragraph('2', 'b'), paragraph('3', 'b')],
        }}
        versionNow="1.1"
      />
    );
    expect(screen.getByText('A section starts or ends in a different place.')).toBeInTheDocument();
  });
});
