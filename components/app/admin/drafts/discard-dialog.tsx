'use client';

/** Asked before a draft every admin shares is thrown away. */

import type { DraftActions } from '@/components/app/admin/drafts/use-draft-actions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function DiscardDialog<V>({ name, actions }: { name: string; actions: DraftActions<V> }) {
  const { busy } = actions;
  return (
    <Dialog
      open={actions.dialog === 'discard'}
      onOpenChange={(open) => !open && !busy && actions.close()}
    >
      <DialogContent onCloseAutoFocus={actions.returnFocus}>
        <DialogHeader>
          <DialogTitle>Discard the draft of {name}?</DialogTitle>
          <DialogDescription>
            Every change since it was last published goes, including any made by another admin. What
            is published stays as it is.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={actions.close}>
            Keep the draft
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => void actions.discard()}
          >
            Discard draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
