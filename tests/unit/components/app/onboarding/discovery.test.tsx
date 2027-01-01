// @vitest-environment happy-dom

/**
 * The discovery questions surface (f-onboarding t-104): asked on `/app` after
 * the reads (`first`), offered there on a return (`offer`), and kept in
 * Onboarding's own area with every question (`module`). `DiscoveryView` is the
 * server-facing half that turns `DiscoveryState` into `Discovery`'s props and
 * picks the variant; both are exercised here since `discovery-view.tsx` is a
 * thin, untested wrapper otherwise.
 *
 * The API client is mocked, as `first-run.test.tsx` mocks it. What a beat does
 * server-side (slot writes, node progress) is `discovery-store.test.ts`; the
 * position/ledger rules are `discovery.test.ts`. Here: what the surface shows,
 * what it posts, and the module-scope state a Back navigation or a remount
 * must not lose (the same hazard `first-run.tsx` names).
 *
 * @see components/app/onboarding/discovery.tsx
 * @see components/app/onboarding/discovery-view.tsx
 * @see lib/app/onboarding/discovery.ts
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, put, get } = vi.hoisted(() => ({ post: vi.fn(), put: vi.fn(), get: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return { ...actual, apiClient: { ...actual.apiClient, post, put, get } };
});

const { clearance } = vi.hoisted(() => ({ clearance: { current: 0 } }));
vi.mock('@/components/app/ui/consent-clearance', () => ({
  useConsentBannerClearance: () => clearance.current,
}));

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);
vi.mock('@/lib/auth/utils', () => ({ hasRole: () => Promise.resolve(false) }));

const { getReflectionDrafts } = vi.hoisted(() => ({ getReflectionDrafts: vi.fn() }));
vi.mock('@/lib/app/onboarding/reflection-draft-store', () => ({ getReflectionDrafts }));

const loggerMock = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logging', () => ({ logger: loggerMock }));

import { APIClientError } from '@/lib/api/client';
import {
  DISCOVERY_COPY,
  DISCOVERY_ROUTE,
  Discovery,
  forgetDiscoveryPage,
} from '@/components/app/onboarding/discovery';
import {
  REFLECTION_COPY,
  type DiscoveryQuestionProps,
  type SelfInquiryContent,
} from '@/components/app/onboarding/self-inquiry';
import { DRAFT_ROUTE } from '@/components/app/onboarding/use-reflection';
import { DiscoveryView } from '@/components/app/onboarding/discovery-view';
import { BEGIN_JOURNEY_COPY, BEGIN_JOURNEY_ROUTE } from '@/components/app/onboarding/begin-journey';
import { paragraphsOf } from '@/lib/app/content/page-definitions';
import { fakePageStore } from '@/tests/helpers/app/content-stores';
import type { DiscoveryState } from '@/lib/app/onboarding/discovery-store';

const WORDS = await fakePageStore().getPageWords('self_inquiry');
const CONTENT: SelfInquiryContent = {
  words: WORDS,
  marks: {},
  privacy: paragraphsOf(WORDS.privacy),
};

const Q1: DiscoveryQuestionProps = {
  id: 'q1',
  number: 1,
  text: 'What made you start looking?',
  hint: 'Whatever comes to mind first.',
  core: false,
};
const Q2: DiscoveryQuestionProps = {
  id: 'q2',
  number: 2,
  text: 'What does a good week look like?',
  core: false,
};
const Q3: DiscoveryQuestionProps = {
  id: 'q3',
  number: 3,
  text: 'Have you tried something like this before?',
  followUp: { ifYes: 'What happened last time?', ifNo: 'What has stopped you until now?' },
  core: false,
};
const Q4: DiscoveryQuestionProps = {
  id: 'q4',
  number: 4,
  text: 'What would make this worth your time?',
  core: true,
};
const FULL = [Q1, Q2, Q3, Q4];

function baseProps(overrides: Partial<React.ComponentProps<typeof Discovery>> = {}) {
  return {
    userId: 'user_1',
    variant: 'first' as const,
    preamble: 'Before we go further, a few questions worth sitting with.',
    questions: FULL,
    answers: {},
    versions: {},
    drafts: {},
    skipped: [],
    partial: true,
    moduleHref: '/app/modules/onboarding',
    moduleName: 'Self-Inquiry',
    content: CONTENT,
    handedOff: false,
    ...overrides,
  };
}

/** What saving an answer posts. `read` is the unfinished saves it finishes. */
const answerBody = (questionId: string, answer: string, branch?: 'yes' | 'no') => ({
  action: 'answer',
  questionId,
  answer,
  ...(branch && { branch }),
  userId: 'user_1',
  read: expect.arrayContaining([null]) as unknown,
});

beforeEach(() => {
  vi.clearAllMocks();
  post.mockResolvedValue({ version: 1 });
  put.mockResolvedValue({ outcome: 'saved', savedAt: '2027-01-01T10:00:00.000Z' });
  get.mockResolvedValue({ drafts: {} });
  getReflectionDrafts.mockResolvedValue({});
  clearance.current = 0;
  forgetDiscoveryPage();
});

