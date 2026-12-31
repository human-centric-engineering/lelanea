'use client';

/** The top of an editor: what is edited, its draft's state, and every button that acts on it. */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, History } from 'lucide-react';

import type { DraftActions } from '@/components/app/admin/drafts/use-draft-actions';
import type { DraftState, DraftStatus, DraftView } from '@/components/app/admin/drafts/use-draft';
import { FormError, SaveError } from '@/components/forms/form-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const STATUS: Record<DraftStatus, string> = {
  saved: 'Draft saved. Not published yet.',
  saving: 'Saving your draft…',
  waiting: 'Saving your draft…',
  failed: 'Your last changes are not saved.',
};

export function DraftHeader<W, V extends DraftView<W>>({
  back,
  title,
  about,
  draft,
  actions,
}: {
  back: { href: string; label: string };
  title: string;
  about: ReactNode;
  draft: DraftState<W, V>;
  actions: DraftActions<V>;
}) {
  const { failure, hasDraft, said, versionsRef } = actions;
  return (
    <div className="space-y-2">
      <Link
        href={back.href}
        className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {back.label}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="text-muted-foreground text-sm">{about}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            ref={versionsRef}
            type="button"
            variant="ghost"
            size="sm"
            onClick={(event) => void actions.open('versions', event.currentTarget)}
          >
            <History className="mr-1 h-4 w-4" aria-hidden />
            Versions
          </Button>
          {hasDraft && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(event) => void actions.open('discard', event.currentTarget)}
            >
              Discard draft
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!hasDraft && !draft.correctable}
            onClick={(event) => void actions.open('review', event.currentTarget)}
          >
            Review and publish
          </Button>
        </div>
      </div>
      {/* A div: a badge and a list are not allowed inside a paragraph. */}
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        <Badge variant={hasDraft ? 'default' : 'outline'}>{hasDraft ? 'Draft' : 'Published'}</Badge>
        <span className="text-muted-foreground">
          {said ||
            (hasDraft
              ? STATUS[draft.status]
              : draft.correctable
                ? 'What you see is what everyone sees. Publishing corrects how some of it is stored.'
                : 'What you see is what everyone sees.')}
        </span>
      </div>
      {/* A save nobody pressed a button for: said, without taking the keyboard. */}
      {draft.problem !== null && (
        <div role="alert">
          <FormError message={draft.problem} />
        </div>
      )}
      <SaveError failure={failure} />
      {draft.problem !== null && !draft.refused && (
        <Button type="button" variant="outline" size="sm" onClick={() => void draft.flush()}>
          Save again
        </Button>
      )}
      {(draft.refused || (failure && draft.problem === null)) && (
        <Button type="button" variant="outline" size="sm" onClick={() => void actions.reload()}>
          Show the latest words
        </Button>
      )}
    </div>
  );
}
