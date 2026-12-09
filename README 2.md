# Design assets

Sources for the app icons. The files in `public/` are renders of these two SVGs; nothing is drawn by hand twice.

| Source | Used for |
| --- | --- |
| `icon-any.svg` | `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` |
| `icon-maskable.svg` | `icon-maskable-512.png` (the mark is smaller, so Android can crop it to a circle or squircle without cutting it) |
| `public/icon.svg` | Browser tab icon (same mark with rounded corners) |

The mark is a head above a V-shaped torso that a measuring line cuts through, in the brand emerald on black. iOS rounds the corners of `apple-touch-icon.png` itself, so that file is a full-bleed square on purpose.

## Re-rendering the PNG icons

With `rsvg-convert` (from librsvg; `brew install librsvg` on a Mac):

```sh
rsvg-convert -w 192 -h 192 design-assets/icon-any.svg      -o public/icon-192.png
rsvg-convert -w 512 -h 512 design-assets/icon-any.svg      -o public/icon-512.png
rsvg-convert -w 180 -h 180 design-assets/icon-any.svg      -o public/apple-touch-icon.png
rsvg-convert -w 512 -h 512 design-assets/icon-maskable.svg -o public/icon-maskable-512.png
```

Any SVG renderer that keeps the mask on the measuring line will do. If you change the mark, change the SVGs, `public/icon.svg` and `LogoMark` in `src/design/Logo.tsx` together so the icon and the in-app logo stay the same.