describe('variant "first"', () => {
  it('shows the headings, the preamble, and the first pending question, with its hint', () => {
    render(<Discovery {...baseProps()} />);

    expect(
      screen.getByText('Before we go further, a few questions worth sitting with.')
    ).toBeInTheDocument();
    expect(screen.getByText(WORDS.headline)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.getByText(Q1.hint as string)).toBeInTheDocument();
  });

  it('resumes at the first question neither answered nor skipped', () => {
    render(
      <Discovery {...baseProps({ answers: { q1: { words: 'because' } }, skipped: ['q2'] })} />
    );

    expect(screen.getByRole('heading', { level: 2, name: Q3.text })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: Q1.text })).toBeNull();
  });

  it('offers the step into the journey once every question is answered or skipped', () => {
    render(
      <Discovery
        {...baseProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          skipped: ['q2', 'q4'],
        })}
      />
    );
    expect(screen.getByRole('button', { name: BEGIN_JOURNEY_COPY.begin })).toBeInTheDocument();
    expect(screen.getByText(BEGIN_JOURNEY_COPY.waiting('Self-Inquiry'))).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: Q1.text })).toBeNull();
  });

  it('sends a skip the server never got again, before it begins the journey (t-106 review)', async () => {
    const user = userEvent.setup();
    // Everything else behind them: q2 is the last question, and its skip fails.
    post.mockImplementation((route: string) =>
      Promise.resolve(
        route === BEGIN_JOURNEY_ROUTE
          ? { outcome: 'begun', next: '/app/modules/values' }
          : { recorded: true }
      )
    );
    post.mockRejectedValueOnce(new Error('offline'));
    render(
      <Discovery
        {...baseProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' }, q4: { words: 'c' } },
        })}
      />
    );
    await user.click(screen.getByRole('button', { name: WORDS.skip }));
    await user.click(await screen.findByRole('button', { name: BEGIN_JOURNEY_COPY.begin }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/app/modules/values'));
    const routes = post.mock.calls.map(([route, init]) => [route, init?.body] as const);
    expect(routes).toEqual([
      [DISCOVERY_ROUTE, { action: 'skip', questionId: 'q2' }],
      [DISCOVERY_ROUTE, { action: 'skip', questionId: 'q2' }],
      [BEGIN_JOURNEY_ROUTE, undefined],
    ]);
  });

  it('renders nothing once the journey has begun', () => {
    const { container } = render(
      <Discovery
        {...baseProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          skipped: ['q2', 'q4'],
          handedOff: true,
        })}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  describe('answering', () => {
    it('disables Save for empty or whitespace-only text', async () => {
      const user = userEvent.setup();
      render(<Discovery {...baseProps()} />);

      const saveButton = screen.getByRole('button', { name: WORDS.button });
      expect(saveButton).toBeDisabled();

      await user.type(screen.getByLabelText(WORDS.reflection_label), '   ');
      expect(saveButton).toBeDisabled();
    });

    it('posts the answer, waits for it, then moves to the next pending question', async () => {
      const user = userEvent.setup();
      render(<Discovery {...baseProps()} />);

      await user.type(screen.getByLabelText(WORDS.reflection_label), 'The mess got too big.');
      await user.click(screen.getByRole('button', { name: WORDS.button }));

      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument()
      );
      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
        body: answerBody('q1', 'The mess got too big.'),
      });
      expect(screen.queryByRole('heading', { level: 2, name: Q1.text })).toBeNull();
    });

    it('shows the error banner and keeps the typed text when the save fails', async () => {
      post.mockRejectedValueOnce(new Error('network down'));
      const user = userEvent.setup();
      render(<Discovery {...baseProps()} />);

      await user.type(screen.getByLabelText(WORDS.reflection_label), 'Kept on failure');
      await user.click(screen.getByRole('button', { name: WORDS.button }));

      const banner = await screen.findByRole('alert');
      expect(within(banner).getByText(REFLECTION_COPY.notSaved)).toBeInTheDocument();
      expect(within(banner).getByText(REFLECTION_COPY.saveFailed)).toBeInTheDocument();
      // Still on the same question, with the words intact and re-enabled.
      expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
      expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('Kept on failure');
      expect(screen.getByRole('button', { name: WORDS.button })).not.toBeDisabled();
    });

    it('shows the APIClientError message for a 400', async () => {
      post.mockRejectedValueOnce(new APIClientError('That answer is too long.', 'VALIDATION', 400));
      const user = userEvent.setup();
      render(<Discovery {...baseProps()} />);

      await user.type(screen.getByLabelText(WORDS.reflection_label), 'Anything');
      await user.click(screen.getByRole('button', { name: WORDS.button }));

      const banner = await screen.findByRole('alert');
      expect(within(banner).getByText('That answer is too long.')).toBeInTheDocument();
      expect(within(banner).queryByText(REFLECTION_COPY.saveFailed)).toBeNull();
    });
  });

  describe('a branching question', () => {
    it('shows no textarea until yes or no is chosen', () => {
      render(<Discovery {...baseProps({ questions: [Q3] })} />);
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByRole('radio', { name: REFLECTION_COPY.yes })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: REFLECTION_COPY.no })).toBeInTheDocument();
    });

    it('choosing Yes prompts the yes follow-up and posts branch "yes"', async () => {
      const user = userEvent.setup();
      render(<Discovery {...baseProps({ questions: [Q3] })} />);

      await user.click(screen.getByRole('radio', { name: REFLECTION_COPY.yes }));
      const box = screen.getByLabelText(Q3.followUp!.ifYes);
      await user.type(box, 'It went badly.');
      await user.click(screen.getByRole('button', { name: WORDS.button }));

      await waitFor(() => expect(post).toHaveBeenCalled());
      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
        body: answerBody('q3', 'It went badly.', 'yes'),
      });
    });

    it('choosing No prompts the no follow-up and posts branch "no"', async () => {
      const user = userEvent.setup();
      render(<Discovery {...baseProps({ questions: [Q3] })} />);

      await user.click(screen.getByRole('radio', { name: REFLECTION_COPY.no }));
      const box = screen.getByLabelText(Q3.followUp!.ifNo);
      await user.type(box, 'Never got around to it.');
      await user.click(screen.getByRole('button', { name: WORDS.button }));

      await waitFor(() => expect(post).toHaveBeenCalled());
      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
        body: answerBody('q3', 'Never got around to it.', 'no'),
      });
    });
  });

  describe('skip', () => {
    it('posts the skip and moves on', async () => {
      const user = userEvent.setup();
      render(<Discovery {...baseProps({ questions: [Q1, Q2] })} />);

      await user.click(screen.getByRole('button', { name: WORDS.skip }));

      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
        body: { action: 'skip', questionId: 'q1' },
      });
      expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
    });

    it('is not offered on a core question', () => {
      render(<Discovery {...baseProps({ questions: [Q4] })} />);
      expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
    });
  });

  describe('leave for now', () => {
    it('posts leave and renders nothing afterward, including on a remount', async () => {
      const user = userEvent.setup();
      const first = render(<Discovery {...baseProps()} />);

      await user.click(first.getByRole('button', { name: WORDS.return_later }));

      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, { body: { action: 'leave' } });
      expect(first.container.firstChild).toBeNull();
      first.unmount();

      // Back to `/app`, same stale server props: module-scope state still says "away".
      const second = render(<Discovery {...baseProps()} />);
      expect(second.container.firstChild).toBeNull();
    });
  });
});

