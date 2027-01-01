/**
 * Keeping unfinished reflections (f-introduction t-208), over a small stateful
 * fake of the table: its unique key and its conditional writes are what the
 * two-device rules rest on. The real table is `npm run smoke:app-onboarding`.
 *
 * The last block is the privacy half: only this module may touch the table, and
 * only the person's own screen, route and exports may import it, so nothing that
 * speaks to the AI, the notes, the memory index or an admin can read a draft.
 */

import { execFileSync } from 'node:child_process';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Row {
  userId: string;
  questionId: string;
  words: string;
  branch: string | null;
  savedAs: string;
  updatedAt: Date;
}
interface Where {
  userId: string;
  questionId?: string | { in: string[] };
  savedAs?: string | { in: string[] };
}

const db = vi.hoisted(() => ({ rows: [] as unknown[], fail: false }));
const rows = db.rows as Row[];

vi.mock('@/lib/db/client', () => {
  const is = (value: string, want?: string | { in: string[] }) =>
    want === undefined || (typeof want === 'string' ? value === want : want.in.includes(value));
  const matching = (where: Where) =>
    (db.rows as Row[]).filter(
      (row) =>
        row.userId === where.userId &&
        is(row.questionId, where.questionId) &&
        is(row.savedAs, where.savedAs)
    );
  const table = {
    findFirst: ({ where }: { where: Where }) => Promise.resolve(matching(where)[0] ?? null),
    findMany: ({ where }: { where: Where }) => Promise.resolve(matching(where)),
    createMany: ({ data: [row] }: { data: Row[] }) => {
      if (matching({ userId: row.userId, questionId: row.questionId }).length > 0) {
        return Promise.resolve({ count: 0 });
      }
      db.rows.push({ ...row });
      return Promise.resolve({ count: 1 });
    },
    updateMany: ({ where, data }: { where: Where; data: Partial<Row> }) => {
      const found = matching(where);
      for (const row of found) Object.assign(row, data);
      return Promise.resolve({ count: found.length });
    },
    deleteMany: ({ where }: { where: Where }) => {
      if (db.fail) return Promise.reject(new Error('gone: "Half a thought"'));
      const found = matching(where);
      for (const row of found) db.rows.splice(db.rows.indexOf(row), 1);
      return Promise.resolve({ count: found.length });
    },
  };
  return { prisma: { appDiscoveryDraft: table } };
});

const { getSlotHeads } = vi.hoisted(() => ({ getSlotHeads: vi.fn() }));
vi.mock('@/lib/framework/data-slots', () => ({ getSlotHeads }));
const loggerMock = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/logging', () => ({ logger: loggerMock }));

import type { DiscoveryState } from '@/lib/app/onboarding/discovery-store';
import { errorName } from '@/lib/app/onboarding/words-free-error';
import {
  finishReflectionDraft,
  getReflectionDrafts,
  questionIdsBegun,
  removeDraftOfAnswer,
  saveReflectionDraft,
} from '@/lib/app/onboarding/reflection-draft-store';
import { REMOVED_SOURCE_TYPE } from '@/lib/app/slots/removed';
import { prisma } from '@/lib/db/client';

const ME = 'user_1';
const PLAIN = { id: 'q01', slotSlug: 'discovery_q01' };
const ASKS = {
  id: 'q04',
  slotSlug: 'discovery_q04',
  conditionalFollowUp: { ifYes: 'Describe it.', ifNo: 'Imagine it.' },
};
const save = (
  words: string,
  savedAs: string,
  read: (string | null)[],
  { user = ME, question = PLAIN, branch = undefined as 'yes' | 'no' | undefined } = {}
) => saveReflectionDraft(user, question, { words, savedAs, read, branch });

beforeEach(() => {
  vi.clearAllMocks();
  rows.length = 0;
  db.fail = false;
  getSlotHeads.mockResolvedValue([]);
});

