/**
 * A small stateful Prisma stand-in for the content tables (f-content-seeds
 * t-91), so a test can run the REAL seed, the REAL admin service and the REAL
 * public route against one set of rows and watch an edit arrive.
 *
 * Unit tests here have no database (`B9`), and the admin services are exactly
 * the code whose correctness is in how its writes land together: a position
 * parked before another moves into it, a revision written beside every change,
 * a cascade on delete. A per-call mock proves none of that. This fake does
 * enough to: equality, `in`, `startsWith` and `NOT` in a `where`; `orderBy`; the
 * compound-unique lookups the services use; `include` of a set's questions; the
 * unique indexes an ordering write could break; the cascades the schema
 * declares; and a transaction that rolls back when its callback throws.
 *
 * It is not Prisma. `select` returns whole rows (callers read only what they
 * selected), and only the models the content admin touches exist.
 *
 * ```ts
 * const db = vi.hoisted(() => ({ current: null as ContentDbFake | null }));
 * vi.mock('@/lib/db/client', () => ({ get prisma() { return db.current!.client; } }));
 * ```
 */

import { Prisma } from '@prisma/client';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

interface ModelSpec {
  /** The primary key column. */
  key: string;
  /** Unique indexes beyond the key, as column lists. */
  unique?: string[][];
  /** Compound-unique lookup names, as Prisma spells them, and their columns. */
  compound?: Record<string, string[]>;
  /** Defaults applied on create. */
  defaults?: () => Row;
  /** Rows elsewhere deleted with this one: [model, foreign key column]. */
  cascade?: [string, string][];
  /** Rows elsewhere that forbid deleting this one: [model, foreign key column]. */
  restrict?: [string, string][];
  /** Relations a `create` may nest (`{ cases: { create: [...] } }`): field → [model, foreign key column]. */
  nested?: Record<string, [string, string]>;
  /** Relations an `include` may load: field → [model, foreign key column]. */
  includes?: Record<string, [string, string]>;
}

const revision = (parent: string): ModelSpec => ({
  key: 'id',
  unique: [[parent, 'revision']],
  compound: { [`${parent}_revision`]: [parent, 'revision'] },
  defaults: () => ({ changedAt: new Date() }),
});

const stamped = () => ({ createdAt: new Date(), updatedAt: new Date() });

/** t-113: a content row's authored name is unique per org, beside its generated id. */
const named = { unique: [['orgId', 'slug']], compound: { orgId_slug: ['orgId', 'slug'] } };