describe('a set that does not allow partial completion', () => {
  it('offers no Skip and no way to leave', () => {
    render(<Discovery {...baseProps({ partial: false })} />);
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
    expect(screen.queryByRole('button', { name: WORDS.return_later })).toBeNull();
  });

  it('offers no Skip in the module area either', () => {
    render(<Discovery {...baseProps({ variant: 'module', partial: false })} />);
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
  });
});

describe('the answer box', () => {
  it('has a visible label and a help popover naming the module to come back to', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ moduleName: 'Beginnings' })} />);

    expect(screen.getByLabelText(WORDS.reflection_label)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: REFLECTION_COPY.helpLabel }));
    expect(await screen.findByText(REFLECTION_COPY.help('Beginnings'))).toBeInTheDocument();
  });
});

describe('variant "offer"', () => {
  function offerProps(overrides: Partial<React.ComponentProps<typeof Discovery>> = {}) {
    return baseProps({ variant: 'offer', ...overrides });
  }

  it('shows the offer card with the next question, not the editor', () => {
    render(<Discovery {...offerProps()} />);
    expect(screen.getByText(DISCOVERY_COPY.offer)).toBeInTheDocument();
    expect(screen.getByText(Q1.text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('Answer it opens the editor for that question', async () => {
    const user = userEvent.setup();
    render(<Discovery {...offerProps()} />);

    await user.click(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt }));

    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.getByLabelText(WORDS.reflection_label)).toBeInTheDocument();
  });

  it('links to the module the set names, by its name', () => {
    render(
      <Discovery
        {...offerProps({ moduleHref: '/app/modules/beginnings', moduleName: 'Beginnings' })}
      />
    );
    const link = screen.getByRole('link', { name: DISCOVERY_COPY.goTo('Beginnings') });
    expect(link).toHaveAttribute('href', '/app/modules/beginnings');
  });

  it('Not now renders nothing and posts nothing', async () => {
    const user = userEvent.setup();
    const { container } = render(<Discovery {...offerProps()} />);

    await user.click(screen.getByRole('button', { name: DISCOVERY_COPY.notNow }));

    expect(container.firstChild).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('renders nothing once every question is answered or skipped and the journey has begun', () => {
    const { container } = render(
      <Discovery
        {...offerProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          skipped: ['q2', 'q4'],
          handedOff: true,
        })}
      />
    );
    expect(container.firstChild).toBeNull();
  });
});

describe('variant "module"', () => {
  function moduleProps(overrides: Partial<React.ComponentProps<typeof Discovery>> = {}) {
    return baseProps({ variant: 'module', ...overrides });
  }

  describe('after the hand-off (t-106)', () => {
    const ALL_DONE = {
      answers: {
        q1: { words: 'The quiet.' },
        q2: { words: 'Slow mornings.' },
        q3: { words: 'Once.', branch: 'yes' as const },
        q4: { words: 'Time back.' },
      },
      versions: { q1: 1, q2: 1, q3: 1, q4: 1 },
    };

    it('offers the step into the journey above the questions until it is taken', () => {
      render(<Discovery {...moduleProps(ALL_DONE)} />);
      expect(screen.getByRole('button', { name: BEGIN_JOURNEY_COPY.begin })).toBeInTheDocument();
    });

    it('still opens any answer and saves a revision once the journey has begun', async () => {
      const user = userEvent.setup();
      post.mockResolvedValue({ version: 2 });
      render(<Discovery {...moduleProps({ ...ALL_DONE, handedOff: true })} />);

      expect(screen.queryByRole('button', { name: BEGIN_JOURNEY_COPY.begin })).toBeNull();
      await user.click(screen.getByRole('button', { name: new RegExp(Q2.text) }));
      const box = screen.getByLabelText(WORDS.reflection_label);
      expect(box).toHaveValue('Slow mornings.');
      await user.clear(box);
      await user.type(box, 'Slow mornings, and the walk after.');
      await user.click(screen.getByRole('button', { name: REFLECTION_COPY.saveRevision }));

      await waitFor(() =>
        expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
          body: answerBody('q2', 'Slow mornings, and the walk after.'),
        })
      );
    });
  });

  it('lists every question with its status, and opens the editor for the next pending one', () => {
    render(
      <Discovery {...moduleProps({ answers: { q1: { words: 'because' } }, skipped: ['q2'] })} />
    );

    const q1Row = screen.getByRole('button', { name: new RegExp(Q1.text) });
    expect(within(q1Row).getByText(DISCOVERY_COPY.answered)).toBeInTheDocument();
    const q2Row = screen.getByRole('button', { name: new RegExp(Q2.text) });
    expect(within(q2Row).getByText(DISCOVERY_COPY.skipped)).toBeInTheDocument();
    const q3Row = screen.getByRole('button', { name: new RegExp(Q3.text) });
    expect(within(q3Row).getByText(DISCOVERY_COPY.notYet)).toBeInTheDocument();

    // The next pending question (q3) is the one open for editing.
    expect(screen.getByRole('heading', { level: 2, name: Q3.text })).toBeInTheDocument();
  });

  it('clicking an answered question opens it prefilled, and saving it posts a revision', async () => {
    const user = userEvent.setup();
    render(<Discovery {...moduleProps({ answers: { q1: { words: 'because' } } })} />);

    await user.click(screen.getByRole('button', { name: new RegExp(Q1.text) }));

    const box = screen.getByLabelText(WORDS.reflection_label);
    expect(box).toHaveValue('because');
    // A revision uses "Save", not "Save and continue".
    const saveButton = screen.getByRole('button', { name: REFLECTION_COPY.saveRevision });
    expect(screen.queryByRole('button', { name: WORDS.button })).toBeNull();
    // No skip button on an already-answered question.
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();

    await user.clear(box);
    await user.type(box, 'because, revised');
    await user.click(saveButton);

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(DISCOVERY_ROUTE, {
        body: answerBody('q1', 'because, revised'),
      })
    );
  });

  it('prefills the branch and follow-up prompt for a revised branching answer', async () => {
    const user = userEvent.setup();
    render(
      <Discovery {...moduleProps({ answers: { q3: { words: 'it went badly', branch: 'yes' } } })} />
    );

    await user.click(screen.getByRole('button', { name: new RegExp(Q3.text) }));

    expect(screen.getByRole('radio', { name: REFLECTION_COPY.yes })).toBeChecked();
    expect(screen.getByLabelText(Q3.followUp!.ifYes)).toHaveValue('it went badly');
  });

  it('opens the first skipped question once none is left unasked, with no Skip on it', () => {
    render(
      <Discovery
        {...moduleProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          skipped: ['q2', 'q4'],
        })}
      />
    );

    expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
    expect(screen.queryByText(DISCOVERY_COPY.allBehind)).toBeNull();
    expect(screen.getByText(DISCOVERY_COPY.skippedWaiting)).toBeInTheDocument();
  });

  it('moves to the next skipped question when one is answered', async () => {
    const user = userEvent.setup();
    render(
      <Discovery
        {...moduleProps({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          skipped: ['q2', 'q4'],
        })}
      />
    );

    await user.type(screen.getByLabelText(WORDS.reflection_label), 'Quiet mornings.');
    await user.click(screen.getByRole('button', { name: WORDS.button }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: Q4.text })).toBeInTheDocument()
    );
  });

  it('shows allBehind when every question is answered, with no editor', () => {
    render(
      <Discovery
        {...moduleProps({
          answers: {
            q1: { words: 'a' },
            q2: { words: 'b' },
            q3: { words: 'c', branch: 'yes' },
            q4: { words: 'd' },
          },
        })}
      />
    );

    expect(screen.getByText(DISCOVERY_COPY.allBehind)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows a revision made elsewhere over an older one saved on this page', async () => {
    const user = userEvent.setup();
    post.mockResolvedValueOnce({ version: 1 });
    const first = render(<Discovery {...moduleProps()} />);

    await user.type(screen.getByLabelText(WORDS.reflection_label), 'Written here.');
    await user.click(screen.getByRole('button', { name: WORDS.button }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    first.unmount();

    // Revised since on another device: the server now has version 2.
    render(
      <Discovery
        {...moduleProps({
          answers: { q1: { words: 'Revised on the phone.' } },
          versions: { q1: 2 },
        })}
      />
    );
    await user.click(screen.getByRole('button', { name: new RegExp(Q1.text) }));
    expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('Revised on the phone.');
  });

  it('keeps its own save over the server props it was rendered from', async () => {
    const user = userEvent.setup();
    post.mockResolvedValueOnce({ version: 2 });
    const first = render(
      <Discovery {...moduleProps({ answers: { q1: { words: 'Old.' } }, versions: { q1: 1 } })} />
    );

    await user.click(screen.getByRole('button', { name: new RegExp(Q1.text) }));
    const box = screen.getByLabelText(WORDS.reflection_label);
    await user.clear(box);
    await user.type(box, 'New.');
    await user.click(screen.getByRole('button', { name: REFLECTION_COPY.saveRevision }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    first.unmount();

    // Back: the router cache restores the props from before the save.
    render(
      <Discovery {...moduleProps({ answers: { q1: { words: 'Old.' } }, versions: { q1: 1 } })} />
    );
    await user.click(screen.getByRole('button', { name: new RegExp(Q1.text) }));
    expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('New.');
  });

  it('does not ask an answered question again on a remount, even with stale server props', async () => {
    const user = userEvent.setup();
    const first = render(<Discovery {...moduleProps()} />);

    await user.type(screen.getByLabelText(WORDS.reflection_label), 'because');
    await user.click(screen.getByRole('button', { name: WORDS.button }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument()
    );
    first.unmount();

    // Remount with the same (now-stale) empty server props.
    render(<Discovery {...moduleProps()} />);

    expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: Q1.text })).toBeNull();
    const q1Row = screen.getByRole('button', { name: new RegExp(Q1.text) });
    expect(within(q1Row).getByText(DISCOVERY_COPY.answered)).toBeInTheDocument();
  });
});

describe('Back', () => {
  const box = () => screen.getByLabelText(WORDS.reflection_label);
  const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
    user.click(screen.getByRole('button', { name }));

  it('opens the question before with its saved answer, and is not on the first', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ answers: { q1: { words: 'What I saved.' } } })} />);
    await press(user, WORDS.back);

    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toHaveFocus();
    expect(box()).toHaveValue('What I saved.');
    expect(screen.queryByRole('button', { name: WORDS.back })).toBeNull();
    // An answered question is changed, not skipped.
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
  });

  it('goes on from a saved change to the question that was next', async () => {
    const user = userEvent.setup();
    render(
      <Discovery
        {...baseProps({
          answers: { q1: { words: 'One.' }, q2: { words: 'Two.' } },
          versions: { q1: 1, q2: 1 },
        })}
      />
    );
    await press(user, WORDS.back);
    await press(user, WORDS.back);
    await user.type(box(), ' And more.');
    await press(user, WORDS.button);

    expect(await screen.findByRole('heading', { level: 2, name: Q3.text })).toBeInTheDocument();
    expect(post).toHaveBeenCalledExactlyOnceWith(DISCOVERY_ROUTE, {
      body: answerBody('q1', 'One. And more.'),
    });
  });

  it('keeps what was typed and not finished, says so, and makes no answer of it', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ answers: { q1: { words: 'One.' } } })} />);
    await user.type(box(), 'Half a thought');
    await press(user, WORDS.back);
    expect(box()).toHaveValue('One.');
    expect(screen.queryByText(REFLECTION_COPY.restored)).toBeNull();

    await press(user, REFLECTION_COPY.returnToPlace);
    expect(box()).toHaveValue('Half a thought');
    expect(screen.getByText(REFLECTION_COPY.restored)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    // Saved, it is no longer something unsaved to bring back.
    await press(user, WORDS.button);
    await screen.findByRole('heading', { level: 2, name: Q3.text });
    await press(user, WORDS.back);
    expect(box()).toHaveValue('Half a thought');
    expect(screen.queryByText(REFLECTION_COPY.restored)).toBeNull();
  });

  it('never brings one person’s unsaved words back to another', async () => {
    const user = userEvent.setup();
    const first = render(<Discovery {...baseProps()} />);
    await user.type(box(), 'Mine');
    first.unmount();
    render(<Discovery {...baseProps({ userId: 'user_2' })} />);
    expect(box()).toHaveValue('');
  });

  it('gives a way on from a question skipped before it became core', async () => {
    const user = userEvent.setup();
    render(
      <Discovery {...baseProps({ questions: [{ ...Q1, core: true }, Q2], skipped: ['q1'] })} />
    );
    await press(user, WORDS.back);
    expect(screen.queryByRole('button', { name: WORDS.skip })).toBeNull();
    await press(user, REFLECTION_COPY.returnToPlace);
    expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
  });
});

