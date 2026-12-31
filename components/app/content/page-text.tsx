import { Fragment } from 'react';

import { InlineText } from '@/components/app/content/authored-document';
import { boldInEach } from '@/lib/app/content/page-definitions';

/**
 * One paragraph of a page's own words (f-page-editor t-199): `**bold**` as the
 * documents write it, and a single line break kept as one. Paragraphs are the
 * caller's, from `paragraphsOf`, because each surface sets them differently.
 *
 * The break is a `<br>` rather than `white-space: pre-line`, so it holds in an
 * email client too.
 */
export function PageText({ text }: { text: string }): React.ReactNode {
  return boldInEach(text.split('\n')).map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      <InlineText text={line} />
    </Fragment>
  ));
}
