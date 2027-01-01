/**
 * Lelanea's org-export sources (t-112): which rows each one reads.
 *
 * `LEAF_ORG_SOURCES` (`lib/app/leaf-org-export.ts`) declares all 38 app tables
 * as the org's data. What the defaults test does not see is what each source's
 * `fetch` actually asks the database for, and that is where an org export would go wrong: reading
 * another table, or reading another org's rows. So every source is called
 * here against a stub that records its query.
 *
 * The rule restated from core (`ownedBy()`): at `TENANCY_MODE=single` a row
 * with no org is the install org's, so the install org's export carries it;
 * any other org, and every org at `multi`, matches strictly.
 *
 * FORK NOTE — this reads the real `lib/app/leaf-org-export.ts`, not a mock.
 * It has to: the seam's own sources are the thing under test, so a mock would
 * assert the mock. It is Lelanea's seam and Lelanea's test; a fork of Lelanea
 * that changes `LEAF_ORG_SOURCES` updates the count of 38 and the model named
 * in the single-source cases here.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const multi = vi.hoisted(() => ({ on: false }));

/** One `findMany` per delegate, created on first touch, recording its args. */
const calls = vi.hoisted(() => new Map<string, unknown[]>());
const prismaStub = vi.hoisted(
  () =>
    new Proxy(
      {},
      {
        get: (_target, delegate: string) => ({
          findMany: (args: unknown) => {
            calls.set(delegate, [...(calls.get(delegate) ?? []), args]);
            return Promise.resolve([]);
          },
        }),
      }
    )
);

vi.mock('@/lib/db/client', () => ({ prisma: prismaStub }));
vi.mock('@/lib/tenancy/context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tenancy/context')>()),
  isMultiTenant: () => multi.on,
}));

const { LEAF_ORG_SOURCES } = await import('@/lib/app/leaf-org-export');

/** `AppWaitlistEntry` → `appWaitlistEntry`, the delegate Prisma generates. */
function delegateOf(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

async function whereFor(model: string, orgId: string): Promise<unknown> {
  const source = LEAF_ORG_SOURCES.find((s) => s.model === model);
  if (!source) throw new Error(`no source for ${model}`);
  calls.clear();
  await source.fetch({ orgId });
  const recorded = calls.get(delegateOf(model));
  expect(recorded).toHaveLength(1);
  return (recorded?.[0] as { where: unknown }).where;
}

beforeEach(() => {
  multi.on = false;
  calls.clear();
});

describe('each source reads its own table', () => {
  it('queries exactly the delegate its model names, once', async () => {
    const sources = LEAF_ORG_SOURCES;
    expect(sources).toHaveLength(43);
    for (const source of sources) {
      calls.clear();
      await source.fetch({ orgId: 'install' });
      expect([...calls.keys()]).toEqual([delegateOf(source.model)]);
    }
  });
});

it('never reads the words of an unfinished reflection (t-208)', async () => {
  await whereFor('AppDiscoveryDraft', 'install');
  expect(calls.get('appDiscoveryDraft')).toEqual([
    expect.objectContaining({ omit: { words: true, branch: true, savedAs: true } }),
  ]);
});

describe('which rows an org owns', () => {
  it('gives the install org its NULL-org rows at single', async () => {
    expect(await whereFor('AppTurn', 'install')).toEqual({
      OR: [{ orgId: 'install' }, { orgId: null }],
    });
  });

  it('matches any other org strictly at single', async () => {
    expect(await whereFor('AppTurn', 'org-2')).toEqual({ orgId: 'org-2' });
  });

  it('matches the install org strictly at multi, where a NULL org is nobody’s', async () => {
    multi.on = true;
    expect(await whereFor('AppTurn', 'install')).toEqual({ orgId: 'install' });
  });

  it('applies the same rule to every source', async () => {
    for (const { model } of LEAF_ORG_SOURCES) {
      expect(await whereFor(model, 'org-2')).toEqual({ orgId: 'org-2' });
    }
  });
});
