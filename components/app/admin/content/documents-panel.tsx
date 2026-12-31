'use client';

/**
 * The foundational documents as a list (f-content-seeds t-91): their reading
 * order, the collection's own fields, and export and import. A document is
 * edited on a page of its own (`components/app/admin/documents`, t-201).
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClientDate } from '@/components/ui/client-date';
import { Input } from '@/components/ui/input';
import { Tip } from '@/components/ui/tooltip';
import { send } from '@/components/app/admin/content/client';
import {
  FieldRow,
  ImportExportPanel,
  NoticeLine,
  type Notice,
} from '@/components/app/admin/content/parts';
import { draftsKept } from '@/components/app/admin/drafts/use-draft';
import type { DocumentsAdminView } from '@/lib/app/content/admin/documents';
import { documentEditorPage } from '@/lib/app/content/admin/documents-endpoint';
import { contentItemEndpoint, contentOrderEndpoint } from '@/lib/app/content/admin/endpoint';

// ─── The collection ─────────────────────────────────────────────────────────

function collectionMetaOf(view: DocumentsAdminView) {
  return {
    title: view.collection?.title ?? '',
    version: view.collection?.version ?? '',
    locale: view.collection?.locale ?? '',
    updatedAt: view.collection?.updatedAt ?? '',
  };
}

export function DocumentsPanel({ initialView }: { initialView: DocumentsAdminView }) {
  const router = useRouter();
  const view = initialView;
  const [notice, setNotice] = useState<Notice>(null);
  // The form holds the lock it was filled at, beside the values. After a
  // refresh brings a newer collection (an import, another admin), the form is
  // refilled from it: sending the new lock with values typed over the old one
  // would pass the check and put the old values back.
  const [meta, setMeta] = useState(() => collectionMetaOf(view));
  if (view.collection && meta.updatedAt !== view.collection.updatedAt) {
    setMeta(collectionMetaOf(view));
  }

  // Coming here from a document's editor, by a link or by Back, shows the list
  // from before its last words were kept.
  useEffect(() => {
    let gone = false;
    void draftsKept().then((changed) => {
      if (!gone && changed) router.refresh();
    });
    return () => {
      gone = true;
    };
  }, [router]);

  function done(message: string) {
    setNotice({ tone: 'ok', text: message });
    router.refresh();
  }

  if (!view.seeded || !view.collection) {
    return (
      <p className="text-muted-foreground text-sm">
        The documents have not been seeded yet. Run <code>npm run db:seed</code>.
      </p>
    );
  }
  const collection = view.collection;

  async function saveMeta() {
    const result = await send<{ changed: string[] }>(
      'PUT',
      contentItemEndpoint('documents', 'collection', collection.id),
      { title: meta.title, version: meta.version, locale: meta.locale, updatedAt: meta.updatedAt }
    );
    if (result.ok)
      done(result.data.changed.length ? 'Saved the collection.' : 'Nothing had changed.');
    else setNotice({ tone: 'error', text: result.message });
  }

  async function move(index: number, by: -1 | 1) {
    const order = view.documents.map((document) => ({
      id: document.id,
      revision: document.revision,
    }));
    const [taken] = order.splice(index, 1);
    order.splice(index + by, 0, taken);
    const result = await send<{ moved: number }>('PUT', contentOrderEndpoint('documents'), {
      order,
    });
    if (result.ok) done('Saved the new reading order.');
    else setNotice({ tone: 'error', text: result.message });
  }

  return (
    <div className="space-y-6">
      <NoticeLine notice={notice} />
      <section className="space-y-3 rounded-md border p-4">
        <h3 className="font-medium">The collection</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <FieldRow
            id="collection-title"
            label="Title"
            help="The collection's name, as the content API reports it."
          >
            <Input
              id="collection-title"
              value={meta.title}
              onChange={(e) => setMeta({ ...meta, title: e.target.value })}
            />
          </FieldRow>
          <FieldRow
            id="collection-version"
            label="Version"
            help="A label for the collection as a whole. The gate does not read it; each document has its own."
          >
            <Input
              id="collection-version"
              value={meta.version}
              onChange={(e) => setMeta({ ...meta, version: e.target.value })}
            />
          </FieldRow>
          <FieldRow
            id="collection-locale"
            label="Locale"
            help="The language the documents are written in, for example en-US. Every document takes it."
          >
            <Input
              id="collection-locale"
              value={meta.locale}
              onChange={(e) => setMeta({ ...meta, locale: e.target.value })}
            />
          </FieldRow>
        </div>
        <Button type="button" variant="outline" onClick={() => void saveMeta()}>
          Save collection
        </Button>
      </section>

      <ol className="space-y-3">
        {view.documents.map((document, index) => (
          <li key={document.id} className="rounded-md border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground w-6 text-sm">{index + 1}</span>
              <Link
                href={documentEditorPage(document.id)}
                className="font-medium underline-offset-4 hover:underline"
              >
                {document.title}
              </Link>
              {document.draft && <Badge>Draft</Badge>}
              <code className="text-muted-foreground text-xs">{document.id}</code>
              <Badge variant="outline">{document.category}</Badge>
              <Badge variant="outline">v{document.version}</Badge>
              {document.requiresAcknowledgement && (
                <Badge variant="outline">people agree to it</Badge>
              )}
              <span className="text-muted-foreground text-xs">revision {document.revision}</span>
              <div className="ml-auto flex gap-1">
                <Tip label="Move up the list">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Move ${document.title} up`}
                    disabled={index === 0}
                    onClick={() => void move(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden />
                  </Button>
                </Tip>
                <Tip label="Move down the list">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Move ${document.title} down`}
                    disabled={index === view.documents.length - 1}
                    onClick={() => void move(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden />
                  </Button>
                </Tip>
              </div>
            </div>
            {document.draft && (
              <p className="text-muted-foreground mt-1 pl-8 text-xs">
                Draft last changed <ClientDate date={document.draft.updatedAt} />
                {document.draft.editorEmail ? ` by ${document.draft.editorEmail}` : ''}
              </p>
            )}
          </li>
        ))}
      </ol>

      <ImportExportPanel
        collection="documents"
        fileName="lelanea_foundational_documents.json"
        what="the documents"
        removal={{
          note: 'A removed document is deleted with its history. One that a page shows, a resource opens or her words cite is refused; the preview says which.',
        }}
        onApplied={done}
      />
    </div>
  );
}