describe('the headings, the preamble and the privacy statement', () => {
  const privacy = () => screen.queryByRole('region', { name: /answers are kept and used/ });

  it('show before the first question, and the headings never again', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps()} />);
    expect(screen.getByText('Stage 3 of 3')).toBeInTheDocument();
    expect(privacy()).toHaveTextContent(CONTENT.privacy[0]);

    await user.type(screen.getByLabelText(WORDS.reflection_label), 'First.');
    await user.click(screen.getByRole('button', { name: WORDS.button }));
    await screen.findByRole('heading', { level: 2, name: Q2.text });
    await user.click(screen.getByRole('button', { name: WORDS.back }));
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(
      screen.queryByText('Before we go further, a few questions worth sitting with.')
    ).toBeNull();
    expect(privacy()).toBeNull();
  });

  it('keep the statement up until something is answered, however the person got there', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Discovery {...baseProps()} />);
    await user.click(screen.getByRole('button', { name: WORDS.skip }));
    expect(privacy()).toBeInTheDocument();
    unmount();

    render(<Discovery {...baseProps({ variant: 'offer', skipped: ['q1'] })} />);
    await user.click(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt }));
    expect(privacy()).toBeInTheDocument();
  });

  it('always have the statement in the module’s own area', () => {
    const { unmount } = render(<Discovery {...baseProps({ variant: 'module' })} />);
    const question = screen.getByRole('heading', { level: 2, name: Q1.text });
    expect(privacy()!.compareDocumentPosition(question)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    unmount();
    render(<Discovery {...baseProps({ variant: 'module', answers: { q1: { words: 'a' } } })} />);
    expect(privacy()).toBeInTheDocument();
  });
});

