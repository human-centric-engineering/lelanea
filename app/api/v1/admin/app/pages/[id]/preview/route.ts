/**
 * An email with its draft words, as HTML (f-page-editor t-200).
 *
 * `GET /api/v1/admin/app/pages/:id/preview`, for the editor to show. Emails
 * only: a web page is previewed at its own address, where it is the real page.
 * The name and address in it are stand-ins; nobody is sent anything.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { render } from '@react-email/render';

import { NotFoundError } from '@/lib/api/errors';
import { getRouteLogger } from '@/lib/api/context';
import { withAdminAuth } from '@/lib/auth/guards';
import WaitlistConfirmationEmail from '@/components/app/emails/waitlist-confirmation';
import WelcomeEmail from '@/components/app/emails/welcome';
import { draftWordsForEditor } from '@/lib/app/content/page-preview';

const READER = { name: 'First Name', email: 'reader@example.com' };

async function emailElement(id: string, baseUrl: string): Promise<React.ReactElement> {
  if (id === 'welcome_email') {
    return WelcomeEmail({
      userName: READER.name,
      userEmail: READER.email,
      baseUrl,
      draft: await draftWordsForEditor(id),
    });
  }
  if (id === 'waitlist_email') {
    return WaitlistConfirmationEmail({
      email: READER.email,
      baseUrl,
      draft: await draftWordsForEditor(id),
    });
  }
  throw new NotFoundError('That page is not an email.');
}

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const html = await render(await emailElement(id, request.nextUrl.origin));
  log.info('Email draft previewed', { id });
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
});
