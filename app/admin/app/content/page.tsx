import type { Metadata } from 'next';
import Link from 'next/link';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CONTENT_COLLECTIONS, contentAdminPage } from '@/lib/app/content/admin/endpoint';
import { COLLECTION_COPY } from '@/components/app/admin/content/copy';
import { ContentBundlePanel } from '@/components/app/admin/content/bundle-panel';

export const metadata: Metadata = {
  title: 'Content',
  description: 'The documents, the journey, the discovery questions and the resources',
};

/**
 * The content section's landing page (f-content-seeds t-91): one table, a
 * heading row per collection and a row per area inside it. Everything here is
 * stored in the database and edited without a deploy; `content/` only seeded
 * it.
 */
export default function ContentAdminPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Content</h2>
        <p className="text-muted-foreground max-w-3xl text-sm">
          The long pieces, and the content pages and the App read from here. A document is edited as
          a draft and goes live when you publish it; any other edit here is live at once. Each
          collection can be exported in the shape its seed file has, and a file brought back with a
          preview first. To carry content to another environment in one step, export it all as one
          file and import that there.
        </p>
      </div>
      <ContentBundlePanel />
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-1/3">Area</TableHead>
              <TableHead>What it holds</TableHead>
            </TableRow>
          </TableHeader>
          {CONTENT_COLLECTIONS.map((collection) => {
            const copy = COLLECTION_COPY[collection];
            return (
              <TableBody key={collection}>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableCell className="font-medium">
                    <Link href={contentAdminPage(collection)} className="hover:underline">
                      {copy.title}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-normal">
                    {copy.description}
                  </TableCell>
                </TableRow>
                {copy.areas.map((area) => (
                  <TableRow key={area.name}>
                    <TableCell className="pl-8">{area.name}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">
                      {area.description}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            );
          })}
        </Table>
      </div>
    </div>
  );
}
