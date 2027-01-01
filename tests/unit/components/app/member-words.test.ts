/**
 * Members meet "Self-Inquiry", never "Onboarding" (f-introduction t-207).
 *
 * Reads every file that draws a member's screen or writes their email, and fails
 * on the word in anything that could be shown: a string, a template or JSX text.
 * Code names keep it on purpose (the module's slug, the seat, routes, imports),
 * so a string that is only a key, a path or a log line does not count. The words
 * kept in the database are checked where the seed builds them.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { buildJourneySeed } from '@/lib/app/content/seed-input/journey-seed';
import { buildPagesSeed } from '@/lib/app/content/seed-input/pages-seed';

const SCANNED = [
  'app/(lelanea)',
  'app/(gate)',
  'app/(public)',
  'components/app',
  'emails',
  'lib/app/onboarding',
  'lib/app/journey',
  'lib/app/slots',
];
const ADMIN = 'components/app/admin';

const WORD = /\bonboarding\b/i;

function filesUnder(dir: string): string[] {
  return readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (path === ADMIN) return [];
    if (entry.isDirectory()) return filesUnder(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** The strings in `source` that say the word and could be shown to someone. */
function shownIn(name: string, source: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    // A log line is an operator's, and so is an error thrown at one.
    if (ts.isCallExpression(node) && /^logger\./.test(node.expression.getText())) return;
    if (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      const { text } = node;
      if (WORD.test(text) && !isCode(node, text)) found.push(text.trim());
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found;
}

/** A path, or the bare key where code compares or names it rather than shows it. */
function isCode(node: ts.Node, text: string): boolean {
  if (/^[\w./@:[\]-]*\/[\w./@:[\]-]*$/.test(text)) return true;
  if (text !== 'onboarding') return false;
  const { parent } = node;
  return (
    ts.isBinaryExpression(parent) ||
    ts.isLiteralTypeNode(parent) ||
    (ts.isPropertyAssignment(parent) && /^(id|tier|slug)$/.test(parent.name.getText())) ||
    (ts.isVariableDeclaration(parent) && /_KEY$/.test(parent.name.getText())) ||
    // `lib/app/journey/roster.ts` and the like: a key in a list of keys.
    (ts.isArrayLiteralExpression(parent) && ts.isNewExpression(parent.parent.parent))
  );
}

describe('the word a member never meets', () => {
  it('is in no string that could be shown', () => {
    const files = SCANNED.flatMap(filesUnder);
    expect(files).toContain('components/app/onboarding/discovery.tsx');
    expect(files.length).toBeGreaterThan(100);
    const shown = files.flatMap((file) =>
      shownIn(file, readFileSync(join(process.cwd(), file), 'utf8')).map((t) => `${file}: ${t}`)
    );
    expect(shown).toEqual([]);
  });

  it('would be caught as a label, in a sentence, a template or JSX', () => {
    const shown = shownIn(
      'x.tsx',
      `const COPY = { eyebrow: 'onboarding', line: \`Back to Onboarding, \${name}\` };
       logger.warn('onboarding failed');
       const path = '/app/modules/onboarding';
       const X = () => <p title="Your onboarding">Onboarding</p>;`
    );
    expect(shown).toEqual(['onboarding', 'Back to Onboarding,', 'Your onboarding', 'Onboarding']);
  });

  it('is in no journey name and no page’s words', () => {
    const { tiers, modules } = buildJourneySeed();
    const names = [
      ...tiers.flatMap(({ label, intent }) => [label, intent]),
      ...modules.flatMap(({ title, subtitle }) => [title, subtitle ?? '']),
      ...buildPagesSeed().flatMap(({ words }) => Object.values(words)),
    ];
    expect(names).toContain('Self-Inquiry');
    expect(names.filter((name) => WORD.test(name))).toEqual([]);
  });
});
