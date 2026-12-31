/**
 * An App screen's words on a plain drawing of a phone (f-page-editor t-202).
 *
 * The App is not built here, so there is no real screen to show. This is a
 * sketch and says so: it puts each field in its order as a title, a paragraph,
 * a button or a link, and nothing in it claims to be the App's design.
 *
 * Its words carry the same marks as a page's, so the editor types on it exactly
 * as it types on the website. The preview route renders it as a whole document.
 */

import type { CSSProperties } from 'react';

import { PageText } from '@/components/app/content/page-text';
import { APP_SCREENS, type AppScreenId, type PageField } from '@/lib/app/content/page-definitions';
import type { ShownWords } from '@/lib/app/content/page-preview';
import type { StoredWords } from '@/lib/app/content/page-words';

/** No colours: the browser's own black on white is as plain as a sketch gets. */
const STYLES = {
  body: {
    margin: 0,
    padding: '14px 24px 28px',
    font: '16px/1.55 system-ui, sans-serif',
  },
  label: { margin: '0 0 14px', fontSize: 13, textAlign: 'center' },
  phone: {
    boxSizing: 'border-box',
    minHeight: 600,
    padding: '72px 26px 48px',
    border: '2px solid currentColor',
    borderRadius: 40,
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    textAlign: 'center',
  },
  text: { margin: 0 },
  title: { margin: 0, fontSize: 24, lineHeight: 1.25, fontWeight: 600 },
  button: {
    margin: 0,
    padding: '11px 18px',
    border: '1.5px solid currentColor',
    borderRadius: 999,
  },
  link: { margin: 0, textDecoration: 'underline' },
} satisfies Record<string, CSSProperties>;

export function AppScreenSketch<Id extends AppScreenId>({
  screen,
  draft: { words: shown, marks },
}: {
  screen: (typeof APP_SCREENS)[number];
  draft: ShownWords<Id>;
}): React.ReactElement {
  const words: StoredWords = shown;
  const fields: readonly PageField[] = screen.fields;
  return (
    <html lang="en">
      <head>
        <title>{`${screen.name}, a sketch`}</title>
      </head>
      <body style={STYLES.body}>
        <p style={STYLES.label}>A sketch of “{screen.name}”, not the real screen</p>
        <main style={STYLES.phone}>
          {fields.map((field) => {
            const paragraphs =
              field.shape === 'line' ? [words[field.key]] : marks.paragraphs(words[field.key]);
            return paragraphs.map((paragraph, index) => (
              <p
                key={`${field.key}-${index}`}
                style={STYLES[field.sketch ?? 'text']}
                {...marks.field(field.key)}
              >
                <PageText text={paragraph} />
              </p>
            ));
          })}
        </main>
      </body>
    </html>
  );
}
