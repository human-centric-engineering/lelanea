/**
 * Which pages, App screens and emails own words, and which words (f-page-editor
 * t-199).
 *
 * Each of these owns its words: nothing else reads them, so an edit changes one
 * place. Until t-199 the home page and both emails were cut from passages of
 * longer documents, and rewriting the welcome statement rewrote a home page
 * card and the waitlist email with it (owner ruling, 30 December 2026).
 *
 * The words are rows (`app_page`). The LIST is code, because a page is code: a
 * field here is a place in a layout, and `room` is how much that place holds.
 * Adding a field means adding it here, reading it in the page, putting its
 * first words in `seed-data/drafted/lelanea_page_words.json`, and shipping a
 * migration that adds it to every stored row. A row missing a field fails to
 * read (`page-store.ts`).
 *
 * What a page SHOWS but does not own is not listed as a field: the Disclaimer
 * and the journey's names are shared, and `borrows` says where they are edited.
 *
 * No database and no server imports: the editor's client components read this.
 */

/**
 * Where people meet it. "App" is iPhone and Android together; "desktop" is the
 * website, called "Desktop (web)" in the admin (owner, 30 December 2026).
 */
export const PAGE_SURFACES = ['desktop', 'app', 'email'] as const;
export type PageSurface = (typeof PAGE_SURFACES)[number];

export interface PageField {
  key: string;
  /** What an admin calls it. */
  label: string;
  /** `line` is one line. `text` is paragraphs, separated by a blank line. */
  shape: 'line' | 'text';
  /** How many characters its place in the layout holds. Publishing more is refused. */
  room: number;
  /** Shown where `**bold**` cannot be: a search result, a button, the drawn strapline. */
  plain?: true;
  /** The reader's first name is known here, so `{{first_name}}` is filled in. */
  firstName?: true;
  /** Set when the words are not visible on the page itself, and says where they are. */
  offPage?: string;
}

export interface PageDefinition {
  id: string;
  surface: PageSurface;
  /** What an admin calls it. */
  name: string;
  /** Who meets it, and when. */
  when: string;
  /** Where a visitor finds it, for a web page. */
  path?: string;
  fields: readonly PageField[];
  /** Words this page shows and does not own, and which content collection edits them. */
  borrows: readonly {
    what: string;
    collection: 'documents' | 'journey';
    /** The one document it shows, by id. */
    document?: string;
  }[];
}

const line = (key: string, label: string, room: number, offPage?: string): PageField => ({
  key,
  label,
  shape: 'line',
  room,
  ...(offPage ? { offPage } : {}),
});
const text = (key: string, label: string, room: number): PageField => ({
  key,
  label,
  shape: 'text',
  room,
});

const SEARCH = 'Shown by search engines and when the page is shared, not on the page.';

export const PAGE_DEFINITIONS = [
  {
    id: 'home',
    surface: 'desktop',
    name: 'Home',
    when: 'The first page a visitor sees.',
    path: '/',
    fields: [
      {
        ...line(
          'strapline',
          'Strapline',
          50,
          'Drawn on the water beneath the lotus, and on the card shown when a link is shared.'
        ),
        plain: true,
      },
      line('headline', 'Headline', 80),
      text('intro', 'Introduction', 280),
      line('quote', 'Quote', 150),
      line('card1_title', 'First card: title', 32),
      text('card1_body', 'First card', 260),
      line('card2_title', 'Second card: title', 32),
      text('card2_body', 'Second card', 340),
      line('card3_title', 'Third card: title', 32),
      text('card3_body', 'Third card', 380),
      { ...line('search_title', 'Search title', 70, SEARCH), plain: true },
      { ...line('search_description', 'Search description', 300, SEARCH), plain: true },
    ],
    borrows: [{ what: 'The journey: its line, its stages and its modules', collection: 'journey' }],
  },
  {
    id: 'data',
    surface: 'desktop',
    name: 'Your data',
    when: 'What Lelanea is, what it is not, and what happens to what people say.',
    path: '/data',
    fields: [
      line('headline', 'Headline', 50),
      text('intro', 'Introduction', 200),
      line('promise1_title', 'First promise: title', 32),
      text('promise1_body', 'First promise', 200),
      line('promise2_title', 'Second promise: title', 32),
      text('promise2_body', 'Second promise', 200),
      line('promise3_title', 'Third promise: title', 32),
      text('promise3_body', 'Third promise', 200),
      { ...line('search_description', 'Search description', 300, SEARCH), plain: true },
    ],
    borrows: [
      {
        what: 'The Disclaimer: what Lelanea is, what it is not, coaching, and crisis help',
        collection: 'documents',
        document: 'disclaimer',
      },
    ],
  },
  {
    id: 'welcome_email',
    surface: 'email',
    name: 'Welcome email',
    when: 'Sent when someone creates an account.',
    fields: [
      { ...text('greeting', 'Greeting', 900), firstName: true },
      text('next_steps', 'What happens next', 260),
      { ...line('button', 'Button', 24), plain: true },
    ],
    borrows: [],
  },
  {
    id: 'waitlist_email',
    surface: 'email',
    name: 'Waitlist email',
    when: 'Sent when someone joins the waitlist.',
    fields: [text('message', 'Message', 500), text('what_next', 'What happens next', 320)],
    borrows: [],
  },
] as const satisfies readonly PageDefinition[];

export type PageId = (typeof PAGE_DEFINITIONS)[number]['id'];
type DefinitionOf<Id extends PageId> = Extract<(typeof PAGE_DEFINITIONS)[number], { id: Id }>;
/** One page's words, by field key. */
export type PageWords<Id extends PageId = PageId> = Record<
  DefinitionOf<Id>['fields'][number]['key'],
  string
>;

/** The definition behind an id, or `undefined` for one the app does not have. */
export function pageDefinition(id: string): PageDefinition | undefined {
  return PAGE_DEFINITIONS.find((page) => page.id === id);
}

/**
 * Words' paragraphs: a blank line starts a new one, and bold running across it
 * goes on in the next.
 */
export function paragraphsOf(words: string): string[] {
  return boldInEach(words.split(/\n[^\S\n]*\n\s*/).map((paragraph) => paragraph.trim())).filter(
    (paragraph) => paragraph !== ''
  );
}

/**
 * Pieces of one text, each with its own `**` markers closed. Bold is drawn
 * within one piece, so a pair split between two would show as asterisks.
 *
 * A piece with a marker left over opens bold, and the next with one left over
 * closes it. One that nothing closes is only asterisks, and stays as typed.
 */
export function boldInEach(pieces: readonly string[]): string[] {
  const next = [...pieces];
  let open: number | null = null;
  pieces.forEach((piece, index) => {
    const markers = piece.split('**').length - 1;
    if (markers % 2 === 0) {
      // Bold of its own in between: the marker before was never an opening one.
      if (markers > 0) open = null;
    } else if (open === null) {
      open = index;
    } else {
      for (let at = open; at <= index; at++) {
        next[at] = bolded(next[at], at > open, at < index);
      }
      open = null;
    }
  });
  return next;
}

/** `text` with bold opened at its start, closed at its end, or both, where there are words. */
function bolded(text: string, opens: boolean, closes: boolean): string {
  if (text.trim() === '') return text;
  let marked = text;
  // `**` with nothing after it would become `****`, which shows.
  if (closes)
    marked = /\*\*\s*$/.test(marked) && !opens ? marked.replace(/\s*\*\*\s*$/, '') : `${marked}**`;
  if (opens) marked = /^\s*\*\*/.test(marked) ? marked.replace(/^\s*\*\*\s*/, '') : `**${marked}`;
  return marked;
}