describe('saveReflectionDraft', () => {
  it('keeps one row per question, replaced in place, as typed', async () => {
    expect(await save('Half', 'm1', [null])).toMatchObject({ outcome: 'saved' });
    expect(await save('Half a thought ', 'm2', ['m1'])).toMatchObject({ outcome: 'saved' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ words: 'Half a thought ', savedAs: 'm2', branch: null });
  });

  it('keeps a yes or no with the words, and drops one the question no longer asks', async () => {
    await save('Calm', 'm1', [null], { question: ASKS, branch: 'yes' });
    expect(rows[0].branch).toBe('yes');
    await save('Calmer', 'm2', ['m1'], { question: { ...PLAIN, id: 'q04' }, branch: 'yes' });
    expect(rows[0]).toMatchObject({ words: 'Calmer', branch: null });
  });

  it('refuses a stale save, writes nothing, and says what is there', async () => {
    await save('Phone', 'm1', [null]);
    await save('Laptop, later', 'm2', ['m1']);
    expect(await save('Phone, more', 'm3', ['m1'])).toEqual({
      outcome: 'moved',
      current: { words: 'Laptop, later', savedAs: 'm2', savedAt: expect.any(String) },
    });
    expect(rows).toEqual([expect.objectContaining({ words: 'Laptop, later', savedAs: 'm2' })]);
  });

  it('refuses a first save where another device began', async () => {
    await save('Laptop', 'm1', [null]);
    expect(await save('Phone', 'm2', [null])).toMatchObject({ outcome: 'moved' });
    expect(rows[0].words).toBe('Laptop');
  });

  it('refuses words for a draft that has gone, so a late save cannot bring it back', async () => {
    expect(await save('Late', 'm2', ['m1'])).toEqual({ outcome: 'moved', current: null });
    expect(rows).toEqual([]);
  });

  it('takes a save sent before the one it follows was answered, and the same save twice', async () => {
    await save('One', 'm1', [null]);
    // Sent as the page closed: m1's answer had not come.
    expect(await save('One, two', 'm2', [null, 'm1'])).toMatchObject({ outcome: 'saved' });
    expect(await save('One, two', 'm2', [null, 'm1'])).toMatchObject({ outcome: 'saved' });
    // m1 itself, arriving late, does not undo it.
    expect(await save('One', 'm1', [null])).toMatchObject({ outcome: 'moved' });
    expect(rows[0].words).toBe('One, two');
  });

  it('removes the row when the words are all deleted, but not another device’s', async () => {
    await save('Half', 'm1', [null]);
    expect(await save(' \n', 'm2', ['m0'])).toMatchObject({ outcome: 'moved' });
    expect(rows).toHaveLength(1);
    expect(await save(' \n', 'm2', ['m1'])).toEqual({ outcome: 'removed' });
    expect(rows).toEqual([]);
    expect(await save('', 'm3', [null])).toEqual({ outcome: 'removed' });
  });

  it('never reaches another person’s, whatever it names', async () => {
    await save('Theirs', 'm1', [null], { user: 'user_2' });
    await save('Mine', 'm2', [null, 'm1']);
    await save('', 'm3', ['m1', 'm2']);
    await finishReflectionDraft(ME, 'q01', ['m1']);
    expect(rows).toEqual([expect.objectContaining({ userId: 'user_2', words: 'Theirs' })]);
  });

  it.each([
    ['words', 'New words', 1],
    ['no words', '', 0],
  ])('writes over what a saved answer left behind, with %s', async (_label, words, left) => {
    await save('The answer', 'old', [null]);
    getSlotHeads.mockResolvedValue([{ value: 'The answer', sourceType: 'direct' }]);
    expect((await save(words, 'm2', [null])).outcome).not.toBe('moved');
    expect(rows).toHaveLength(left);
  });

  it('does not take a removed answer’s placeholder for an answer', async () => {
    await save('Elsewhere', 'old', [null]);
    getSlotHeads.mockResolvedValue([{ value: 'Elsewhere', sourceType: REMOVED_SOURCE_TYPE }]);
    expect(await save('Here', 'm2', [null])).toMatchObject({ outcome: 'moved' });
  });
});

describe('finishReflectionDraft', () => {
  it('removes the draft the answer finished, and leaves a newer one', async () => {
    await save('Half', 'm1', [null]);
    await finishReflectionDraft(ME, 'q01', [null, 'm0']);
    expect(rows).toHaveLength(1);
    await finishReflectionDraft(ME, 'q01', [null, 'm1']);
    expect(rows).toEqual([]);
  });

  it('never fails the answer, and logs no words, when it cannot', async () => {
    await save('Half a thought', 'm1', [null]);
    db.fail = true;
    await expect(finishReflectionDraft(ME, 'q01', ['m1'])).resolves.toBeUndefined();
    expect(loggerMock.warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(loggerMock.warn.mock.calls)).not.toContain('Half a thought');
  });
});

it('removes an unfinished change with the answer it changes, and nothing for another note', async () => {
  await save('The answer, and more', 'm1', [null]);
  await save('Theirs', 'm2', [null], { user: 'user_2' });
  await removeDraftOfAnswer(prisma, { userId: ME, slotSlug: 'q01' });
  expect(rows).toHaveLength(2);
  await removeDraftOfAnswer(prisma, { userId: ME, slotSlug: 'discovery_q01' });
  expect(rows).toEqual([expect.objectContaining({ userId: 'user_2' })]);
});

