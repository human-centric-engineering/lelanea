// @vitest-environment happy-dom

/**
 * The welcome email: its own words, from its own row, and one action.
 *
 * `BRAND` is pinned to "unconfigured" for every test file (`tests/setup.ts`,
 * #661), so `BRAND.name` reads "Sunrise" here and the product's name is
 * asserted through `BRAND.name` rather than as a literal. The email's words
 * are different: they are in its row, not the seam, and are asserted literally.
 *
 * @see components/app/emails/welcome.tsx
 */

import { render } from '@react-email/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The email's own words, as the seed writes them (t-199).
vi.mock('@/lib/app/content/page-store', async () =>
  (await import('@/tests/helpers/app/content-stores')).fakePageStore()
);

import WelcomeEmail from '@/components/app/emails/welcome';
import { fakePageStore } from '@/tests/helpers/app/content-stores';
import { BRAND } from '@/lib/brand';

const store = fakePageStore();

beforeEach(() => {
  store.getPageWords.mockClear();
  store.reset();
});

const PROPS = {
  userName: 'Maya Reyes',
  userEmail: 'maya@example.com',
  baseUrl: 'https://example.com',
};

describe('WelcomeEmail — the greeting', () => {
  it('renders each beat as its own paragraph', async () => {
    store.edit('welcome_email', { greeting: 'First beat.\n\nSecond beat,\nover two lines.' });

    const html = await render(<WelcomeEmail {...PROPS} />);

    expect(html).toMatch(/<p[^>]*>First beat\.<\/p>/);
    expect(html).toMatch(/<p[^>]*>Second beat,<br\/?>over two lines\.<\/p>/);
  });

  it('sets each paragraph of what happens next on its own', async () => {
    store.edit('welcome_email', { next_steps: 'First step.\n\nSecond step.' });

    const html = await render(<WelcomeEmail {...PROPS} />);

    expect(html).toMatch(/<p[^>]*margin-top:24px[^>]*>First step\.<\/p>/);
    expect(html).toMatch(/<p[^>]*>Second step\.<\/p>/);
  });

  it('addresses the reader by first name only', async () => {
    const html = await render(<WelcomeEmail {...PROPS} />);
    expect(html).toContain('Welcome, Maya.');
    expect(html).not.toContain('Welcome, Maya Reyes.');
  });

  it('closes over the gap when the account has no name — including the platform’s “User” stand-in', async () => {
    // `lib/auth/config.ts` passes `user.name || 'User'`, never null. A greeting
    // of "Welcome, User." is the platform's word, not hers, so the stand-in is
    // treated as no name and D7's fallback applies.
    const html = await render(<WelcomeEmail {...PROPS} userName="User" />);
    expect(html).toContain('Welcome.');
    expect(html).not.toContain('Welcome, User');
    expect(html).not.toContain('{{first_name}}');
  });
});

describe('WelcomeEmail — where a loader failure would land', () => {
  it('says what the stored row says, button included', async () => {
    store.edit('welcome_email', {
      greeting: 'Edited greeting.',
      next_steps: 'Edited next steps.',
      button: 'Edited button',
    });

    const html = await render(<WelcomeEmail {...PROPS} />);

    for (const text of ['Edited greeting.', 'Edited next steps.', 'Edited button']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('I am so incredibly grateful');
  });

  it('reads its words during render, not when the template is called as a function', async () => {
    // `resolveEmailTemplate` invokes the template as a plain function while the
    // argument to `sendEmail()` is still being built — before the `.catch()`
    // the signup after-hook relies on. A loader throw there would abort account
    // creation. Reading inside a child component moves it into `render()`,
    // which runs inside `sendEmail`'s own try: a failed welcome, not a failed
    // signup.
    const element = WelcomeEmail(PROPS);
    expect(store.getPageWords).not.toHaveBeenCalled();

    await render(element);
    expect(store.getPageWords).toHaveBeenCalledWith('welcome_email');
  });
});

describe('WelcomeEmail — the build’s part', () => {
  it('has one action, into the app, and the pasted-link fallback', async () => {
    const html = await render(<WelcomeEmail {...PROPS} />);
    expect(html).toContain('href="https://example.com/app"');
    expect(html).toContain('Begin');
    expect((html.match(/href="https:\/\/example\.com\/app"/g) ?? []).length).toBe(2);
    // Not the platform's destination.
    expect(html).not.toContain('/dashboard');
  });

  it('carries the chrome: the lotus from the app origin, the wordmark, the reason, the legal line', async () => {
    const html = await render(<WelcomeEmail {...PROPS} />);
    expect(html).toContain('src="https://example.com/lotus-mark.png"');
    expect(html).toContain(`Welcome to ${BRAND.name}.`); // preview
    expect(html).toContain('maya@example.com');
    expect(html).toContain(BRAND.legalName);
  });

  it('says nothing the platform template said', async () => {
    const html = await render(<WelcomeEmail {...PROPS} />);
    for (const phrase of ['starter template', 'Get Started', 'excited to have you', 'dashboard']) {
      expect(html.toLowerCase()).not.toContain(phrase.toLowerCase());
    }
  });

  it('is a complete HTML document', async () => {
    const html = await render(<WelcomeEmail {...PROPS} />);
    expect(html).toContain('<!DOCTYPE html');
    expect(html).toContain('lang="en"');
  });
});
