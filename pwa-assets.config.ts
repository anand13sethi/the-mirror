import { defineConfig } from '@vite-pwa/assets-generator/config'

// Generates the PWA icon PNGs and favicon.ico into public/ from public/pwa-icon.svg.
// Run `npm run pwa:assets` after changing the source, and commit the results. CI does not run it.
// `padding` shrinks the artwork: size * (1 - padding).
const SIDEBAR_DARK = '#111318'

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    // "any" icons: the dark rounded square itself, with transparent corners.
    transparent: {
      sizes: [192, 512],
      favicons: [[48, 'favicon.ico']],
      padding: 0,
      resizeOptions: { fit: 'contain', background: 'transparent' },
    },
    // Maskable: launchers crop to a circle/squircle, so the mark sits inside the central 80%
    // safe zone (scaled to 70%) on a full-bleed dark background.
    maskable: {
      sizes: [512],
      padding: 0.3,
      resizeOptions: { fit: 'contain', background: SIDEBAR_DARK },
    },
    // iOS rounds the corners itself and fills transparency with black, so it gets an opaque,
    // full-bleed dark square.
    apple: {
      sizes: [180],
      padding: 0.1,
      resizeOptions: { fit: 'contain', background: SIDEBAR_DARK },
    },
  },
  images: ['public/pwa-icon.svg'],
})
