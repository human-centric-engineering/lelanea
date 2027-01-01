import type { MetadataRoute } from 'next';

import { BRAND } from '@/lib/brand';

/** The icons a phone or a browser uses when someone saves the site. Supplied with the favicon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name,
    short_name: BRAND.name,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: '#29241F',
    background_color: '#29241F',
    display: 'browser',
  };
}