const MODELS: Record<string, ModelSpec> = {
  appDocumentCollection: { key: 'id', ...named, defaults: stamped },
  appFoundationalDocument: {
    key: 'id',
    unique: [...named.unique, ['collectionId', 'position']],
    compound: named.compound,
    defaults: () => ({ ...stamped(), revision: 1 }),
    cascade: [['appFoundationalDocumentRevision', 'documentId']],
    restrict: [['appResource', 'documentId']],
  },
  appFoundationalDocumentRevision: revision('documentId'),
  appPage: {
    key: 'id',
    ...named,
    defaults: () => ({ ...stamped(), revision: 1 }),
    cascade: [['appPageRevision', 'pageId']],
  },
  appPageRevision: {
    ...revision('pageId'),
    defaults: () => ({ changedAt: new Date(), note: null }),
  },
  appContentDraft: {
    key: 'id',
    unique: [['orgId', 'kind', 'itemSlug']],
    defaults: () => ({ ...stamped(), version: 1 }),
  },
  appJourney: { key: 'id', ...named, defaults: stamped },
  appJourneyTier: {
    key: 'id',
    ...named,
    defaults: () => ({ ...stamped(), revision: 1 }),
    cascade: [['appJourneyTierRevision', 'tierId']],
  },
  appJourneyTierRevision: revision('tierId'),
  appJourneyModule: {
    key: 'id',
    ...named,
    // What Postgres holds for a JSON column the seed writes `undefined` to.
    defaults: () => ({ ...stamped(), revision: 1, phaseTiers: null, produces: null }),
    cascade: [['appJourneyModuleRevision', 'moduleId']],
  },
  appJourneyModuleRevision: {
    ...revision('moduleId'),
    defaults: () => ({ changedAt: new Date(), phaseTiers: null, produces: null }),
  },
  appQuestionSet: {
    key: 'id',
    ...named,
    defaults: () => ({ ...stamped(), revision: 1 }),
    cascade: [['appQuestionSetRevision', 'setId']],
  },
  appQuestionSetRevision: revision('setId'),
  appDiscoveryQuestion: {
    key: 'id',
    unique: [...named.unique, ['setId', 'number']],
    compound: named.compound,
    defaults: () => ({
      ...stamped(),
      revision: 1,
      hint: null,
      conditionalFollowUp: null,
      weight: 100,
    }),
    cascade: [['appDiscoveryQuestionRevision', 'questionId']],
  },
  appDiscoveryQuestionRevision: {
    ...revision('questionId'),
    defaults: () => ({ changedAt: new Date(), hint: null, conditionalFollowUp: null, weight: 100 }),
  },
  // f-onboarding t-101: Daybreak's slot projection, read by the question editor
  // to tell a removed question's id from a free one. Tests insert it directly.
  slotDefinition: { key: 'id', defaults: () => ({ ...stamped(), isActive: true }) },
  // And the answers filed under a slot, which also mark an id as used.
  slotValue: { key: 'id' },
  // And what someone has begun and not finished (t-208).
  appDiscoveryDraft: { key: 'id' },
  appResourceCollection: { key: 'id', ...named, defaults: stamped },
  appResource: {
    key: 'id',
    unique: [...named.unique, ['collectionId', 'kind', 'position']],
    compound: named.compound,
    defaults: () => ({
      ...stamped(),
      revision: 1,
      retired: false,
      relatesTo: null,
      duration: null,
      readingTime: null,
      href: null,
      documentSlug: null,
      documentId: null,
    }),
    cascade: [['appResourceRevision', 'resourceId']],
  },
  appResourceRevision: {
    ...revision('resourceId'),
    defaults: () => ({ changedAt: new Date(), retired: false }),
  },
  appResourceWords: {
    key: 'id',
    unique: [['orgId', 'key']],
    compound: { orgId_key: ['orgId', 'key'] },
    defaults: () => ({ ...stamped(), revision: 1 }),
    cascade: [['appResourceWordsRevision', 'wordsId']],
  },
  appResourceWordsRevision: revision('wordsId'),
  appAcknowledgement: { key: 'id', defaults: () => ({ acknowledgedAt: new Date() }) },
  user: { key: 'id' },

  // f-content-seeds t-92: her register, the golden set and the crisis resource.
  appVoiceOverlaySet: {
    key: 'id',
    ...named,
    defaults: () => ({ ...stamped(), revision: 1, status: 'draft', signedOffAt: null }),
    cascade: [
      ['appVoiceOverlay', 'setId'],
      ['appVoiceOverlaySetRevision', 'setId'],
    ],
    includes: { overlays: ['appVoiceOverlay', 'setId'] },
  },
  appVoiceOverlaySetRevision: revision('setId'),
  appVoiceOverlay: {
    key: 'id',
    unique: [
      ['orgId', 'situation'],
      ['setId', 'position'],
    ],
    compound: { orgId_situation: ['orgId', 'situation'] },
    defaults: () => ({ ...stamped(), revision: 1, status: 'draft', signedOffAt: null }),
    cascade: [['appVoiceOverlayRevision', 'overlayId']],
  },
  appVoiceOverlayRevision: revision('overlayId'),
  appVoiceGoldenSet: {
    key: 'id',
    ...named,
    defaults: () => ({ ...stamped(), revision: 1, status: 'draft', signedOffAt: null }),
    cascade: [['appVoiceGoldenSetRevision', 'setId']],
  },
  appVoiceGoldenSetRevision: revision('setId'),
  aiDataset: {
    key: 'id',
    defaults: () => ({ ...stamped(), userId: null, tags: [], caseCount: 0, source: 'upload' }),
    cascade: [['aiDatasetCase', 'datasetId']],
    restrict: [['aiEvaluationRun', 'datasetId']],
    nested: { cases: ['aiDatasetCase', 'datasetId'] },
  },
  aiDatasetCase: {
    key: 'id',
    unique: [['datasetId', 'position']],
    defaults: () => ({ expectedOutput: null, referenceCitations: null, metadata: null }),
  },
  aiEvaluationRun: { key: 'id', defaults: stamped },
  aiAgent: { key: 'id', unique: [['slug']], defaults: stamped },
  // t-112: a generated id, and the slug unique per org. The real tenancy
  // client stamps `orgId` on create; the fake's default stands in for it.
  appCrisisCopy: {
    key: 'id',
    unique: [['orgId', 'slug']],
    compound: { orgId_slug: ['orgId', 'slug'] },
    defaults: () => ({
      ...stamped(),
      orgId: 'install',
      slug: 'global',
      status: 'draft',
      version: 1,
      signedOffAt: null,
    }),
  },
  // t-197: the data-slot taxonomy, so the content bundle can carry it with the
  // rest. A generated id, the slug unique per org, revisions by version.
  appSlotDefinition: {
    key: 'id',
    unique: [['orgId', 'slug']],
    compound: { orgId_slug: ['orgId', 'slug'] },
    defaults: () => ({ ...stamped(), orgId: 'install' }),
    cascade: [['appSlotDefinitionRevision', 'definitionId']],
  },
  appSlotDefinitionRevision: {
    key: 'id',
    unique: [['definitionId', 'version']],
    defaults: () => ({ changedAt: new Date() }),
  },
  appCrisisRegion: {
    key: 'id',
    unique: [['orgId', 'region']],
    compound: { orgId_region: ['orgId', 'region'] },
    // The org the tenancy client stamps at single, as on the crisis copy above:
    // the import writes a region by `orgId_region` with `requireOrgId()`.
    defaults: () => ({
      ...stamped(),
      orgId: 'install',
      status: 'draft',
      version: 1,
      signedOffAt: null,
    }),
  },
};