it('says which questions are begun, and nothing else', async () => {
  const groupBy = vi.fn(() => Promise.resolve([{ questionId: 'q01' }]));
  const client = { appDiscoveryDraft: { groupBy } } as unknown as typeof prisma;
  expect(await questionIdsBegun(client)).toEqual(['q01']);
  expect(groupBy).toHaveBeenCalledWith({ by: ['questionId'] });
});

describe('getReflectionDrafts', () => {
  const state = (answers: DiscoveryState['answers'] = {}, questions: unknown[] = [PLAIN, ASKS]) =>
    ({ set: { questions }, answers }) as unknown as DiscoveryState;

  it('reads what is unfinished, with its choice', async () => {
    await save('Half', 'm1', [null]);
    await save('Calm', 'm2', [null], { question: ASKS, branch: 'no' });
    const drafts = await getReflectionDrafts(ME, state({ q01: { words: 'Answered' } }));
    expect(drafts).toEqual({
      q01: { words: 'Half', savedAs: 'm1', savedAt: expect.any(String) },
      q04: { words: 'Calm', branch: 'no', savedAs: 'm2', savedAt: expect.any(String) },
    });
  });

  it('sweeps one that says what the answer says, so removing the answer cannot show it again', async () => {
    await save('The answer ', 'm1', [null]);
    expect(await getReflectionDrafts(ME, state({ q01: { words: 'The answer' } }))).toEqual({});
    expect(rows).toEqual([]);
  });

  it('leaves out a question no longer asked, keeps its row, and brings it back with it', async () => {
    await save('Half', 'm1', [null]);
    expect(await getReflectionDrafts(ME, state({}, [ASKS]))).toEqual({});
    expect(rows).toHaveLength(1);
    expect(Object.keys(await getReflectionDrafts(ME, state()))).toEqual(['q01']);
  });

  it('keeps the words and loses the choice when the question stops asking yes or no', async () => {
    await save('Calm', 'm1', [null], { question: ASKS, branch: 'yes' });
    const { q04 } = await getReflectionDrafts(ME, state({}, [{ ...PLAIN, id: 'q04' }]));
    expect(q04).toEqual({ words: 'Calm', savedAs: 'm1', savedAt: expect.any(String) });
  });
});

it('names an error without its message', () => {
  expect(errorName(new TypeError('Half a thought'))).toBe('TypeError');
  expect(errorName('Half a thought')).toBe('string');
});

describe('who can read a draft', () => {
  const filesWith = (pattern: string): string[] =>
    execFileSync(
      'git',
      ['grep', '-lE', '--untracked', pattern, '--', 'app', 'components', 'lib', 'emails', 'hooks'],
      { encoding: 'utf8' }
    )
      .split('\n')
      .filter(Boolean)
      .sort();

  it('is one module, at the table', () => {
    // Not `\b`: git on macOS has none with `-E`, and would find nothing.
    expect(filesWith('appDiscoveryDraft([^A-Za-z0-9_]|$)')).toEqual([
      'lib/app/onboarding/reflection-draft-store.ts',
    ]);
    expect(filesWith('app_discovery_draft')).toEqual([
      'lib/app/leaf-db-drift.ts',
      'lib/app/onboarding/reflection-draft-store.ts',
    ]);
  });

  it('is the person’s own screen, their route and the exports, and nothing else', () => {
    // Never the AI's context, the notes, the memory index or an admin screen. A
    // new reader is a decision about someone's unfinished words, not a row here.
    expect(filesWith("onboarding/reflection-draft-store'")).toEqual([
      'app/api/v1/app/onboarding/discovery/draft/route.ts',
      'app/api/v1/app/onboarding/discovery/route.ts',
      'components/app/onboarding/discovery-view.tsx',
      // Which ids are taken, never a word or whose.
      'lib/app/content/admin/questions.ts',
      'lib/app/leaf-data-export.ts',
      'lib/app/leaf-org-export.ts',
      // Removes one with its answer, and reads none.
      'lib/app/slots/delete-note.ts',
    ]);
    expect(filesWith('questionIdsBegun')).toEqual([
      'lib/app/content/admin/questions.ts',
      'lib/app/onboarding/reflection-draft-store.ts',
    ]);
    expect(filesWith('removeDraftOfAnswer')).toEqual([
      'lib/app/onboarding/reflection-draft-store.ts',
      'lib/app/slots/delete-note.ts',
    ]);
  });
});
