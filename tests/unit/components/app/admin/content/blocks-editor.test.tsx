// @vitest-environment happy-dom

/**
 * A document's blocks, typed in place (f-content-seeds t-91): the ⋮ options,
 * sections, and what Enter and Backspace do. What the editor hands back is what
 * is asserted; keeping it is the draft's job
 * (`tests/unit/components/app/admin/documents`).
 *
 * @see components/app/admin/content/blocks-editor.tsx
 */

import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { BlocksEditor } from '@/components/app/admin/content/blocks-editor';
import type { StoredDocumentBlock } from '@/lib/app/content/schemas';

/** A block's row — its section divider and its words — by its accessible name. */
function blockRow(index: number): ReturnType<typeof within> {
  return within(screen.getByRole('listitem', { name: `Block ${index + 1}` }));
}

/** Opens a block's ⋮. Its contents render in a portal, so query them on `screen`. */
async function openOptions(user: ReturnType<typeof userEvent.setup>, number: number) {
  await user.click(screen.getByRole('button', { name: `Block ${number} options` }));
}

/** Splits block 1, "First line.", after "First": two blocks in `welcome`. */
async function splitFirstBlock(user: ReturnType<typeof userEvent.setup>) {
  await user.type(blockRow(0).getByLabelText('Block 1 text'), '{Enter}', {
    initialSelectionStart: 5,
    initialSelectionEnd: 5,
  });
}

/** A type button inside an open ⋮. */
function typeButton(number: number, label: 'Paragraph' | 'Heading' | 'List'): HTMLElement {
  return within(screen.getByRole('group', { name: `Block ${number} type` })).getByRole('button', {
    name: label,
  });
}

const LOCKED = new Map([['welcome', ['the welcome email']]]);
const TWO_BLOCKS: StoredDocumentBlock[] = [
  { type: 'paragraph', text: 'First line.', section: 'welcome' },
  { type: 'paragraph', text: 'Second line.', section: null },
];
const ONE_BLOCK: StoredDocumentBlock[] = [
  { type: 'paragraph', text: 'Only paragraph.', section: null },
];

/** The blocks as the editor last handed them back. */
let handed: StoredDocumentBlock[];
const blockCount = () => screen.getAllByRole('listitem', { name: /^Block \d+$/ }).length;

function Harness({
  initial,
  locked,
}: {
  initial: StoredDocumentBlock[];
  locked: Map<string, string[]>;
}) {
  const [blocks, setBlocks] = useState(initial);
  return (
    <BlocksEditor
      idPrefix="doc"
      blocks={blocks}
      locked={locked}
      onChange={(next) => {
        handed = next;
        setBlocks(next);
      }}
    />
  );
}

/** Opens two blocks, the first in a section a page selects, or one block in none. */
function open(initial = TWO_BLOCKS, locked = LOCKED) {
  handed = initial;
  return render(<Harness initial={initial} locked={locked} />).unmount;
}

describe('the blocks editor: section lines', () => {
  it('badges the section that is locked, on the line above the block that opens it', () => {
    open();
    expect(blockRow(0).getByText('welcome')).toBeInTheDocument();
    expect(blockRow(0).getByText('in use')).toBeInTheDocument();
    expect(blockRow(1).getByText('no section')).toBeInTheDocument();
    expect(blockRow(1).queryByText('in use')).toBeNull();
  });

  it('draws none for a document with no sections', () => {
    open(ONE_BLOCK, new Map());
    expect(blockRow(0).queryByText('in use')).toBeNull();
    expect(blockRow(0).queryByText('no section')).toBeNull();
  });
});