describe('the place in the set, and the words written', () => {
  it('is worked out from the set, apart from the question’s own number', () => {
    render(<Discovery {...baseProps({ questions: [Q2, Q4], answers: { q2: { words: 'a' } } })} />);
    expect(screen.getByText('Question 04')).toBeInTheDocument();
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    expect(screen.getByTestId('discovery-progress')).toHaveStyle({ width: '100%' });
  });

  it('counts words as they are typed', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps()} />);
    expect(screen.getByText('0 words')).toBeInTheDocument();
    await user.type(screen.getByLabelText(WORDS.reflection_label), 'one');
    expect(screen.getByText('1 word')).toBeInTheDocument();
    await user.type(screen.getByLabelText(WORDS.reflection_label), ' more ');
    expect(screen.getByText('2 words')).toBeInTheDocument();
  });

  it('holds a long question and a short one with a hint', () => {
    const long = `${'A long first paragraph. '.repeat(8)}\n\nAnd a second.`;
    const { unmount } = render(
      <Discovery {...baseProps({ questions: [{ ...Q2, text: long }] })} />
    );
    const size = () => screen.getByRole('heading', { level: 2 }).className;
    const longSize = size();
    expect(longSize).toContain('whitespace-pre-line');
    unmount();
    render(<Discovery {...baseProps({ questions: [Q1] })} />);
    expect(size()).not.toBe(longSize);
    expect(screen.getByLabelText(WORDS.reflection_label)).toHaveAccessibleDescription(
      `${Q1.hint} ${WORDS.no_length}`
    );
  });
});

