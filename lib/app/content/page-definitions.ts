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
  /** App screens only: how the admin's sketch draws it. Plain text when absent. */
  sketch?: 'title' | 'button' | 'link';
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
  /**
   * For a screen no address opens, such as a stage of the introduction, which
   * each person sees once: the address that draws it for the editor. The page
   * there answers only an admin (`app/(stage-preview)`).
   */
  previewPath?: string;
  fields: readonly PageField[];
  /** Words this page shows and does not own, and which content collection edits them. */
  borrows: readonly {
    what: string;
    collection: 'documents' | 'journey' | 'questions';
    /** The one document it shows, by id. */
    document?: string;
    /** It shows all of it, so the file that does is listed (`admin/readers.ts`). */
    whole?: true;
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

/** An App screen's heading or control: one plain line. */
const drawn = (
  sketch: NonNullable<PageField['sketch']>,
  key: string,
  label: string,
  room: number
): PageField => ({ ...line(key, label, room), plain: true, sketch });

/**
 * A card on the Heart page. Its title is also the piece's name everywhere else
 * inside the app (`lib/app/onboarding/heart.ts`), so the label says so.
 */
const card = <Key extends string>(key: Key, label: string) =>
  [
    {
      key: `${key}_title`,
      label: `${label}: title, and the piece’s name in Resources`,
      shape: 'line',
      room: 40,
      plain: true,
    },
    { key: `${key}_line`, label: `${label}: line`, shape: 'line', room: 80, plain: true },
  ] as const;

/** A document a page opens whole. */
const whole = (what: string, document: string) =>
  ({ what, collection: 'documents', document, whole: true }) as const;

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
    id: 'invitation',
    surface: 'desktop',
    name: 'The Invitation',
    when: 'The first screen after joining. Each person sees it until they begin, then never again.',
    previewPath: '/app/introduction/invitation',
    fields: [
      { ...line('headline', 'Headline', 40), plain: true },
      { ...line('welcome', 'Greeting', 50), plain: true, firstName: true },
      { ...line('intro', 'Introduction', 140), plain: true },
      { ...line('player_title', 'Player: title', 40), plain: true },
      { ...line('narrator', 'Player: who is reading', 40), plain: true },
      { ...line('read_instead', 'Link that opens the statement', 60), plain: true },
      {
        ...line(
          'close_statement',
          'Link that closes the statement',
          60,
          'Shown in place of the link above it while the statement is open.'
        ),
        plain: true,
      },
      {
        ...line(
          'player_failed',
          'When the audio will not play',
          160,
          'Shown in the player only when the audio cannot be played.'
        ),
        plain: true,
      },
      { ...line('button', 'Button', 32), plain: true },
      { ...line('pace', 'Line under the button', 60), plain: true },
    ],
    borrows: [
      {
        what: 'The welcome statement',
        collection: 'documents',
        document: 'the_initiation',
        whole: true,
      },
    ],
  },
  {
    id: 'heart',
    surface: 'desktop',
    name: 'The Heart Behind Lelanea',
    when: 'The second screen after joining. Each person sees it until they move on, then never again.',
    previewPath: '/app/introduction/heart',
    fields: [
      { ...line('eyebrow', 'Small heading', 40), plain: true },
      { ...line('headline', 'Headline', 50), plain: true },
      { ...line('tagline', 'Line in italics', 90), plain: true },
      { ...line('intro', 'Introduction', 160), plain: true },
      ...card('intention', 'First card'),
      ...card('mission', 'Second card'),
      ...card('guide', 'Third card'),
      ...card('lineage', 'Fourth card'),
      { ...line('disclaimer_link', 'Link that opens the Disclaimer', 32), plain: true },
      { ...line('terms_link', 'Link that opens the Terms', 32), plain: true },
      { ...line('button', 'Button', 32), plain: true },
      { ...line('resources_note', 'Line under the button', 100), plain: true },
      {
        ...line(
          'close_piece',
          'Button that closes a piece',
          24,
          'Shown at the top of a piece while it is open.'
        ),
        plain: true,
      },
    ],
    borrows: [
      whole('The piece the first card opens', 'the_heart_behind_lelanea'),
      whole('The piece the second card opens', 'the_mission'),
      whole('The piece the third card opens', 'about_the_creator'),
      whole('The piece the fourth card opens', 'the_lineage_of_lelanea'),
      whole('The Disclaimer', 'disclaimer'),
      whole('The Terms of Use', 'terms_of_use'),
    ],
  },
  {
    id: 'self_inquiry',
    surface: 'desktop',
    name: 'The Beginning of Self-Inquiry',
    when: 'The questions a new member answers. The headings show once, before the first question.',
    previewPath: '/app/introduction/self_inquiry',
    fields: [
      { ...line('eyebrow', 'Line above the headline', 50), plain: true },
      { ...line('headline', 'Headline', 50), plain: true },
      { ...line('opening_question', 'Line under the headline', 100), plain: true },
      { ...line('return_note', 'Line under the preamble', 100), plain: true },
      text('privacy', 'How answers are kept and used', 700),
      { ...line('section_name', 'Name beside each question', 24), plain: true },
      { ...line('reflection_label', 'Label above the answer', 40), plain: true },
      {
        ...line(
          'placeholder',
          'Prompt inside the empty answer',
          60,
          'Shown faintly inside the answer box until someone types.'
        ),
        plain: true,
      },
      { ...line('no_length', 'Line under the answer', 60), plain: true },
      { ...line('button', 'Button', 32), plain: true },
      { ...line('return_later', 'Link that saves and leaves', 40), plain: true },
      { ...line('back', 'Link to the question before', 32), plain: true },
      { ...line('skip', 'Link that skips a question', 32), plain: true },
    ],
    borrows: [{ what: 'Lelañea’s questions and the preamble', collection: 'questions' }],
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
  // The App's screens. PROVISIONAL: the owner has not confirmed this list yet
  // (t-202). The App finds its words by these ids and field keys, so once it has
  // shipped they never change (`.context/app/content.md`, "The App's own words").
  {
    id: 'app_welcome',
    surface: 'app',
    name: 'Welcome',
    when: 'The first screen, before anyone signs in.',
    fields: [
      drawn('title', 'headline', 'Headline', 50),
      text('intro', 'Introduction', 160),
      drawn('button', 'sign_in_button', 'Sign in button', 24),
      drawn('button', 'invitation_button', 'Invitation button', 28),
      text('invitation_note', 'About invitations', 120),
    ],
    borrows: [],
  },
  {
    id: 'app_sign_in',
    surface: 'app',
    name: 'Sign in',
    when: 'For someone who already has an account.',
    fields: [
      drawn('title', 'headline', 'Headline', 50),
      text('intro', 'Introduction', 160),
      drawn('button', 'button', 'Button', 24),
      drawn('link', 'forgot_password', 'Forgotten password link', 40),
    ],
    borrows: [],
  },
  {
    id: 'app_conversation',
    surface: 'app',
    name: 'The conversation',
    when: 'Before anything has been said.',
    fields: [text('empty_body', 'When there is nothing yet', 160)],
    borrows: [],
  },
  {
    id: 'app_journey',
    surface: 'app',
    name: 'Your journey',
    when: 'Before anything is recorded in it.',
    fields: [
      drawn('title', 'empty_title', 'When there is nothing yet: title', 50),
      text('empty_body', 'When there is nothing yet', 320),
    ],
    borrows: [],
  },
  {
    id: 'app_notes',
    surface: 'app',
    name: 'Lelanea’s notes',
    when: 'Before the AI has written anything down.',
    fields: [
      drawn('title', 'empty_title', 'When there is nothing yet: title', 50),
      text('empty_body', 'When there is nothing yet', 320),
    ],
    borrows: [],
  },
  {
    id: 'app_resources',
    surface: 'app',
    name: 'Resources',
    when: 'Before there are any videos, audio or articles to show.',
    fields: [
      drawn('title', 'empty_title', 'When there is nothing yet: title', 50),
      text('empty_body', 'When there is nothing yet', 240),
    ],
    borrows: [],
  },
] as const satisfies readonly PageDefinition[];

