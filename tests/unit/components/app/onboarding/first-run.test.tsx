// @vitest-environment happy-dom

/**
 * The first-run sequence: the Invitation (t-205), then each read offered in turn
 * (t-103), each skippable, each recorded as the person moves past it.
 *
 * `FirstRunView` renders with her real documents, served as the seed stores
 * them, so the greeting asserted is the authored one. The API client is
 * mocked; what a recorded beat does to the ledger is
 * `tests/unit/lib/app/onboarding/first-run-store.test.ts`.
 *
 * FORK NOTE — the greeting assertions read Lelanea's own words, from the seed. A
 * fork with its own welcome rewrites those.
 *
 * @see components/app/onboarding/first-run-view.tsx
 * @see components/app/onboarding/first-run.tsx
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/app/content/document-store', async () =>
  (await import('@/tests/helpers/app/foundational-documents')).fakeDocumentStore()
);

vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
// Only an admin asking for the draft reaches it, and nobody here does.
vi.mock('@/lib/app/content/admin/page-editor', () => ({ getDraftWords: vi.fn() }));
vi.mock('@/lib/auth/utils', () => ({ hasRole: () => Promise.resolve(false) }));

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return { ...actual, apiClient: { ...actual.apiClient, post } };
});

// The banner clearance has its own tests (`consent-clearance.test.tsx`); here
// only that the first run applies what it answers.
const { clearance } = vi.hoisted(() => ({ clearance: { current: 0 } }));
vi.mock('@/components/app/ui/consent-clearance', () => ({
  useConsentBannerClearance: () => clearance.current,
}));

import {
  FIRST_RUN_COPY,
  FIRST_RUN_ROUTE,
  forgetPassedBeats,
} from '@/components/app/onboarding/first-run';
import { FirstRunView } from '@/components/app/onboarding/first-run-view';
import { fakePageStore } from '@/tests/helpers/app/content-stores';
import * as sections from '@/lib/app/content/sections';
import { FIRST_RUN_BEATS, type FirstRunBeat } from '@/lib/app/onboarding/first-run';

const BEGIN = 'Begin your exploration';
const OPEN = 'Prefer to read? View the welcome statement';
const CLOSE = 'Close the welcome statement';
/** The statement, found whether or not it is showing. */
const statement = () => document.querySelector('section[aria-label="The welcome statement"]')!;

async function renderView(
  userName: string | null,
  pending: readonly FirstRunBeat[] = FIRST_RUN_BEATS,
  userId = 'user_1'
) {
  const element = await FirstRunView({ userId, pending, userName });
  return render(<>{element}</>);
}

const recorded = () =>
  post.mock.calls.map(([, options]) => (options as { body: { beat: string } }).body.beat);

beforeEach(() => {
  vi.clearAllMocks();
  post.mockResolvedValue({ recorded: true });
  clearance.current = 0;
  forgetPassedBeats();
  fakePageStore().reset();
});

describe('the Invitation', () => {
  it('greets the person by their first name, under its own heading', async () => {
    const { container } = await renderView('Maya Reyes');
    expect(screen.getByText('Welcome, Maya')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'The Invitation' })).toBeInTheDocument();
    expect(screen.getByText('Stage 1 of 3')).toBeInTheDocument();
    // The seeded document still has its old title. Nothing on the screen may.
    expect(container.textContent).not.toContain('The Initiation');
    expect(container.querySelector('[data-page-field]')).toBeNull();
  });

  it.each([
    ['no name', null],
    ['a blank name', '   '],
    ['the platform’s “User” stand-in', 'User'],
  ])('closes the greeting and the statement over %s', async (_label, userName) => {
    const { container } = await renderView(userName);
    expect(screen.getByText('Welcome')).toBeVisible();
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/Welcome, ?([.,]|$)/m);
    expect(text).not.toContain('User');
    expect(text).not.toContain('{{first_name}}');
    expect(statement().textContent).toMatch(/^Welcome\./);
    expect(text).not.toMatch(/You, ,|You, are/);
  });

  it('shows the words as published', async () => {
    fakePageStore().edit('invitation', {
      welcome: 'Hello, {{first_name}}. Come in',
      button: 'Go on',
    });
    await renderView('Maya');
    expect(screen.getByText('Hello, Maya. Come in')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Go on' })).toBeInTheDocument();
  });

  it('opens the whole statement in place and closes it, with focus left on the control', async () => {
    const user = userEvent.setup();
    await renderView('Maya');
    expect(statement()).not.toBeVisible();

    await user.click(screen.getByRole('button', { name: OPEN, expanded: false }));
    const close = screen.getByRole('button', { name: CLOSE, expanded: true });
    expect(close).toHaveFocus();
    expect(close.getAttribute('aria-controls')).toBe(statement().id);
    expect(statement()).toBeVisible();
    const seeded = await sections.requireDocument('the_initiation');
    expect(statement().querySelectorAll('p')).toHaveLength(seeded.blocks.length);

    await user.keyboard('{Enter}');
    expect(statement()).not.toBeVisible();
    expect(screen.getByRole('button', { name: OPEN })).toHaveFocus();
    // Reading is not moving on.
    expect(post).not.toHaveBeenCalled();
  });

  it('leaves the narration playing when the statement opens, and stops it on moving on', async () => {
    const user = userEvent.setup();
    const { container } = await renderView('Maya', ['initiation', 'read:the_mission']);
    await user.click(screen.getByRole('button', { name: 'Play A personal welcome' }));
    await user.click(screen.getByRole('button', { name: OPEN }));
    expect(container.querySelector('audio')!.paused).toBe(false);

    await user.click(screen.getByRole('button', { name: BEGIN }));
    // Out of the page, where a browser stops it.
    expect(container.querySelector('audio')).toBeNull();
  });

  it('records the welcome once, with a request a reload does not cancel', async () => {
    const user = userEvent.setup();
    await renderView('Maya', ['initiation']);
    await user.click(screen.getByRole('button', { name: BEGIN }));
    expect(post.mock.calls).toEqual([
      [FIRST_RUN_ROUTE, { body: { beat: 'initiation' }, options: { keepalive: true } }],
    ]);
  });
});

