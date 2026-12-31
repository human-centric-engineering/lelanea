import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft } from 'lucide-react';
import * as React from 'react';

import { SHELL_OVERLAY_ATTR } from '@/components/app/shell/use-shell-layout';
import { cn } from '@/lib/utils';

/**
 * Whether the flower that opens over the shell on a load is still covering it.
 * It lets presses through once it starts to fade, and is out of the way then.
 */
function flowerCovers(): boolean {
  const flower = document.querySelector(`[${SHELL_OVERLAY_ATTR}]:not([role='dialog'])`);
  return flower !== null && getComputedStyle(flower).pointerEvents !== 'none';
}

/** One piece, ready to show: its name inside the app, and its text, already rendered. */
export interface ReadingPiece {
  title: string;
  subtitle: string | null;
  body: React.ReactNode;
}

/**
 * One piece, whole, over the page it was opened from (f-introduction t-206).
 *
 * It covers the window at every width, above the shell and the cookie banner:
 * nothing behind a dialog can be pressed, so nothing behind it is left showing.
 * Radix's primitives rather than `components/ui/dialog`, whose panel is a small
 * box with a corner button.
 *
 * The view itself takes focus on opening, not the way back, because it is what
 * scrolls: the arrow keys and Page Down work at once.
 */
export function ReadingView({
  piece,
  closeLabel,
  onClose,
  returnFocus,
}: {
  /** Nothing is open when this is null. */
  piece: ReadingPiece | null;
  closeLabel: string;
  onClose: () => void;
  /** Called once the view has gone, to put focus back where it came from. */
  returnFocus: () => void;
}) {
  const view = React.useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Root open={piece !== null} onOpenChange={(open) => !open && onClose()}>
      {piece && (
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content
            ref={view}
            aria-describedby={undefined}
            // A press in here is not a press on the shell under it, which would
            // fold its menu.
            {...{ [SHELL_OVERLAY_ATTR]: '' }}
            onEscapeKeyDown={(event) => {
              // After a reload the shell's opening flower is over an open
              // piece. Escape is for the flower then, not for what is under it.
              if (flowerCovers()) event.preventDefault();
              // Otherwise the shell would close its own panels on it as well.
              else event.stopPropagation();
            }}
            // This fills the window, so a press outside is on something over it.
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              view.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              returnFocus();
            }}
            className={cn(
              'text-foreground fixed inset-0 z-[80] overflow-y-auto overscroll-contain',
              'bg-[var(--color-sheet)] outline-none',
              'transition-opacity duration-[260ms] ease-[var(--ease-brand)] starting:opacity-0',
              'motion-reduce:transition-none'
            )}
          >
            <div className="sticky top-0 border-b border-[var(--color-divider)] bg-[var(--color-sheet)]">
              <div className="mx-auto w-full max-w-[42rem] px-3 py-2 sm:px-6">
                <DialogPrimitive.Close
                  className={cn(
                    'text-foreground inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm sm:-ml-3',
                    'hover:bg-[var(--color-pill-hover)]',
                    'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid',
                    'focus-visible:outline-[var(--color-ring)]'
                  )}
                >
                  <ArrowLeft size={17} strokeWidth={1.6} aria-hidden="true" />
                  {closeLabel}
                </DialogPrimitive.Close>
              </div>
            </div>
            <article className="mx-auto w-full max-w-[42rem] px-6 pt-10 pb-24 sm:pt-14">
              <DialogPrimitive.Title className="brand-display text-4xl text-balance text-[var(--color-heading)] sm:text-5xl">
                {piece.title}
              </DialogPrimitive.Title>
              {piece.subtitle && (
                <p className="text-muted-foreground mt-3 text-lg">{piece.subtitle}</p>
              )}
              <div className="mt-8">{piece.body}</div>
            </article>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </DialogPrimitive.Root>
  );
}
