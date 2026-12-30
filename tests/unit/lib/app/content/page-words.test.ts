/**
 * What a page's words may be (f-page-editor t-199): the definitions, the tidy
 * applied to what is typed, and the reasons a set of words cannot be shown.
 */

import { describe, expect, it } from 'vitest';

import {
  PAGE_DEFINITIONS,
  PAGE_SURFACES,
  pageDefinition,
  paragraphsOf,
} from '@/lib/app/content/page-definitions';
import {
  MAX_FIELD_LENGTH,
  pageWordsSchema,
  tidyWords,
  wordProblems,
} from '@/lib/app/content/page-words';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const waitlist = pageDefinition('waitlist_email')!;
const welcome = pageDefinition('welcome_email')!;
const seeded = (id: string) => buildPagesSeed().find((page) => page.id === id)!.words;

describe('PAGE_DEFINITIONS', () => {
  it('names each page and each of its fields once, on a known surface', () => {
    const ids = PAGE_DEFINITIONS.map((page) => page.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const page of PAGE_DEFINITIONS) {
      const keys = page.fields.map((field) => field.key);
      expect(new Set(keys).size, page.id).toBe(keys.length);
      expect(PAGE_SURFACES).toContain(page.surface);
      for (const field of page.fields) expect(field.room).toBeLessThanOrEqual(MAX_FIELD_LENGTH);
    }
  });

  it('knows no page by a name it does not list', () => {
    expect(pageDefinition('lelanea')).toBeUndefined();
  });
});

describe('paragraphsOf', () => {
  it('starts a paragraph at a blank line, and keeps a single break inside one', () => {
    expect(paragraphsOf('One.\n\nTwo,\nstill two.\n  \n\nThree.\n')).toEqual([
      'One.',
      'Two,\nstill two.',
      'Three.',
    ]);
    expect(paragraphsOf('  \n\n ')).toEqual([]);
  });
});

describe('tidyWords', () => {
  it('keeps one blank line between paragraphs, whatever was typed or pasted', () => {
    expect(tidyWords({ shape: 'text' }, ' One. \r\n\r\n\r\n\r\nTwo.\u00a0Three.\n')).toBe(
      'One.\n\nTwo. Three.'
    );
  });

  it('makes a one-line field one line', () => {
    expect(tidyWords({ shape: 'line' }, 'Two\nlines ')).toBe('Two lines');
  });

  it.each(['[First Name]', '[first name]', '[ First_Name ]'])(
    'turns %s into the field that is filled in',
    (typed) => {
      expect(tidyWords({ shape: 'text' }, `Welcome, ${typed}.`)).toBe('Welcome, {{first_name}}.');
    }
  );

  it('drops bold markers only where they would show as asterisks', () => {
    expect(tidyWords({ shape: 'line', plain: true }, 'An **honest** line')).toBe('An honest line');
    expect(tidyWords({ shape: 'line' }, 'An **honest** line')).toBe('An **honest** line');
  });

  it('leaves another bracketed value alone', () => {
    expect(tidyWords({ shape: 'line' }, 'Dated [Month Day, Year]')).toBe('Dated [Month Day, Year]');
  });
});

describe('pageWordsSchema', () => {
  it('needs every field, and refuses one the page does not have', () => {
    const { what_next: _dropped, ...short } = seeded('waitlist_email');
    expect(pageWordsSchema(waitlist).safeParse(short).success).toBe(false);
    expect(
      pageWordsSchema(waitlist).safeParse({ ...seeded('waitlist_email'), extra: 'x' }).success
    ).toBe(false);
  });
});

describe('wordProblems', () => {
  it('finds none in the seeded words', () => {
    for (const { id, words } of buildPagesSeed()) {
      expect(wordProblems(pageDefinition(id)!, words), id).toEqual([]);
    }
  });

  it('names an empty field, and says by how much a long one overflows', () => {
    const room = waitlist.fields.find((field) => field.key === 'message')!.room;
    expect(wordProblems(waitlist, { message: 'x'.repeat(room + 7), what_next: '  ' })).toEqual([
      `"Message" is 7 characters longer than its place on the page holds (${room}).`,
      '"What happens next" is empty.',
    ]);
    expect(wordProblems(waitlist, { message: 'x'.repeat(room), what_next: 'x' })).toEqual([]);
  });

  it('allows the reader’s name only where it is known', () => {
    expect(
      wordProblems(welcome, { ...seeded('welcome_email'), greeting: 'Hello, {{first_name}}.' })
    ).toEqual([]);
    expect(
      wordProblems(waitlist, { ...seeded('waitlist_email'), message: 'Hello, {{first_name}}.' })
    ).toEqual(['"Message" uses the reader’s name, which is not known there.']);
  });

  it.each(['{{firstName}}', '{{ first_name }}'])('refuses %s, which nothing fills in', (typed) => {
    expect(
      wordProblems(welcome, {
        ...seeded('welcome_email'),
        greeting: `Welcome, {{first_name}}. Hello, ${typed}.`,
      })
    ).toEqual(['"Greeting" has a value in {{ }} that nothing fills in.']);
  });
});
