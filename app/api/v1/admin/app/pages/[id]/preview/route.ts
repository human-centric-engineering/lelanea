/**
 * An email or App screen with its draft words, as HTML (f-page-editor t-200).
 *
 * `GET /api/v1/admin/app/pages/:id/preview`, for the editor to show. Not a web
 * page: that is previewed at its own address, where it is the real page, and a
 * stage of the introduction at the one `previewPath` names (t-205). An email is the real one; an App screen is a labelled sketch (t-202).
 * The name and address in it are stand-ins; nobody is sent anything. Its links
 * use the configured address, as a sent email's do: behind a proxy the request's
 * own origin is the server's, not the site's.
 *
 * Rate limiting: the `admin` section tier from `proxy.ts`.
 */

import { render } from '@react-email/render';

import { NotFoundError } from '@/lib/api/errors';
import { getRouteLogger } from '@/lib/api/context';
import { withAdminAuth } from '@/lib/auth/guards';
import { AppScreenSketch } from '@/components/app/admin/pages/app-screen-sketch';
import WaitlistConfirmationEmail from '@/components/app/emails/waitlist-confirmation';
import WelcomeEmail from '@/components/app/emails/welcome';
import { APP_SCREENS } from '@/lib/app/content/page-definitions';
import { draftWordsForEditor } from '@/lib/app/content/page-preview';
import { env } from '@/lib/env';

const READER = { name: 'First Name', email: 'reader@example.com' };

async function previewElement(id: string, baseUrl: string): Promise<React.ReactElement> {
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
  const screen = APP_SCREENS.find((candidate) => candidate.id === id);
  if (screen) return AppScreenSketch({ screen, draft: await draftWordsForEditor(screen.id) });
  throw new NotFoundError('That page is not an email or an App screen.');
}

export const GET = withAdminAuth<{ id: string }>(async (request, _session, { params }) => {
  const log = await getRouteLogger(request);
  const { id } = await params;
  const html = await render(await previewElement(id, env.BETTER_AUTH_URL));
  log.info('Page draft previewed', { id });
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
});