describe('the blocks editor: the ⋮ options', () => {
  it('adds a paragraph below the current block, inheriting its section, with the caret in it', async () => {
    const user = userEvent.setup();
    open();

    expect(blockCount()).toBe(2);
    await openOptions(user, 1);
    await user.click(screen.getByRole('button', { name: 'Add a block below' }));

    expect(blockCount()).toBe(3);
    const added = blockRow(1).getByLabelText('Block 2 text');
    expect(added).toHaveValue('');
    expect(added).toHaveFocus();
    // The original second block shifted down to become the third.
    expect(blockRow(2).getByLabelText('Block 3 text')).toHaveValue('Second line.');

    // Same section as block 1, so no section line opens above it.
    expect(blockRow(1).queryByText('no section')).toBeNull();
    expect(blockRow(1).queryByText('welcome')).toBeNull();
    expect(blockRow(2).getByText('no section')).toBeInTheDocument();
  });

  it('removes a block, but never the last one', async () => {
    const user = userEvent.setup();
    const unmountMission = open(ONE_BLOCK, new Map());
    await openOptions(user, 1);
    expect(screen.getByRole('button', { name: 'Remove this block' })).toBeDisabled();
    unmountMission();

    open();
    await openOptions(user, 2);
    await user.click(screen.getByRole('button', { name: 'Remove this block' }));

    expect(blockCount()).toBe(1);
    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('First line.');
  });

  it('moves a block up or down within its section, disabled at each boundary, and focus follows it', async () => {
    const user = userEvent.setup();
    open();
    // Two blocks in `welcome`: "First" and " line.".
    await splitFirstBlock(user);

    await openOptions(user, 1);
    expect(screen.getByRole('button', { name: 'Move up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move down' }));

    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue(' line.');
    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveValue('First');
    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveFocus();

    await openOptions(user, 3);
    expect(screen.getByRole('button', { name: 'Move down' })).toBeDisabled();
  });

  it('moves a block across a section line into that section, in place, rather than over it', async () => {
    const user = userEvent.setup();
    open();
    await splitFirstBlock(user);

    // Block 2 (" line.", welcome) moves down across the line into no section.
    await openOptions(user, 2);
    await user.click(screen.getByRole('button', { name: 'Move down' }));

    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveValue(' line.');
    expect(blockRow(1).getByText('no section')).toBeInTheDocument();

    // And back up again, into `welcome`.
    await openOptions(user, 2);
    await user.click(screen.getByRole('button', { name: 'Move up' }));
    expect(blockRow(1).queryByText('no section')).toBeNull();
    expect(blockRow(2).getByText('no section')).toBeInTheDocument();
    expect(handed.map((block) => block.section)).toEqual(['welcome', 'welcome', null]);
  });

  it('retypes a block through paragraph → heading → list → paragraph, keeping the words', async () => {
    const user = userEvent.setup();
    open();
    await openOptions(user, 1);

    await user.click(typeButton(1, 'Heading'));
    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('First line.');
    expect(
      within(screen.getByRole('group', { name: 'Block 1 heading level' })).getByRole('button', {
        name: 'Level 2',
      })
    ).toHaveAttribute('aria-pressed', 'true');

    // heading -> list: the single line becomes a single item.
    await user.click(typeButton(1, 'List'));
    expect(blockRow(0).getByLabelText('Block 1 item 1')).toHaveValue('First line.');
    expect(screen.queryByRole('group', { name: 'Block 1 heading level' })).toBeNull();

    // list -> paragraph: items rejoin as the text.
    await user.click(typeButton(1, 'Paragraph'));
    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('First line.');
  });

  it('sets a heading level, and saves it', async () => {
    const user = userEvent.setup();
    open();
    await openOptions(user, 1);
    await user.click(typeButton(1, 'Heading'));
    await user.click(screen.getByRole('button', { name: 'Level 4' }));
    expect(handed[0]).toMatchObject({ type: 'heading', level: 4 });
  });
});

