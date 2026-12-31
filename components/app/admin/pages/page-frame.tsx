'use client';

/**
 * The real page in a frame, drawn at a screen's width and scaled to fit
 * (f-page-editor t-200).
 *
 * The site refuses to be framed (`frame-ancestors 'none'`), so the page is
 * fetched and given to the frame as its own HTML, without its scripts. The
 * request carries the admin's session, which is what lets it show the draft.
 */

import { useEffect, useRef, useState, type RefObject } from 'react';

import { prepareHtml } from '@/components/app/admin/pages/page-dom';
import {
  DRAFT_PREVIEW_PARAM,
  DRAFT_PREVIEW_VALUE,
  pagePreviewEndpoint,
} from '@/lib/app/content/admin/pages-endpoint';
import type { PageDefinition } from '@/lib/app/content/page-definitions';
import { cn } from '@/lib/utils';

/** The widths a page is shown at, in CSS pixels. */
export const SCREENS = { computer: 1280, phone: 390 } as const;
export type Screen = keyof typeof SCREENS;

type Previewed = Pick<PageDefinition, 'id' | 'path' | 'previewPath'>;

export function previewUrl(page: Previewed): string {
  const address = page.path ?? page.previewPath;
  return address
    ? `${address}?${DRAFT_PREVIEW_PARAM}=${DRAFT_PREVIEW_VALUE}`
    : pagePreviewEndpoint(page.id);
}

export function PageFrame({
  page,
  screen,
  title,
  className,
  thumbnail = false,
  frameRef,
  onReady,
}: {
  page: Previewed;
  screen: Screen;
  title: string;
  className?: string;
  /** A picture of the page: nothing in it can be reached. */
  thumbnail?: boolean;
  frameRef?: RefObject<HTMLIFrameElement | null>;
  /** The page is in the frame. Called again if the frame loads again. */
  onReady?: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const url = previewUrl(page);

  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setBox({ width: entry.contentRect.width, height: entry.contentRect.height })
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`The page answered ${response.status}`);
        setHtml(prepareHtml(await response.text()));
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [url]);

  // Never enlarged: a phone's page on a wide screen stays phone-sized.
  const scale = box.width === 0 ? 0 : Math.min(1, box.width / SCREENS[screen]);

  return (
    <div
      ref={boxRef}
      className={cn('relative overflow-hidden bg-white', className)}
      aria-hidden={thumbnail || undefined}
    >
      {html !== null && scale > 0 && (
        <iframe
          ref={frameRef}
          title={title}
          srcDoc={html}
          onLoad={onReady}
          tabIndex={thumbnail ? -1 : undefined}
          className={cn(
            'absolute top-0 left-1/2 origin-top border-0',
            thumbnail && 'pointer-events-none'
          )}
          style={{
            width: SCREENS[screen],
            height: box.height / scale,
            transform: `translateX(-50%) scale(${scale})`,
          }}
        />
      )}
      {html === null && (
        <p
          className="p-4 text-sm text-neutral-600"
          role={failed && !thumbnail ? 'alert' : undefined}
        >
          {failed
            ? 'The page did not load. You can still change its words in the list, or reload to try again.'
            : 'Loading the page…'}
        </p>
      )}
    </div>
  );
}