describe('save and return later', () => {
  const box = () => screen.getByLabelText(WORDS.reflection_label);
  const leave = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: WORDS.return_later }));
  const kept = () =>
    put.mock.calls.map(([route, init]) => [route, init.body.questionId, init.body.words]);

  it('keeps what is typed as a draft, never an answer, then leaves', async () => {
    const user = userEvent.setup();
    const { container } = render(<Discovery {...baseProps()} />);
    await user.type(box(), 'So far.');
    await leave(user);
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(kept()).toEqual([[DRAFT_ROUTE, 'q1', 'So far.']]);
    expect(post).toHaveBeenCalledExactlyOnceWith(DISCOVERY_ROUTE, { body: { action: 'leave' } });
  });

  it('offers the same question on the return, with the words in the box', async () => {
    const user = userEvent.setup();
    render(
      <Discovery
        {...baseProps({
          variant: 'offer',
          drafts: {
            q1: { words: 'So far.', savedAs: 'mark-1', savedAt: '2027-01-01T10:00:00.000Z' },
          },
        })}
      />
    );
    await user.click(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt }));
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(box()).toHaveValue('So far.');
    expect(screen.getByText(REFLECTION_COPY.restored)).toBeInTheDocument();
  });

  it('stays, with the words, until the server has them', async () => {
    put.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    const { container } = render(<Discovery {...baseProps()} />);
    await user.type(box(), 'So far.');
    await leave(user);
    expect(await screen.findByText(REFLECTION_COPY.notLeft(1))).toBeInTheDocument();
    expect(box()).toHaveValue('So far.');
    expect(post).not.toHaveBeenCalled();

    await leave(user);
    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  it('does not finish the set when the last question is only begun', async () => {
    const user = userEvent.setup();
    const props = baseProps({ questions: [Q1] });
    const { container, unmount } = render(<Discovery {...props} />);
    await user.type(box(), 'The last one.');
    await leave(user);
    await waitFor(() => expect(container.firstChild).toBeNull());
    unmount();

    forgetDiscoveryPage();
    render(<Discovery {...props} variant="offer" />);
    expect(screen.queryByRole('button', { name: BEGIN_JOURNEY_COPY.begin })).toBeNull();
    expect(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt })).toBeInTheDocument();
  });

  it('keeps what was typed on another question too, and names the one that failed', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Discovery {...baseProps({ answers: { q1: { words: 'One.' } } })} />
    );
    await user.type(box(), 'Left on two.');
    await user.click(screen.getByRole('button', { name: WORDS.back }));

    put.mockRejectedValueOnce(new Error('offline'));
    await leave(user);
    expect(await screen.findByText(REFLECTION_COPY.notLeft(2))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();

    await leave(user);
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(kept().at(-1)).toEqual([DRAFT_ROUTE, 'q2', 'Left on two.']);
    expect(post).toHaveBeenCalledExactlyOnceWith(DISCOVERY_ROUTE, { body: { action: 'leave' } });
  });

  it.each([
    ['refused', new APIClientError('No.', 'VALIDATION_ERROR', 400), REFLECTION_COPY.refused],
    ['terms', new APIClientError('Agree.', 'GATE_REQUIRED', 403), REFLECTION_COPY.terms],
  ])('says what would help when it is not trying again: %s', async (_why, error, said) => {
    put.mockRejectedValue(error);
    const user = userEvent.setup();
    render(<Discovery {...baseProps()} />);
    await user.type(box(), 'So far.');
    await leave(user);
    expect(within(await screen.findByRole('alert')).getByText(said)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('takes the person to the question where a choice is waiting', async () => {
    const other = { words: 'Phone', savedAs: 'mark-9', savedAt: '2027-01-01T11:00:00.000Z' };
    put.mockRejectedValueOnce(new APIClientError('Moved.', 'CONFLICT', 409, { current: other }));
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ answers: { q1: { words: 'One.' } } })} />);
    await user.type(box(), 'Left on two.');
    await user.click(screen.getByRole('button', { name: WORDS.back }));
    await leave(user);
    expect(await screen.findByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: REFLECTION_COPY.takeOther })).toBeInTheDocument();
    expect(box()).toHaveValue('Left on two.');
  });

  it('does not leave as though a saved answer had gone when its box is emptied', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ answers: { q1: { words: 'One.' } } })} />);
    await user.click(screen.getByRole('button', { name: WORDS.back }));
    await user.clear(box());
    await leave(user);
    expect(screen.getByText(REFLECTION_COPY.emptied)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps nothing for an answer nobody changed', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ answers: { q1: { words: 'One.' } } })} />);
    await user.click(screen.getByRole('button', { name: WORDS.back }));
    await leave(user);
    expect(put).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledExactlyOnceWith(DISCOVERY_ROUTE, { body: { action: 'leave' } });
  });
});