describe('the blocks editor: sections', () => {
  it('explains a locked section instead of offering a rename', async () => {
    const user = userEvent.setup();
    open();

    expect(screen.queryByRole('button', { name: 'Rename section welcome' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About section welcome' }));

    expect(await screen.findByText(/is shown by name on the welcome email/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Section name')).toBeNull();
  });

  it('names a passage in no section from its line, as a key, and saves every block in it', async () => {
    const user = userEvent.setup();
    open();

    await user.click(screen.getByRole('button', { name: 'Name the passage at block 2' }));
    await user.type(screen.getByLabelText('Section name'), 'Closing words');
    expect(screen.getByText('closing_words')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Name it' }));

    expect(blockRow(1).getByText('closing_words')).toBeInTheDocument();
    expect(handed.map((block) => block.section)).toEqual(['welcome', 'closing_words']);
  });

  it('refuses a name that is not a key, or that another passage already has', async () => {
    const user = userEvent.setup();
    open();
    // Runs: welcome · no section · tail.
    await user.type(blockRow(1).getByLabelText('Block 2 text'), '{Enter}Third.');
    await openOptions(user, 3);
    await user.click(screen.getByRole('button', { name: 'Start a new section here' }));
    await user.type(screen.getByLabelText('Section name'), 'tail');
    await user.click(screen.getByRole('button', { name: 'Start section' }));
    expect(blockRow(2).getByText('tail')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rename section tail' }));
    const name = screen.getByLabelText('Section name');
    await user.clear(name);
    await user.type(name, '9lives');
    expect(screen.getByRole('alert')).toHaveTextContent(/starting with a letter/);
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled();

    await user.clear(name);
    await user.type(name, 'welcome');
    expect(screen.getByRole('alert')).toHaveTextContent(/already called "welcome"/);
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled();
  });

  it('lets a passage take the name of the section right beside it, joining the two', async () => {
    const user = userEvent.setup();
    open();

    await user.click(screen.getByRole('button', { name: 'Name the passage at block 2' }));
    await user.type(screen.getByLabelText('Section name'), 'welcome');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Name it' }));

    expect(blockRow(1).queryByText('no section')).toBeNull();
  });

  it('starts a new section part-way through a run, taking the rest of the run with it', async () => {
    const user = userEvent.setup();
    open();
    await splitFirstBlock(user);
    await user.type(blockRow(1).getByLabelText('Block 2 text'), '{Enter}More.');

    await openOptions(user, 2);
    await user.click(screen.getByRole('button', { name: 'Start a new section here' }));
    await user.type(screen.getByLabelText('Section name'), 'middle{Enter}');
    expect(handed.map((block) => block.section)).toEqual(['welcome', 'middle', 'middle', null]);
  });

  it('removes a free section’s name, returning its blocks to no section', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'Name the passage at block 2' }));
    await user.type(screen.getByLabelText('Section name'), 'closing{Enter}');

    await user.click(screen.getByRole('button', { name: 'Rename section closing' }));
    await user.click(screen.getByRole('button', { name: 'Remove the name' }));

    expect(blockRow(1).getByText('no section')).toBeInTheDocument();
  });
});

describe('the blocks editor: typing in place', () => {
  it('edits a block’s own text directly', async () => {
    const user = userEvent.setup();
    open();

    const text = blockRow(1).getByLabelText('Block 2 text');
    await user.type(text, ' Appended.');

    expect(text).toHaveValue('Second line. Appended.');
  });

  it('splits a paragraph at the caret on Enter, into a new paragraph of the same section', async () => {
    const user = userEvent.setup();
    open();

    // "First line." — caret after "First".
    await user.type(blockRow(0).getByLabelText('Block 1 text'), '{Enter}', {
      initialSelectionStart: 5,
      initialSelectionEnd: 5,
    });

    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('First');
    const second = blockRow(1).getByLabelText('Block 2 text');
    expect(second).toHaveValue(' line.');
    expect(second).toHaveFocus();
    expect((second as HTMLTextAreaElement).selectionStart).toBe(0);
    expect(handed.slice(0, 2)).toEqual([
      { type: 'paragraph', text: 'First', section: 'welcome' },
      { type: 'paragraph', text: ' line.', section: 'welcome' },
    ]);
  });

  it('breaks a line inside a paragraph on Shift+Enter, without a new block', async () => {
    const user = userEvent.setup();
    open();

    await user.type(blockRow(1).getByLabelText('Block 2 text'), '{Shift>}{Enter}{/Shift}More.');

    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveValue('Second line.\nMore.');
    expect(blockCount()).toBe(2);
  });

  it('joins a paragraph to the one above on Backspace at its start, caret at the join', async () => {
    const user = userEvent.setup();
    open();
    await user.type(blockRow(0).getByLabelText('Block 1 text'), '{Enter}', {
      initialSelectionStart: 5,
      initialSelectionEnd: 5,
    });

    await user.type(blockRow(1).getByLabelText('Block 2 text'), '{Backspace}', {
      initialSelectionStart: 0,
      initialSelectionEnd: 0,
    });

    const joined = blockRow(0).getByLabelText('Block 1 text');
    expect(joined).toHaveValue('First line.');
    expect(joined).toHaveFocus();
    expect((joined as HTMLTextAreaElement).selectionStart).toBe(5);
    expect(blockCount()).toBe(2);
  });

  it('does not join across a section boundary', async () => {
    const user = userEvent.setup();
    open();

    // Block 1 is in `welcome`, block 2 in no section.
    await user.type(blockRow(1).getByLabelText('Block 2 text'), '{Backspace}', {
      initialSelectionStart: 0,
      initialSelectionEnd: 0,
    });

    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('First line.');
    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveValue('Second line.');
  });

  it('removes an empty paragraph on Backspace, caret to the end of the one above', async () => {
    const user = userEvent.setup();
    open();
    await user.type(blockRow(0).getByLabelText('Block 1 text'), '{Enter}');
    expect(blockCount()).toBe(3);

    await user.keyboard('{Backspace}');

    expect(blockCount()).toBe(2);
    const above = blockRow(0).getByLabelText('Block 1 text');
    expect(above).toHaveFocus();
    expect((above as HTMLTextAreaElement).selectionStart).toBe('First line.'.length);
  });

  it('adds list items on Enter, and leaves the list for a paragraph on Enter in an empty last item', async () => {
    const user = userEvent.setup();
    open();
    await openOptions(user, 1);
    await user.click(typeButton(1, 'List'));

    await user.type(blockRow(0).getByLabelText('Block 1 item 1'), '{Enter}Two{Enter}{Enter}After.');

    expect(blockRow(0).getByLabelText('Block 1 item 1')).toHaveValue('First line.');
    expect(blockRow(0).getByLabelText('Block 1 item 2')).toHaveValue('Two');
    expect(blockRow(0).queryByLabelText('Block 1 item 3')).toBeNull();
    expect(blockRow(1).getByLabelText('Block 2 text')).toHaveValue('After.');
    expect(handed.slice(0, 2)).toEqual([
      { type: 'list', style: 'unordered', items: ['First line.', 'Two'], section: 'welcome' },
      { type: 'paragraph', text: 'After.', section: 'welcome' },
    ]);
  });

  it('joins a list item to the one above on Backspace at its start', async () => {
    const user = userEvent.setup();
    open();
    await openOptions(user, 1);
    await user.click(typeButton(1, 'List'));
    await user.type(blockRow(0).getByLabelText('Block 1 item 1'), '{Enter}Two');

    await user.type(blockRow(0).getByLabelText('Block 1 item 2'), '{Backspace}', {
      initialSelectionStart: 0,
      initialSelectionEnd: 0,
    });

    expect(blockRow(0).getByLabelText('Block 1 item 1')).toHaveValue('First line.Two');
    expect(blockRow(0).queryByLabelText('Block 1 item 2')).toBeNull();
  });

  it('turns a list of one empty item back into a paragraph on Enter', async () => {
    const user = userEvent.setup();
    open();
    await openOptions(user, 1);
    await user.click(typeButton(1, 'List'));
    const item = blockRow(0).getByLabelText('Block 1 item 1');
    await user.clear(item);

    await user.type(item, '{Enter}');

    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveValue('');
    expect(blockRow(0).getByLabelText('Block 1 text')).toHaveFocus();
  });
});