let sequence = 0;

/** The value a nullable JSON column holds after Prisma writes `DbNull`. */
function normalise(value: unknown): unknown {
  if (value === Prisma.DbNull || value === Prisma.JsonNull) return null;
  if (value === undefined) return undefined;
  return value instanceof Date ? new Date(value) : structuredClone(value);
}

function same(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return JSON.stringify(a) === JSON.stringify(b);
}

function matches(row: Row, where: Where | undefined, spec: ModelSpec): boolean {
  if (!where) return true;
  return Object.entries(where).every(([field, condition]) => {
    if (field === 'NOT') return !matches(row, condition as Where, spec);
    if (field === 'OR') return (condition as Where[]).some((part) => matches(row, part, spec));
    if (field === 'AND') return (condition as Where[]).every((part) => matches(row, part, spec));
    const compound = spec.compound?.[field];
    if (compound) {
      return compound.every((column) => same(row[column], (condition as Row)[column]));
    }
    if (condition !== null && typeof condition === 'object' && !(condition instanceof Date)) {
      const test = condition as Record<string, unknown>;
      if ('in' in test) return (test.in as unknown[]).some((value) => same(row[field], value));
      if ('startsWith' in test) {
        return typeof row[field] === 'string' && row[field].startsWith(test.startsWith as string);
      }
      if ('gt' in test) return (row[field] as number) > (test.gt as number);
      if ('not' in test) return !same(row[field], test.not);
    }
    return same(row[field], condition);
  });
}

function sortRows(rows: Row[], orderBy: unknown): Row[] {
  if (!orderBy) return rows;
  const keys = (Array.isArray(orderBy) ? orderBy : [orderBy]) as Record<string, 'asc' | 'desc'>[];
  return [...rows].sort((a, b) => {
    for (const key of keys) {
      const [field, direction] = Object.entries(key)[0];
      const x = a[field] as number | string | Date;
      const y = b[field] as number | string | Date;
      if (x < y) return direction === 'asc' ? -1 : 1;
      if (x > y) return direction === 'asc' ? 1 : -1;
    }
    return 0;
  });
}