describe('unfinished words (t-208)', () => {
  const draft = (words: string, extra = {}) => ({
    words,
    savedAs: 'mark-1',
    savedAt: '2027-01-01T10:00:00.000Z',
    ...extra,
  });

  it('do not count as an answer, move the place on, or hide Skip', () => {
    render(<Discovery {...baseProps({ variant: 'module', drafts: { q1: draft('Half.') } })} />);
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: WORDS.skip })).toBeInTheDocument();
    const row = (q: DiscoveryQuestionProps) =>
      screen.getByRole('button', { name: new RegExp(q.text.replace('?', '\\?')) });
    expect(within(row(Q1)).getByText(DISCOVERY_COPY.unfinished)).toBeInTheDocument();
    expect(within(row(Q2)).getByText(DISCOVERY_COPY.notYet)).toBeInTheDocument();
  });

  it('of a change leave the answer an answer, and say there is a change', () => {
    render(
      <Discovery
        {...baseProps({
          variant: 'module',
          answers: { q1: { words: 'One.' } },
          drafts: { q1: draft('One, and more') },
        })}
      />
    );
    expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
    expect(screen.getByText(DISCOVERY_COPY.changing)).toBeInTheDocument();
  });

  it('bring the yes or no back with them', async () => {
    render(
      <Discovery
        {...baseProps({ questions: [Q3], drafts: { q3: draft('It went', { branch: 'yes' }) } })}
      />
    );
    expect(screen.getByRole('radio', { name: REFLECTION_COPY.yes })).toBeChecked();
    expect(screen.getByLabelText(Q3.followUp!.ifYes)).toHaveValue('It went');
  });

  it('are finished by the answer, which names their save', async () => {
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ drafts: { q1: draft('Half') } })} />);
    await user.click(screen.getByRole('button', { name: WORDS.button }));
    await screen.findByRole('heading', { level: 2, name: Q2.text });
    expect(post.mock.calls[0][1].body).toMatchObject({ answer: 'Half', read: ['mark-1'] });

    // The page's own copy of the draft is old by now, and does not come back.
    await user.click(screen.getByRole('button', { name: WORDS.back }));
    expect(screen.queryByText(REFLECTION_COPY.restored)).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('from another device are shown beside what is typed here, and either can be taken', async () => {
    const other = draft('From the laptop', {
      savedAs: 'mark-9',
      savedAt: '2027-01-01T11:00:00.000Z',
    });
    put.mockRejectedValueOnce(
      new APIClientError('This was changed on another device since.', 'CONFLICT', 409, {
        current: other,
      })
    );
    const user = userEvent.setup();
    render(<Discovery {...baseProps({ drafts: { q1: draft('Half') } })} />);
    const box = screen.getByLabelText(WORDS.reflection_label);
    await user.type(box, ' here');
    await user.click(screen.getByRole('button', { name: WORDS.return_later }));

    expect(await screen.findByText(REFLECTION_COPY.moved)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: REFLECTION_COPY.movedLabel })).toHaveTextContent(
      'From the laptop'
    );
    expect(box).toHaveValue('Half here');

    await user.click(screen.getByRole('button', { name: REFLECTION_COPY.takeOther }));
    expect(box).toHaveValue('From the laptop');
    expect(screen.queryByText(REFLECTION_COPY.moved)).toBeNull();
  });

  it('take no more typing while an answer is on its way, so none is lost', async () => {
    let land: (value: unknown) => void = () => undefined;
    post.mockReturnValueOnce(new Promise((resolve) => (land = resolve)));
    const user = userEvent.setup();
    render(<Discovery {...baseProps()} />);
    const box = screen.getByLabelText(WORDS.reflection_label);
    await user.type(box, 'Sent.');
    await user.click(screen.getByRole('button', { name: WORDS.button }));
    await user.type(box, ' Too late.');
    expect(box).toHaveValue('Sent.');
    land({ version: 1 });
    expect(await screen.findByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
  });
});

it('forgets what it read again once the questions are left, so a removed answer stays gone', async () => {
  const draft = { words: 'One, more', savedAs: 'mark-1', savedAt: '2027-01-01T10:00:00.000Z' };
  get.mockResolvedValue({ drafts: { q2: draft } });
  const first = render(
    <Discovery {...baseProps({ drafts: { q2: draft }, answers: { q2: { words: 'One' } } })} />
  );
  await waitFor(() => expect(get).toHaveBeenCalled());
  await Promise.resolve();
  first.unmount();
  // The answer, and the draft with it, were removed in the notes meanwhile.
  render(<Discovery {...baseProps({ skipped: ['q1'] })} />);
  expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
  expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('');
});

