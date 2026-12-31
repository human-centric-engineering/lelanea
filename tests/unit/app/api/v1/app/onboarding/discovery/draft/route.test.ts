/**
 * GET + PUT /api/v1/app/onboarding/discovery/draft — the caller's unfinished
 * reflections (f-introduction t-208).
 *
 * The store is mocked; its rules are in
 * `tests/unit/lib/app/onboarding/reflection-draft-store.test.ts`. Here: who may
 * call, what is refused, and that the words never reach a log.
 */

import type { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/config', () => ({ auth: { api: { getSession: vi.fn() } } }));

const store = vi.hoisted(() => ({ saveReflectionDraft: vi.fn(), getReflectionDrafts: vi.fn() }));
vi.mock('@/lib/app/onboarding/reflection-draft-store', () => ({
  ...store,
  errorName: (error: unknown) => (error instanceof Error ? error.name : typeof error),
}));
const discovery = vi.hoisted(() => ({ getDiscoveryState: vi.fn() }));
vi.mock('@/lib/app/onboarding/discovery-store', () => discovery);
const slots = vi.hoisted(() => ({ getDiscoverySet: vi.fn() }));
vi.mock('@/lib/app/onboarding/discovery-slots', () => slots);
const gate = vi.hoisted(() => ({ gateRedirectFor: vi.fn() }));
vi.mock('@/lib/app/gateway/gate', () => gate);

const logged = vi.hoisted(() => {
  const lines: unknown[] = [];
  const line = (...args: unknown[]) =>
    void lines.push(
      args.map((arg) => (arg instanceof Error ? `${arg.name} ${arg.message} ${arg.stack}` : arg))
    );
  return { lines, logger: { debug: line, info: line, warn: line, error: line } };
});
vi.mock('@/lib/logging', () => ({ logger: logged.logger }));
vi.mock('@/lib/api/context', () => ({ getRouteLogger: () => Promise.resolve(logged.logger) }));

import { GET, PUT } from '@/app/api/v1/app/onboarding/discovery/draft/route';
import { auth } from '@/lib/auth/config';
import { API_KEY_SESSION_ID_PREFIX } from '@/lib/auth/api-keys';
import { MAX_ANSWER_LENGTH, MAX_DRAFT_MARKS } from '@/lib/app/onboarding/discovery';

const WORDS = 'What I have told nobody';
const Q01 = { id: 'q01', slotSlug: 'discovery_q01', core: false };

function request(method: string, body?: unknown): NextRequest {
  return {
    method,
    headers: new Headers({ 'content-type': 'application/json' }),
    url: 'http://localhost:3000/api/v1/app/onboarding/discovery/draft',
    json: () => Promise.resolve(body),
  } as unknown as NextRequest;
}

function session(sessionId = 'session_test') {
  const now = new Date();
  const later = new Date(Date.now() + 86_400_000);
  return {
    session: {
      id: sessionId,
      userId: 'user_test',
      token: 'token',
      expiresAt: later,
      createdAt: now,
      updatedAt: now,
    },
    user: {
      id: 'user_test',
      name: 'Test Member',
      email: 'member@example.com',
      emailVerified: true,
      image: null,
      role: 'USER' as const,
      createdAt: now,
      updatedAt: now,
    },
  };
}

const DRAFT = {
  userId: 'user_test',
  questionId: 'q01',
  words: WORDS,
  savedAs: 'mark-0002',
  read: [null, 'mark-0001'],
};

async function put(change: Record<string, unknown> = {}) {
  const response = await PUT(request('PUT', { ...DRAFT, ...change }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
  logged.lines.length = 0;
  vi.mocked(auth.api.getSession).mockResolvedValue(session());
  gate.gateRedirectFor.mockResolvedValue(null);
  slots.getDiscoverySet.mockResolvedValue({ moduleSlug: 'onboarding', questions: [Q01] });
  store.saveReflectionDraft.mockResolvedValue({
    outcome: 'saved',
    savedAt: '2027-01-01T10:00:00.000Z',
  });
});

describe('PUT', () => {
  it('keeps the caller’s words, keyed on who is signed in', async () => {
    const { status, body } = await put();
    expect(status).toBe(200);
    expect(body.data).toEqual({ outcome: 'saved', savedAt: '2027-01-01T10:00:00.000Z' });
    expect(store.saveReflectionDraft).toHaveBeenCalledWith(
      'user_test',
      Q01,
      expect.objectContaining({ words: WORDS, read: [null, 'mark-0001'], savedAs: 'mark-0002' })
    );
  });

  it('answers a stale save with a 409 and what is kept now', async () => {
    const current = { words: 'Newer, elsewhere', savedAs: 'mark-0009', savedAt: 'later' };
    store.saveReflectionDraft.mockResolvedValue({ outcome: 'moved', current });
    const { status, body } = await put();
    expect(status).toBe(409);
    expect(body.error).toMatchObject({ code: 'CONFLICT', details: { current } });
    expect(JSON.stringify(logged.lines)).not.toContain('Newer, elsewhere');
  });

  it.each([
    ['a question outside the current set', { questionId: 'q99' }, 400],
    ['words over the answer limit', { words: 'x'.repeat(MAX_ANSWER_LENGTH + 1) }, 400],
    ['a save that names nothing it read', { read: [] }, 400],
    ['more marks than a page keeps', { read: Array(MAX_DRAFT_MARKS + 1).fill('mark-0001') }, 400],
    ['a page that belongs to another person', { userId: 'user_other' }, 403],
  ])('refuses %s, writing nothing', async (_label, change, expected) => {
    const { status } = await put(change);
    expect(status).toBe(expected);
    expect(store.saveReflectionDraft).not.toHaveBeenCalled();
  });

  it('takes words exactly at the limit', async () => {
    expect((await put({ words: 'x'.repeat(MAX_ANSWER_LENGTH) })).status).toBe(200);
  });
});

describe('GET', () => {
  it('reads the caller’s own', async () => {
    const state = { set: {}, answers: {} };
    discovery.getDiscoveryState.mockResolvedValue(state);
    store.getReflectionDrafts.mockResolvedValue({ q01: { words: WORDS } });
    const response = await GET(request('GET'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { drafts: { q01: { words: WORDS } } } });
    expect(store.getReflectionDrafts).toHaveBeenCalledWith('user_test', state);
  });

  it('is an error when the person’s place cannot be read', async () => {
    discovery.getDiscoveryState.mockResolvedValue(null);
    expect((await GET(request('GET'))).status).toBe(500);
  });
});

describe.each([
  ['GET', () => GET(request('GET'))],
  ['PUT', () => PUT(request('PUT', DRAFT))],
])('who may call %s', (_method, call) => {
  const untouched = () => {
    expect(store.saveReflectionDraft).not.toHaveBeenCalled();
    expect(store.getReflectionDrafts).not.toHaveBeenCalled();
  };

  it('refuses anyone signed out', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    untouched();
  });

  it('refuses anyone before the agreement step', async () => {
    gate.gateRedirectFor.mockResolvedValue('/app/begin');
    expect((await call()).status).toBe(403);
    untouched();
  });

  it('refuses an API key', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(session(`${API_KEY_SESSION_ID_PREFIX}key_1`));
    expect((await call()).status).toBe(403);
    untouched();
  });
});

describe('the words are never logged', () => {
  it.each([
    ['kept', () => put()],
    ['refused as too long', () => put({ words: WORDS.repeat(1000) })],
    ['refused as another person’s', () => put({ userId: 'user_other' })],
    [
      'failed by a database error that quotes them',
      () => {
        store.saveReflectionDraft.mockRejectedValue(new Error(`Invalid value: "${WORDS}"`));
        return put();
      },
    ],
  ])('when %s', async (_label, call) => {
    const { body } = await call();
    // Something was logged, or this proves nothing.
    expect(logged.lines.length).toBeGreaterThan(0);
    expect(JSON.stringify(logged.lines)).not.toContain(WORDS);
    expect(JSON.stringify(body)).not.toContain(WORDS);
  });
});