describe('the reads, in sequence', () => {
  it('follows the Invitation with each read, in order, and records each as it is passed', async () => {
    const user = userEvent.setup();
    await renderView('Maya');

    await user.click(screen.getByRole('button', { name: BEGIN }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'The Heart Behind Lelanea' })
    ).toHaveFocus();

    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.skip }));
    expect(screen.getByRole('heading', { level: 1, name: 'The Mission' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.skip }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'About the Creator' })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.skip }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'The Lineage of Lelanea' })
    ).toBeInTheDocument();

    expect(recorded()).toEqual([
      'initiation',
      'read:the_heart_behind_lelanea',
      'read:the_mission',
      'read:about_the_creator',
    ]);
    expect(post.mock.calls[0]?.[0]).toBe(FIRST_RUN_ROUTE);
  });

  it('offers each read before showing it, and opens it on request', async () => {
    const user = userEvent.setup();
    await renderView('Maya', ['read:the_mission']);

    expect(screen.queryByTestId('first-run-read-body')).toBeNull();
    expect(post).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.read }));
    const body = screen.getByTestId('first-run-read-body');
    expect(body).toHaveFocus();
    expect(body.textContent?.length).toBeGreaterThan(200);
    // Opening it is not moving past it.
    expect(post).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.continue }));
    expect(recorded()).toEqual(['read:the_mission']);
  });

  it('ends by rendering nothing, which leaves the conversation', async () => {
    const user = userEvent.setup();
    const { container } = await renderView('Maya', ['read:the_lineage_of_lelanea']);
    await user.click(screen.getByRole('button', { name: FIRST_RUN_COPY.skip }));
    expect(container.firstChild).toBeNull();
  });

  it('does not replay what was passed when /app is shown again from the router cache', async () => {
    const user = userEvent.setup();
    const first = await renderView('Maya', ['initiation', 'read:the_mission']);
    await user.click(screen.getByRole('button', { name: BEGIN }));
    first.unmount();

    // Back to `/app`: the same server output as before, remounted.
    await renderView('Maya', ['initiation', 'read:the_mission']);
    expect(screen.queryByText('Welcome, Maya')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'The Mission' })).toBeInTheDocument();
  });

  it('skips only what this person passed, not someone signed in after them on the same page', async () => {
    const user = userEvent.setup();
    const first = await renderView('Maya', ['initiation'], 'user_1');
    await user.click(screen.getByRole('button', { name: BEGIN }));
    first.unmount();

    await renderView('Sam', ['initiation'], 'user_2');
    expect(screen.getByText('Welcome, Sam')).toBeInTheDocument();
  });

  it('moves on even when the beat does not land', async () => {
    post.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    await renderView('Maya', ['initiation', 'read:the_mission']);
    await user.click(screen.getByRole('button', { name: BEGIN }));
    expect(screen.getByRole('heading', { level: 1, name: 'The Mission' })).toBeInTheDocument();
  });

  it('loads only what is still to come', async () => {
    const spy = vi.spyOn(sections, 'requireDocument');
    await renderView('Maya', ['read:about_the_creator']);
    expect(spy.mock.calls.map(([id]) => id)).toEqual(['about_the_creator']);
    expect(screen.queryByText('Welcome, Maya')).toBeNull();
  });
});

describe('when her words cannot be read', () => {
  it('renders nothing rather than an error over the shell', async () => {
    vi.spyOn(sections, 'requireDocument').mockRejectedValueOnce(new Error('not seeded'));
    const element = await FirstRunView({
      userId: 'user_1',
      pending: FIRST_RUN_BEATS,
      userName: 'Maya',
    });
    expect(element).toBeNull();
  });
});

describe('when the Invitation’s words are not in the database', () => {
  it('renders nothing, so nothing is recorded and it is shown on a later visit', async () => {
    fakePageStore().empty();
    const element = await FirstRunView({ userId: 'u', pending: FIRST_RUN_BEATS, userName: 'Maya' });
    expect(element).toBeNull();
  });
});

describe('the cookie banner', () => {
  it('keeps the button clear of it while it shows', async () => {
    clearance.current = 140;
    await renderView('Maya', ['initiation']);
    expect(screen.getByTestId('first-run').style.paddingBottom).toBe('140px');
  });

  it('reserves nothing when there is no banner', async () => {
    await renderView('Maya', ['initiation']);
    expect(screen.getByTestId('first-run').style.paddingBottom).toBe('');
  });
});

describe('the copy', () => {
  it('names no count', () => {
    for (const line of Object.values(FIRST_RUN_COPY)) {
      expect(line).not.toMatch(/\b(\d+|one|two|three|four|five)\b/i);
    }
  });
});
