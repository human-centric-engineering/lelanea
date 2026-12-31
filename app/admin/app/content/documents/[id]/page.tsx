import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { DocumentEditor } from '@/components/app/admin/documents/document-editor';
import { parseApiResponse, serverFetch } from '@/lib/api/server-fetch';
import type { DocumentEditorView } from '@/lib/app/content/admin/document-editor';
import { documentEndpoint } from '@/lib/app/content/admin/documents-endpoint';

export const metadata: Metadata = { title: 'Edit document' };

/** The document, `'missing'` when there is none with that id, or null when it did not load. */
async function getView(id: string): Promise<DocumentEditorView | 'missing' | null> {
  try {
    const response = await serverFetch(documentEndpoint(id));
    if (response.status === 404) return 'missing';
    if (!response.ok) return null;
    const parsed = await parseApiResponse<{ document: DocumentEditorView }>(response);
    return parsed.success ? parsed.data.document : null;
  } catch {
    return null;
  }
}

/** One foundational document's editor (f-page-editor t-201). */
export default async function DocumentEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = await getView(id);
  if (view === 'missing') notFound();
  if (view === null) {
    return (
      <p role="alert" className="text-destructive text-sm">
        This document did not load. Reload to try again. If it keeps failing, check{' '}
        <code>{documentEndpoint(id)}</code>.
      </p>
    );
  }
  return <DocumentEditor key={id} initialView={view} />;
}
