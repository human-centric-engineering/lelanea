import * as React from 'react';
import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

import { emailLotusSize } from '@/components/app/ui/lotus-sizes';
import { BRAND } from '@/lib/brand';
import { resolvePalette } from '@/lib/app/theme/palette';
import { env } from '@/lib/env';

/**
 * Lelanea's email chrome — the frame every leaf-owned auth email renders inside.
 *
 * The lotus, the wordmark, the ground and the legal line, so a message
 * from Lelanea looks like one wherever it lands. Templates put their own words
 * in `children`; this file owns nothing but the surround, which is what keeps
 * two templates from drifting into two brands.
 *
 * ## The colours are the brand tokens, written out
 *
 * Email has no `var()`, so the values from `app/brand-theme.css` are copied
 * here by name — `--color-ground`, `--color-popover`, `--color-heading`,
 * `--color-foreground`, `--color-muted-foreground`, `--color-primary`,
 * `--color-primary-foreground`, `--color-detail-ink`, `--color-divider` — and
 * the dark set beside them for the clients that honour `prefers-color-scheme`.
 * Both versions of the palette are here, and the setting that picks the pages'
 * picks the emails' (t-204). A change to the theme is a change here too; the
 * test pins every value to the CSS so the two cannot drift apart unnoticed.
 *
 * The ground is `--color-ground`, not `--color-background`: in the prism the
 * page's background token is glass over a lit ground, and an email has no light
 * behind it, so it takes the opaque ground the light sits on.
 *
 * ## Dark mode, honestly
 *
 * Apple Mail and Outlook honour the media query in `<Head>`; Gmail ignores it
 * and inverts on its own. So the query is a courtesy, and the real guarantee is
 * the palette: no pure white on pure black anywhere, so an inverted render is
 * still readable, and the lotus is a transparent PNG so it sits on either
 * ground. `color-scheme` in the head tells the clients that ask that both are
 * intended.
 *
 * ## The lotus is a PNG, not the SVG
 *
 * `public/lotus-mark.svg` is the mark everywhere else; Gmail strips `<svg>`
 * and blocks SVG `<img>` sources, so `public/lotus-mark.png` is rendered from
 * it at 2× for retina. It is referenced by absolute URL from `baseUrl` because
 * an email has no origin of its own.
 *
 * ## No custom font
 *
 * The product's display serif does not load in email; the wordmark falls to
 * Georgia, which is what the brand's own `--font-serif` stack falls to.
 */

/**
 * Both versions of the palette, from `app/brand-theme.css`. Pinned by the test.
 *
 * `link` is `--color-detail-ink`: copper is a fill, and never written in. The
 * prism's links were its primary in both themes, and are kept as they shipped.
 */
export const EMAIL_PALETTES = {
  earth: {
    light: {
      background: '#f1e6da',
      card: '#fbf7f3',
      heading: '#1f1a1c',
      foreground: '#3a3236',
      muted: '#5c5357',
      primary: '#a75e36',
      primaryForeground: '#fff8f2',
      link: '#82493c',
      divider: 'rgba(92, 74, 82, 0.12)',
    },
    dark: {
      background: '#29241f',
      card: '#383029',
      heading: '#f4eae0',
      foreground: '#f4eae0',
      muted: '#c9b7a5',
      link: '#c5a78a',
    },
  },
  prism: {
    light: {
      background: '#f1e6da',
      card: '#fbf7f3',
      heading: '#1f1a1c',
      foreground: '#3a3236',
      muted: '#5c5357',
      primary: '#8f5446',
      primaryForeground: '#fff8f2',
      link: '#8f5446',
      divider: 'rgba(92, 74, 82, 0.12)',
    },
    dark: {
      background: '#2c2421',
      card: '#3a302c',
      heading: '#fbf3ea',
      foreground: '#eadbcd',
      muted: '#c2ad9b',
      link: '#8f5446',
    },
  },
} as const;

/** The live version's, by the same setting the pages follow. */
const { light: EMAIL_PALETTE, dark: EMAIL_PALETTE_DARK } =
  EMAIL_PALETTES[resolvePalette(env.LELANEA_PALETTE)];

const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const FONT_SERIF = 'Georgia, "Times New Roman", serif';

export interface LelaneaEmailProps {
  /** Inbox preview line — the first thing a person reads, before opening. */
  preview: string;
  /** The app's origin, for the lotus and any link back in. */
  baseUrl: string;
  /** Why this person is receiving this, in one line, for the footer. */
  reason: string;
  children: React.ReactNode;
}