type AnyDefinition = (typeof PAGE_DEFINITIONS)[number];
export type PageId = AnyDefinition['id'];
type DefinitionOf<Id extends PageId> = Extract<AnyDefinition, { id: Id }>;
type AppScreenDefinition = Extract<AnyDefinition, { surface: 'app' }>;
export type AppScreenId = AppScreenDefinition['id'];

/** The App's screens, in the order the App is served them. */
export const APP_SCREENS: readonly AppScreenDefinition[] = PAGE_DEFINITIONS.filter(
  (page) => page.surface === 'app'
);

/** One page's words, by field key. */
export type PageWords<Id extends PageId = PageId> = Record<
  DefinitionOf<Id>['fields'][number]['key'],
  string
>;

/** The definition behind an id, or `undefined` for one the app does not have. */
export function pageDefinition(id: string): PageDefinition | undefined {
  return PAGE_DEFINITIONS.find((page) => page.id === id);
}

const PARAGRAPH_BREAK = /\n[^\S\n]*\n\s*/;

/**
 * Words' paragraphs: a blank line starts a new one, and bold running across it
 * goes on in the next.
 */
export function paragraphsOf(words: string): string[] {
  return boldWithin(words, PARAGRAPH_BREAK, '\n\n')
    .split(PARAGRAPH_BREAK)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '');
}

/** One paragraph's lines, with bold running across a line break going on in the next. */
export function linesOf(paragraph: string): string[] {
  return boldWithin(paragraph, /\n/, '\n').split('\n');
}

/**
 * Bold is drawn within one paragraph or line, so a pair of `**` with a break
 * between them would show as asterisks. Each side of the break gets its own.
 *
 * Words must touch the inside of both markers. Any other `**`, such as a
 * footnote's, is only asterisks and stays as typed.
 */
function boldWithin(text: string, breaks: RegExp, join: string): string {
  return text.replace(/\*\*(?=\S)([^*]+)(?<=\S)\*\*/g, (_pair, inside: string) =>
    inside
      .split(breaks)
      .map((piece) => (piece.trim() === '' ? piece : `**${piece.trim()}**`))
      .join(join)
  );
}