describe('DiscoveryView', () => {
  function stateFor(overrides: Partial<DiscoveryState> = {}): DiscoveryState {
    return {
      set: {
        moduleSlug: 'onboarding',
        preamble: { style: 'italic', text: 'A few questions, whenever you are ready.' },
        pacing: { rushDiscouraged: true, allowPartialCompletion: true, note: '' },
        coreOnly: false,
        questions: FULL.map((q) => ({
          id: q.id,
          number: q.number,
          text: q.text,
          inputType: 'long_text' as const,
          ...(q.hint !== undefined && { hint: q.hint }),
          ...(q.followUp !== undefined && { conditionalFollowUp: q.followUp }),
          weight: q.core ? 100 : 50,
          revision: 0,
          slotSlug: `discovery_${q.id}`,
          core: q.core,
        })),
      },
      answers: {},
      versions: {},
      position: { next: 'q1', skipped: [], finished: false },
      started: false,
      handedOff: false,
      ...overrides,
    };
  }

  it('offers the step into the journey on /app when the position is finished', async () => {
    render(
      await DiscoveryView({
        userId: 'user_1',
        where: 'app',
        state: stateFor({
          answers: { q1: { words: 'a' }, q2: { words: 'b' }, q3: { words: 'c', branch: 'no' } },
          position: { next: null, skipped: ['q4'], finished: true },
          started: true,
        }),
      })
    );
    expect(screen.getByRole('button', { name: BEGIN_JOURNEY_COPY.begin })).toBeInTheDocument();
  });

  it('renders nothing on /app once the journey has begun', async () => {
    const { container } = render(
      await DiscoveryView({
        userId: 'user_1',
        where: 'app',
        state: stateFor({
          position: { next: null, skipped: [], finished: true },
          started: true,
          handedOff: true,
        }),
      })
    );
    expect(container.firstChild).toBeNull();
  });

  it('is the "first" variant on /app before the first sitting', async () => {
    render(
      await DiscoveryView({ userId: 'user_1', where: 'app', state: stateFor({ started: false }) })
    );
    // "first" shows the headings, and no offer card.
    expect(screen.getByText(WORDS.headline)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: DISCOVERY_COPY.answerIt })).toBeNull();
  });

  it('is the "offer" variant on /app after the first sitting', async () => {
    render(
      await DiscoveryView({ userId: 'user_1', where: 'app', state: stateFor({ started: true }) })
    );
    expect(screen.getByRole('button', { name: DISCOVERY_COPY.answerIt })).toBeInTheDocument();
    expect(screen.queryByText(WORDS.headline)).toBeNull();
  });

  it('is the "module" variant in Onboarding\'s own area, regardless of position', async () => {
    render(
      await DiscoveryView({
        userId: 'user_1',
        where: 'module',
        state: stateFor({
          answers: { q1: { words: 'a' }, q3: { words: 'b', branch: 'yes' } },
          position: { next: null, skipped: ['q2', 'q4'], finished: true },
          started: true,
        }),
      })
    );
    expect(screen.getByTestId('discovery-module')).toBeInTheDocument();
    // Nothing unasked is left, so the first skipped question is open.
    expect(screen.getByRole('heading', { level: 2, name: Q2.text })).toBeInTheDocument();
  });

  it('asks again on a return, without the preamble, when partial completion is off', async () => {
    const state = stateFor({ started: true });
    state.set.pacing.allowPartialCompletion = false;
    render(await DiscoveryView({ userId: 'user_1', where: 'app', state: state }));

    expect(screen.queryByRole('button', { name: DISCOVERY_COPY.answerIt })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: Q1.text })).toBeInTheDocument();
    expect(screen.queryByText(state.set.preamble.text)).toBeNull();
    expect(screen.queryByRole('button', { name: WORDS.return_later })).toBeNull();
  });

  it('links to the area of the module the set names', async () => {
    const state = stateFor({ started: true });
    state.set.moduleSlug = 'curiosity-of-self';
    render(await DiscoveryView({ userId: 'user_1', where: 'app', state: state }));

    const link = screen.getByRole('link', { name: DISCOVERY_COPY.goTo('Curiosity of self') });
    expect(link).toHaveAttribute('href', '/app/modules/curiosity-of-self');
  });

  it('renders nothing, and says so in the log, when the screen’s words cannot be read', async () => {
    vi.spyOn(fakePageStore(), 'getPageWords').mockRejectedValueOnce(new Error('no row'));
    expect(await DiscoveryView({ userId: 'user_1', where: 'app', state: stateFor() })).toBeNull();
    expect(loggerMock.error).toHaveBeenCalledOnce();

    vi.spyOn(fakePageStore(), 'getPageWords').mockRejectedValueOnce(new Error('no row'));
    render(await DiscoveryView({ userId: 'user_1', where: 'module', state: stateFor() }));
    expect(screen.getByText(/could not be shown just now/)).toBeInTheDocument();
  });

  it('fills the box with what the person has not finished (t-208)', async () => {
    getReflectionDrafts.mockResolvedValue({
      q1: { words: 'Half.', savedAs: 'mark-1', savedAt: '2027-01-01T10:00:00.000Z' },
    });
    const state = stateFor();
    render(await DiscoveryView({ userId: 'user_1', where: 'app', state }));
    expect(getReflectionDrafts).toHaveBeenCalledWith('user_1', state);
    expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('Half.');
  });

  it('still asks when what is unfinished cannot be read, and logs no words', async () => {
    getReflectionDrafts.mockRejectedValue(new Error('near "Half a thought"'));
    render(await DiscoveryView({ userId: 'user_1', where: 'app', state: stateFor() }));
    expect(screen.getByLabelText(WORDS.reflection_label)).toHaveValue('');
    expect(loggerMock.error).toHaveBeenCalledOnce();
    expect(JSON.stringify(loggerMock.error.mock.calls)).not.toContain('Half a thought');
  });

  it('renders nothing for a set with no questions', async () => {
    const state = stateFor();
    state.set.questions = [];
    const { container } = render(
      await DiscoveryView({ userId: 'user_1', where: 'module', state: state })
    );
    expect(container.firstChild).toBeNull();
  });
});