export function LelaneaEmail({ preview, baseUrl, reason, children }: LelaneaEmailProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{`
          @media (prefers-color-scheme: dark) {
            .lelanea-ground { background-color: ${EMAIL_PALETTE_DARK.background} !important; }
            .lelanea-card { background-color: ${EMAIL_PALETTE_DARK.card} !important; }
            .lelanea-heading { color: ${EMAIL_PALETTE_DARK.heading} !important; }
            .lelanea-text { color: ${EMAIL_PALETTE_DARK.foreground} !important; }
            .lelanea-muted { color: ${EMAIL_PALETTE_DARK.muted} !important; }
            .lelanea-link { color: ${EMAIL_PALETTE_DARK.link} !important; }
          }
        `}</style>
      </Head>
      <Preview>{preview}</Preview>
      {/*
        The ground is a Section of our own rather than Body's background:
        React Email mirrors Body's inline style onto a wrapping <td> for
        Outlook, and that <td> carries no class, so the dark-mode rule could
        recolour <body> and still leave a light ground painted over it.
      */}
      <Body style={body}>
        <Section style={ground} className="lelanea-ground">
          <Container style={container}>
            <Section style={header}>
              <Img
                src={`${baseUrl}/lotus-mark.png`}
                width={String(EMAIL_LOTUS.width)}
                height={String(EMAIL_LOTUS.height)}
                alt=""
                style={lotus}
              />
              <Text style={wordmark} className="lelanea-heading">
                {BRAND.name}
              </Text>
            </Section>

            <Section style={card} className="lelanea-card">
              {children}
            </Section>

            <Hr style={rule} />
            <Section style={footer}>
              <Text style={footerText} className="lelanea-muted">
                {reason}
              </Text>
              <Text style={footerText} className="lelanea-muted">
                {BRAND.legalName}
              </Text>
            </Section>
          </Container>
        </Section>
      </Body>
    </Html>
  );
}

/* ---------- shared styles the templates reuse, so their type matches ---------- */

export const styles = {
  /** Body copy. */
  text: {
    fontFamily: FONT_SANS,
    fontSize: '16px',
    lineHeight: '26px',
    color: EMAIL_PALETTE.foreground,
    margin: '0 0 16px',
  } satisfies React.CSSProperties,

  /**
   * One authored beat of a `cadence` document — its own line, with the space
   * of a breath below it. Not merged into the paragraph above; that is the
   * document's render note, and it holds in email too.
   */
  beat: {
    fontFamily: FONT_SERIF,
    fontSize: '18px',
    lineHeight: '28px',
    color: EMAIL_PALETTE.heading,
    margin: '0 0 14px',
  } satisfies React.CSSProperties,

  /** The one action. */
  button: {
    fontFamily: FONT_SANS,
    backgroundColor: EMAIL_PALETTE.primary,
    color: EMAIL_PALETTE.primaryForeground,
    fontSize: '16px',
    fontWeight: '600',
    lineHeight: '24px',
    textDecoration: 'none',
    textAlign: 'center' as const,
    display: 'inline-block',
    padding: '12px 28px',
    borderRadius: '999px',
  } satisfies React.CSSProperties,

  buttonRow: {
    textAlign: 'center' as const,
    padding: '8px 0 24px',
  } satisfies React.CSSProperties,

  /** Small print inside the card — the pasted link, an expiry. */
  small: {
    fontFamily: FONT_SANS,
    fontSize: '13px',
    lineHeight: '20px',
    color: EMAIL_PALETTE.muted,
    margin: '0 0 8px',
    wordBreak: 'break-all' as const,
  } satisfies React.CSSProperties,

  link: {
    color: EMAIL_PALETTE.link,
    textDecoration: 'underline',
  } satisfies React.CSSProperties,

  divider: {
    borderColor: EMAIL_PALETTE.divider,
    margin: '20px 0',
  } satisfies React.CSSProperties,
};

/** A link styled for the card, so templates do not each restate the colour. */
export function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} style={styles.link} className="lelanea-link">
      {children}
    </Link>
  );
}

const body: React.CSSProperties = {
  fontFamily: FONT_SANS,
  margin: 0,
  padding: 0,
};

const ground: React.CSSProperties = {
  backgroundColor: EMAIL_PALETTE.background,
  padding: '24px 12px',
};

const container: React.CSSProperties = {
  margin: '0 auto',
  maxWidth: '600px',
  width: '100%',
};

const header: React.CSSProperties = {
  textAlign: 'center',
  padding: '12px 0 20px',
};

/** The PNG's display size, from the frame `npm run lotus:assets` baked it in. */
const EMAIL_LOTUS = emailLotusSize();

const lotus: React.CSSProperties = {
  display: 'block',
  margin: '0 auto 6px',
};

const wordmark: React.CSSProperties = {
  fontFamily: FONT_SERIF,
  fontSize: '26px',
  lineHeight: '32px',
  color: EMAIL_PALETTE.heading,
  margin: 0,
};

const card: React.CSSProperties = {
  backgroundColor: EMAIL_PALETTE.card,
  borderRadius: '20px',
  padding: '36px 32px 28px',
};

const rule: React.CSSProperties = {
  borderColor: EMAIL_PALETTE.divider,
  margin: '28px 0 16px',
};

const footer: React.CSSProperties = {
  textAlign: 'center',
  padding: '0 16px',
};

const footerText: React.CSSProperties = {
  fontFamily: FONT_SANS,
  fontSize: '12px',
  lineHeight: '18px',
  color: EMAIL_PALETTE.muted,
  margin: '0 0 6px',
};