export function createContentDbFake() {
  let tables: Record<string, Row[]> = Object.fromEntries(
    Object.keys(MODELS).map((name) => [name, []])
  );

  const out = (row: Row | undefined): Row | null => (row ? structuredClone(row) : null);

  function checkUnique(model: string, candidate: Row, except?: Row) {
    const spec = MODELS[model];
    for (const columns of [[spec.key], ...(spec.unique ?? [])]) {
      const clash = tables[model].find(
        (row) => row !== except && columns.every((column) => same(row[column], candidate[column]))
      );
      if (clash) {
        throw new Error(`Unique constraint failed on ${model} (${columns.join(', ')})`);
      }
    }
  }

  function remove(model: string, row: Row) {
    const spec = MODELS[model];
    for (const [other, column] of spec.restrict ?? []) {
      if (tables[other].some((candidate) => candidate[column] === row[spec.key])) {
        throw new Error(`Foreign key constraint failed: ${other}.${column} restricts ${model}`);
      }
    }
    for (const [other, column] of spec.cascade ?? []) {
      for (const child of tables[other].filter(
        (candidate) => candidate[column] === row[spec.key]
      )) {
        remove(other, child);
      }
    }
    tables[model] = tables[model].filter((candidate) => candidate !== row);
  }

  function apply(row: Row, data: Row) {
    for (const [field, value] of Object.entries(data)) {
      if (value === undefined) continue;
      // `{ increment: 1 }`, as the crisis editor bumps a version.
      if (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        'increment' in value &&
        Object.keys(value).length === 1
      ) {
        row[field] = (row[field] as number) + (value as { increment: number }).increment;
        continue;
      }
      row[field] = normalise(value);
    }
  }

  function delegate(model: string) {
    const spec = MODELS[model];
    const rows = () => tables[model];
    const find = (where?: Where) => rows().filter((row) => matches(row, where, spec));
    const insertMany = (data: Row[]) =>
      data.map((fields) => {
        const row: Row = { ...(spec.defaults?.() ?? {}) };
        if (spec.key === 'id' && fields.id === undefined) row.id = `fake-${++sequence}`;
        apply(row, fields);
        checkUnique(model, row);
        rows().push(row);
        return row;
      });

    const withInclude = (row: Row | null, include?: Record<string, unknown>) => {
      if (!row || !include) return row;
      for (const [field, [other, column]] of Object.entries(spec.includes ?? {})) {
        if (!include[field]) continue;
        const nested = include[field] as { orderBy?: unknown };
        return {
          ...row,
          [field]: sortRows(
            tables[other].filter((child) => child[column] === row[spec.key]),
            nested.orderBy
          ).map((child) => structuredClone(child)),
        };
      }
      if (model === 'appQuestionSet' && include.questions) {
        const nested = include.questions as { orderBy?: unknown };
        return {
          ...row,
          questions: sortRows(
            tables.appDiscoveryQuestion.filter((q) => q.setId === row.id),
            nested.orderBy
          ).map((q) => structuredClone(q)),
        };
      }
      return row;
    };

    return {
      findMany: async (args: { where?: Where; orderBy?: unknown } = {}) =>
        sortRows(find(args.where), args.orderBy).map((row) => structuredClone(row)),
      findFirst: async (
        args: { where?: Where; orderBy?: unknown; include?: Record<string, unknown> } = {}
      ) => withInclude(out(sortRows(find(args.where), args.orderBy)[0]), args.include),
      findFirstOrThrow: async (args: { where?: Where; orderBy?: unknown } = {}) => {
        const row = sortRows(find(args.where), args.orderBy)[0];
        if (!row) throw new Error(`No ${model} found`);
        return structuredClone(row);
      },
      findUnique: async (args: { where: Where; include?: Record<string, unknown> }) =>
        withInclude(out(find(args.where)[0]), args.include),
      findUniqueOrThrow: async (args: { where: Where }) => {
        const row = find(args.where)[0];
        if (!row) throw new Error(`No ${model} found`);
        return structuredClone(row);
      },
      count: async (args: { where?: Where } = {}) => find(args.where).length,
      // `by` alone, no aggregates: one row per distinct combination.
      groupBy: async (args: { by: string[]; where?: Where }) => {
        const seen = new Map<string, Row>();
        for (const row of find(args.where)) {
          const group = Object.fromEntries(args.by.map((field) => [field, row[field]]));
          seen.set(JSON.stringify(group), group);
        }
        return [...seen.values()];
      },
      create: async (args: { data: Row }) => {
        const row: Row = { ...(spec.defaults?.() ?? {}) };
        if (spec.key === 'id' && args.data.id === undefined) row.id = `fake-${++sequence}`;
        const { ...data } = args.data;
        const children: [string, string, Row[]][] = [];
        for (const [field, [other, column]] of Object.entries(spec.nested ?? {})) {
          const relation = data[field] as { create?: Row[] } | undefined;
          if (relation?.create) children.push([other, column, relation.create]);
          delete data[field];
        }
        apply(row, data);
        checkUnique(model, row);
        rows().push(row);
        for (const [other, column, creates] of children) {
          for (const child of creates) {
            const created: Row = {
              ...(MODELS[other].defaults?.() ?? {}),
              id: `fake-${++sequence}`,
            };
            apply(created, { ...child, [column]: row[spec.key] });
            checkUnique(other, created);
            tables[other].push(created);
          }
        }
        return structuredClone(row);
      },
      createMany: async (args: { data: Row[]; skipDuplicates?: boolean }) => {
        if (!args.skipDuplicates) return { count: insertMany(args.data).length };
        let count = 0;
        for (const row of args.data) {
          try {
            insertMany([row]);
            count += 1;
          } catch (error) {
            if (!String(error).includes('Unique constraint')) throw error;
          }
        }
        return { count };
      },
      // Whole rows back, whatever `select` asked for: callers read `id` and the name.
      createManyAndReturn: async (args: { data: Row[] }) =>
        insertMany(args.data).map((row) => structuredClone(row)),
      update: async (args: { where: Where; data: Row }) => {
        const row = find(args.where)[0];
        if (!row) throw new Error(`No ${model} to update`);
        const next = { ...row };
        apply(next, args.data);
        if ('updatedAt' in row && args.data.updatedAt === undefined)
          next.updatedAt = new Date(Date.now() + ++sequence);
        checkUnique(model, next, row);
        Object.assign(row, next);
        return structuredClone(row);
      },
      updateMany: async (args: { where: Where; data: Row }) => {
        const targets = find(args.where);
        for (const row of targets) {
          const next = { ...row };
          apply(next, args.data);
          if ('updatedAt' in row && args.data.updatedAt === undefined)
            next.updatedAt = new Date(Date.now() + ++sequence);
          checkUnique(model, next, row);
          Object.assign(row, next);
        }
        return { count: targets.length };
      },
      delete: async (args: { where: Where }) => {
        const row = find(args.where)[0];
        if (!row) throw new Error(`No ${model} to delete`);
        remove(model, row);
        return structuredClone(row);
      },
      deleteMany: async (args: { where?: Where } = {}) => {
        const targets = find(args.where);
        for (const row of targets) remove(model, row);
        return { count: targets.length };
      },
    };
  }

  const client: Record<string, unknown> = Object.fromEntries(
    Object.keys(MODELS).map((name) => [name, delegate(name)])
  );
  client.$transaction = async (arg: unknown) => {
    if (Array.isArray(arg)) return Promise.all(arg);
    const saved = structuredClone(tables);
    try {
      return await (arg as (tx: unknown) => Promise<unknown>)(client);
    } catch (error) {
      tables = saved;
      throw error;
    }
  };

  return {
    /** Hand this to the code under test as its Prisma client. */
    client,
    /** The rows of one table, as stored (a copy). */
    rows: (model: keyof typeof MODELS) => structuredClone(tables[model]),
    /** Add rows directly, bypassing every service. */
    insert: (model: keyof typeof MODELS, ...rows: Row[]) => {
      for (const row of rows) {
        // A generated id when the test gives only the name, as the database would.
        const id =
          MODELS[model].key === 'id' && row.id === undefined ? `fake-${++sequence}` : undefined;
        tables[model].push({ ...(MODELS[model].defaults?.() ?? {}), ...(id && { id }), ...row });
      }
    },
    /** Every table, as a count, for "wrote nothing" assertions. */
    fingerprint: () => JSON.stringify(tables),
  };
}

export type ContentDbFake = ReturnType<typeof createContentDbFake>;
